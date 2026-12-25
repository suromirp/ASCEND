import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { exerciseById } from '../../../data/exercises';
import type { ExercisePrescription, SessionLog } from '../../../models/training';
import { migrateLogGymCorrection } from '../../../storage/core/migrations';
import { demoStrengthLogs, demoWeights } from '../../../test/fixtures/strengthLogs';
import { canHaveGym, correctGym, effectiveGymProfileId, gymField, shownGymCorrection, staleGymCorrection, undoGymCorrection, withoutGymCorrection } from './gymCorrection';
import { planWorkout } from '../session/forgeWorkout/planExercise';
import type { PlanContext } from '../session/forgeWorkout/planState';
import { exerciseHistories } from '../program/strengthHistory';
import { DEFAULT_PROFILE } from '../program/strengthSettings/gymProfile';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import { usedKgFromLogs } from './learnedWeights';

const AT = '2026-12-13T19:00:00.000Z';
const log = (over: Partial<SessionLog> = {}): SessionLog => ({
  id: 'k1', templateId: 'tpl_strength_a', type: 'strength', completedDate: '2026-11-28', completedAt: '2026-11-28T18:00:00.000Z',
  variant: 'full', durationMinutes: 55, source: 'manual',
  strengthData: [{ exerciseId: 'seated-cable-row', exerciseName: 'Seated Cable Row', sets: [{ reps: 10, weightKg: 45, rir: 2 }] }],
  ...over,
});

describe('effectiveGymProfileId', () => {
  it('without a correction exactly what the log says, also with one gym or without a gym', () => {
    expect(effectiveGymProfileId(log({ gymProfileId: 'a' }))).toBe('a');
    expect(effectiveGymProfileId(log())).toBeUndefined();
    expect(gymField(log())).toEqual({});
    expect(gymField(log({ gymProfileId: 'a' }))).toEqual({ gymProfileId: 'a' });
  });

  it('a valid correction counts, the log itself stays', () => {
    const l = correctGym(log({ gymProfileId: 'a' }), 'b', AT)!;
    expect(l.gymProfileId).toBe('a');
    expect(l.gymCorrection).toEqual({ wasGymProfileId: 'a', nowGymProfileId: 'b', at: AT });
    expect(effectiveGymProfileId(l)).toBe('b');
    expect(shownGymCorrection(l)).toMatchObject({ wasId: 'a', nowId: 'b' });
  });

  it('a log without a gym can get one; the fingerprint is then "afwezig"', () => {
    const l = correctGym(log(), 'b', AT)!;
    expect(l.gymCorrection).toEqual({ nowGymProfileId: 'b', at: AT });
    expect(effectiveGymProfileId(l)).toBe('b');
    expect(shownGymCorrection(l)?.wasId).toBeUndefined();
  });

  it('a correction that no longer fits the log is ignored and can still be reverted', () => {
    const l = { ...correctGym(log({ gymProfileId: 'a' }), 'b', AT)!, gymProfileId: 'c' };
    expect(effectiveGymProfileId(l)).toBe('c');
    expect(shownGymCorrection(l)).toBeUndefined();
    expect(staleGymCorrection(l)).toEqual(l.gymCorrection);
    expect(undoGymCorrection(l, AT)).toEqual(log({ gymProfileId: 'c' }));
  });
});

describe('correctGym and undoGymCorrection', () => {
  it('back to what the log itself says is no correction; no strength log or empty name is not possible', () => {
    expect(correctGym(log({ gymProfileId: 'a' }), 'a', AT)).toBeUndefined();
    expect(correctGym(log({ gymProfileId: 'a', strengthData: undefined }), 'b', AT)).toBeUndefined();
    expect(correctGym(log({ gymProfileId: 'a' }), '  ', AT)).toBeUndefined();
    expect(canHaveGym(log({ strengthData: [] }))).toBe(false);
  });

  it('changing again replaces the previous one and keeps the original as fingerprint', () => {
    const one = correctGym(log({ gymProfileId: 'a' }), 'b', AT)!;
    const two = correctGym(one, 'c', '2026-12-13T19:05:00.000Z')!;
    expect(two.gymCorrection).toEqual({ wasGymProfileId: 'a', nowGymProfileId: 'c', at: '2026-12-13T19:05:00.000Z' });
    expect(correctGym(one, 'a', AT)).toBeUndefined();
  });

  it('Zet terug restores the original exactly, without an empty field', () => {
    const original = log({ gymProfileId: 'a' });
    const back = undoGymCorrection(correctGym(original, 'b', AT)!, AT)!;
    expect(back).toEqual(original);
    expect('gymCorrection' in back).toBe(false);
    expect(undoGymCorrection(original, AT)).toBeUndefined();
    expect(undoGymCorrection(correctGym(original, 'b', AT)!, 'ander moment')).toBeUndefined();
  });

  it('withoutGymCorrection gives a log without the field, and the same object when there is none', () => {
    const plain = log();
    expect(withoutGymCorrection(plain)).toBe(plain);
    expect('gymCorrection' in withoutGymCorrection(correctGym(plain, 'b', AT)!)).toBe(false);
  });
});

describe('migrateLogGymCorrection', () => {
  const good = { nowGymProfileId: 'b', at: AT };
  it('a whole correction and a log without one stay the same object', () => {
    const plain = log();
    expect(migrateLogGymCorrection(plain)).toBe(plain);
    const fine = log({ gymProfileId: 'a', gymCorrection: { ...good, wasGymProfileId: 'a' } });
    expect(migrateLogGymCorrection(fine)).toBe(fine);
    const noWas = log({ gymCorrection: good });
    expect(migrateLogGymCorrection(noWas)).toBe(noWas);
  });

  it('junk loses only the field, the log stays', () => {
    for (const bad of ['kapot', 7, null, { nowGymProfileId: '', at: AT }, { nowGymProfileId: 'b', at: 'gisteren' }, { nowGymProfileId: 'b', wasGymProfileId: 'b', at: AT }, { nowGymProfileId: 'x'.repeat(61), at: AT }, { wasGymProfileId: 5, nowGymProfileId: 'b', at: AT }]) {
      const out = migrateLogGymCorrection(log({ gymCorrection: bad as never }));
      expect(out).toEqual(log());
      expect('gymCorrection' in out).toBe(false);
    }
  });

  it('an extra field in an edited back-up drops out', () => {
    const out = migrateLogGymCorrection(log({ gymCorrection: { ...good, extra: 1 } as never }));
    expect(out.gymCorrection).toEqual(good);
  });
});

describe('what the layer changes in what Forge reads', () => {
  const { templates, program } = buildDefaultProgramData();
  const A = { ...DEFAULT_PROFILE, id: 'a', name: 'Sportschool A' };
  const B = { ...DEFAULT_PROFILE, id: 'b', name: 'Sportschool B' };
  const inA = demoStrengthLogs().map((l) => (l.strengthData ? { ...l, gymProfileId: 'a' } : l));
  // Trained in B while Forge showed A: all strength logs carry A and are moved to B.
  const toB = inA.map((l) => (l.strengthData ? correctGym(l, 'b', AT)! : l));
  const ctx = (logs: SessionLog[], active: string): PlanContext => ({
    logs, templates, program, bodyKg: demoWeights[0].kg,
    settings: resolveStrengthSettings({ profiles: [A, B], activeProfileId: active }), date: '2026-10-22', modelOn: true,
  });
  const rowSlot: ExercisePrescription = { id: 'ex9', exerciseName: 'Seated Cable Row', sets: 3, reps: '8-12', priority: 'core' };
  const firstWork = (ex: ReturnType<typeof planWorkout>[number]) => ex.rows.find((r) => r.kind === 'work')!;

  it('without the layer B is new (start estimate and measuring set); with the layer those trainings are B\'s', () => {
    const [before] = planWorkout([rowSlot], ctx(inA, 'b'));
    expect(before.gymLine).toMatch(/^Schatting uit Sportschool A/);
    expect(firstWork(before).measure).toBe(true);
    const [after] = planWorkout([rowSlot], ctx(toB, 'b'));
    expect(after.gymLine).toBeUndefined();
    expect(firstWork(after).measure).toBeUndefined();
    expect(after.trainings).toBeGreaterThan(0);
    // A has none left, so for this machine it is now the gym without trainings.
    const [inAnow] = planWorkout([rowSlot], ctx(toB, 'a'));
    expect(inAnow.gymLine).toMatch(/^Schatting uit Sportschool B/);
  });

  it('reverting gives exactly the plan of before', () => {
    const undone = toB.map((l) => (l.gymCorrection ? undoGymCorrection(l, AT)! : l));
    expect(undone).toEqual(inA);
    const [a] = planWorkout([rowSlot], ctx(inA, 'b'));
    const [b] = planWorkout([rowSlot], ctx(undone, 'b'));
    expect(b.rows.map((r) => r.weightKg)).toEqual(a.rows.map((r) => r.weightKg));
  });

  it('the history of an exercise carries the gym as it applies', () => {
    const h = exerciseHistories(toB, templates, { logs: toB, templates, program });
    const gyms = new Set(h.flatMap((x) => x.sessions.map((s) => s.gymProfileId)));
    expect(gyms).toEqual(new Set(['b']));
    const raw = exerciseHistories(inA, templates, { logs: inA, templates, program });
    expect(new Set(raw.flatMap((x) => x.sessions.map((s) => s.gymProfileId)))).toEqual(new Set(['a']));
  });

  it('the weights of a machine count in the gym where you really were', () => {
    const machine = exerciseById('leg-extension')!;
    const mk = (g?: string): SessionLog => ({ ...log({ strengthData: [{ exerciseId: machine.id, exerciseName: 'Leg Extension', sets: [{ reps: 10, weightKg: 32 }] }] }), ...(g ? { gymProfileId: g } : {}) });
    const fixed = correctGym(mk('a'), 'b', AT)!;
    expect(usedKgFromLogs([fixed], machine, 'a')).toEqual([]);
    expect(usedKgFromLogs([fixed], machine, 'b')).toEqual([32]);
    expect(usedKgFromLogs([mk('a')], machine, 'a')).toEqual([32]);
  });
});
