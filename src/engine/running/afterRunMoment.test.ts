import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../models/training';
import type { Advice } from '../today/adviceShared';
import { afterRunMoment } from './afterRunMoment';
import { judgmentOptions } from './testJudgment';
import { buildGoalDraft } from '../goals/goalDraft';
import type { GapMode } from '../planning/gapMoments';

// Made up logs.
function log(overrides: Partial<SessionLog> = {}): SessionLog {
  return {
    id: 'l1',
    templateId: 'tpl_x',
    type: 'hiking',
    completedDate: '2026-08-18',
    completedAt: '2026-08-18T10:00:00.000Z',
    variant: 'full',
    durationMinutes: 60,
    source: 'manual',
    ...overrides,
  } as SessionLog;
}
const test = (id: string, date: string, km: number, minutes: number) =>
  log({ id, templateId: 'tpl_test_run', completedDate: date, type: 'cardio', durationMinutes: minutes, cardioData: { distanceKm: km, durationMinutes: minutes } } as Partial<SessionLog>);
const advice = (id: string, relatedLogId?: string) => ({ id, relatedLogId, title: 'Advies' }) as unknown as Advice;
const judgment = judgmentOptions(undefined);

describe('afterRunMoment: what the moment after a training says', () => {
  it('says nothing without a log, as with Alles opslaan', () => {
    expect(afterRunMoment({ log: undefined, logs: [], judgment, advice: [advice('a', 'l1')], strengthExternal: false })).toEqual({ adviceIds: [] });
  });

  it('gives an ordinary run one row Telt mee voor and the advice for this log, no test', () => {
    const run = log({ id: 'r', type: 'cardio', cardioData: { distanceKm: 8, durationMinutes: 48 } } as Partial<SessionLog>);
    const m = afterRunMoment({ log: run, logs: [run], judgment, advice: [advice('a', 'r'), advice('b', 'ander'), advice('c')], strengthExternal: false });
    expect(m.testLogId).toBeUndefined();
    expect(m.meaning).toBeUndefined();
    expect(m.counted).toBeTruthy();
    expect(m.adviceIds).toEqual(['a']);
  });

  it('puts a test on top with what it means', () => {
    const t = test('t', '2026-12-27', 5, 28);
    const m = afterRunMoment({ log: t, logs: [t], judgment, advice: [], strengthExternal: false });
    expect(m.testLogId).toBe('t');
    expect(m.meaning?.rows.length).toBeGreaterThan(0);
  });

  it('shows Telt mee voor of a test only after the answer to Klopt dit?', () => {
    const first = test('t1', '2026-12-20', 5, 25);
    const slow = test('t2', '2026-12-27', 5, 32);
    const waiting = afterRunMoment({ log: slow, logs: [first, slow], judgment, advice: [], strengthExternal: false });
    expect(waiting.testLogId).toBe('t2');
    expect(waiting.counted).toBeUndefined();
    const counting = afterRunMoment({ log: first, logs: [first, slow], judgment, advice: [], strengthExternal: false });
    expect(counting.counted).toBeTruthy();
  });

  it('leaves out Telt mee voor for strength if strength counts outside ASCEND', () => {
    const s = log({ id: 's', type: 'strength', strengthData: { exercises: [{ exerciseId: 'squat', sets: [{ reps: 5, weightKg: 80 }] }] } } as unknown as Partial<SessionLog>);
    const inside = afterRunMoment({ log: s, logs: [s], judgment, advice: [], strengthExternal: false });
    const outside = afterRunMoment({ log: s, logs: [s], judgment, advice: [], strengthExternal: true });
    expect(outside.counted).toBeUndefined();
    expect(outside.adviceIds).toEqual([]);
    expect(inside.testLogId).toBeUndefined();
  });

  it('leaves advice that changes the planning or a goal on Vandaag, because its proposal sheet would open under the moment', () => {
    const run = { id: 'r', type: 'run', date: '2026-11-06' } as unknown as SessionLog;
    const plan = { ...advice('p', 'r'), proposal: { changes: [] } } as unknown as Advice;
    const goal = { ...advice('g', 'r'), goalTargetTime: { goalId: 'x', minutes: 50 } } as unknown as Advice;
    const m = afterRunMoment({ log: run, logs: [run], judgment, advice: [plan, goal, advice('a', 'r')], strengthExternal: false });
    expect(m.adviceIds).toEqual(['a']);
  });
});

// One sentence about the gap, only when the test really says something new.
describe('afterRunMoment: the gap to your target time after a new test (moment 2)', () => {
  const goal = buildGoalDraft({ id: 'g', now: '2026-10-18T10:00:00.000Z', tile: 'run_race', details: { variant: '10k', targetMinutes: 47 }, date: '2027-03-06', name: 'Mijn 10 km', priority: 'top', order: 0 });
  const gap = (mode: GapMode = 'moments') => ({ goals: [goal], today: '2026-11-30', mode, growth: 'average' as const });
  const first = test('t1', '2026-10-06', 5, 29.75);
  const second = test('t2', '2026-11-26', 5, 27.5);

  it('adds one dry sentence if your expected time really got faster and your target time lies outside the band', () => {
    const m = afterRunMoment({ log: second, logs: [first, second], judgment, advice: [], strengthExternal: false, gap: gap() });
    expect(m.meaning?.gap).toMatch(/^Deze test zet je verwachte tijd op 57:\d\d, \d:\d\d sneller dan de vorige\. Op 6 maart: ongeveer \d\d tot \d\d minuten\.$/);
  });

  it('says nothing with Alleen als ik de doeltijd zet, Nooit, without gap input or at the first test', () => {
    expect(afterRunMoment({ log: second, logs: [first, second], judgment, advice: [], strengthExternal: false, gap: gap('setting') }).meaning?.gap).toBeUndefined();
    expect(afterRunMoment({ log: second, logs: [first, second], judgment, advice: [], strengthExternal: false, gap: gap('never') }).meaning?.gap).toBeUndefined();
    expect(afterRunMoment({ log: second, logs: [first, second], judgment, advice: [], strengthExternal: false }).meaning?.gap).toBeUndefined();
    expect(afterRunMoment({ log: first, logs: [first], judgment, advice: [], strengthExternal: false, gap: gap() }).meaning?.gap).toBeUndefined();
  });

  it('stays silent after a short night', () => {
    const quiet = { ...gap(), afterShortNight: true };
    expect(afterRunMoment({ log: second, logs: [first, second], judgment, advice: [], strengthExternal: false, gap: quiet }).meaning?.gap).toBeUndefined();
  });

  it('leaves the rest of the sheet exactly as it was', () => {
    const without = afterRunMoment({ log: second, logs: [first, second], judgment, advice: [], strengthExternal: false });
    const withGap = afterRunMoment({ log: second, logs: [first, second], judgment, advice: [], strengthExternal: false, gap: gap() });
    expect({ ...withGap.meaning, gap: undefined }).toEqual({ ...without.meaning, gap: undefined });
    expect(withGap.counted).toBe(without.counted);
  });
});


describe('afterRunMoment: the short test', () => {
  const shortTest = { facts: ['Je liep 5:40 per km en je testtempo is 5:40.'], line: 'In deze loop is geen test te lezen.', headline: 'In deze loop is geen test te lezen.', askStrap: false };
  const input = (templateId: string) => ({ log: { id: 'a', templateId, type: 'cardio', completedDate: '2026-11-17' } as never, logs: [], judgment: {} as never, advice: [], strengthExternal: false, shortTest });
  it('puts the row on the moment of an easy run', () => {
    expect(afterRunMoment(input('tpl_easy_run')).shortTest).toEqual({ headline: 'In deze loop is geen test te lezen.', note: 'Je liep 5:40 per km en je testtempo is 5:40.' });
  });
  it('and on no other training', () => {
    expect(afterRunMoment(input('tpl_long_run')).shortTest).toBeUndefined();
  });
});
