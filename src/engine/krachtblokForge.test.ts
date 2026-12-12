import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import { exerciseById } from '../data/exercises';
import type { ExercisePrescription, SetLog } from '../models/training';
import { confirmedAssumed } from './assumedSets';
import { demoStrengthLogs, demoWeights } from './fixtures/strengthLogs';
import { parseReps, planExercise, planState, planWorkout, type PlanContext } from './forgeWorkout';
import { draftPreview, draftTemplates } from './krachtblokDraft';
import { prescribe, type SessionInput } from './strengthModel';
import { resolveStrengthSettings, strengthModelKey } from './strengthSettings';

// Krachtblok-wizard fase 2: wat de herhalingen uit je doel in Forge doen, zonder dat forgeWorkout.ts of
// strengthModel.ts verandert (E2.7, E2.8, R16a, R16b). Nagemaakte logs (fixtures/strengthLogs.ts).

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

describe('E2.7: "3-6" geeft een zwaarder gewicht dan "8-12" bij dezelfde geschiedenis', () => {
  it('in een training (planWorkout leest de tekst van het slot)', () => {
    const heavy = firstWork('3-6');
    const light = firstWork('8-12');
    expect(heavy.weightKg!).toBeGreaterThan(light.weightKg!);
    expect(heavy.target.repsLow).toBe(3);
    expect(light.target.repsLow).toBe(8);
  });

  it('via prescribe met het bereik van het plan', () => {
    const sessions: SessionInput[] = [
      { date: '2026-09-01', sets: [work(8, 60), work(8, 60), work(8, 60)] },
      { date: '2026-09-04', sets: [work(8, 62.5), work(8, 62.5), work(7, 62.5)] },
    ];
    const heavy = prescribe({ exercise: bench, sessions, date: '2026-09-08', settings, plan: plan('3-6') })!;
    const light = prescribe({ exercise: bench, sessions, date: '2026-09-08', settings, plan: plan('8-12') })!;
    expect(heavy.sets[0].weightKg).toBeGreaterThan(light.sets[0].weightKg);
    expect(heavy.range).toMatchObject({ low: 3, high: 6 });
  });

  it('"Afvinken telt als het doel" werkt met de ondergrens 3', () => {
    const ticked = (reps: number): SetLog => ({ reps, weightKg: 80, rir: 2, rirAssumed: true });
    // Een oud log zonder gevraagd aantal telt vanaf de ondergrens van het plan: 4 haalt 3, niet 8.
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
    // Met de ondergrens 3 telt het afvinken als bevestigd en leest de kracht het anders dan met de ondergrens 8.
    const eight = prescribe({ exercise: bench, sessions, date: '2026-09-08', settings: on, plan: plan('8-12') })!;
    expect(rx.strengthKg).not.toBeCloseTo(eight.strengthKg, 6);
  });
});

describe('R16a: van Hypertrofie naar Maximale kracht midden in een reeks', () => {
  const eights: SessionInput[] = [
    { date: '2026-09-01', sets: [work(8, 60), work(8, 60), work(8, 60)] },
    { date: '2026-09-04', sets: [work(8, 60), work(8, 60), work(8, 60)] },
  ];
  const fives: SessionInput[] = [
    { date: '2026-09-01', sets: [work(5, 80), work(5, 80), work(5, 80)] },
    { date: '2026-09-04', sets: [work(5, 80), work(5, 80), work(5, 80)] },
  ];

  it('naar 3 tot 6: het gewicht beweegt vrij mee omhoog', () => {
    const rx = prescribe({ exercise: bench, sessions: eights, date: '2026-09-08', settings, plan: plan('3-6') })!;
    expect(rx.sets[0].weightKg).toBeGreaterThan(60);
    expect(rx.reason).not.toContain('onder de');
    expect(rx.reason).not.toContain('kracht is wat lager');
  });

  it('terug naar 6 tot 10: lichter, en de zin zegt dat het doel anders is, niet dat je achteruitging', () => {
    const rx = prescribe({ exercise: bench, sessions: fives, date: '2026-09-08', settings, plan: plan('8-12') })!;
    expect(rx.sets[0].weightKg).toBeLessThan(80);
    expect(rx.reason).toBe('Deze keer vraagt het programma 8 tot 12 herhalingen, meer dan vorige keer, dus een lichter gewicht.');
    expect(rx.reason).not.toContain('kracht is');
  });
});

describe('R16b: ruilen in een training met een bereik uit het doel', () => {
  it('na een ruil geldt het bereik van het model, wat het slot ook zei', () => {
    const swapTo = exerciseById('leg-press')!;
    const a = planExercise(slot('3-6'), ctx(), planState(ctx()), swapTo);
    const b = planExercise(slot('8-12'), ctx(), planState(ctx()), swapTo);
    expect(a.rows).toEqual(b.rows);
    expect(a.reason).toBe(b.reason);
    expect(a.swappedFrom).toBeDefined();
  });
});

describe('een gemaakte training in Forge', () => {
  it('de oefeningen worden herkend en lezen je geschiedenis', () => {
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

describe('E2.8: "Herhalingen volgen je doel" verandert de sleutel van het rekenmodel niet', () => {
  it('gelijk met de instelling aan, uit en zonder', () => {
    const base = { strengthAim: 'kracht' as const, forgeMode: 'slim' as const };
    expect(strengthModelKey({ ...base, repsFollowAim: true })).toBe(strengthModelKey({ ...base, repsFollowAim: false }));
    expect(strengthModelKey({ ...base, repsFollowAim: true })).toBe(strengthModelKey(base));
  });
});
