// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AutoLogged } from '../../../engine/core/autoTick';
import type { SessionLog } from '../../../models/training';
import { coreText } from '../../../text/core';
import { doneText as text } from '../../../text/doneScreen';
import { todayISO } from '../../../utils/dates';

// Made-up trainings; the calculations behind the screen are stand-ins, the host, the screen and its tile are real.
const app = vi.hoisted(() => ({ logs: [] as unknown[], notes: [] as unknown[], settings: {} as Record<string, unknown>, feedback: [] as unknown[], marks: [] as unknown[], listeners: new Set<() => void>() }));

vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({
    sessionLogs: app.logs, templates: [{ id: 'tpl_long', name: 'Lange duurloop' }, { id: 'tpl_upper', name: 'Upper A' }],
    settings: app.settings, celebration: null, openDraftId: undefined, undoLog: async () => undefined,
    setLogFeedback: async (id: string, patch: { subjectiveFeel?: SessionLog['subjectiveFeel'] }) => {
      app.feedback.push([id, patch]);
      app.logs = (app.logs as SessionLog[]).map((l) => (l.id === id ? { ...l, ...patch } : l));
      // Stands for the refresh that renders the app again.
      app.listeners.forEach((l) => l());
    },
  }),
}));
vi.mock('../../../storage/integrations/externalActivities', () => ({
  getWatchState: async () => ({ use: { activities: true }, autoLogged: app.notes }),
  onWatchChange: (listener: () => void) => {
    app.listeners.add(listener);
    return () => app.listeners.delete(listener);
  },
  markAutoShown: async (externalId: string) => {
    app.marks.push(externalId);
    app.notes = (app.notes as AutoLogged[]).map((a) => (a.externalId === externalId ? { ...a, shown: true } : a));
    app.listeners.forEach((l) => l());
  },
}));
vi.mock('../../forge/session/useForgeSession', () => ({ useSessionPill: () => undefined, useOpenRequest: () => false }));
vi.mock('./useDoneScreen', () => ({
  useDoneScreen: (log: SessionLog) => ({ eyebrow: 'di 10 mrt · gedaan', title: log.templateId, verdict: { tone: 'good', title: 'Rustig gebleven' }, line: 'none', figures: { main: [], extra: [], fromWatch: true }, nextWaits: false }),
}));
vi.mock('../../running/useMeaningCard', () => ({ useMeaningCard: () => ({ summary: { title: '' }, moment: {}, adviceItems: [], insight: undefined, notCompared: [] }) }));
vi.mock('../../running/useRunInsight', () => ({ useDetailsOn: () => false }));
vi.mock('../../body/useSweatAfter', () => ({ useSweatAfter: () => ({ show: false, save: async () => true }) }));

const { DoneAutoHost } = await import('./DoneAutoHost');

const today = todayISO();
const log = (id: string, templateId: string, hour: string): SessionLog => ({ id, templateId, type: 'run', variant: 'full', completedDate: today, completedAt: `${today}T${hour}:00:00.000Z`, durationMinutes: 40, source: 'intervals', externalId: `ext_${id}` } as unknown as SessionLog);
const note = (id: string): AutoLogged => ({ externalId: `ext_${id}`, logId: id, at: `${today}T12:00:00.000Z`, status: 'asking' });

let root: Root;
const flush = async (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const start = async () => {
  await act(async () => root.render(createElement(MemoryRouter, null, createElement(DoneAutoHost, { ready: true }))));
  // Past the wait before it opens, then past the moment it takes no taps: that timer starts when the screen is there.
  await flush(2500);
  await flush(700);
};
const screen = () => document.querySelector(`[aria-label="${text.screen}"]`);
const button = (name: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === name || b.getAttribute('aria-label') === name);
const tap = async (name: string) => { await act(async () => button(name)!.click()); await flush(300); };

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  app.logs = [log('run', 'tpl_long', '08'), log('gym', 'tpl_upper', '17')];
  app.notes = [note('gym'), note('run')];
  app.settings = {};
  app.feedback = [];
  app.marks = [];
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the screen that opens by itself', () => {
  it('shows two trainings one after the other, oldest first', async () => {
    await start();
    expect(screen()?.textContent).toContain('1 van 2');
    expect(screen()?.textContent).toContain('tpl_long');
    expect(app.marks).toEqual(['ext_run']);
    await tap(text.nextUp('Upper A'));
    expect(screen()?.textContent).toContain('2 van 2');
    expect(screen()?.textContent).toContain('tpl_upper');
    await tap(text.go);
    await flush(2500);
    expect(screen()).toBeNull();
    expect(app.marks).toEqual(['ext_run', 'ext_gym']);
  });

  it('writes only the feel, once, and keeps the answer in view', async () => {
    await start();
    expect(screen()?.textContent).toContain(text.feel.question);
    await tap(coreText.feel.worse);
    expect(app.feedback).toEqual([['run', { subjectiveFeel: 'worse' }]]);
    expect(button(coreText.feel.worse)?.getAttribute('aria-pressed')).toBe('true');
    await tap(coreText.feel.worse);
    expect(app.feedback).toHaveLength(1);
  });

  it('keeps the tile and the way to the other questions after a save that answered nothing', async () => {
    await start();
    app.notes = (app.notes as AutoLogged[]).map((a) => ({ ...a, status: 'done' as const }));
    await act(async () => app.listeners.forEach((l) => l()));
    await flush();
    expect(screen()?.textContent).toContain(text.feel.question);
    expect(button(text.feel.more)).toBeDefined();
  });

  it('takes no tap in its first moment, so a tap meant for the tab bar does not close it', async () => {
    await act(async () => root.render(createElement(MemoryRouter, null, createElement(DoneAutoHost, { ready: true }))));
    await flush(2100);
    await tap(text.close);
    expect(screen()).not.toBeNull();
    await flush(600);
    await tap(text.close);
    expect(screen()).toBeNull();
  });

  it('does not come back after closing, also not for the training that never got its turn', async () => {
    await start();
    await tap(text.close);
    await flush(2500);
    expect(screen()).toBeNull();
    expect(app.feedback).toEqual([]);
  });

  it('stays away with the setting off', async () => {
    app.settings = { doneScreenOpens: false };
    await start();
    expect(screen()).toBeNull();
    expect(app.marks).toEqual([]);
  });
});
