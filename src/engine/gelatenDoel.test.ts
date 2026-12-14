import { describe, expect, it } from 'vitest';
import { exerciseById } from '../data/exercises';
import type { SetLog } from '../models/training';
import { leftTargetAnswers, readLeftAsOwn, readSessionsLeftAsOwn } from './assumedSets';
import { predictionDeviation } from './forgeCalibration';
import { crossPoints, hardSetsLogged } from './forgeCrossFatigue';
import { asksReserve } from './forgeReckon';
import type { WorkoutExercise, WorkoutRow } from './forgeWorkout';
import { learnAfterHard, learnFatigue, prescribe, type SessionInput } from './strengthModel';
import { checkModelKey, resolveStrengthSettings, strengthModelKey } from './strengthSettings';

// Besluit 2026-12-14-gelaten-doel-telt-als-antwoord.md. Nagemaakte getallen, bankdrukken met een stang van 20 kg.
const bench = exerciseById('bench-press')!;
const ctx = { exercise: bench, maxToFailure: 20 };
const left = (reps: number, kg: number, asked: { reps: number; kg?: number; forgeKg?: number }, rir = 2): SetLog => ({
  reps, weightKg: kg, rir, rirAssumed: true, repsAsked: asked.reps, rirAsked: rir,
  ...(asked.kg !== undefined ? { weightKgAsked: asked.kg } : {}),
  ...(asked.forgeKg !== undefined ? { forgeKg: asked.forgeKg } : {}),
});
const own = (reps: number, kg: number, rir = 2): SetLog => ({ reps, weightKg: kg, rir });

describe('leftTargetAnswers: welke set telt als antwoord', () => {
  it('minder herhalingen dan gevraagd met het doel gelaten: ja', () => {
    expect(leftTargetAnswers(left(8, 60, { reps: 10, kg: 60 }))).toBe(true);
  });
  it('een zwaarder gewicht dan Forge als laatste in de rij zette: ja, lichter met evenveel herhalingen: nee', () => {
    expect(leftTargetAnswers(left(10, 62.5, { reps: 10, kg: 60 }))).toBe(true);
    expect(leftTargetAnswers(left(10, 57.5, { reps: 10, kg: 60 }))).toBe(false);
  });
  it('een gewicht dat Forge zelf zette (forgeKg) is geen aanraking', () => {
    expect(leftTargetAnswers(left(10, 55, { reps: 10, kg: 60, forgeKg: 55 }))).toBe(false);
  });
  it('kilo\'s, herhalingen en RIR allemaal van Forge: een bevestiging, geen antwoord', () => {
    expect(leftTargetAnswers(left(10, 60, { reps: 10, kg: 60 }))).toBe(false);
  });
  it('meer herhalingen dan gevraagd blijft bij regel 4', () => {
    expect(leftTargetAnswers(left(12, 60, { reps: 10, kg: 60 }))).toBe(false);
  });
  it('een log zonder wat Forge vroeg (oud of ingelezen) blijft aangenomen, nooit geraden', () => {
    const old: SetLog = { reps: 8, weightKg: 60, rir: 2, rirAssumed: true };
    expect(leftTargetAnswers(old)).toBe(false);
  });
  it('zonder bolletje, een eigen RIR, een opwarmset of een houding: nee', () => {
    expect(leftTargetAnswers({ reps: 8, weightKg: 60, repsAsked: 10 })).toBe(false);
    expect(leftTargetAnswers({ ...own(8, 60), repsAsked: 10 })).toBe(false);
    expect(leftTargetAnswers({ ...left(8, 60, { reps: 10, kg: 60 }), kind: 'warmup' })).toBe(false);
    expect(leftTargetAnswers({ ...left(8, 60, { reps: 10, kg: 60 }), seconds: 30 })).toBe(false);
  });
});

describe('lezen verandert nooit een log', () => {
  it('uit geeft dezelfde lijst terug, aan geeft een kopie en laat het origineel staan', () => {
    const sets = [left(8, 60, { reps: 10, kg: 60 }), own(10, 60)];
    const before = JSON.stringify(sets);
    expect(readLeftAsOwn(sets, false)).toBe(sets);
    const read = readLeftAsOwn(sets, true);
    expect(read).not.toBe(sets);
    expect(read[0].rirAssumed).toBeUndefined();
    expect(read[0].rir).toBe(2);
    expect(read[0].repsAsked).toBe(10);
    expect(JSON.stringify(sets)).toBe(before);
    expect(sets[0].rirAssumed).toBe(true);
  });
  it('zonder aangeraakte set blijft het dezelfde lijst', () => {
    const sessions = [{ date: '2026-09-01', sets: [own(10, 60), left(10, 60, { reps: 10, kg: 60 })] }];
    expect(readSessionsLeftAsOwn(sessions, true)).toBe(sessions);
  });
});

describe('learnFatigue en learnAfterHard', () => {
  const session = (): SessionInput => ({ date: '2026-09-01', sets: [left(9, 60, { reps: 10, kg: 60 }), left(8, 60, { reps: 10, kg: 60 }), left(7, 60, { reps: 10, kg: 60 })] });
  it('een te korte set met gelaten doel telt als paar met de instelling aan, niet met uit', () => {
    expect(learnFatigue([session()], ctx, false).pairs).toBe(0);
    expect(learnFatigue(readSessionsLeftAsOwn([session()], true), ctx, false).pairs).toBe(2);
  });
  it('een zware topset met gelaten doel en dan een terugset telt voor learnAfterHard', () => {
    const hard: SessionInput = { date: '2026-09-01', sets: [left(8, 60, { reps: 10, kg: 60 }, 1), left(8, 55, { reps: 10, kg: 55 }, 3)] };
    expect(learnAfterHard([hard], ctx, false, 0.03).pairs).toBe(0);
    expect(learnAfterHard(readSessionsLeftAsOwn([hard], true), ctx, false, 0.03).pairs).toBe(1);
  });
  it('een set waar alles van Forge was telt niet als nieuwe meting in het leren', () => {
    const plain: SessionInput = { date: '2026-09-01', sets: [left(10, 60, { reps: 10, kg: 60 }), left(10, 60, { reps: 10, kg: 60 })] };
    expect(learnFatigue(readSessionsLeftAsOwn([plain], true), ctx, false).pairs).toBe(0);
  });
});

describe('learnCross en harde sets', () => {
  it('de eerste set met gelaten doel is een meetpunt met de instelling aan', () => {
    const first: SessionInput & { before?: number } = { date: '2026-09-01', sets: [own(8, 60), own(8, 60)] };
    const second: SessionInput & { before?: number } = { date: '2026-09-08', before: 3, sets: [left(7, 60, { reps: 10, kg: 60 })] };
    expect(crossPoints([first, second], ctx)).toHaveLength(0);
    expect(crossPoints(readSessionsLeftAsOwn([first, second], true), ctx)).toHaveLength(1);
  });
  it('hardSetsLogged telt een aangeraakte set met het doel als RIR alleen met de instelling aan', () => {
    const sets = [left(8, 60, { reps: 10, kg: 60 }, 1), left(7, 60, { reps: 10, kg: 60 }, 1)];
    expect(hardSetsLogged(sets, true)).toBeUndefined();
    expect(hardSetsLogged(sets, true, true)).toBe(2);
  });
});

describe('Voorspelling in Hoe goed kent Forge je', () => {
  const asked = (set: SetLog) => ({ set, forgeKg: set.forgeKg ?? set.weightKgAsked });
  it('een te korte set met gelaten doel is een meting met de instelling aan', () => {
    const a = asked(left(8, 60, { reps: 10, kg: 60 }));
    expect(predictionDeviation(a)).toBeUndefined();
    expect(predictionDeviation(a, true)).toBe(-2);
  });
  it('een set waar alles van Forge was bevestigt de voorspelling (afwijking 0)', () => {
    const a = asked(left(10, 60, { reps: 10, kg: 60 }));
    expect(predictionDeviation(a, true)).toBe(0);
  });
  it('meer herhalingen dan gevraagd is geen meting, ook niet met de instelling aan', () => {
    expect(predictionDeviation(asked(left(12, 60, { reps: 10, kg: 60 })), true)).toBeUndefined();
  });
  it('een ander gewicht dan Forge had is geen meting van de voorspelling', () => {
    expect(predictionDeviation(asked(left(8, 62.5, { reps: 10, kg: 60 })), true)).toBeUndefined();
  });
  it('een log zonder wat Forge vroeg blijft buiten beeld', () => {
    expect(predictionDeviation(asked({ reps: 8, weightKg: 60, rir: 2, rirAssumed: true, weightKgAsked: 60 }), true)).toBeUndefined();
  });
});

describe('topReached via het voorschrift', () => {
  const plan = { low: 9, high: 11, rir: 2 };
  it('een topset op de bovenkant met het doel gelaten op een zwaarder gewicht telt als eigen RIR', () => {
    const sessions: SessionInput[] = [
      { date: '2026-09-01', sets: [own(9, 60), own(9, 60), own(9, 60)] },
      { date: '2026-09-08', sets: [left(11, 60, { reps: 11, kg: 57.5 }), left(11, 60, { reps: 11, kg: 57.5 }), left(11, 60, { reps: 11, kg: 57.5 })] },
    ];
    // Afvinken telt als het doel uit, zodat alleen de nieuwe regel het verschil maakt.
    const withLeft = resolveStrengthSettings({ assumedCounts: false, leftCounts: true });
    const without = resolveStrengthSettings({ assumedCounts: false, leftCounts: false });
    const p = prescribe({ exercise: bench, sessions, date: '2026-09-15', settings: withLeft, plan })!;
    const q = prescribe({ exercise: bench, sessions, date: '2026-09-15', settings: without, plan })!;
    expect(p.raised).toBeDefined();
    expect(q.raised).toBeUndefined();
  });
});

describe('de losse vraag na een te korte set', () => {
  const row = (over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id: 'r0', kind: 'work', target: { weightKg: 60, repsLow: 9, repsHigh: 11, rir: 2 }, weightKg: 60, reps: 8, forgeReps: 10, done: true, rir: 2, rirAssumed: true, ...over });
  const ex = (rows: WorkoutRow[]): WorkoutExercise => ({ slot: 's', exerciseId: 'bench-press', name: 'Bankdrukken', known: true, rows, restSec: 120, timed: false, trainings: 9 });
  it('komt niet meer met de instelling aan, wel zonder', () => {
    const e = ex([row(), row({ id: 'r1', done: false, reps: 10, rir: undefined, rirAssumed: undefined })]);
    expect(asksReserve(e, 'r0', true, 'twijfel', false)).toBe(true);
    expect(asksReserve(e, 'r0', true, 'twijfel', true)).toBe(false);
  });
  it('bij een zware set blijft hij komen', () => {
    const hard = ex([row({ target: { weightKg: 60, repsLow: 6, repsHigh: 8, rir: 0 } })]);
    expect(asksReserve(hard, 'r0', true, 'twijfel', true)).toBe(true);
  });
});

describe('de instelling', () => {
  it('standaard aan; uit blijft uit', () => {
    expect(resolveStrengthSettings(undefined).leftCounts).toBe(true);
    expect(resolveStrengthSettings({ leftCounts: false }).leftCounts).toBe(false);
  });
  it('een wissel verandert de sleutel van het model, zodat de historie één keer opnieuw telt', () => {
    expect(strengthModelKey({ leftCounts: false })).not.toBe(strengthModelKey({ leftCounts: true }));
    expect(checkModelKey({ leftCounts: false })).not.toBe(checkModelKey({}));
    expect(checkModelKey({ leftCounts: true })).toBe(checkModelKey({}));
    expect(checkModelKey({})).toBe(checkModelKey({}));
  });
});
