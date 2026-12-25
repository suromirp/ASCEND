// The role per exercise, the line under the clock, the advice not to shorten, and finishing with open accessory work
// that does not count as missed. Everything is made up.
import { describe, expect, it } from 'vitest';
import type { ExercisePrescription, ExercisePriority, PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { capSlots, overTimeLine, referenceMinutes, resolveTimeCap, roleLabel } from './forgeTimeCap';
import { cleanSettings } from '../../../storage/integrations/backupClean/cleanSettings';
import { deriveSessionStatus } from '../../history/sessionStatus';
import { buildWeekReview } from '../../week/weekReview';
import { planMissed, MISSED_ADVICE } from '../../week/missedTraining';
import { strengthCount } from '../../week/weekBudget';

const slot = (id: string, priority: ExercisePriority, sets: number): ExercisePrescription => ({ id, exerciseName: id, sets, reps: '8-10', priority });
const upper = [slot('Bankdrukken', 'core', 3), slot('Roeien', 'core', 3), slot('Schouderdrukken', 'accessory', 3), slot('Triceps pushdown', 'optional', 2)];
const template = (lowerBodyLoad: 'heavy' | 'light'): SessionTemplate => ({
  id: 'tpl_eigen', name: 'Eigen', type: 'strength', durationVariants: { full: 90 }, exercises: upper,
  baseStressProfile: { lowerBodyLoad, impact: 'none', eccentricLoad: 'light', intensity: 'moderate' },
} as SessionTemplate);

describe('the role at the exercise', () => {
  it('Kern, Bijwerk and Extra from one function', () => {
    expect((['core', 'accessory', 'optional'] as const).map(roleLabel)).toEqual(['Kern', 'Bijwerk', 'Extra']);
  });
});

describe('not shortening as advice', () => {
  it('without a choice the whole training stays, even if it lasts longer than 60 minutes', () => {
    const cap = resolveTimeCap(undefined);
    const r = capSlots({ slots: upper, fullMinutes: 110, cap: cap.strength });
    expect(r.slots).toEqual(upper);
    expect(r.setsRemoved).toBe(0);
    expect(r.dropped).toEqual([]);
  });
  it('a chosen limit still shortens', () => {
    const r = capSlots({ slots: upper, fullMinutes: 110, cap: 60 });
    expect(r.setsRemoved + r.dropped.length).toBeGreaterThan(0);
  });
  it('the reference: 60, a leg day 75, a chosen limit goes first, and no strength training has none', () => {
    const none = resolveTimeCap(undefined);
    expect(referenceMinutes(template('light'), none)).toBe(60);
    expect(referenceMinutes(template('heavy'), none)).toBe(75);
    expect(referenceMinutes(template('light'), resolveTimeCap({ forgeCapStrength: 45 }))).toBe(45);
    expect(referenceMinutes({ ...template('light'), type: 'cardio' } as SessionTemplate, none)).toBe(0);
  });
  it('an old back-up with 0, 60 or without the field: 0 and without the field are the advice, 60 keeps shortening, junk is dropped', () => {
    const read = (raw: Record<string, unknown>) => {
      const skipped = { n: 0 };
      return { s: resolveTimeCap(cleanSettings(raw, skipped)), skipped: skipped.n };
    };
    expect(read({ forgeCapStrength: 0, forgeCapLegs: 0 }).s).toEqual({ strength: 0, legs: 0 });
    expect(read({ forgeCapStrength: 60, forgeCapLegs: 75 }).s).toEqual({ strength: 60, legs: 75 });
    expect(read({}).s).toEqual({ strength: 0, legs: 0 });
    expect(read({ forgeCapStrength: 61 })).toEqual({ s: { strength: 0, legs: 0 }, skipped: 1 });
  });
});

describe('the line under the clock', () => {
  const rows = (n: number, done: number) => Array.from({ length: n }, (_, i) => ({ kind: 'work', done: i < done }));
  const prio: Record<string, ExercisePriority> = { a: 'core', b: 'core', c: 'accessory', d: 'optional' };
  const priorityOf = (s: string) => prio[s];
  const workout = (doneB: number, doneC: number, doneD: number) => [
    { slot: 'a', rows: [{ kind: 'warmup', done: false }, ...rows(3, 3)] },
    { slot: 'b', rows: rows(3, doneB) },
    { slot: 'c', rows: rows(3, doneC) },
    { slot: 'd', rows: rows(2, doneD) },
  ];
  const at = (min: number) => min * 60 + 30;

  it('past the reference, core done and accessory and extra open', () => {
    expect(overTimeLine({ activeSec: at(64), reference: 60, exercises: workout(3, 1, 0), priorityOf })).toBe('Je zit op 64 minuten. Wat nog komt is bijwerk en extra. Stoppen kan.');
  });
  it('names only what is still open', () => {
    expect(overTimeLine({ activeSec: at(61), reference: 60, exercises: workout(3, 3, 0), priorityOf })).toBe('Je zit op 61 minuten. Wat nog komt is extra. Stoppen kan.');
    expect(overTimeLine({ activeSec: at(61), reference: 60, exercises: workout(3, 2, 2), priorityOf })).toBe('Je zit op 61 minuten. Wat nog komt is bijwerk. Stoppen kan.');
  });
  it('not at or under the reference (active time: pauses do not count)', () => {
    expect(overTimeLine({ activeSec: 60 * 60, reference: 60, exercises: workout(3, 0, 0), priorityOf })).toBeUndefined();
    expect(overTimeLine({ activeSec: at(59), reference: 60, exercises: workout(3, 0, 0), priorityOf })).toBeUndefined();
  });
  it('core not done but time up: no line', () => {
    expect(overTimeLine({ activeSec: at(80), reference: 60, exercises: workout(2, 0, 0), priorityOf })).toBeUndefined();
  });
  it('nothing open apart from core, or everything done: no line', () => {
    expect(overTimeLine({ activeSec: at(80), reference: 60, exercises: workout(2, 3, 2), priorityOf })).toBeUndefined();
    expect(overTimeLine({ activeSec: at(80), reference: 60, exercises: workout(3, 3, 2), priorityOf })).toBeUndefined();
  });
  it('a warm-up set that is open does not count as open', () => {
    expect(overTimeLine({ activeSec: at(70), reference: 60, exercises: [{ slot: 'a', rows: [{ kind: 'warmup', done: false }, ...rows(2, 2)] }, { slot: 'c', rows: rows(2, 0) }], priorityOf })).toContain('bijwerk');
  });
});

describe('finishing with open accessory or extra does not count as missed', () => {
  const { templates } = buildDefaultProgramData();
  const W = '2026-10-26';
  const planned: PlannedSession = { id: 'ua', templateId: 'tpl_upper_a', scheduledDate: '2026-10-27', weekStartDate: W, status: 'planned', order: 0 };
  // Only the core is ticked: two exercises, and the accessory work is not in the log.
  const log: SessionLog = {
    id: 'l-ua', plannedSessionId: 'ua', templateId: 'tpl_upper_a', type: 'strength', completedDate: '2026-10-27', completedAt: '2026-10-27T18:00:00Z',
    variant: 'full', durationMinutes: 66, source: 'manual',
    strengthData: [{ exerciseName: 'Bench Press', sets: [{ reps: 8, weightKg: 60, rir: 2, rirAssumed: true }, { reps: 8, weightKg: 60, rir: 2, rirAssumed: true }] }],
  } as SessionLog;

  it('the training is done', () => {
    expect(deriveSessionStatus(planned, [log]).status).toBe('completed');
  });
  it('not in the week review as left behind', () => {
    const review = buildWeekReview({ weekStart: W, plannedSessions: [planned], logs: [log], templates, program: { id: 'p', name: 'P', startDate: '2026-10-19', phases: [{ id: 'f', name: 'BASISFASE', order: 1, weekCount: 4 }] }, planChangeLog: [], asOf: '2026-11-02' })!;
    expect(review.done).toBe(1);
    expect(review.missed).toEqual([]);
  });
  it('no "Niet gedaan?" question and counts in the week budget', () => {
    expect(planMissed({ plannedSessions: [planned], logs: [log], templates, today: '2026-10-30', settings: MISSED_ADVICE, memory: {} }).item).toBeUndefined();
    expect(strengthCount([log], W)).toBe(1);
  });
});
