import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../models/training';
import type { Advice } from './adviceShared';
import { afterRunMoment } from './afterRunMoment';
import { judgmentOptions } from './testJudgment';
import { buildGoalDraft } from './goalDraft';
import type { GapMode } from './gapMoments';

// Nagemaakte logs.
function log(overrides: Partial<SessionLog> = {}): SessionLog {
  return {
    id: 'l1',
    templateId: 'tpl_x',
    type: 'hiking',
    completedDate: '2026-09-01',
    completedAt: '2026-09-01T10:00:00.000Z',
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

describe('afterRunMoment: wat het moment na een training zegt (I-34)', () => {
  it('zegt niets zonder log, zoals bij Alles opslaan', () => {
    expect(afterRunMoment({ log: undefined, logs: [], judgment, advice: [advice('a', 'l1')], strengthExternal: false })).toEqual({ adviceIds: [] });
  });

  it('geeft een gewone loop één rij Telt mee voor en het advies bij dit log, geen test', () => {
    const run = log({ id: 'r', type: 'cardio', cardioData: { distanceKm: 8, durationMinutes: 48 } } as Partial<SessionLog>);
    const m = afterRunMoment({ log: run, logs: [run], judgment, advice: [advice('a', 'r'), advice('b', 'ander'), advice('c')], strengthExternal: false });
    expect(m.testLogId).toBeUndefined();
    expect(m.meaning).toBeUndefined();
    expect(m.counted).toBeTruthy();
    expect(m.adviceIds).toEqual(['a']);
  });

  it('zet een test bovenaan met wat hij betekent', () => {
    const t = test('t', '2027-01-10', 5, 28);
    const m = afterRunMoment({ log: t, logs: [t], judgment, advice: [], strengthExternal: false });
    expect(m.testLogId).toBe('t');
    expect(m.meaning?.rows.length).toBeGreaterThan(0);
  });

  it('toont Telt mee voor van een test pas na het antwoord op Klopt dit? (I-300)', () => {
    const first = test('t1', '2027-01-03', 5, 25);
    const slow = test('t2', '2027-01-10', 5, 32);
    const waiting = afterRunMoment({ log: slow, logs: [first, slow], judgment, advice: [], strengthExternal: false });
    expect(waiting.testLogId).toBe('t2');
    expect(waiting.counted).toBeUndefined();
    const counting = afterRunMoment({ log: first, logs: [first, slow], judgment, advice: [], strengthExternal: false });
    expect(counting.counted).toBeTruthy();
  });

  it('laat Telt mee voor weg bij kracht als kracht buiten ASCEND meetelt', () => {
    const s = log({ id: 's', type: 'strength', strengthData: { exercises: [{ exerciseId: 'squat', sets: [{ reps: 5, weightKg: 80 }] }] } } as unknown as Partial<SessionLog>);
    const inside = afterRunMoment({ log: s, logs: [s], judgment, advice: [], strengthExternal: false });
    const outside = afterRunMoment({ log: s, logs: [s], judgment, advice: [], strengthExternal: true });
    expect(outside.counted).toBeUndefined();
    expect(outside.adviceIds).toEqual([]);
    expect(inside.testLogId).toBeUndefined();
  });

  it('laat advies dat de planning of een doel verandert op Vandaag, want zijn voorstelblad zou onder het moment openen', () => {
    const run = { id: 'r', type: 'run', date: '2026-11-20' } as unknown as SessionLog;
    const plan = { ...advice('p', 'r'), proposal: { changes: [] } } as unknown as Advice;
    const goal = { ...advice('g', 'r'), goalTargetTime: { goalId: 'x', minutes: 50 } } as unknown as Advice;
    const m = afterRunMoment({ log: run, logs: [run], judgment, advice: [plan, goal, advice('a', 'r')], strengthExternal: false });
    expect(m.adviceIds).toEqual(['a']);
  });
});

// Moment 2 van het gat tot je doeltijd (I-435): één zin in het blad, alleen als de test echt iets nieuws zegt.
describe('afterRunMoment: het gat tot je doeltijd na een nieuwe test (I-435, moment 2)', () => {
  const goal = buildGoalDraft({ id: 'g', now: '2026-11-01T10:00:00.000Z', tile: 'run_race', details: { variant: '10k', targetMinutes: 45 }, date: '2027-03-20', name: 'Mijn 10 km', priority: 'top', order: 0 });
  const gap = (mode: GapMode = 'moments') => ({ goals: [goal], today: '2026-12-14', mode, growth: 'average' as const });
  const first = test('t1', '2026-10-20', 5, 29.75);
  const second = test('t2', '2026-12-10', 5, 26 + 42 / 60);

  it('voegt één droge zin toe als je verwachte tijd echt sneller werd en je doeltijd buiten de band ligt', () => {
    const m = afterRunMoment({ log: second, logs: [first, second], judgment, advice: [], strengthExternal: false, gap: gap() });
    expect(m.meaning?.gap).toMatch(/^Deze test zet je verwachte tijd op 55:\d\d, \d:\d\d sneller dan de vorige\. Bij gemiddelde groei haal je rond 20 maart ongeveer 5\d:\d\d\.$/);
  });

  it('zegt niets bij Alleen als ik de doeltijd zet, Nooit, zonder gat-invoer of bij de eerste test', () => {
    expect(afterRunMoment({ log: second, logs: [first, second], judgment, advice: [], strengthExternal: false, gap: gap('setting') }).meaning?.gap).toBeUndefined();
    expect(afterRunMoment({ log: second, logs: [first, second], judgment, advice: [], strengthExternal: false, gap: gap('never') }).meaning?.gap).toBeUndefined();
    expect(afterRunMoment({ log: second, logs: [first, second], judgment, advice: [], strengthExternal: false }).meaning?.gap).toBeUndefined();
    expect(afterRunMoment({ log: first, logs: [first], judgment, advice: [], strengthExternal: false, gap: gap() }).meaning?.gap).toBeUndefined();
  });

  it('zwijgt na een korte nacht', () => {
    const quiet = { ...gap(), afterShortNight: true };
    expect(afterRunMoment({ log: second, logs: [first, second], judgment, advice: [], strengthExternal: false, gap: quiet }).meaning?.gap).toBeUndefined();
  });

  it('laat de rest van het blad precies zoals het was', () => {
    const without = afterRunMoment({ log: second, logs: [first, second], judgment, advice: [], strengthExternal: false });
    const withGap = afterRunMoment({ log: second, logs: [first, second], judgment, advice: [], strengthExternal: false, gap: gap() });
    expect({ ...withGap.meaning, gap: undefined }).toEqual({ ...without.meaning, gap: undefined });
    expect(withGap.counted).toBe(without.counted);
  });
});

