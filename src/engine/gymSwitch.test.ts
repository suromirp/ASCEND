// De sportschool wisselen tijdens een lopende krachttraining (I-415): wat je deed blijft, de rest rekent opnieuw.
import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { ExercisePrescription } from '../models/training';
import { demoStrengthLogs, demoWeights } from './fixtures/strengthLogs';
import { planWorkout, tickRow, updateRow, type PlanContext } from './forgeWorkout';
import { gymSwitchLine, regymWorkout } from './gymSwitch';
import { DEFAULT_PROFILE, resolveStrengthSettings } from './strengthSettings';

const { templates, program } = buildDefaultProgramData();
const A = { ...DEFAULT_PROFILE, id: 'a', name: 'Sportschool A' };
const B = { ...DEFAULT_PROFILE, id: 'b', name: 'Sportschool B' };
const inA = demoStrengthLogs().map((l) => (l.strengthData ? { ...l, gymProfileId: 'a' } : l));
const ctx = (active: string): PlanContext => ({
  logs: inA, templates, program, bodyKg: demoWeights[0].kg,
  settings: resolveStrengthSettings({ profiles: [A, B], activeProfileId: active }), date: '2026-10-22', modelOn: true,
});
const cable: ExercisePrescription = { id: 'ex9', exerciseName: 'Seated Cable Row', sets: 3, reps: '8-12', priority: 'core' };
const bar: ExercisePrescription = { id: 'ex1', exerciseName: 'Bench Press (Barbell)', sets: 3, reps: '6-8', priority: 'core' };
const work = (ex: { rows: { kind: string }[] }) => ex.rows.filter((r) => r.kind === 'work');

describe('regymWorkout', () => {
  const inGymA = planWorkout([cable, bar], ctx('a'));
  const inGymB = planWorkout([cable, bar], ctx('b'));

  it('niets afgevinkt: het toestel krijgt het plan van de nieuwe sportschool, met de ids van de rijen', () => {
    const r = regymWorkout(inGymA, inGymB);
    expect(r.kept).toEqual([]);
    const [c] = r.workout;
    expect(c.gymLine).toBe(inGymB[0].gymLine);
    expect(c.rows.map((x) => x.id)).toEqual(inGymA[0].rows.map((x) => x.id));
    expect(c.rows.map((x) => x.weightKg)).toEqual(inGymB[0].rows.map((x) => x.weightKg));
    expect(c.rows.find((x) => x.measure)).toBeDefined();
  });

  it('een stang of eigen gewicht blijft precies hetzelfde object', () => {
    const r = regymWorkout(inGymA, inGymB);
    expect(r.workout[1]).toBe(inGymA[1]);
  });

  it('een gedane set blijft staan, de sets die nog moeten rekenen opnieuw', () => {
    const firstId = work(inGymA[0])[0] && inGymA[0].rows.find((x) => x.kind === 'work')!.id;
    const ticked = tickRow(inGymA, inGymA[0].slot, firstId, 1_000).workout;
    const doneRow = ticked[0].rows.find((x) => x.id === firstId)!;
    expect(doneRow.done).toBe(true);
    const r = regymWorkout(ticked, inGymB);
    const after = r.workout[0].rows.find((x) => x.id === firstId)!;
    expect(after).toBe(doneRow);
    for (const row of r.workout[0].rows.filter((x) => x.id !== firstId)) {
      expect(row.weightKg).toBe(inGymB[0].rows.find((x) => x.id === row.id)!.weightKg);
      expect(row.done).toBe(false);
    }
    // de nieuwe sportschool heeft er een ander getal voor dan de oude
    expect(r.workout[0].rows.filter((x) => x.id !== firstId).map((x) => x.weightKg)).not.toEqual(ticked[0].rows.filter((x) => x.id !== firstId).map((x) => x.weightKg));
    expect(r.workout[0].gymLine).toBe(inGymB[0].gymLine);
    expect(r.workout[0].raise).toBeUndefined();
  });

  it('een set die je zelf aanpaste blijft ook staan', () => {
    const second = inGymA[0].rows.filter((x) => x.kind === 'work')[1];
    const own = updateRow(inGymA[0], second.id, { weightKg: 41 });
    const edited = [{ ...own, rows: own.rows.map((x) => (x.id === second.id ? { ...x, edited: true } : x)) }, inGymA[1]];
    const r = regymWorkout(edited, inGymB);
    expect(r.workout[0].rows.find((x) => x.id === second.id)).toBe(edited[0].rows.find((x) => x.id === second.id));
  });

  it('sets die je weghaalde of erbij zette: de oefening rekent niet opnieuw en staat in kept', () => {
    const shorter = { ...inGymA[0], rows: inGymA[0].rows.slice(0, -1) };
    const r = regymWorkout([shorter, inGymA[1]], inGymB);
    expect(r.kept).toEqual([shorter.slot]);
    expect(r.workout[0]).toBe(shorter);
  });

  it('een geruilde oefening blijft zoals hij is', () => {
    const swapped = { ...inGymA[0], swappedFrom: 'Seated Cable Row' };
    expect(regymWorkout([swapped], inGymB).kept).toEqual([swapped.slot]);
  });

  it('wisselen terug naar dezelfde sportschool verandert de gewichten niet', () => {
    const r = regymWorkout(inGymA, planWorkout([cable, bar], ctx('a')));
    expect(r.workout[0].rows.map((x) => x.weightKg)).toEqual(inGymA[0].rows.map((x) => x.weightKg));
  });
});

describe('gymSwitchLine', () => {
  it('zegt tijdens de training wat er gebeurt, zonder gedachtestreepjes', () => {
    const line = gymSwitchLine(true, 'Basic-Fit');
    expect(line).toContain('Je gedane sets blijven staan');
    expect(line).toContain('Basic-Fit');
    expect(line).not.toMatch(/[–—]/);
    expect(gymSwitchLine(false)).not.toContain('gedane');
  });
});
