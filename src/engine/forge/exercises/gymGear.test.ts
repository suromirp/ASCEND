import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { SessionLog } from '../../../models/training';
import { DEFAULT_PROFILE, type GymProfile } from '../program/strengthSettings/gymProfile';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import { planWorkout } from '../session/forgeWorkout/planExercise';
import { tickRow } from '../session/forgeWorkout/tickRow';
import { applyWeight } from '../session/forgeInput';
import { plateSteps } from '../session/forgeWorkout/plateLoad';
import type { WorkoutExercise } from '../session/forgeWorkout/workoutRow';
import { dumbbellWeights, toggleDumbbell } from './gymProfileEdit';
import { gearChanges, regearWorkout } from './gymGear';

// Made-up gyms and trainings.
const { templates, program } = buildDefaultProgramData();
const slots = [
  { id: 'db', exerciseName: 'Dumbbell Bench Press', sets: 3, reps: '8-10', priority: 'core' as const },
  { id: 'bar', exerciseName: 'Barbell Bench Press', sets: 3, reps: '8-10', priority: 'core' as const },
];
const log = (id: string, date: string): SessionLog => ({
  id, templateId: 'x', type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 50, source: 'manual',
  strengthData: [
    { exerciseId: 'dumbbell-bench-press', exerciseName: 'Dumbbell Bench Press', sets: [1, 2, 3].map(() => ({ reps: 9, weightKg: 22.5, rir: 2, kind: 'work' as const })) },
    { exerciseId: 'barbell-bench-press', exerciseName: 'Barbell Bench Press', sets: [1, 2, 3].map(() => ({ reps: 9, weightKg: 60, rir: 2, kind: 'work' as const })) },
  ],
});
const logs = [log('a', '2026-10-01'), log('b', '2026-10-06')];
const plan = (profile: GymProfile) => planWorkout(slots, { logs, templates, program, bodyKg: 80, settings: resolveStrengthSettings({ profiles: [profile], activeProfileId: profile.id }), date: '2026-10-13', modelOn: true } as Parameters<typeof planWorkout>[1]);
const from = DEFAULT_PROFILE;
const without = (...kgs: number[]): GymProfile => ({ ...from, dumbbells: kgs.reduce((d, n) => toggleDumbbell(d, n).rack, from.dumbbells) });
const ctx = (profile: GymProfile) => ({ bodyKg: 80, profile, workSets: resolveStrengthSettings({}).workSets, maxToFailure: resolveStrengthSettings({}).estimateUpTo, stackWeights: resolveStrengthSettings({}).stackWeights, on: true });
const work = (w: readonly WorkoutExercise[], slot: string) => w.find((e) => e.slot === slot)!.rows.filter((r) => r.kind === 'work');
const kgs = (w: readonly WorkoutExercise[], slot: string) => work(w, slot).map((r) => r.weightKg);

describe('regearWorkout', () => {
  const before = plan(from);
  const planned = work(before, 'db')[0].weightKg!;
  const to = without(planned);
  const regear = (w: WorkoutExercise[], next = to) => regearWorkout(w, plan(next), [], from, ctx(next));

  it('gives an exercise you did not start the plan of now, and leaves the others alone', () => {
    const after = regear(before);
    expect(kgs(after, 'db')).not.toContain(planned);
    expect(kgs(after, 'db').every((kg) => dumbbellWeights(to.dumbbells).includes(kg!))).toBe(true);
    expect(after.find((e) => e.slot === 'bar')).toBe(before.find((e) => e.slot === 'bar'));
  });

  it('keeps a done set and moves the open ones down to a dumbbell there is, with reps inside the range', () => {
    const first = work(before, 'db')[0];
    const ticked = tickRow(before, 'db', first.id, Date.parse('2026-10-13T18:00:00Z')).workout;
    const done = work(ticked, 'db')[0];
    const after = regear(ticked);
    expect(work(after, 'db')[0]).toBe(done);
    for (const r of work(after, 'db').slice(1)) {
      expect(r.weightKg).toBeLessThan(planned);
      expect(r.target.weightKg).toBe(r.weightKg);
      expect(dumbbellWeights(to.dumbbells)).toContain(r.weightKg);
      expect(r.reps).toBeGreaterThanOrEqual(r.target.repsLow);
      expect(r.reps).toBeLessThanOrEqual(r.target.repsHigh);
    }
    expect(gearChanges(ticked, after)).toEqual([{ slot: 'db', name: 'Dumbbell Bench Press', fromKg: planned, toKg: work(after, 'db')[1].weightKg }]);
  });

  it('keeps a weight you typed, also one that is not on the rack', () => {
    const [, second] = work(before, 'db');
    const typed = before.map((e) => (e.slot === 'db' ? applyWeight(e, second.id, planned + 0.7, false, (n) => n, 0, () => false) : e));
    expect(work(regear(typed), 'db')[1].weightKg).toBe(planned + 0.7);
  });

  it('changes nothing in an exercise under way whose weight is still there', () => {
    const ticked = tickRow(before, 'db', work(before, 'db')[0].id, Date.parse('2026-10-13T18:00:00Z')).workout;
    const other = without(50);
    expect(regear(ticked, other)).toEqual(ticked);
    expect(gearChanges(ticked, regear(ticked, other))).toEqual([]);
  });

  it('keeps your typed weight through a second correction, also when the plan would land on it', () => {
    const [, second] = work(before, 'db');
    const below = dumbbellWeights(from.dumbbells).filter((n) => n < planned).at(-1)!;
    const typed = before.map((e) => (e.slot === 'db' ? applyWeight(e, second.id, below, false, (n) => n, 0, () => false) : e));
    const once = regear(typed);
    const next = without(planned, below);
    const twice = regearWorkout(once, plan(next), [], to, ctx(next));
    expect(work(once, 'db')[1].weightKg).toBe(below);
    expect(work(twice, 'db')[1].weightKg).toBe(below);
  });

  it('keeps a bar weight that a bar 5 kg lighter still makes', () => {
    const start = { ...from, barsKg: [20], platesKg: [5, 10, 20] };
    const planned20 = plan(start);
    const ticked = tickRow(planned20, 'bar', work(planned20, 'bar')[0].id, Date.parse('2026-10-13T18:00:00Z')).workout;
    const extra = { ...start, barsKg: [25, 20] };
    const open = kgs(ticked, 'bar').slice(1);
    expect(open.every((kg) => (kg! - 20) % 10 === 0)).toBe(true);
    expect(kgs(regearWorkout(ticked, plan(extra), [], start, ctx(extra)), 'bar').slice(1)).toEqual(open);
    const steps = plateSteps(ticked.find((e) => e.slot === 'bar')!, extra);
    expect(steps.filter(Boolean).every((s) => s!.shortKg === 0)).toBe(true);
  });

  it('keeps every set on the one bar of the plate line, also with uneven sets', () => {
    const bars = [[20, 15], [25, 20, 15], [20, 15, 10, 7.5], [20], [22, 20]];
    const plates = [[5, 10, 20], [2.5, 5, 10, 20], [10, 20], [1.25, 5, 10, 20], [10]];
    const sets = [[60, 60, 55], [57.5, 57.5, 55], [60, 60, 57.5], [45, 42.5, 40], [35, 35, 30]];
    for (const kg of sets) {
      const uneven = before.map((e) => {
        let at = 0;
        const rows = e.rows.map((r) => (r.kind === 'work' ? { ...r, weightKg: kg[at], target: { ...r.target, weightKg: kg[at] }, done: at++ === 0 } : r));
        return e.slot === 'bar' ? { ...e, rows } : e;
      });
      for (const barsKg of bars) for (const platesKg of plates) {
        const next = { ...from, barsKg, platesKg };
        const bar = regearWorkout(uneven, plan(next), [], from, ctx(next)).find((e) => e.slot === 'bar')!;
        const open = bar.rows.map((r, i) => ({ r, step: plateSteps(bar, next)[i] })).filter(({ r }) => r.kind === 'work' && !r.done);
        expect(open.map(({ step }) => step!.shortKg), JSON.stringify([kg, barsKg, platesKg])).toEqual(open.map(() => 0));
        expect(open.every(({ r }, i) => r.weightKg! <= kg[i + 1] && (i === 0 || r.weightKg! <= open[i - 1].r.weightKg!))).toBe(true);
      }
    }
  });

  it('leaves no warm-up set on or just under the first work set', () => {
    const light = { ...from, barsKg: [20], platesKg: [20] };
    const begun = before.map((e) => (e.slot === 'bar' ? { ...e, dropped: [{ row: { ...e.rows[0], id: 'weg' }, index: 0 }] } : e));
    const bar = regearWorkout(begun, plan(light), [], from, ctx(light)).find((e) => e.slot === 'bar')!;
    const first = bar.rows.find((r) => r.kind === 'work')!.weightKg!;
    const warm = bar.rows.filter((r) => r.kind === 'warmup').map((r) => r.weightKg!);
    expect(warm.every((kg) => kg < first)).toBe(true);
    expect(new Set(warm).size).toBe(warm.length);
  });

  it('does the same for plates on the bar', () => {
    const noSmall = { ...from, platesKg: [10, 20], barsKg: [20] };
    const ticked = tickRow(before, 'bar', work(before, 'bar')[0].id, Date.parse('2026-10-13T18:00:00Z')).workout;
    const after = regear(ticked, noSmall);
    expect(work(after, 'bar')[0].done).toBe(true);
    expect(kgs(after, 'bar').slice(1).every((kg) => (kg! - 20) % 20 === 0)).toBe(true);
    expect(after.find((e) => e.slot === 'db')).toBe(ticked.find((e) => e.slot === 'db'));
  });
});
