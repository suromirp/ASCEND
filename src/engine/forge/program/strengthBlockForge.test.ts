import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { exerciseById } from '../../../data/exercises';
import type { ExercisePrescription } from '../../../models/training';
import type { SetLog } from '../../../models/sessionMeasures';
import { confirmedAssumed } from '../session/assumedSets';
import { demoStrengthLogs, demoWeights } from '../../../test/fixtures/strengthLogs';
import { parseReps } from '../session/forgeWorkout/workoutRow';
import { planExercise, planWorkout } from '../session/forgeWorkout/planExercise';
import { planState, type PlanContext } from '../session/forgeWorkout/planState';
import { draftPreview, draftTemplates } from './strengthBlockDraft';
import { prescribe } from './strengthModel/prescribe';
import type { SessionInput } from './strengthModel/sessionAnalysis';
import { resolveStrengthSettings } from './strengthSettings/strengthSettings';
import { strengthModelKey } from './strengthSettings/strengthModelKey';

// What the reps from your goal do in Forge, without a change in forgeWorkout/ or prescribe.ts.

const { templates, program } = buildDefaultProgramData();
const settings = resolveStrengthSettings(undefined);
const logs = demoStrengthLogs();
const ctx = (over: Partial<PlanContext> = {}): PlanContext => ({ logs, templates, program, bodyKg: demoWeights[0].kg, settings, date: '2026-10-22', modelOn: true, ...over });
const slot = (reps: string, exerciseName = 'Barbell Back Squat'): ExercisePrescription => ({ id: 'kb_test', exerciseName, sets: 3, reps, priority: 'core' });
const firstWork = (reps: string, name?: string) => planWorkout([slot(reps, name)], ctx())[0].rows.find((r) => r.kind === 'work')!;

const bench = exerciseById('bench-press')!;
const work = (reps: number, weightKg: number, rir = 2): SetLog => ({ reps, weightKg, rir });
const plan = (text: string) => {
  const t = parseReps(text)!;
  return { low: t.repsLow, high: t.repsHigh, rir: 2 };
};

describe('"3-6" gives a heavier weight than "8-12" with the same history', () => {
  it('in a training (planWorkout reads the text of the slot)', () => {
    const heavy = firstWork('3-6');
    const light = firstWork('8-12');
    expect(heavy.weightKg!).toBeGreaterThan(light.weightKg!);
    expect(heavy.target.repsLow).toBe(3);
    expect(light.target.repsLow).toBe(8);
  });

  it('via prescribe with the range of the plan', () => {
    const sessions: SessionInput[] = [
      { date: '2026-09-01', sets: [work(8, 60), work(8, 60), work(8, 60)] },
      { date: '2026-09-04', sets: [work(8, 62.5), work(8, 62.5), work(7, 62.5)] },
    ];
    const heavy = prescribe({ exercise: bench, sessions, date: '2026-09-08', settings, plan: plan('3-6') })!;
    const light = prescribe({ exercise: bench, sessions, date: '2026-09-08', settings, plan: plan('8-12') })!;
    expect(heavy.sets[0].weightKg).toBeGreaterThan(light.sets[0].weightKg);
    expect(heavy.range).toMatchObject({ low: 3, high: 6 });
  });

  it('"Afvinken telt als het doel" works with the lower limit 3', () => {
    const ticked = (reps: number): SetLog => ({ reps, weightKg: 80, rir: 2, rirAssumed: true });
    // An old log without the reps that were asked counts from the bottom of the plan: 4 reaches 3, not 8.
    expect(confirmedAssumed(ticked(4), undefined, { rangeLow: plan('3-6').low })).toBe(true);
    expect(confirmedAssumed(ticked(4), undefined, { rangeLow: plan('8-12').low })).toBe(false);
    const sessions: SessionInput[] = [
      { date: '2026-09-01', sets: [ticked(5), ticked(5), ticked(4)] },
      { date: '2026-09-04', sets: [ticked(5), ticked(5), ticked(5)] },
    ];
    const on = resolveStrengthSettings({ assumedCounts: true });
    const rx = prescribe({ exercise: bench, sessions, date: '2026-09-08', settings: on, plan: plan('3-6') })!;
    expect(rx.range).toMatchObject({ low: 3, high: 6 });
    for (const s of rx.sets) expect(s.repsLow).toBeGreaterThanOrEqual(3);
    // With the bottom at 3 the tick counts as confirmed, and the strength reads it differently than with the bottom
    // at 8.
    const eight = prescribe({ exercise: bench, sessions, date: '2026-09-08', settings: on, plan: plan('8-12') })!;
    expect(rx.strengthKg).not.toBeCloseTo(eight.strengthKg, 6);
  });
});

describe('from Hypertrofie to Maximale kracht in the middle of a series', () => {
  const eights: SessionInput[] = [
    { date: '2026-09-01', sets: [work(8, 60), work(8, 60), work(8, 60)] },
    { date: '2026-09-04', sets: [work(8, 60), work(8, 60), work(8, 60)] },
  ];
  const fives: SessionInput[] = [
    { date: '2026-09-01', sets: [work(5, 80), work(5, 80), work(5, 80)] },
    { date: '2026-09-04', sets: [work(5, 80), work(5, 80), work(5, 80)] },
  ];

  it('to 3 to 6: the weight moves up freely with it', () => {
    const rx = prescribe({ exercise: bench, sessions: eights, date: '2026-09-08', settings, plan: plan('3-6') })!;
    expect(rx.sets[0].weightKg).toBeGreaterThan(60);
    expect(rx.reason).not.toContain('onder de');
    expect(rx.reason).not.toContain('kracht is wat lager');
  });

  it('back to 6 to 10: lighter, and the sentence says the goal is different, not that you went backwards', () => {
    const rx = prescribe({ exercise: bench, sessions: fives, date: '2026-09-08', settings, plan: plan('8-12') })!;
    expect(rx.sets[0].weightKg).toBeLessThan(80);
    expect(rx.reason).toBe('Deze keer vraagt het programma 8 tot 12 herhalingen, meer dan vorige keer, dus een lichter gewicht.');
    expect(rx.reason).not.toContain('kracht is');
  });
});

describe('swapping in a training with a range from the goal', () => {
  it('after a swap the range of the model applies, whatever the slot said', () => {
    const swapTo = exerciseById('leg-press')!;
    const a = planExercise(slot('3-6'), ctx(), planState(ctx()), swapTo);
    const b = planExercise(slot('8-12'), ctx(), planState(ctx()), swapTo);
    expect(a.rows).toEqual(b.rows);
    expect(a.reason).toBe(b.reason);
    expect(a.swappedFrom).toBeDefined();
  });
});

describe('a generated training in Forge', () => {
  it('the exercises are recognised and read your history', () => {
    const preview = draftPreview({ aim: 'kracht', days: 4, layout: 'auto', minutes: 60, weeks: 8, levels: {} });
    const made = draftTemplates({ draft: { aim: 'kracht', days: 4, layout: 'auto', minutes: 60, weeks: 8, levels: {} }, week: preview.week, blockId: 'b', existingIds: [] });
    const legs = made.find((t) => t.exercises!.some((e) => e.exerciseName === exerciseById('leg-press')!.name))!;
    const workout = planWorkout(legs.exercises!, ctx());
    expect(workout.every((w) => w.known)).toBe(true);
    const press = workout.find((w) => w.exerciseId === 'leg-press')!;
    expect(press.previous?.length).toBeGreaterThan(0);
    expect(press.rows.filter((r) => r.kind === 'work').every((r) => r.weightKg !== undefined)).toBe(true);
  });
});

describe('"Herhalingen volgen je doel" does not change the key of the calculation model', () => {
  it('equal with the setting on, off and absent', () => {
    const base = { strengthAim: 'kracht' as const, forgeMode: 'slim' as const };
    expect(strengthModelKey({ ...base, repsFollowAim: true })).toBe(strengthModelKey({ ...base, repsFollowAim: false }));
    expect(strengthModelKey({ ...base, repsFollowAim: true })).toBe(strengthModelKey(base));
  });
});
