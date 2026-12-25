import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { exerciseById } from '../../../data/exercises';
import type { ExercisePrescription, SessionLog } from '../../../models/training';
import { planWorkout } from './forgeWorkout/planExercise';
import { progress, type WorkoutExercise } from './forgeWorkout/workoutRow';
import { tickAllRows, tickRow } from './forgeWorkout/tickRow';
import { toStrengthData } from './forgeWorkout/workoutLog';
import type { PlanContext } from './forgeWorkout/planState';
import { activeRow, exerciseComplete } from './forgeInput';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import { strengthModelKey } from '../program/strengthSettings/strengthModelKey';
import { allTicked, mutedWarmup, warmAlreadyAfter, warmAlreadyLine, warmNow, warmSourceNow } from './warmupLater';
import { isWorkSet } from './workSets';
import { demoStrengthLogs } from '../../../test/fixtures/strengthLogs';

const squat = exerciseById('back-squat')!;
const deadlift = exerciseById('deadlift')!;
const legPress = exerciseById('leg-press')!;
const bench = exerciseById('bench-press')!;
const incline = exerciseById('incline-bench-press')!;

describe('warmAlreadyAfter (pure)', () => {
  it('first exercise of the training: normal warm-up set', () => {
    expect(warmAlreadyAfter(squat, [], 'group')).toBeUndefined();
  });
  it('same pattern on warm muscles: already warm, with the exercise before', () => {
    expect(warmAlreadyAfter(legPress, [{ exercise: squat, name: 'Back Squat' }, { exercise: deadlift }], 'group')).toBe('Back Squat');
  });
  it('other pattern (deadlift after squat): normal', () => {
    expect(warmAlreadyAfter(deadlift, [{ exercise: squat }], 'group')).toBeUndefined();
  });
  it('new muscle group (bench press after legs): normal', () => {
    expect(warmAlreadyAfter(bench, [{ exercise: squat }, { exercise: legPress }], 'group')).toBeUndefined();
  });
  it('an exercise before without warm-up sets makes nothing warm', () => {
    expect(warmAlreadyAfter(legPress, [{ exercise: squat, warmed: false }], 'group')).toBeUndefined();
  });
  it('Per oefening: every compound exercise the full build-up, nothing muted', () => {
    expect(warmAlreadyAfter(legPress, [{ exercise: squat }], 'exercise')).toBeUndefined();
    expect(warmAlreadyAfter(incline, [{ exercise: bench }], 'exercise')).toBeUndefined();
    expect(warmAlreadyAfter(incline, [{ exercise: bench }], 'group')).toBe(bench.name);
  });
  it('the sentence: the fact first, the seat only with a machine', () => {
    expect(warmAlreadyLine(legPress, 'Back Squat')).toBe('Je benen zijn warm van de Back Squat. Twijfel je over de stoel of het gewicht, doe hem dan.');
    expect(warmAlreadyLine(incline, 'Bench Press')).toBe('Je bovenlichaam is warm van de Bench Press. Twijfel je over het gewicht, doe hem dan.');
    expect(warmAlreadyLine(legPress, 'x')).not.toMatch(/[–—]/);
  });
});

const { templates, program } = buildDefaultProgramData();
const settings = resolveStrengthSettings(undefined);
const ctx = (over: Partial<PlanContext> = {}): PlanContext => ({ logs: [], templates, program, bodyKg: 80, settings, date: '2026-11-14', modelOn: true, ...over });
const slot = (id: string, exerciseName: string, kg: number, extra: Partial<ExercisePrescription> = {}): ExercisePrescription => ({ id, exerciseName, sets: 3, reps: '6-8', priority: 'core', targetWeightKg: kg, ...extra });
const legDay = [slot('a', 'Back Squat', 100), slot('b', 'Deadlift', 120), slot('c', 'Leg Press', 140)];
const work = (ex: WorkoutExercise) => ex.rows.filter((r) => r.kind === 'work');
// Squat and deadlift fully ticked, in the order of the training.
function afterSquatAndDeadlift(): WorkoutExercise[] {
  let w = planWorkout(legDay, ctx());
  w = tickAllRows(w, 'a').workout;
  return tickAllRows(w, 'b').workout;
}
const muted = (w: WorkoutExercise[], i: number) => w[i].rows.filter((r) => mutedWarmup(r, warmNow(w, w[i])));

describe('Forge: warm-up set later in the training', () => {
  it('planned: squat and deadlift normal; the leg press gets the source with name and place', () => {
    const [sq, dl, lp] = planWorkout(legDay, ctx());
    expect(sq.rows.some((r) => r.kind === 'warmup')).toBe(true);
    expect(sq.warmFrom).toBeUndefined();
    expect(dl.rows.some((r) => r.kind === 'warmup')).toBe(true);
    expect(dl.warmFrom).toBeUndefined();
    expect(lp.rows.filter((r) => r.kind === 'warmup')).toHaveLength(1);
    // The name as on the screen (`WorkoutExercise.name`), not the alias from the template.
    expect(lp.warmFrom).toBe(sq.name);
    expect(lp.warmFromSlot).toBe('a');
    expect(work(lp).some((r) => r.warmAlready)).toBe(false);
  });

  it('squat ticked: the leg press muted, with the sentence', () => {
    const w = afterSquatAndDeadlift();
    expect(warmNow(w, w[2])).toBe(true);
    expect(muted(w, 2)).toHaveLength(1);
    expect(warmAlreadyLine(legPress, w[2].warmFrom!)).toBe(`Je benen zijn warm van de ${w[0].name}. Twijfel je over de stoel of het gewicht, doe hem dan.`);
  });

  it('leg press first (squat not ticked yet): normal warm-up set, no sentence, and the cursor just goes there', () => {
    const w = planWorkout(legDay, ctx());
    expect(warmNow(w, w[2])).toBe(false);
    expect(muted(w, 2)).toHaveLength(0);
    // Ticking all sets of the leg press ticks the warm-up set too: it is an ordinary one.
    const lp = tickAllRows(w, 'c').workout[2];
    expect(lp.rows.every((r) => r.done)).toBe(true);
  });

  it('one ticked set of the source is enough', () => {
    let w = planWorkout(legDay, ctx());
    w = tickRow(w, 'a', work(w[0])[0].id).workout;
    expect(warmNow(w, w[2])).toBe(true);
  });

  it('source swapped (squat for Walking Lunge): normal, also with ticked sets', () => {
    const w = afterSquatAndDeadlift();
    const swapped = w.map((e, i) => (i === 0 ? { ...e, exerciseId: 'walking-lunge', name: 'Walking Lunge', swappedFrom: e.name } : e));
    expect(warmNow(swapped, swapped[2])).toBe(false);
    expect(muted(swapped, 2)).toHaveLength(0);
    // So is a source that is no longer there.
    expect(warmNow(w.slice(1), w[2])).toBe(false);
  });

  it('source swapped for an exercise on the same pattern (squat for Hack Squat): muted, the sentence names the new one', () => {
    // The pattern is warm, whichever exercise did it.
    const w = afterSquatAndDeadlift();
    const swapped = w.map((e, i) => (i === 0 ? { ...e, exerciseId: 'hack-squat', name: 'Hack Squat', swappedFrom: e.name } : e));
    expect(warmNow(swapped, swapped[2])).toBe(true);
    expect(warmSourceNow(swapped, swapped[2])).toBe('Hack Squat');
    expect(muted(swapped, 2)).toHaveLength(1);
    expect(allTicked(swapped, { ...swapped[2], rows: swapped[2].rows.map((r) => (r.kind === 'warmup' ? r : { ...r, done: true })) })).toBe(true);
    // Without a ticked set of the swapped source: an ordinary one.
    const fresh = planWorkout(legDay, ctx()).map((e, i) => (i === 0 ? { ...e, exerciseId: 'hack-squat', name: 'Hack Squat', swappedFrom: e.name } : e));
    expect(warmSourceNow(fresh, fresh[2])).toBeUndefined();
    // Not swapped: the name of the plan.
    expect(warmSourceNow(w, w[2])).toBe(w[0].name);
  });

  it('an unknown exercise has no pattern: normal after a swap', () => {
    const w = afterSquatAndDeadlift();
    const swapped = w.map((e, i) => (i === 0 ? { ...e, exerciseId: 'eigen-squat', name: 'Eigen squat', known: false, swappedFrom: e.name } : e));
    expect(warmSourceNow(swapped, swapped[2])).toBeUndefined();
  });

  it('a draft from before warmFromSlot is normal', () => {
    const w = afterSquatAndDeadlift();
    const { warmFromSlot: _s, ...old } = w[2];
    void _s;
    expect(warmNow(w, old)).toBe(false);
  });

  it('a new muscle group: normal warm-up set without sentence', () => {
    const w = planWorkout([slot('a', 'Back Squat', 100), slot('b', 'Bench Press', 80)], ctx());
    expect(w[1].rows.some((r) => r.kind === 'warmup')).toBe(true);
    expect(w[1].warmFrom).toBeUndefined();
  });

  it('a heavy top set (1 in reserve or less) gets its steps, never muted', () => {
    const w = planWorkout([slot('a', 'Back Squat', 100), slot('c', 'Leg Press', 140, { rpe: 9 })], ctx());
    expect(w[1].rows.some((r) => r.kind === 'warmup')).toBe(true);
    expect(w[1].warmFrom).toBeUndefined();
    expect(w[1].rows.some((r) => r.warmAlready)).toBe(false);
  });

  it('setting off: everything as always, with the same rows and weights', () => {
    const off = planWorkout(legDay, ctx({ settings: { ...settings, warmupMuted: false } }));
    expect(off[2].warmFrom).toBeUndefined();
    expect(off[2].rows.some((r) => r.warmAlready)).toBe(false);
    const on = planWorkout(legDay, ctx());
    expect(off.map((e) => e.rows.map((r) => [r.kind, r.weightKg, r.reps]))).toEqual(on.map((e) => e.rows.map((r) => [r.kind, r.weightKg, r.reps])));
  });

  it('Per oefening: full build-up, not muted', () => {
    const per = { ...settings, warmupScope: 'exercise' as const };
    const w = planWorkout(legDay, ctx({ settings: per }));
    expect(w[2].rows.filter((r) => r.kind === 'warmup').length).toBeGreaterThan(1);
    expect(w[2].warmFrom).toBeUndefined();
  });

  it('leaving it does not count as missed and not in the count', () => {
    let w = afterSquatAndDeadlift();
    const total = progress(w).total;
    expect(total).toBe(9);
    const res = tickAllRows(w, 'c');
    w = res.workout;
    const lp = w[2];
    expect(lp.rows.find((r) => r.kind === 'warmup')!.done).toBe(false);
    expect(exerciseComplete(lp)).toBe(true);
    expect(allTicked(w, lp)).toBe(true);
    expect(res.restSec).toBeUndefined();
    expect(progress(w)).toEqual({ done: total, total });
    expect(activeRow(w)).toBeUndefined();
    const lpLog = toStrengthData(w)!.find((d) => d.exerciseName === lp.name)!;
    expect(lpLog.sets.every(isWorkSet)).toBe(true);
    expect(lpLog.sets).toHaveLength(3);
    // Ticking all sets once more takes the ticks away; the warm-up set stays as it was.
    expect(tickAllRows(w, 'c').workout[2].rows.every((r) => !r.done)).toBe(true);
  });

  it('allTicked: something ticked and everything done, a muted warm-up set may be left', () => {
    const w = afterSquatAndDeadlift();
    expect(allTicked(w, w[2])).toBe(false);
    expect(allTicked(w, w[0])).toBe(true);
    // Without a source that is done the warm-up set counts as always.
    const fresh = planWorkout(legDay, ctx());
    let w2 = tickAllRows(fresh, 'c').workout;
    w2 = tickRow(w2, 'c', w2[2].rows.find((r) => r.kind === 'warmup')!.id).workout;
    expect(allTicked(w2, w2[2])).toBe(false);
  });

  it('rest: after the last working set of the training no rest because of a muted warm-up set still open', () => {
    let w = afterSquatAndDeadlift();
    const sets = work(w[2]);
    for (const r of sets.slice(0, -1)) w = tickRow(w, 'c', r.id).workout;
    const last = tickRow(w, 'c', sets.at(-1)!.id);
    expect(last.restSec).toBeUndefined();
    // An earlier work set gets its rest as always.
    const early = tickRow(afterSquatAndDeadlift(), 'c', sets[0].id);
    expect(early.restSec).toBeGreaterThan(0);
  });

  it('after a done set the active row does not jump to a muted warm-up set; resuming does the same', () => {
    const w = afterSquatAndDeadlift();
    const lastDl = work(w[1]).at(-1)!;
    expect(activeRow(w, { slot: 'b', rowId: lastDl.id })).toEqual({ slot: 'c', rowId: work(w[2])[0].id });
    expect(activeRow(w)).toEqual({ slot: 'c', rowId: work(w[2])[0].id });
    // Not muted (source not done): the warm-up set is simply the next one.
    const fresh = planWorkout(legDay, ctx());
    expect(activeRow(fresh, { slot: 'b', rowId: work(fresh[1]).at(-1)!.id })).toEqual({ slot: 'c', rowId: fresh[2].rows[0].id });
  });

  it('a muted warm-up set you tick anyway counts as done, not as working set', () => {
    let w = afterSquatAndDeadlift();
    const warm = w[2].rows.find((r) => r.kind === 'warmup')!;
    const before = progress(w).done;
    w = tickRow(w, 'c', warm.id).workout;
    const row = w[2].rows.find((r) => r.id === warm.id)!;
    expect(row.done).toBe(true);
    expect(mutedWarmup(row, warmNow(w, w[2]))).toBe(false);
    expect(progress(w).done).toBe(before);
    const lpLog = toStrengthData(w)!.find((d) => d.exerciseName === w[2].name)!;
    expect(lpLog.sets).toHaveLength(1);
    expect(lpLog.sets[0].kind).toBe('warmup');
    expect(isWorkSet(lpLog.sets[0])).toBe(false);
    expect(Object.keys(lpLog.sets[0])).not.toContain('warmAlready');
  });

  it('old logs: nothing rewritten, and the setting does not count the history again', () => {
    const old: SessionLog[] = demoStrengthLogs();
    const frozen = JSON.stringify(old);
    const w = planWorkout(legDay, ctx({ logs: old }));
    expect(w[2].warmFrom).toBeDefined();
    expect(JSON.stringify(old)).toBe(frozen);
    expect(strengthModelKey({ warmupMuted: false })).toBe(strengthModelKey({}));
  });
});
