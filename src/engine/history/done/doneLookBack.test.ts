import { describe, expect, it } from 'vitest';
import { lookBackFeel, mayAskSeries, opensDoneScreen } from './doneLookBack';
import type { AutoLogged } from '../../core/autoTick';
import type { SessionLog } from '../../../models/training';

// Made-up logs. A Wednesday.
const NOW = new Date('2026-10-21T12:00:00Z');
const log = (extra: Partial<SessionLog> = {}): SessionLog => ({
  id: 'l1', templateId: 'tpl_long_run', type: 'cardio', completedDate: '2026-10-20', completedAt: '2026-10-20T10:00:00Z', variant: 'full', durationMinutes: 60, source: 'intervals', externalId: 'x1', ...extra,
} as SessionLog);
const entry = (extra: Partial<AutoLogged> = {}): AutoLogged => ({ externalId: 'x1', logId: 'l1', at: '2026-10-20T11:00:00Z', status: 'asking', ...extra });
const state = (e: AutoLogged, activities = true) => ({ use: { activities }, autoLogged: [e] });

describe('which log opens the screen after a training', () => {
  it('runs, hikes, strength, sport and a log made by hand do', () => {
    for (const l of [log(), log({ type: 'adventure' }), log({ type: 'strength', externalId: undefined }), log({ source: 'manual', externalId: undefined }), log({ type: 'cardio' })]) {
      expect(opensDoneScreen(l, undefined)).toBe(true);
    }
  });
  it('a recovery session keeps the sheet', () => {
    expect(opensDoneScreen(log({ type: 'recovery', templateId: 'tpl_mobility' }), undefined)).toBe(false);
  });
  it('a plain walk kept as recovery counts as a walk', () => {
    expect(opensDoneScreen(log({ type: 'recovery', templateId: 'tpl_walk' }), [{ id: 'tpl_walk', roles: ['plain_walk'] }])).toBe(true);
  });
});

describe('how it felt, when looking back', () => {
  it('asks while the card would still ask', () => {
    expect(lookBackFeel(state(entry()), log(), NOW)).toEqual({ show: true, open: true });
  });
  it('shows nothing once the time to ask is over, without an answer', () => {
    expect(lookBackFeel(state(entry({ at: '2026-10-10T11:00:00Z' })), log(), NOW)).toEqual({ show: false, open: false });
    expect(lookBackFeel(state(entry({ status: 'done' })), log(), NOW)).toEqual({ show: false, open: false });
    expect(lookBackFeel(state(entry(), false), log(), NOW)).toEqual({ show: false, open: false });
    expect(lookBackFeel(null, log({ source: 'manual', externalId: undefined }), NOW)).toEqual({ show: false, open: false });
  });
  it('shows a given answer, and leaves it as it is once nothing asks', () => {
    expect(lookBackFeel(null, log({ subjectiveFeel: 'worse' }), NOW)).toEqual({ show: true, open: false });
    expect(lookBackFeel(state(entry()), log({ subjectiveFeel: 'worse' }), NOW)).toEqual({ show: true, open: true });
  });
});

describe('asking the watch for the series', () => {
  const today = '2026-10-21';
  it('only by itself for a recent run', () => {
    expect(mayAskSeries(log(), today)).toBe(true);
    expect(mayAskSeries(log({ completedDate: '2026-08-01', sport: 'running' }), today)).toBe(false);
  });
});
