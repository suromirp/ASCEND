import { describe, expect, it } from 'vitest';
import {
  activeMinutes, activeSeconds, draftsToPrune, finishDuration, sessionIsDead, breakAsPause, cleanPauses, formatAway, formatSessionClock, isPaused, longBreakMs, pause, pausedMs, resolveBreakAsk, resume,
} from './forgeSession';

const MIN = 60_000;
const S0 = 1_000_000;

describe('activeSeconds', () => {
  it('counts from the start without pauses, also in an old draft without pauses', () => {
    expect(activeSeconds({ startedAt: S0 }, S0 + 90_000)).toBe(90);
  });
  it('leaves out a closed pause', () => {
    const s = { startedAt: S0, pauses: [{ from: S0 + 10 * MIN, to: S0 + 15 * MIN }] };
    expect(activeSeconds(s, S0 + 20 * MIN)).toBe(15 * 60);
  });
  it('holds the clock still during an open pause', () => {
    const s = { startedAt: S0, pauses: [{ from: S0 + 10 * MIN }] };
    expect(activeSeconds(s, S0 + 10 * MIN)).toBe(600);
    expect(activeSeconds(s, S0 + 50 * MIN)).toBe(600);
  });
  it('does not count overlapping pauses twice and cuts off at the start', () => {
    const s = { startedAt: S0, pauses: [{ from: S0 - 5 * MIN, to: S0 + 2 * MIN }, { from: S0 + MIN, to: S0 + 4 * MIN }] };
    expect(pausedMs(s, S0 + 10 * MIN)).toBe(4 * MIN);
  });
  it('never becomes negative', () => {
    expect(activeSeconds({ startedAt: S0 }, S0 - 5000)).toBe(0);
  });
  it('rounds to whole minutes', () => {
    expect(activeMinutes({ startedAt: S0 }, S0 + 119_000)).toBe(1);
  });
});

describe('pausing and resuming', () => {
  it('pauses and resumes', () => {
    const a = pause({ startedAt: S0 }, S0 + 5 * MIN);
    expect(isPaused(a)).toBe(true);
    const b = resume(a, S0 + 25 * MIN);
    expect(isPaused(b)).toBe(false);
    expect(b.pauses).toEqual([{ from: S0 + 5 * MIN, to: S0 + 25 * MIN }]);
    expect(b.lastActionAt).toBe(S0 + 25 * MIN);
    expect(activeSeconds(b, S0 + 30 * MIN)).toBe(10 * 60);
  });
  it('does not pause twice and does not resume without a pause', () => {
    const a = pause({ startedAt: S0 }, S0 + MIN);
    expect(pause(a, S0 + 2 * MIN)).toBe(a);
    const s = { startedAt: S0 };
    expect(resume(s, S0 + MIN)).toBe(s);
  });
});

describe('cleanPauses', () => {
  it('reads defensively', () => {
    expect(cleanPauses(undefined)).toEqual([]);
    expect(cleanPauses('x')).toEqual([]);
    expect(cleanPauses([null, { from: 'a' }, { from: 5, to: 3 }, { from: 9, to: 12 }])).toEqual([{ from: 9, to: 12 }]);
  });
  it('leaves only the last one open', () => {
    expect(cleanPauses([{ from: 1 }, { from: 5, to: 8 }])).toEqual([{ from: 5, to: 8 }]);
    expect(cleanPauses([{ from: 5, to: 8 }, { from: 10 }])).toEqual([{ from: 5, to: 8 }, { from: 10 }]);
  });
});

describe('long interruption', () => {
  const s = { startedAt: S0, lastActionAt: S0 + 10 * MIN };
  it('asks above the threshold, while the clock was running', () => {
    expect(longBreakMs(s, S0 + 60 * MIN, 45)).toBe(50 * MIN);
    expect(longBreakMs(s, S0 + 50 * MIN, 45)).toBeUndefined();
  });
  it('does not ask when off or paused', () => {
    expect(longBreakMs(s, S0 + 600 * MIN, 0)).toBeUndefined();
    expect(longBreakMs(pause(s, S0 + 20 * MIN), S0 + 600 * MIN, 45)).toBeUndefined();
  });
  it('falls back to the start without a last action', () => {
    expect(longBreakMs({ startedAt: S0 }, S0 + 100 * MIN, 90)).toBe(100 * MIN);
  });
  it('turns the interruption into a pause and does not ask again', () => {
    const now = S0 + 120 * MIN;
    const t = breakAsPause(s, now);
    expect(t.pauses).toEqual([{ from: S0 + 10 * MIN, to: now }]);
    expect(activeSeconds(t, now)).toBe(10 * 60);
    expect(longBreakMs(t, now + MIN, 45)).toBeUndefined();
  });
  it('the setting has 45 as advice', () => {
    expect(resolveBreakAsk(undefined)).toBe(45);
    expect(resolveBreakAsk({ forgeLongBreak: 0 })).toBe(0);
    expect(resolveBreakAsk({ forgeLongBreak: 60 })).toBe(60);
    expect(resolveBreakAsk({ forgeLongBreak: 7 })).toBe(45);
  });
});

describe('finishDuration', () => {
  it('takes the active time, at least one minute', () => {
    expect(finishDuration(50 * 60, 45)).toEqual({ minutes: 50, clamped: false });
    expect(finishDuration(10, 45).minutes).toBe(1);
  });
  it('still keeps exactly 240 minutes', () => {
    expect(finishDuration(240 * 60, 45).clamped).toBe(false);
  });
  it('above 240 minutes falls back to the expected duration and says what the clock said', () => {
    expect(finishDuration(1000 * 60, 45)).toEqual({ minutes: 45, clamped: true, clockSaid: '16 uur 40 min' });
    expect(finishDuration(300 * 60, 50).clockSaid).toBe('5 uur');
  });
});

describe('opruimen', () => {
  const world = { plannedIds: new Set(['p1', 'p2']), loggedIds: new Set(['p2']), templateIds: new Set(['t1']) };
  it('a session is dead without a training, without a planned session or when already logged', () => {
    expect(sessionIsDead({ templateId: 't1', plannedSessionId: 'p1' }, world)).toBe(false);
    expect(sessionIsDead({ templateId: 't1' }, world)).toBe(false);
    expect(sessionIsDead({ templateId: 'weg', plannedSessionId: 'p1' }, world)).toBe(true);
    expect(sessionIsDead({ templateId: 't1', plannedSessionId: 'weg' }, world)).toBe(false);
    expect(sessionIsDead({ templateId: 't1', plannedSessionId: 'p2' }, world)).toBe(true);
  });
  it('clears drafts of logged or vanished sessions, except the running one', () => {
    const k = (s: string) => `ascend.afvinkconcept.${s}:forge`;
    const keys = [k('p1'), k('p2'), k('p3'), k('t1:2026-10-25'), k('t1:2026-10-28'), k('t1:2026-10-29'), k('t1:los')];
    expect(draftsToPrune(keys, world, '2026-10-29')).toEqual([k('p2'), k('p3'), k('t1:2026-10-25')]);
    expect(draftsToPrune(keys, world, '2026-10-29', k('p3'))).toEqual([k('p2'), k('t1:2026-10-25')]);
    expect(draftsToPrune(['ascend.afvinkconcept.p3', 'iets'], world, '2026-10-29')).toEqual([]);
  });
  it('removes nothing while the world is empty (loading or a startup error)', () => {
    const empty = { plannedIds: new Set<string>(), loggedIds: new Set<string>(), templateIds: new Set<string>() };
    expect(sessionIsDead({ templateId: 't1', plannedSessionId: 'p1' }, empty)).toBe(false);
    expect(draftsToPrune([`ascend.afvinkconcept.p1:forge`], empty, '2026-10-29')).toEqual([]);
  });
});

describe('teksten', () => {
  it('says how long you were away', () => {
    expect(formatAway(22 * 60 * MIN)).toBe('22 uur');
    expect(formatAway(50 * MIN)).toBe('50 minuten');
    expect(formatAway(2 * 60 * MIN)).toBe('2 uur');
  });
  it('formats the clock', () => {
    expect(formatSessionClock(65, false)).toBe('1:05');
    expect(formatSessionClock(3725, false)).toBe('1:02:05');
    expect(formatSessionClock(65)).toBe('0:01:05');
  });
});
