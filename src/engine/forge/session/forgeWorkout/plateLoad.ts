import { HOST_MACHINE } from '../../../../data/exercises';
import type { Exercise } from '../../../../models/exercise';
import { isOneTotal, machineSetupOf, platesInNumber, type GymProfile, type MachineSetup } from '../../program/strengthSettings/gymProfile';
import { barFor } from '../../program/strengthWeights';
import { exerciseOf, type WorkoutExercise } from './workoutRow';
import { kgText } from './rowText';

export interface PlateLoad {
  barKg: number;
  // Per side, from the inside out (heaviest first). With `oneTotal` every plate there is.
  perSide: number[];
  // What could not be made with the plates, per side (0 when it fits).
  shortKg: number;
  // A machine where the side does not matter, with its own weight in the number.
  oneTotal?: { baseKg: number };
}

export interface PlateStep extends PlateLoad {
  // Per side, compared with the set before: what goes on and what comes off.
  add: number[];
  remove: number[];
}

const cents = (kg: number) => Math.round(kg * 100);

// No side is loaded beyond this; a typo like 2000 kg stops here instead of making the calculator count for seconds.
const MAX_SIDE_KG = 500;
// The same limit for all plates of a machine where the side does not matter.
const maxKgOf = (load: Pick<PlateLoad, 'oneTotal'>): number => (load.oneTotal ? 2 : 1) * MAX_SIDE_KG;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

// Fewest plates for every amount up to `targetKg`, in steps of the greatest common divisor of the plates, so that the
// table stays small.
function plateTable(targetKg: number, plates: number[], cap: number, maxKg: number) {
  const usable = plates.filter((p) => p <= cap + 1e-9).map(cents).filter((p) => p > 0);
  const unit = usable.reduce((g, p) => gcd(g, p), 0) || 1;
  const steps = usable.map((p) => p / unit).sort((a, b) => b - a);
  const top = Math.floor(cents(Math.min(targetKg, maxKg)) / unit);
  const best = new Array<number>(top + 1).fill(Infinity);
  const pick = new Array<number>(top + 1).fill(0);
  best[0] = 0;
  for (let t = 1; t <= top; t++) {
    for (const p of steps) {
      if (p <= t && best[t - p] + 1 < best[t]) {
        best[t] = best[t - p] + 1;
        pick[t] = p;
      }
    }
  }
  const read = (t: number) => {
    const out: number[] = [];
    for (let i = t; i > 0; i -= pick[i]) out.push((pick[i] * unit) / 100);
    return out.sort((x, y) => y - x);
  };
  return { unit, top, best, read };
}

// The fewest plates, none heavier than `cap`, that make the amount exactly, heaviest first. Undefined when it cannot
// be made.
function fewestPlates(amountKg: number, plates: number[], cap: number, maxKg: number): number[] | undefined {
  const target = cents(amountKg);
  if (target < 0 || amountKg > maxKg) return undefined;
  if (target === 0) return [];
  const table = plateTable(amountKg, plates, cap, maxKg);
  if (target % table.unit !== 0 || !Number.isFinite(table.best[table.top])) return undefined;
  return table.read(table.top);
}

// The heaviest amount not above `amountKg` the plates can make, with the fewest plates.
function closestPlates(amountKg: number, plates: number[], maxKg: number): { plates: number[]; madeKg: number } {
  const table = plateTable(amountKg, plates, Infinity, maxKg);
  for (let t = table.top; t > 0; t--) {
    if (Number.isFinite(table.best[t])) return { plates: table.read(t), madeKg: (t * table.unit) / 100 };
  }
  return { plates: [], madeKg: 0 };
}

export function usesPlates(exercise: Exercise | undefined): boolean {
  return exercise?.resistance === 'barbell' || exercise?.resistance === 'machine_plates';
}

const setupOf = (exercise: Exercise | undefined, profile: GymProfile): MachineSetup | undefined =>
  exercise?.resistance === 'machine_plates' ? machineSetupOf(profile, exercise.id) : undefined;

// The weight on one side: without the bar, without the own weight of a plate machine, and not halved when the number
// already is for one side or when the plates hang anywhere.
function sideKg(totalKg: number, barKg: number, exercise: Exercise | undefined, profile: GymProfile): number {
  const setup = setupOf(exercise, profile);
  return (totalKg - barKg - (setup?.baseKg ?? 0)) / platesInNumber(setup);
}

export function plateLoad(totalKg: number, exercise: Exercise | undefined, profile: GymProfile, barKg?: number): PlateLoad | undefined {
  if (!usesPlates(exercise) || !(totalKg > 0)) return undefined;
  const bar = exercise?.resistance === 'barbell' ? (barKg ?? barFor(profile, totalKg)) : 0;
  const side = sideKg(totalKg, bar, exercise, profile);
  const setup = setupOf(exercise, profile);
  const how = isOneTotal(setup) ? { oneTotal: { baseKg: setup?.baseKg ?? 0 } } : {};
  if (side < -1e-9) return { barKg: bar, perSide: [], shortKg: 0, ...how };
  // The heaviest weight not above the side that the plates can make.
  const made = closestPlates(side, profile.platesKg, maxKgOf(how));
  return { barKg: bar, perSide: made.plates, shortKg: Math.max(0, cents(side) - cents(made.madeKg)) / 100, ...how };
}

function diff(from: number[], to: number[]): { add: number[]; remove: number[] } {
  const left = [...from];
  const add: number[] = [];
  for (const p of to) {
    const i = left.findIndex((q) => Math.abs(q - p) < 1e-9);
    if (i >= 0) left.splice(i, 1);
    else add.push(p);
  }
  return { add, remove: left.sort((a, b) => b - a) };
}

/**
 * From the plates that are on the bar to a new weight with the fewest moves: plates come off from the outside, new
 * ones go on the outside, and a stack stays heaviest inside. 45 to 42.5 is the 2.5 off and a 1.25 on, not the whole
 * side again.
 */
export function nextLoad(previous: PlateLoad | undefined, totalKg: number, exercise: Exercise | undefined, profile: GymProfile): PlateStep | undefined {
  const fresh = plateLoad(totalKg, exercise, profile, previous?.barKg);
  if (!fresh) return undefined;
  if (!previous || fresh.shortKg > 0) return { ...fresh, add: fresh.perSide, remove: previous ? previous.perSide : [] };
  const side = sideKg(totalKg, fresh.barKg, exercise, profile);
  let best: { keep: number; add: number[]; moves: number; count: number } | undefined;
  for (let keep = previous.perSide.length; keep >= 0; keep--) {
    const kept = previous.perSide.slice(0, keep);
    const rest = side - kept.reduce((n, p) => n + p, 0);
    const cap = kept.length > 0 ? kept[kept.length - 1] : Infinity;
    const add = fewestPlates(rest, profile.platesKg, cap, maxKgOf(fresh));
    if (!add) continue;
    const moves = previous.perSide.length - keep + add.length;
    const count = keep + add.length;
    if (!best || moves < best.moves || (moves === best.moves && count < best.count)) best = { keep, add, moves, count };
  }
  if (!best) return { ...fresh, ...diff(previous.perSide, fresh.perSide) };
  return {
    ...fresh,
    perSide: [...previous.perSide.slice(0, best.keep), ...best.add],
    shortKg: 0,
    add: best.add,
    remove: previous.perSide.slice(best.keep).reverse(),
  };
}

/** The one bar of a bar exercise: the one of its first work set. Undefined without a bar. */
export function exerciseBar(ex: WorkoutExercise, profile: GymProfile): number | undefined {
  if (exerciseOf(ex)?.resistance !== 'barbell') return undefined;
  const first = ex.rows.find((r) => r.kind === 'work' && r.weightKg !== undefined) ?? ex.rows.find((r) => r.weightKg !== undefined);
  return barFor(profile, first?.weightKg);
}

/**
 * The loading of every row in order, each from the one before, with the bar of the first work set for all of them.
 * `left`: the plates that are still on the machine.
 */
export function plateSteps(ex: WorkoutExercise, profile: GymProfile, left?: PlateLoad): (PlateStep | undefined)[] {
  const exercise = exerciseOf(ex);
  if (!usesPlates(exercise)) return ex.rows.map(() => undefined);
  const bar = exerciseBar(ex, profile) ?? 0;
  let previous: PlateLoad | undefined = left ?? { barKg: bar, perSide: [], shortKg: 0 };
  return ex.rows.map((r) => {
    if (r.weightKg === undefined || r.weightKg <= 0) return undefined;
    // As you would load a bar: the fewest plates, heaviest inside. Fewer moves only when that gives no more plates.
    const fresh = plateLoad(r.weightKg, exercise, profile, previous?.barKg);
    const moved = nextLoad(previous, r.weightKg, exercise, profile);
    if (!fresh) return moved;
    const step: PlateStep = moved && moved.perSide.length <= fresh.perSide.length ? moved : { ...fresh, ...diff(previous?.perSide ?? [], fresh.perSide) };
    previous = step;
    return step;
  });
}

/**
 * What the exercise just before left on the same machine: the loading of its last ticked set. Only when the plates
 * count the same way for both.
 */
export function leftOnMachine(workout: WorkoutExercise[], ex: WorkoutExercise, profile: GymProfile): PlateLoad | undefined {
  const before = workout[workout.findIndex((e) => e.slot === ex.slot) - 1];
  if (!before || (HOST_MACHINE[ex.exerciseId] !== before.exerciseId && HOST_MACHINE[before.exerciseId] !== ex.exerciseId)) return undefined;
  if (isOneTotal(setupOf(exerciseOf(ex), profile)) !== isOneTotal(setupOf(exerciseOf(before), profile))) return undefined;
  const done = before.rows.reduce((at, r, i) => (r.done && (r.weightKg ?? 0) > 0 ? i : at), -1);
  return done < 0 ? undefined : plateSteps(before, profile)[done];
}

/** Whether the plates make the weight. Below the bar `plateLoad` gives no plates and nothing short, which is not a load. */
export const loadFits = (load: PlateLoad, totalKg: number): boolean => load.shortKg === 0 && load.barKg + (load.oneTotal?.baseKg ?? 0) <= totalKg;

/** "1 × 10, 1 × 2,5", counted per weight and heaviest first. */
export function plateList(plates: number[]): string {
  const counts = new Map<number, number>();
  for (const p of [...plates].sort((a, b) => b - a)) counts.set(p, (counts.get(p) ?? 0) + 1);
  return [...counts].map(([p, n]) => `${n} × ${kgText(p)}`).join(', ');
}
