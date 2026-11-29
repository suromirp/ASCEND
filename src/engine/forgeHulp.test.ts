// Een oefening met hulp (I-178): na het wijzigen van een gewicht stonden de open sets op hulp 50 kg met 20 en 16
// herhalingen, terwijl het voorschrift 11 tot 13 vraagt. Nagebouwd met nagemaakte getallen: lichaamsgewicht 86,3 kg,
// stap 7 kg, gewicht met hulp negatief opgeslagen (hulp 27 is -27).

import { describe, expect, it } from 'vitest';
import { exerciseById } from '../data/exercises';
import { applyReps, applyWeight, carryChange } from './forgeInput';
import { appendEvents, deriveChanges, linesPerSet, type ForgeEvent } from './forgeLog';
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

  it('ook de set die je zelf veranderde blijft binnen het bereik (I-190)', () => {
    const after = typeSecondSet(training(), -41, true, ctx('equal'));
    expect(after.rows[1].reps).toBe(13);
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

  it('invariant na het afvinken: een betere set zet de volgende set nooit boven de bovenkant van het bereik', () => {
    // Kracht 60, stap 7, set 1 op hulp 28 met 14 of 16 herhalingen en 2 over: geen zwaarder gewicht past in 11 tot 13,
    // dus het gewicht blijft staan. Zonder begrenzing stond er dan 14 of 16 in de volgende set.
    const c = ctx('equal');
    for (const reps of [14, 16, 20]) {
      const ex = training(60);
      const open = { ...ex, rows: ex.rows.map((r) => (r.id === 'r0' ? { ...r, done: false, edited: false, target: last } : { ...r, weightKg: -28, reps: 12, target: last })) };
      const ticked = tickRow([{ ...open, rows: open.rows.map((r) => (r.id === 'r0' ? { ...r, weightKg: -28, reps, rir: 2, rirAssumed: false } : r)) }], 's', 'r0').workout[0];
      const after = reckonAfterTick(ticked, 'r0', c);
      expect(after.rows[1].reps!, `${reps}`).toBeLessThanOrEqual(13);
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

// I-190: met Wijzigingen doorvoeren op Gelijke sets (carryMode equal) schuift een set alleen mee als hij precies gelijk
// stond. Staan set 3 en set 4 verschillend (hulp 36 en 43) en zet je ze elk zelf op hulp 50, dan is elk de set die je
// veranderde, en die kreeg de ruwe schatting: 20 en 16 bij 11 tot 13.
describe('I-190: hulp 50 in twee sets die je elk zelf verandert, met Gelijke sets', () => {
  const differing = (strengthKg: number): WorkoutExercise => {
    const ex = training(strengthKg);
    return { ...ex, rows: ex.rows.map((r) => (r.id === 'r3' ? { ...r, weightKg: -43 } : r)) };
  };
  const typeSet = (ex: WorkoutExercise, rowId: string, kg: number, c: ReckonContext) => {
    const changed = applyWeight(ex, rowId, kg, false, undefined, -400);
    return reckonWeight(ex, carryChange(ex, changed, rowId, 'weightKg'), rowId, c);
  };

  for (const workSets of ['equal', 'descending'] as const) {
    it(`de set die je zelf lichter zet krijgt hoogstens de bovenkant van het bereik (${workSets})`, () => {
      for (const strengthKg of [50, 60, 70, 85]) {
        let ex = typeSet(differing(strengthKg), 'r2', -50, ctx(workSets));
        ex = typeSet(ex, 'r3', -50, ctx(workSets));
        const [three, four] = [ex.rows[2], ex.rows[3]];
        expect(three.weightKg).toBe(-50);
        expect(four.weightKg).toBe(-50);
        expect(three.reps!, `${strengthKg}`).toBeLessThanOrEqual(13);
        expect(four.reps!, `${strengthKg}`).toBeLessThanOrEqual(13);
      }
    });
  }

  it('zwaarder dan het bereik toont de set die je veranderde nog wat je verwacht, onder de onderkant', () => {
    const ex = typeSet(differing(60), 'r2', -6, ctx('equal'));
    expect(ex.rows[2].reps!).toBeLessThan(11);
  });
});

describe('I-190: de reden in het verloop past bij wat er veranderde', () => {
  const c = ctx('equal');
  let n = 0;
  const id = () => `fe${n++}`;
  const typeKg = (ex: WorkoutExercise, rowId: string, kg: number) => reckonWeight(ex, carryChange(ex, applyWeight(ex, rowId, kg, false, undefined, -400), rowId, 'weightKg'), rowId, c);
  const reasons = (log: ForgeEvent[]) => linesPerSet(log, { view: 'wijzigingen' })[0].lines.map((l) => `${l.set}: ${l.reason}`);

  it('alleen het gewicht veranderd: zelf het gewicht, Forge de herhalingen', () => {
    const before = training(70);
    const after = typeKg(before, 'r2', -50);
    const log = deriveChanges([before], [after], { kind: 'eigen', edited: { slot: 's', rowId: 'r2' } }, 1000, id);
    // Set 3 zelf op hulp 50, set 4 schoof mee (gelijk gewicht en herhalingen); in beide zette Forge de herhalingen.
    expect(reasons(log)).toEqual(['3: Gewicht zelf aangepast, herhalingen door Forge meegerekend.', '4: Doorgevoerd vanuit set 3, herhalingen door Forge meegerekend.']);
  });

  it('herhalingen die je zelf typt heten zelf aangepast', () => {
    const before = training(70);
    const after = carryChange(before, applyReps(before, 'r2', 10), 'r2', 'reps');
    const log = deriveChanges([before], [after], { kind: 'eigen', edited: { slot: 's', rowId: 'r2' } }, 1000, id);
    expect(reasons(log)[0]).toBe('3: Zelf aangepast.');
  });

  it('eerst het gewicht en daarna zelf de herhalingen, binnen een minuut: de laatste stap telt', () => {
    const start = training(70);
    const kg = typeKg(start, 'r2', -50);
    const cause = { kind: 'eigen' as const, edited: { slot: 's', rowId: 'r2' } };
    let log = appendEvents([], deriveChanges([start], [kg], cause, 1000, id));
    const typed = applyReps(kg, 'r2', 11);
    log = appendEvents(log, deriveChanges([kg], [typed], cause, 2000, id));
    expect(reasons(log)).toContain('3: Zelf aangepast.');
    expect(reasons(log)).toContain('4: Doorgevoerd vanuit set 3, herhalingen door Forge meegerekend.');
  });

  it('zoals het scherm met Gelijke sets: je getypte herhalingen schuiven mee en zijn dan ook in set 4 van jou', () => {
    const start = training(70);
    const kg = typeKg(start, 'r2', -50);
    const cause = { kind: 'eigen' as const, edited: { slot: 's', rowId: 'r2' } };
    let log = appendEvents([], deriveChanges([start], [kg], cause, 1000, id));
    const typed = carryChange(kg, applyReps(kg, 'r2', 11), 'r2', 'reps');
    log = appendEvents(log, deriveChanges([kg], [typed], cause, 2000, id));
    expect(reasons(log)).toContain('3: Zelf aangepast.');
    expect(reasons(log)).toContain('4: Doorgevoerd vanuit set 3.');
  });
});
