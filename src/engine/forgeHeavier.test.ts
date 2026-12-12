import { describe, expect, it } from 'vitest';
import { applyHeavier, heavierStillOpen, heavierText, suggestHeavier } from './forgeHeavier';
import { suggestLighter, type AdjustContext } from './forgeAdjust';
import { reckonAfterTick } from './forgeReckon';
import { becauseText } from './forgeLog';
import { tickRow, type WorkoutExercise, type WorkoutRow } from './forgeWorkout';
import { estimateSet, estimateSetAtLeast, expectedReps } from './strengthModel';
import { DEFAULT_PROFILE } from './strengthSettings';
import { exerciseById } from '../data/exercises';

// Nagemaakte getallen: een borstpers op een toestel met stappen van 2,5 kg, 6 tot 10 met 2 over, vijf sets van 45 x 8.
const machine = { ...DEFAULT_PROFILE, stackStepKg: 2.5 };
const ctx = (over: Partial<AdjustContext> = {}): AdjustContext => ({ profile: machine, workSets: 'descending', bodyKg: 80, maxToFailure: 20, ...over });
const target = { weightKg: 45, repsLow: 6, repsHigh: 10, rir: 2 };
const row = (i: number, over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id: `r${i}`, kind: 'work', target, weightKg: 45, reps: 8, forgeReps: 8, forgeKg: 45, done: false, ...over });
const press = (rows: WorkoutRow[] = [0, 1, 2, 3, 4].map((i) => row(i))): WorkoutExercise => ({
  slot: 's', exerciseId: 'machine-chest-press', name: 'Borstpers', known: true, rows, restSec: 120, timed: false, strengthKg: 60, fatiguePerSet: 0.03,
});
const tickWith = (ex: WorkoutExercise, rowId: string, patch: Partial<WorkoutRow>) =>
  tickRow([{ ...ex, rows: ex.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)) }], ex.slot, rowId).workout[0];

describe('estimateSetAtLeast: boven de grens telt de grens', () => {
  const chest = { exercise: exerciseById('machine-chest-press'), maxToFailure: 20 };
  it('45 x 18 met 3 over is 21 tot falen: de gedeelde schatting zwijgt, deze rekent met 20 en zegt dat', () => {
    expect(estimateSet({ reps: 18, weightKg: 45, rir: 3, kind: 'work' }, chest)).toBeUndefined();
    const e = estimateSetAtLeast({ reps: 18, weightKg: 45, rir: 3, kind: 'work' }, chest)!;
    expect(e.capped).toBe(true);
    expect(e.cap).toBe(20);
    expect(e.strengthKg).toBeCloseTo(75, 5);
  });
  it('onder de grens hetzelfde als estimateSet', () => {
    const e = estimateSetAtLeast({ reps: 12, weightKg: 45, rir: 2, kind: 'work' }, chest)!;
    expect(e.capped).toBe(false);
    expect(e.strengthKg).toBe(estimateSet({ reps: 12, weightKg: 45, rir: 2, kind: 'work' }, chest)!.strengthKg);
  });
});

describe('suggestHeavier: het geval van I-384', () => {
  const done = () => tickWith(press(), 'r0', { reps: 18, rir: 3, rirAssumed: false });

  it('45 x 18 met 3 over: alle open sets zwaarder, set 2 op 55 tot 57,5 kg, met "minstens"', () => {
    const h = suggestHeavier(done(), 'r0', ctx())!;
    expect(h).toBeDefined();
    expect(h.items.map((i) => i.rowId)).toEqual(['r1', 'r2', 'r3', 'r4']);
    expect(h.items[0].weightKg).toBeGreaterThanOrEqual(55);
    expect(h.items[0].weightKg).toBeLessThanOrEqual(57.5);
    // Kracht 75 (de grens), 3% minder per set: 55, 55, 52,5 en 50.
    expect(h.items.map((i) => i.weightKg)).toEqual([55, 55, 52.5, 50]);
    for (const i of h.items) {
      expect(i.weightKg).toBeGreaterThan(45);
      expect(i.reps).toBeGreaterThanOrEqual(6);
      expect(i.reps).toBeLessThanOrEqual(10);
    }
    expect(h.atLeast).toBe(20);
    expect(heavierText(h, exerciseById('machine-chest-press'))).toMatch(/^Die set ging veel beter dan gevraagd: minstens 20 herhalingen tot falen\. Volgende sets .* kg\?$/);
  });

  it('met Gelijke sets dezelfde stap in elke set', () => {
    const h = suggestHeavier(done(), 'r0', ctx({ workSets: 'equal' }))!;
    expect(new Set(h.items.map((i) => i.weightKg)).size).toBe(1);
    // Kracht 75 (de grens van 20): 57,5 geeft nog 7, 60 maar 5.
    expect(h.items[0].weightKg).toBe(57.5);
    expect(h.items[0].reps).toBe(expectedReps(75, 57.5, 2));
  });

  it('onder de grens geen "minstens"', () => {
    const h = suggestHeavier(tickWith(press(), 'r0', { reps: 14, rir: 2, rirAssumed: false }), 'r0', ctx())!;
    expect(h.atLeast).toBeUndefined();
    expect(heavierText(h, exerciseById('machine-chest-press'))).toMatch(/^Die set ging beter dan gevraagd\. Volgende sets? /);
  });

  it('nooit stil: meerekenen zet geen zwaarder gewicht meer, alleen de herhalingen tot de bovenkant', () => {
    const ex = tickWith(press(), 'r0', { reps: 14, rir: 2, rirAssumed: false });
    const after = reckonAfterTick(ex, 'r0', { ...ctx(), on: true });
    expect(after.rows.slice(1).every((r) => r.weightKg === 45)).toBe(true);
    expect(after.rows[1].reps).toBe(10);
  });

  it('niets na een set zoals gevraagd, een mindere set of een set die je zelf aanpaste', () => {
    expect(suggestHeavier(tickWith(press(), 'r0', {}), 'r0', ctx())).toBeUndefined();
    expect(suggestHeavier(tickWith(press(), 'r0', { reps: 5, rir: 1, rirAssumed: false }), 'r0', ctx())).toBeUndefined();
    const edited = press();
    edited.rows[1] = { ...edited.rows[1], edited: true };
    const h = suggestHeavier(tickWith(edited, 'r0', { reps: 18, rir: 3, rirAssumed: false }), 'r0', ctx())!;
    expect(h.items.find((i) => i.rowId === 'r1')).toBeUndefined();
  });

  it('een set die beter ging is nooit ook te zwaar: Lichter en Zwaarder sluiten elkaar uit', () => {
    expect(suggestLighter(done(), 'r0', ctx())).toBeUndefined();
    const worse = tickWith(press(), 'r0', { reps: 4, rir: 1, rirAssumed: false });
    expect(suggestHeavier(worse, 'r0', ctx())).toBeUndefined();
  });

  it('bestaat er geen zwaarder gewicht (Alleen wat je gebruikte, alleen 45), dan geen voorstel', () => {
    expect(suggestHeavier(done(), 'r0', ctx({ usedKg: [45], stackWeights: 'used_only', profile: DEFAULT_PROFILE }))).toBeUndefined();
  });

  it('Zwaarder zet gewicht en herhalingen alleen in open, onaangeraakte sets; daarna is het voorstel weg', () => {
    const ex = done();
    const h = suggestHeavier(ex, 'r0', ctx())!;
    const after = applyHeavier(ex, h);
    expect(after.rows[0]).toBe(ex.rows[0]);
    for (const i of h.items) {
      const r = after.rows.find((x) => x.id === i.rowId)!;
      expect(r.weightKg).toBe(i.weightKg);
      expect(r.forgeKg).toBe(i.weightKg);
      expect(r.reps).toBe(i.reps);
      expect(r.forgeReps).toBe(i.reps);
    }
    expect(heavierStillOpen(after, h)).toBeUndefined();
  });

  it('na elke afgevinkte set opnieuw: set 2 op 55 zoals gevraagd geeft niets, set 2 veel beter geeft een nieuw voorstel', () => {
    const ex = done();
    const taken = applyHeavier(ex, suggestHeavier(ex, 'r0', ctx())!);
    const asked = tickWith(taken, 'r1', {});
    expect(suggestHeavier(asked, 'r1', ctx())).toBeUndefined();
    const better = tickWith(taken, 'r1', { reps: 14, rir: 2, rirAssumed: false });
    const again = suggestHeavier(better, 'r1', ctx())!;
    expect(again.items.map((i) => i.rowId)).toEqual(['r2', 'r3', 'r4']);
    expect(again.items[0].weightKg).toBeGreaterThan(taken.rows[2].weightKg!);
  });

  it('een aangenomen RIR telt als het doel: 45 x 18 zonder eigen RIR is ook een voorstel', () => {
    const h = suggestHeavier(tickWith(press(), 'r0', { reps: 18 }), 'r0', ctx());
    expect(h).toBeDefined();
  });

  it('historie: het afgevinkte voorstel raakt de gedane set niet', () => {
    const ex = done();
    const after = applyHeavier(ex, suggestHeavier(ex, 'r0', ctx())!);
    expect(after.rows[0]).toEqual(ex.rows[0]);
  });
});

describe('het verloop zegt welke knop', () => {
  it('bijgestuurd naar meer kilo is Zwaarder, naar minder Lichter', () => {
    const ev = (from: number, to: number) => ({ id: 'e', at: 0, exerciseId: 'x', exercise: 'X', rowId: 'r1', set: '2', kind: 'bijgestuurd' as const, from: { kg: from }, to: { kg: to } });
    expect(becauseText(ev(45, 55))).toBe('Forge stuurde bij: je koos Zwaarder.');
    expect(becauseText(ev(55, 45))).toBe('Forge stuurde bij: je koos Lichter.');
  });
});
