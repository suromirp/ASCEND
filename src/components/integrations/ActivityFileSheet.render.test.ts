// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExternalActivity } from '../../engine/integrations/activityImport/externalActivity';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { LogSessionInput } from '../../state/appDataTypes';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { fitRun } from '../../test/fitTestKit';

// Made-up runs and plans only.
const data = vi.hoisted(() => ({
  planned: [] as unknown[], logs: [] as unknown[], saved: [] as unknown[], aligned: [] as unknown[], details: [] as unknown[],
  align: async (): Promise<number> => 1,
}));
const templates = buildDefaultProgramData().templates;
vi.mock('../../state/AppDataContext', () => ({
  useAppData: () => ({
    templates, plannedSessions: data.planned, sessionLogs: data.logs, settings: {}, program: null,
    logSession: async (input: unknown) => { data.saved.push(input); return true; },
    alignWithWatch: async (requests: unknown, from: unknown) => { data.aligned.push([requests, from]); return data.align(); },
    reportStorageError: () => undefined, refresh: async () => undefined,
  }),
}));
vi.mock('../route/useTrainingPlaces', () => ({ useTrainingPlaces: () => ({}) }));
vi.mock('../../storage/integrations/externalActivities', () => ({ getWatchState: async () => { throw new Error('closed'); } }));
vi.mock('../../storage/integrations/healthConnect', () => ({ getHealthConnectState: async () => undefined }));
vi.mock('../../storage/history/activityDetail', () => ({ attachActivityDetail: async (activity: unknown) => { data.details.push(activity); return 'attached'; } }));

import { ActivityFileSheet } from './ActivityFileSheet';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
const text = () => document.body.textContent ?? '';
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);

beforeEach(async () => {
  Object.assign(data, { planned: [], logs: [], saved: [], aligned: [], details: [], align: async () => 1 });
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(createElement(ActivityFileSheet, { onBack: () => undefined, onClose: () => undefined })));
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function pick(bytes: Uint8Array, until: () => boolean) {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, 'files', { configurable: true, value: [new File([bytes as Uint8Array<ArrayBuffer>], 'made-up.fit')] });
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  await vi.waitFor(async () => {
    await act(async () => { await Promise.resolve(); });
    if (!until()) throw new Error(`still: ${text()}`);
  }, 5_000);
}
async function tap(label: string) {
  const target = button(label);
  if (!target) throw new Error(`no "${label}" in: ${text()}`);
  await act(async () => { target.click(); });
}

describe('a training out of a file', () => {
  it('shows what it is and saves only after the tap, to the planned training of that day', async () => {
    data.planned = [{ id: 'p1', templateId: 'tpl_easy_run', scheduledDate: '2026-06-06', weekStartDate: '2026-06-01', status: 'planned', order: 0, plannedMinutes: 30 } satisfies PlannedSession];
    await act(async () => root.render(createElement(ActivityFileSheet, { onBack: () => undefined, onClose: () => undefined })));
    await pick(fitRun(), () => !!button('Opslaan'));
    expect(text()).toContain('4,5 km');
    expect(text()).toContain('Hoort bij');
    expect(data.saved).toEqual([]);
    await tap('Opslaan');
    await vi.waitFor(() => expect(data.saved).toHaveLength(1));
    const saved = data.saved[0] as LogSessionInput;
    expect(saved.plannedSessionId).toBe('p1');
    expect(saved.externalId).toMatch(/^file:/);
  });

  it('a training filled in by hand gets the numbers after Akkoord, and no second log', async () => {
    data.logs = [{ id: 'hand', templateId: 'tpl_easy_run', type: 'cardio', completedDate: '2026-06-06', completedAt: '2026-06-06T08:00:00.000Z', variant: 'full', durationMinutes: 32, source: 'manual', cardioData: { durationMinutes: 32, distanceKm: 4.4 } } as unknown as SessionLog];
    await act(async () => root.render(createElement(ActivityFileSheet, { onBack: () => undefined, onClose: () => undefined })));
    await pick(fitRun(), () => !!button('Akkoord'));
    expect(text()).toContain('kun je terugzetten');
    await tap('Akkoord');
    expect(data.saved).toEqual([]);
    const [requests, from] = data.aligned[0] as [{ logId: string; activity: ExternalActivity }[], string];
    expect([requests[0].logId, from]).toEqual(['hand', 'file']);
  });

  it('says so when bringing over the numbers fails, and the button comes back', async () => {
    data.align = async () => { throw new Error('storage'); };
    data.logs = [{ id: 'hand', templateId: 'tpl_easy_run', type: 'cardio', completedDate: '2026-06-06', completedAt: '2026-06-06T08:00:00.000Z', variant: 'full', durationMinutes: 32, source: 'manual', cardioData: { durationMinutes: 32, distanceKm: 4.4 } } as unknown as SessionLog];
    await act(async () => root.render(createElement(ActivityFileSheet, { onBack: () => undefined, onClose: () => undefined })));
    await pick(fitRun(), () => !!button('Akkoord'));
    await tap('Akkoord');
    expect(text()).toContain('Bijwerken lukte niet. Er is niets veranderd.');
    expect(button('Akkoord')!.disabled).toBe(false);
    expect(data.details).toEqual([]);
  });

  it('slow numbers: the button comes back after the limit, and a second Akkoord waits for the same work', async () => {
    let land: (n: number) => void = () => undefined;
    data.align = () => new Promise((resolve) => { land = resolve; });
    data.logs = [{ id: 'hand', templateId: 'tpl_easy_run', type: 'cardio', completedDate: '2026-06-06', completedAt: '2026-06-06T08:00:00.000Z', variant: 'full', durationMinutes: 32, source: 'manual', cardioData: { durationMinutes: 32, distanceKm: 4.4 } } as unknown as SessionLog];
    await act(async () => root.render(createElement(ActivityFileSheet, { onBack: () => undefined, onClose: () => undefined })));
    await pick(fitRun(), () => !!button('Akkoord'));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await tap('Akkoord');
    expect(button('Opslaan…')!.disabled).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    expect(text()).toContain('Dat duurt langer dan verwacht');
    expect(button('Akkoord')!.disabled).toBe(false);
    // Also when the same file is picked again.
    vi.useRealTimers();
    await pick(fitRun(), () => !text().includes('langer dan verwacht') && !!button('Akkoord'));
    await tap('Akkoord');
    expect(data.aligned).toHaveLength(1);
    await act(async () => { land(1); await Promise.resolve(); });
    expect(text()).not.toContain('lukte niet');
    expect(data.details).toHaveLength(1);
  });

  it('a file that never finishes reading gets a sentence after the limit, and nothing is saved', async () => {
    vi.useFakeTimers();
    const file = new File([], 'made-up.fit');
    file.arrayBuffer = () => new Promise(() => undefined);
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(button('Kies bestand')!.disabled).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(20_000); });
    expect(text()).toContain('Het lezen duurde te lang. Er is niets opgeslagen.');
    expect(button('Ander bestand')!.disabled).toBe(false);
    expect(data.saved).toEqual([]);
  });

  it('another file gets a sentence and leaves the choice open', async () => {
    await pick(new TextEncoder().encode('no training at all'), () => text().includes('Dit is geen .fit-bestand'));
    expect(button('Opslaan')).toBeUndefined();
    expect(button('Ander bestand')!.disabled).toBe(false);
  });

  it('a damaged file is said to be damaged', async () => {
    const bytes = fitRun();
    await pick(bytes.slice(0, bytes.length - 400), () => text().includes('niet heel aangekomen'));
    expect(data.saved).toEqual([]);
  });
});
