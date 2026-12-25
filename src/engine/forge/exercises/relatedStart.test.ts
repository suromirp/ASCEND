import { describe, expect, it } from 'vitest';
import { RELATED_LIFTS } from '../../../data/relatedLifts';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { exerciseById } from '../../../data/exercises';
import type { ExercisePrescription, SessionLog } from '../../../models/training';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import { planWorkout } from '../session/forgeWorkout/planExercise';

// Made-up lifters.
const { templates, program } = buildDefaultProgramData();
const logOf = (exerciseId: string, date: string, weightKg: number): SessionLog => ({
  id: `${exerciseId}-${date}`, templateId: templates[0].id, type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 50, source: 'manual',
  strengthData: [{ exerciseId, exerciseName: exerciseById(exerciseId)!.name, sets: [1, 2, 3].map(() => ({ reps: 8, weightKg, rir: 2, kind: 'work' as const })) }],
});
const weeks = ['2026-10-01', '2026-10-08', '2026-10-15'];
const plan = (id: string, logs: SessionLog[], over: Partial<ExercisePrescription> = {}, date = '2026-10-20', model = {}) =>
  planWorkout([{ id, exerciseName: exerciseById(id)!.name, sets: 3, reps: '6-10', priority: 'core', ...over }], { logs, templates, program, bodyKg: 80, settings: resolveStrengthSettings(model), date, modelOn: true })[0];
const work = (ex: ReturnType<typeof plan>) => ex.rows.filter((r) => r.kind === 'work');
const bench = (kg: number) => weeks.map((d) => logOf('bench-press', d, kg));

describe('the first weight of an exercise you never did', () => {
  it('dumbbells after 80 kg with the bar: per hand, on the light side, with the source and a measuring set', () => {
    const ex = plan('dumbbell-bench-press', bench(80));
    // 80 x 0.83 is 33 per hand; a fifth lighter is 26 to 27.
    expect(work(ex)[0].weightKg).toBeGreaterThanOrEqual(24);
    expect(work(ex)[0].weightKg).toBeLessThanOrEqual(28);
    expect(work(ex)[0].measure).toBe(true);
    expect(ex.gymLine).toContain('Schatting uit Barbell Bench Press, 20 procent lichter.');
    expect(ex.previous).toBeUndefined();
    expect(ex.trainings).toBe(0);
    expect(ex.raise).toBeUndefined();
    expect(ex.usedKg).toBeUndefined();
  });

  it('no sentence about a last time or a weight that does not fit, because there was none', () => {
    for (const kg of [40, 61, 80, 97.5]) {
      for (const [from, to] of [['bench-press', 'dumbbell-bench-press'], ['dumbbell-bench-press', 'bench-press'], ['deadlift', 'romanian-deadlift'], ['back-squat', 'front-squat']]) {
        const ex = plan(to, weeks.map((d) => logOf(from, d, kg)));
        expect(work(ex)[0].weightKg, `${from} ${to} ${kg}`).toBeGreaterThan(0);
        expect(ex.notice, `${from} ${to} ${kg}`).toBeUndefined();
        expect(ex.reason, `${from} ${to} ${kg}`).toBeUndefined();
      }
    }
  });

  it('the bar after dumbbells counts both hands', () => {
    const ex = plan('bench-press', weeks.map((d) => logOf('dumbbell-bench-press', d, 30)));
    // Two times 30 is 60 in all; divided by 0.83 and a fifth lighter is 58.
    expect(work(ex)[0].weightKg).toBeGreaterThanOrEqual(52.5);
    expect(work(ex)[0].weightKg).toBeLessThanOrEqual(60);
  });

  it('with "Totaal van twee" the asked weight is the total too', () => {
    const ex = plan('dumbbell-bench-press', bench(80), {}, '2026-10-20', { dumbbellLog: 'total' });
    expect(work(ex)[0].weightKg).toBeGreaterThanOrEqual(48);
    expect(work(ex)[0].weightKg).toBeLessThanOrEqual(56);
  });

  it('one own training later only that counts', () => {
    const ex = plan('dumbbell-bench-press', [...bench(80), logOf('dumbbell-bench-press', '2026-10-17', 20)]);
    expect(work(ex)[0].weightKg).toBeLessThanOrEqual(22);
    expect(ex.gymLine).toBeUndefined();
  });

  it('nothing from a machine, from another movement, from long ago, or over a weight your program names', () => {
    expect(work(plan('machine-chest-press', bench(80)))[0].weightKg).toBeUndefined();
    expect(work(plan('back-squat', bench(80)))[0].weightKg).toBeUndefined();
    expect(work(plan('dumbbell-bench-press', bench(80), {}, '2027-08-01'))[0].weightKg).toBeUndefined();
    expect(work(plan('dumbbell-bench-press', bench(80), { targetWeightKg: 14 }))[0].weightKg).toBe(14);
  });

  it('the list: known free weights, each in one row, the first of a row at 1', () => {
    const all = RELATED_LIFTS.flat();
    expect(new Set(all.map((l) => l.exerciseId)).size).toBe(all.length);
    for (const row of RELATED_LIFTS) expect(row[0].share).toBe(1);
    for (const l of all) {
      expect(['barbell', 'dumbbell']).toContain(exerciseById(l.exerciseId)?.resistance);
      expect(l.share).toBeGreaterThan(0.5);
      expect(l.share).toBeLessThanOrEqual(1);
    }
  });
});
