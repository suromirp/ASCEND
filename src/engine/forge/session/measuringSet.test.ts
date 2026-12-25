import { beforeEach, describe, expect, it } from 'vitest';
import type { SessionLog } from '../../../models/training';
import type { SetLog } from '../../../models/sessionMeasures';
import { SessionLogsRepo, wipeAllData } from '../../../storage/core/database';
import { migrateLogSetAsked } from '../../../storage/core/migrations';
import { applyImportPlan, createImportPlan, createPreImportSnapshot } from '../../../storage/integrations/backupApply';
import { buildBackupEnvelope } from '../../../storage/integrations/backupExport';
import { defaultActionsForMode, defaultPlanPolicyForMode } from '../../../storage/integrations/backupMerge';
import { normalizeBackupToCurrentModel } from '../../../storage/integrations/backupNormalize';
import { buildImportPreview } from '../../../storage/integrations/backupPreview';
import { correctExercise, effectiveStrengthData, undoExerciseCorrection } from '../exercises/exerciseCorrection';
import { correctGym, undoGymCorrection } from '../exercises/gymCorrection';
import { withAutoCalibration } from './calibration';
import { calibrate } from './forgeCalibration';
import { resumeDraft } from './forgeInput';
import { toStrengthData } from './forgeWorkout/workoutLog';
import type { WorkoutExercise, WorkoutRow } from './forgeWorkout/workoutRow';

// Made-up trainings. Forge asks 10 reps at 60 kg with 2 left.
const TODAY = '2026-11-09';
const row = (n: number, over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id: `s:s${n}`, kind: 'work', target: { weightKg: 60, repsLow: 8, repsHigh: 10, rir: 2 }, weightKg: 60, reps: 10, forgeReps: 10, rir: 2, done: true, ...over });
const ex = (rows: WorkoutRow[]): WorkoutExercise => ({ slot: 's', exerciseId: 'leg-press', name: 'Leg press', known: true, timed: false, trainings: 5, rows, restSec: 120 });
const log = (sets: unknown[], over: Partial<SessionLog> = {}): SessionLog => ({ id: 'l', templateId: 't', type: 'strength', completedDate: '2026-11-06', completedAt: '2026-11-06T18:00:00.000Z', variant: 'custom', durationMinutes: 50, source: 'manual', gymProfileId: 'a', strengthData: [{ exerciseId: 'leg-press', exerciseName: 'Leg press', sets: sets as SetLog[] }], ...over });
const setsOf = (l: SessionLog) => l.strengthData![0].sets;
const accuracy = (sets: unknown[]) => calibrate({ logs: [log(sets)], today: TODAY, minSets: 1 });

// The measuring set lands 5 reps off, the others are exact.
const measured = () => toStrengthData([ex([row(0, { measure: true, reps: 15 }), row(1), row(2)])])![0].sets;

describe('a measuring set stays out of the hit rate', () => {
  it('Afronden writes the mark on that set only, and only while it is a work set', () => {
    expect(measured().map((s) => s.measure)).toEqual([true, undefined, undefined]);
    expect('measure' in measured()[1]).toBe(false);
  });

  it('it does not count as a prediction, the other sets do', () => {
    expect(accuracy(measured()).prediction).toMatchObject({ sets: 2, hit: 2 });
    expect(calibrate({ logs: [log(measured())], today: TODAY, minSets: 1, leftCounts: true }).prediction).toMatchObject({ sets: 2, hit: 2 });
  });

  it('an old log without the mark reads as before and is never guessed', () => {
    const old = measured().map(({ measure: _m, ...s }) => {
      void _m;
      return s;
    });
    expect(accuracy(old).prediction).toMatchObject({ sets: 3, hit: 2 });
    const l = log(old);
    expect(migrateLogSetAsked(l)).toBe(l);
  });

  it('the calibration set of once in four weeks stays out too: Forge predicts no reps there', () => {
    const open = ex([row(0, { done: false }), row(1, { done: false })]);
    const added = withAutoCalibration([open])!;
    const done = added.workout.map((e) => ({ ...e, rows: e.rows.map((r) => ({ ...r, done: true, rir: 1, rirAssumed: false, ...(r.id === added.rowId ? { reps: 16 } : { rir: 2 }) })) }));
    const sets = toStrengthData(done)![0].sets;
    expect(sets).toHaveLength(3);
    expect(accuracy(sets).prediction).toMatchObject({ sets: 2, hit: 2 });
  });
});

describe('the mark in storage', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('only true stays; a damaged value is dropped and the rest of the set stays', () => {
    const good = log(measured());
    expect(migrateLogSetAsked(good)).toBe(good);
    for (const bad of [false, 'ja', 1, null]) {
      expect(setsOf(migrateLogSetAsked(log([{ reps: 10, weightKg: 60, repsAsked: 10, measure: bad }])))[0]).toEqual({ reps: 10, weightKg: 60, repsAsked: 10 });
      expect(setsOf(migrateLogSetAsked(log([{ reps: 10, weightKg: 60, measure: bad }])))[0]).toEqual({ reps: 10, weightKg: 60 });
    }
    // Another damaged field does not take the mark along.
    expect(setsOf(migrateLogSetAsked(log([{ reps: 10, repsAsked: 'tien', measure: true }])))[0]).toEqual({ reps: 10, measure: true });
  });

  it('survives export and import, and a damaged value does not', async () => {
    const [first, ...rest] = measured();
    await SessionLogsRepo.put(log([first, { ...rest[0], measure: 'ja' }, rest[1]]));
    const file = JSON.parse(JSON.stringify(await buildBackupEnvelope())) as unknown;
    await wipeAllData();
    const mode = 'full_restore' as const;
    const backup = normalizeBackupToCurrentModel(file);
    const preview = await buildImportPreview(backup, defaultActionsForMode(mode), defaultPlanPolicyForMode(mode));
    const snapshot = await createPreImportSnapshot();
    await applyImportPlan(backup, createImportPlan(backup, mode, defaultActionsForMode(mode), defaultPlanPolicyForMode(mode), preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id));
    const [back] = await SessionLogsRepo.getAll();
    expect(setsOf(back)).toEqual([first, rest[0], rest[1]]);
  });

  it('the layers for exercise and gym keep it, and so does taking them back', () => {
    const base = log(measured());
    const other = correctExercise(base, 0, 'hack-squat', '2026-11-07T10:00:00.000Z')!;
    expect(effectiveStrengthData(other)![0]).toMatchObject({ exerciseId: 'hack-squat', sets: measured() });
    expect(setsOf(undoExerciseCorrection(other, 0, '2026-11-07T10:00:00.000Z')!)).toEqual(measured());
    const gym = correctGym(base, 'b', '2026-11-07T10:00:00.000Z')!;
    expect(setsOf(gym)).toEqual(measured());
    expect(calibrate({ logs: [gym], today: TODAY, minSets: 1 }).prediction.sets).toBe(2);
    expect(setsOf(undoGymCorrection(gym, '2026-11-07T10:00:00.000Z')!)).toEqual(measured());
  });

  it('a training that is resumed halfway still writes it', () => {
    const draft = [ex([row(0, { measure: true, reps: 15 }), row(1, { done: false })])];
    const stored = JSON.parse(JSON.stringify(draft)) as WorkoutExercise[];
    // Planned again the machine may already be known, so the fresh plan has no mark; the ticked draft leads.
    const resumed = resumeDraft(stored, false, false, [ex([row(0, { done: false }), row(1, { done: false })])]);
    const finished = resumed.map((e) => ({ ...e, rows: e.rows.map((r) => ({ ...r, done: true })) }));
    expect(toStrengthData(finished)![0].sets.map((s) => s.measure)).toEqual([true, undefined]);
  });
});
