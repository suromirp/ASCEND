// Een oefening met hulp (I-178): na het wijzigen van een gewicht stonden de open sets op hulp 50 kg met 20 en 16
// herhalingen, terwijl het voorschrift 11 tot 13 vraagt. Nagebouwd met nagemaakte getallen: lichaamsgewicht 86,3 kg,
// stap 7 kg, gewicht met hulp negatief opgeslagen (hulp 27 is -27).

import { describe, expect, it } from 'vitest';
import { exerciseById } from '../data/exercises';
import { applyWeight, carryChange } from './forgeInput';
import { linesPerSet, type ForgeEvent } from './forgeLog';
import { cappedReps, reckonAfterTick, reckonWeight, type ReckonContext } from './forgeReckon';
import { tickRow, type WorkoutExercise, type WorkoutRow } from './forgeWorkout';
import { REPS_ROOM } from './prescriptionCheck';
import { DEFAULT_PROFILE } from './strengthSettings';
import { loadFromExternal } from './strengthWeights';

const BODY = 86.3;
const pull = exerciseById('assisted-pull-up')!;
const profile = { ...DEFAULT_PROFILE, stackStepKg: 7 };
const ctx = (workSets: 'equal' | 'descending'): ReckonContext => ({ profile, workSets, bodyKg: BODY, maxToFailure: 20, on: true });
const load = (kg: number) => loadFromExternal(pull, kg, BODY)!;

const first = { repsLow: 11, repsHigh: 11, rir: 0, failure: true };
const mid = { repsLow: 11, repsHigh: 13, rir: 1 };
const last = { repsLow: 11, repsHigh: 13, rir: 2 };
const row = (i: number, kg: number, reps: number, target: WorkoutRow['target'], over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id: `r${i}`, kind: 'work', target, weightKg: kg, reps, forgeReps: reps, done: false, ...over });
const training = (strengthKg = 70): WorkoutExercise => ({
  slot: 's', exerciseId: 'assisted-pull-up', name: 'Optrekken met hulp', known: true, restSec: 120, timed: false, strengthKg, fatiguePerSet: 0.03,
  rows: [row(0, -27, 11, first, { done: true, edited: true }), row(1, -27, 12, mid), row(2, -36, 12, last), row(3, -36, 12, last)],
});

// Set 2 zelf op hulp 41 zetten, zoals het scherm dat doet (applyWeight, doorvoeren, meerekenen).
function typeSecondSet(ex: WorkoutExercise, kg: number, shift: boolean, c: ReckonContext): WorkoutExercise {
  const changed = applyWeight(ex, 'r1', kg, shift, undefined, -400);
  return reckonWeight(ex, shift ? changed : carryChange(ex, changed, 'r1', 'weightKg'), 'r1', c);
}

// De sets die Forge zelf zette en die nog open staan.
const forgeOpen = (ex: WorkoutExercise) => ex.rows.filter((r) => !r.done && !r.edited && r.id !== 'r1');
const ceiling = (r: WorkoutRow) => r.target.repsHigh + REPS_ROOM;

describe('hulp 41 in set 2: de open sets blijven binnen het bereik', () => {
  for (const workSets of ['equal', 'descending'] as const) {
    it(`met de verschuiving van het gewicht (${workSets}): geen 20 of 25 herhalingen meer`, () => {
      const after = typeSecondSet(training(), -41, true, ctx(workSets));
      const [three, four] = forgeOpen(after);
      // Het gewicht schoof mee (36 plus 14 meer hulp), de herhalingen blijven bij de bovenkant van het voorschrift.
      expect(three.weightKg).toBe(-50);
      expect(three.reps).toBeLessThanOrEqual(13);
      expect(four.reps).toBeLessThanOrEqual(13);
    });
  }

  it('de set die je zelf veranderde mag de schatting tonen, ook boven de bovenkant', () => {
    const after = typeSecondSet(training(), -41, true, ctx('equal'));
    expect(after.rows[1].reps).toBeGreaterThan(13);
  });

  it('invariant: een open set die Forge aanpast krijgt nooit meer dan de bovenkant plus de marge, behalve open of tot falen', () => {
    for (const strengthKg of [50, 60, 70, 85, 100]) for (const workSets of ['equal', 'descending'] as const) for (const shift of [true, false]) for (const kg of [-14, -27, -34, -41, -48, -55]) {
      const after = typeSecondSet(training(strengthKg), kg, shift, ctx(workSets));
      for (const r of forgeOpen(after)) expect(r.reps!, `${strengthKg} ${workSets} ${shift} ${kg}`).toBeLessThanOrEqual(ceiling(r));
    }
    // Open en tot falen hebben geen bovenkant.
    expect(cappedReps(row(9, -27, 11, first), 25)).toBe(25);
    expect(cappedReps(row(9, -27, 11, { repsLow: 11, repsHigh: 11, rir: 1, open: true }), 25)).toBe(25);
    expect(cappedReps(row(9, -27, 11, mid), 25)).toBe(13);
  });

  it('invariant na het afvinken: ook zonder gewicht dat past blijft de volgende set binnen het bereik', () => {
    // Een grote stap (28 kg) en alleen hulp van 0 en 28: geen gewicht valt tussen 11 en 13 herhalingen.
    const wide = { ...ctx('equal'), profile: { ...DEFAULT_PROFILE, stackStepKg: 28 } };
    for (const strengthKg of [60, 70, 85, 100]) for (const reps of [14, 16, 20]) {
      const ex = training(strengthKg);
      const start = { ...ex, rows: ex.rows.map((r, i) => (i === 1 ? { ...r, done: false, edited: false, weightKg: -28, reps: 12 } : i === 0 ? { ...r, done: false, edited: false } : r)) };
      const ticked = tickRow([{ ...start, rows: start.rows.map((r) => (r.id === 'r0' ? { ...r, reps, rir: 0, rirAssumed: false } : r)) }], 's', 'r0').workout[0];
      const after = reckonAfterTick(ticked, 'r0', wide);
      for (const r of forgeOpen(after)) expect(r.reps!, `${strengthKg} ${reps}`).toBeLessThanOrEqual(ceiling(r));
    }
  });
});

describe('hulp: zwaarder is minder hulp', () => {
  it('na een betere set gaat een open set nooit naar meer hulp', () => {
    for (const reps of [13, 14, 16]) {
      const ex = training(66);
      const open = { ...ex, rows: ex.rows.map((r) => (r.id === 'r0' ? { ...r, done: false, edited: false } : r)) };
      const ticked = tickRow([{ ...open, rows: open.rows.map((r) => (r.id === 'r0' ? { ...r, reps, rir: 0, rirAssumed: false } : r)) }], 's', 'r0').workout[0];
      const after = reckonAfterTick(ticked, 'r0', ctx('equal'));
      for (const r of after.rows.filter((x) => !x.done)) expect(load(r.weightKg!), `${reps}`).toBeGreaterThanOrEqual(load(ex.rows.find((x) => x.id === r.id)!.weightKg!) - 1e-9);
    }
  });

  it('het verloop noemt van hulp 36 naar hulp 29 zwaarder en van 29 naar 36 lichter', () => {
    const base = { id: 'e', at: 0, exerciseId: 'assisted-pull-up', exercise: 'Optrekken met hulp', rowId: 'r2', set: '3', kind: 'meegerekend' as const, via: '2' };
    const reason = (from: number, to: number) => linesPerSet([{ ...base, from: { kg: from }, to: { kg: to } } as ForgeEvent], { view: 'wijzigingen' })[0].lines[0].reason;
    expect(reason(-36, -29)).toMatch(/^Zwaarder gezet/);
    expect(reason(-29, -36)).toMatch(/^Lichter gezet/);
  });
});

describe('de redenen in het verloop', () => {
  it('zwaarder gezet zegt niet dat een set makkelijker ging dan gepland, want Forge vergelijkt met wat het zelf vroeg', () => {
    // Een set van 10 met 1 over, waar 11 tot 13 met 2 over gepland was, kan toch beter zijn dan wat Forge daarna
    // vroeg (8 met 2 over). De zin noemt daarom Forge, niet het plan.
    const ev = { id: 'e', at: 0, exerciseId: 'row', exercise: 'Roeien', rowId: 'r3', set: '4', kind: 'meegerekend', via: '3', from: { kg: 30 }, to: { kg: 35 } } as ForgeEvent;
    const reason = linesPerSet([ev], { view: 'wijzigingen' })[0].lines[0].reason;
    expect(reason).toBe('Zwaarder gezet omdat set 3 beter ging dan Forge vroeg.');
    expect(reason).not.toContain('gepland');
  });
});
