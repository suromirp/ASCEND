// @vitest-environment happy-dom
// The order of the exercises on the real training screen of a strength block. Made-up trainings.

import { act, cleanup, fireEvent, render, within } from '@testing-library/react';
import { createElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { strengthBlockText } from '../../../text/strengthBlock';
import type { StoredStrengthProgram } from '../../../engine/forge/program/strengthProgramStore';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import type { PlannedSession, SessionTemplate } from '../../../models/training';

const { templates, program } = buildDefaultProgramData();
const template: SessionTemplate = {
  ...templates.find((t) => t.type === 'strength')!,
  id: 'tpl_kb_blok_1_1', name: 'Boven',
  exercises: [
    { id: 'kb_machine-chest-press', exerciseName: 'Pin-Loaded Machine Chest Press', sets: 2, reps: '6-10', priority: 'core' },
    { id: 'kb_dumbbell-bench-press', exerciseName: 'Dumbbell Bench Press', sets: 2, reps: '6-10', priority: 'accessory' },
    { id: 'kb_lat-pulldown', exerciseName: 'Underhand Grip Cable Lat Pulldown', sets: 2, reps: '6-10', priority: 'accessory' },
  ],
};
const guest: SessionTemplate = { ...template, id: 'tpl_kb_blok_1_2', name: 'Boven B', exercises: [{ id: 'kb_chest-supported-row', exerciseName: 'Chest-Supported Dumbbell Row', sets: 2, reps: '6-10', priority: 'core' }] };

interface Model { quickRir: boolean; learnStands: boolean; program?: StoredStrengthProgram }
let settings: { strengthModel: Model; forgeLayout: string };
let plannedSessions: PlannedSession[] = [];
let strategies: Partial<StrengthProgramStrategy>[] = [];
let show: () => void = () => undefined;
const updateSettings = async (patch: Partial<typeof settings>) => { settings = { ...settings, ...patch }; show(); };
vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({
    settings, updateSettings, strengthExternal: false, program, templates: [template, guest], plannedSessions, sessionLogs: [], injuryNotes: [], trainingGoals: [], goalMilestones: [],
    strengthProgramStrategies: strategies, templateById: new Map([[template.id, template], [guest.id, guest]]), refresh: async () => undefined,
    leftOut: { putBack: async () => undefined, takeOff: async () => undefined },
  }),
}));
vi.mock('./useWakeLock', () => ({ useWakeLock: () => undefined }));

const { ForgeWorkout } = await import('./forgeWorkout/ForgeWorkout');
const page = () => createElement(MemoryRouter, null, createElement(ForgeWorkout, { template, program, onClose: () => undefined, ...(plannedSessions.length > 0 ? { plannedSessionId: 'host' } : {}) }));
const wait = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

function open() {
  const view = render(page());
  show = () => view.rerender(page());
  return view;
}

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2026-10-13T18:00:00Z') });
  vi.stubGlobal('fetch', () => Promise.reject(new Error('geen netwerk')));
  vi.spyOn(Element.prototype, 'animate').mockReturnValue({ cancel: () => undefined } as Animation);
  localStorage.clear();
  plannedSessions = [];
  strategies = [];
  settings = { strengthModel: { quickRir: false, learnStands: false }, forgeLayout: 'lijst' };
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const names = () => [...document.querySelectorAll('section[data-slot]')].map((s) => s.getAttribute('aria-label'));
const PRESS = 'Pin-Loaded Machine Chest Press';
const BENCH = 'Dumbbell Bench Press';
const PULL = 'Underhand Grip Cable Lat Pulldown';
const tickFirst = async () => {
  fireEvent.click(within(document.querySelector<HTMLElement>(`section[aria-label="${PRESS}"]`)!).getByRole('checkbox', { name: 'Set 1 gedaan' }));
  await wait(400);
};
const draftKey = () => Object.keys(localStorage).find((k) => (localStorage.getItem(k) ?? '').includes('"exercises"'))!;

describe('the order on the training screen', () => {
  it('has the pulldown between two presses, also in a block that already runs, and after a reload', async () => {
    const view = open();
    expect(names()).toEqual([PRESS, PULL, BENCH]);
    await tickFirst();
    view.unmount();
    open();
    expect(names()).toEqual([PRESS, PULL, BENCH]);
    // The training itself keeps its own list.
    expect(template.exercises!.map((e) => e.exerciseName)).toEqual([PRESS, BENCH, PULL]);
  });
  it('leaves a training that was already under way before the app knew this order', async () => {
    const view = open();
    await tickFirst();
    view.unmount();
    const { order, ...old } = JSON.parse(localStorage.getItem(draftKey())!) as { order?: string[] };
    expect(order).toEqual(['kb_machine-chest-press', 'kb_lat-pulldown', 'kb_dumbbell-bench-press']);
    localStorage.setItem(draftKey(), JSON.stringify(old));
    open();
    expect(names()).toEqual([PRESS, BENCH, PULL]);
  });
  it('says once above the training that the order is new, also after a reload', async () => {
    strategies = [{ id: 'blok', status: 'active', createdAt: '2026-10-01T10:00:00.000Z', startDate: '2026-10-05', sessionTemplateIds: [template.id], splitType: 'upper_lower' }];
    const view = open();
    expect(document.body.textContent).toContain(strengthBlockText.orderChanged);
    await tickFirst();
    view.unmount();
    open();
    expect(document.body.textContent).toContain(strengthBlockText.orderChanged);
  });
  it('keeps the order of an imported program', async () => {
    const day = (name: string, equipment = '') => ({ name, equipment, sets: [{ repsLow: 6, repsHigh: 10, rir: 2 }] });
    settings.strengthModel.program = { name: 'Eigen programma', startMonday: '2026-10-12', cycleCount: 1, importedOn: '2026-10-12', days: [{ name: 'Dag 1', templateId: template.id, cycles: [[day(PRESS), day(BENCH), day(PULL)]] }] } as unknown as StoredStrengthProgram;
    open();
    expect(names()).toEqual([PRESS, BENCH, PULL]);
  });
  it('keeps the order you agreed to in a merged training', async () => {
    const at = '2026-10-13T08:00:00.000Z';
    const item = (slot: string, t = template) => ({ slot, templateId: t.id, sets: 2 });
    plannedSessions = [
      { id: 'guest', templateId: guest.id, scheduledDate: '2026-10-12', status: 'planned', mergedInto: { hostId: 'host', at, proposalId: 'p1' } },
      { id: 'host', templateId: template.id, scheduledDate: '2026-10-13', status: 'planned', forgeAdd: { kind: 'merge', proposalId: 'p1', at, from: ['guest'], keepOnly: 'compound', add: [item('kb_machine-chest-press'), item('kb_dumbbell-bench-press'), item('kb_chest-supported-row', guest), item('kb_lat-pulldown')] } },
    ] as unknown as PlannedSession[];
    open();
    expect(names()).toEqual([PRESS, BENCH, 'Chest-Supported Dumbbell Row', PULL]);
  });
});
