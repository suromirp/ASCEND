import { HOST_MACHINE } from '../../../../data/exercises';
import { isRecord, isNum } from '../../../../utils/guards';
import { WARMUP_GEAR, type WarmupGear } from '../../../../data/strengthWarmup';
import { cleanRackLists, RACK_LIMITS } from '../../exercises/gymProfileEdit';
import { cleanWeightRanges, LEARNED_WEIGHT_LIMITS, cleanLearnedWeights, type WeightRange, type LearnedWeightList } from './weightLists';

export interface DumbbellRack {
  /** The lightest dumbbell, the step up to `upToKg`, the step above that and the heaviest. */
  startKg: number;
  stepKg: number;
  upToKg: number;
  thenStepKg: number;
  maxKg: number;
  /** Dumbbells of the series that this gym does not have. Absent: the series is complete. */
  offKg?: number[];
  /** Dumbbells beside the series. */
  extraKg?: number[];
}

export interface GymProfile {
  id: string;
  name: string;
  /** Empty bars, heaviest first. */
  barsKg: number[];
  /** Plates that come in pairs, as many as you need of each. */
  platesKg: number[];
  dumbbells: DumbbellRack;
  /** The step of cables and machines with a weight stack. */
  stackStepKg: number;
  /** Own step for one exercise (by exercise id), over the one above. */
  exerciseStepKg?: Record<string, number>;
  /**
   * The weights of one cable or stack machine in this gym (by exercise id), typed in by you. The list goes before
   * everything ASCEND learns or estimates there.
   */
  exerciseWeightsKg?: Record<string, number[]>;
  /**
   * The same machine as ranges (start, end, step), together with the loose weights above as a union. `removedKg` are
   * weights of the range that the block does not have.
   */
  exerciseWeightRanges?: Record<string, WeightRange[]>;
  /**
   * Loose add-on weights (a plate or magnet) that you add to any weight of the block, for every cable and stack
   * machine in this gym. At most 3.
   */
  addOnKg?: number[];
  /** Own choice per machine, over that of the gym: a list replaces it, an empty list means none. */
  exerciseAddOnKg?: Record<string, number[]>;
  /**
   * The stands per machine (exercise id): weights that exist on that block in this gym because you used them. A key,
   * also with an empty list, means that it was read in, so what you took away does not come back. `only`: only these
   * stands. Absent: the list and range above hold.
   */
  exerciseStandsKg?: Record<string, LearnedWeightList>;
  /**
   * There are safety arms or a rack with catches, so going to the limit is allowed, also with a bar on your chest or
   * shoulders (spotter.ts). Absent: there are none.
   */
  spotterRack?: boolean;
  /**
   * The gear for the warm-up in this gym. Absent: the default, without a resistance band; an empty list: only
   * dumbbells and body weight.
   */
  warmupGear?: WarmupGear[];
  /** Per place of the warm-up the exercise you chose with Ruilen (place id to exercise id). */
  warmupPicks?: Record<string, string>;
  /**
   * Own weight and way of loading of a machine with plates in this gym (exercise id). Only forward: every change is a
   * new entry with a date, and a log reads the entry of its day (gymDevice.ts). Absent: the total, without own
   * weight.
   */
  exerciseMachine?: Record<string, MachineSetup[]>;
}

/**
 * How a machine with plates is loaded, from `since`. `baseKg`: the own or starting weight that is in the number (per
 * side: of one side). `loading`: with 'total' and 'per_side' both sides carry the same and only the number differs,
 * the two together or one of them. With 'one_total' the plates hang anywhere and the number is all of them.
 * `twoSides`: what "2 kanten" gives back to somebody who wrote one side before 'one_total'.
 */
export type MachineLoading = 'total' | 'per_side' | 'one_total';
export interface MachineSetup {
  since: string;
  baseKg?: number;
  loading?: MachineLoading;
  twoSides?: 'per_side';
}

export const MACHINE_SETUP_LIMITS = { maxBaseKg: 200, maxEntries: 12 };

export const isOneTotal = (setup: Pick<MachineSetup, 'loading'> | undefined): boolean => setup?.loading === 'one_total';

/** How much load one number in the row is: twice when you write one side. */
export const loadFactor = (setup: Pick<MachineSetup, 'loading'> | undefined): number => (setup?.loading === 'per_side' ? 2 : 1);

/**
 * The newest rule of this machine, for what comes next. Without one of its own it takes the own weight of the machine
 * it stands on, of both sides together. A logged training never reads this: it keeps what its own rule said.
 */
export function machineSetupOf(profile: GymProfile | undefined, exerciseId: string): MachineSetup | undefined {
  const own = profile?.exerciseMachine?.[exerciseId]?.at(-1);
  const host = own ? undefined : profile?.exerciseMachine?.[HOST_MACHINE[exerciseId] ?? '']?.at(-1);
  if (!host?.baseKg) return own;
  return { since: host.since, baseKg: host.loading === 'per_side' ? host.baseKg * 2 : host.baseKg };
}

/** How often one plate of the list counts in the number: a pair, unless you write one side or hang them anywhere. */
export const platesInNumber = (setup: Pick<MachineSetup, 'loading'> | undefined): 1 | 2 => (setup?.loading === 'per_side' || isOneTotal(setup) ? 1 : 2);

// A log reads the entry of its day, and only its load factor. So above the limit only an entry goes that says the same
// as the one before it; an entry that changes how older trainings read always stays.
function withinLimit(list: MachineSetup[]): MachineSetup[] {
  const out = [...list];
  while (out.length > MACHINE_SETUP_LIMITS.maxEntries) {
    const same = out.findIndex((s, i) => i < out.length - 1 && loadFactor(s) === loadFactor(out[i - 1]));
    if (same < 0) break;
    out.splice(same, 1);
  }
  return out;
}

const MACHINE_LOADINGS: readonly MachineLoading[] = ['total', 'per_side', 'one_total'];

// Entries that may be stored: a valid date, own weight within the limit, ascending by date, one per day (the last
// counts), at most twelve (`withinLimit`). Undefined when nothing usable is there.
function cleanMachineSetups(raw: unknown): MachineSetup[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const byDay = new Map<string, MachineSetup>();
  for (const r of raw) {
    if (!isRecord(r) || typeof r.since !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.since)) continue;
    const loading = MACHINE_LOADINGS.find((l) => l === r.loading);
    const twoSides = loading === 'one_total' && r.twoSides === 'per_side';
    // The own weight of both sides together, where it was that of one side before.
    const maxKg = MACHINE_SETUP_LIMITS.maxBaseKg * (twoSides ? 2 : 1);
    const baseKg = isNum(r.baseKg) && r.baseKg > 0 && r.baseKg <= maxKg ? Math.round(r.baseKg * 100) / 100 : undefined;
    byDay.set(r.since, { since: r.since, ...(baseKg !== undefined ? { baseKg } : {}), ...(loading ? { loading } : {}), ...(twoSides ? { twoSides: 'per_side' } : {}) });
  }
  const list = withinLimit([...byDay.values()].sort((a, b) => a.since.localeCompare(b.since)));
  return list.length > 0 ? list : undefined;
}

const DEFAULT_PROFILE_ID = 'standaard';

export const DEFAULT_PROFILE: GymProfile = {
  id: DEFAULT_PROFILE_ID,
  name: 'Mijn sportschool',
  barsKg: [20, 15],
  platesKg: [1.25, 2.5, 5, 10, 15, 20, 25],
  dumbbells: { startKg: 2, stepKg: 2, upToKg: 10, thenStepKg: 2.5, maxKg: 50 },
  stackStepKg: 5,
};

function weightList(raw: unknown, min: number, max: number, maxCount: number): number[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = [...new Set(raw.filter(isNum).filter((n) => n >= min && n <= max).map((n) => Math.round(n * 100) / 100))];
  return list.length > 0 && list.length <= maxCount ? list : undefined;
}

function stepValue(raw: unknown, fallback: number): number {
  return isNum(raw) && raw >= 0.25 && raw <= 50 ? Math.round(raw * 100) / 100 : fallback;
}

function normalizeRack(raw: unknown): DumbbellRack {
  const d = DEFAULT_PROFILE.dumbbells;
  const r = isRecord(raw) ? raw : {};
  const startKg = isNum(r.startKg) && r.startKg >= 0.5 && r.startKg <= 20 ? Math.round(r.startKg * 100) / 100 : d.startKg;
  const stepKg = stepValue(r.stepKg, d.stepKg);
  const thenStepKg = stepValue(r.thenStepKg, d.thenStepKg);
  const upToKg = isNum(r.upToKg) && r.upToKg >= startKg && r.upToKg <= 100 ? r.upToKg : Math.max(d.upToKg, startKg);
  const maxKg = isNum(r.maxKg) && r.maxKg >= upToKg && r.maxKg <= 200 ? r.maxKg : Math.max(d.maxKg, upToKg);
  const list = (v: unknown) => weightList(v, RACK_LIMITS.startMin, RACK_LIMITS.maxMax, RACK_LIMITS.maxCount);
  const [offKg, extraKg] = [list(r.offKg), list(r.extraKg)];
  return cleanRackLists({ startKg, stepKg, upToKg, thenStepKg, maxKg, ...(offKg ? { offKg } : {}), ...(extraKg ? { extraKg } : {}) });
}

/** Limits of a loose add-on weight (a plate or magnet added to the block). */
export const ADD_ON_LIMITS = { minKg: 0.25, maxKg: 25, maxCount: 3 };

/**
 * Add-on weights that may be stored: within the limits, without doubles, ascending, at most three (the lightest).
 * Undefined when nothing usable is there.
 */
export function cleanAddOns(raw: unknown): number[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const { minKg, maxKg, maxCount } = ADD_ON_LIMITS;
  const list = [...new Set(raw.filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= minKg && n <= maxKg).map((n) => Math.round(n * 100) / 100))].sort((a, b) => a - b);
  return list.length > 0 ? list.slice(0, maxCount) : undefined;
}

/** The choice of a machine: an empty list means no add-on weight; undefined means as in the gym. */
export function cleanAddOnOverride(raw: unknown): number[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.length === 0 ? [] : cleanAddOns(raw);
}

// The gear and the choices of the warm-up: known values, without doubles, in a fixed order. A list with only rubbish
// falls away (then the default holds); an empty list stays empty.
function cleanWarmupFields(raw: Record<string, unknown>): Pick<GymProfile, 'warmupGear' | 'warmupPicks'> {
  const out: Pick<GymProfile, 'warmupGear' | 'warmupPicks'> = {};
  if (Array.isArray(raw.warmupGear)) {
    const gear = WARMUP_GEAR.filter((g) => (raw.warmupGear as unknown[]).includes(g));
    if (gear.length > 0 || raw.warmupGear.length === 0) out.warmupGear = gear;
  }
  if (isRecord(raw.warmupPicks)) {
    const entries = Object.entries(raw.warmupPicks)
      .filter((e): e is [string, string] => e[0].length > 0 && e[0].length <= 40 && typeof e[1] === 'string' && e[1].length > 0 && e[1].length <= 60)
      .slice(0, 20);
    if (entries.length > 0) out.warmupPicks = Object.fromEntries(entries);
  }
  return out;
}

/** A profile that can be stored, or nothing. */
export function normalizeProfile(raw: unknown): GymProfile | undefined {
  if (!isRecord(raw) || typeof raw.id !== 'string' || raw.id.trim() === '' || raw.id.length > 40) return undefined;
  const bars = weightList(raw.barsKg, 1, 40, 6)?.sort((a, b) => b - a);
  const plates = weightList(raw.platesKg, 0.25, 50, 12)?.sort((a, b) => a - b);
  let exerciseStepKg: Record<string, number> | undefined;
  if (isRecord(raw.exerciseStepKg)) {
    const entries = Object.entries(raw.exerciseStepKg).filter((e): e is [string, number] => e[0].length <= 60 && isNum(e[1]) && e[1] >= 0.25 && e[1] <= 50);
    if (entries.length > 0) exerciseStepKg = Object.fromEntries(entries);
  }
  let exerciseWeightsKg: Record<string, number[]> | undefined;
  if (isRecord(raw.exerciseWeightsKg)) {
    const entries = Object.entries(raw.exerciseWeightsKg)
      .filter(([id]) => id.length > 0 && id.length <= 60)
      .map(([id, list]): [string, number[] | undefined] => [id, weightList(list, 0.25, 500, 40)?.sort((a, b) => a - b)])
      .filter((e): e is [string, number[]] => !!e[1])
      .slice(0, 100);
    if (entries.length > 0) exerciseWeightsKg = Object.fromEntries(entries);
  }
  let exerciseWeightRanges: Record<string, WeightRange[]> | undefined;
  if (isRecord(raw.exerciseWeightRanges)) {
    const entries = Object.entries(raw.exerciseWeightRanges)
      .filter(([id]) => id.length > 0 && id.length <= 60)
      .map(([id, list]): [string, WeightRange[] | undefined] => [id, cleanWeightRanges(list)])
      .filter((e): e is [string, WeightRange[]] => !!e[1])
      .slice(0, 100);
    if (entries.length > 0) exerciseWeightRanges = Object.fromEntries(entries);
  }
  let exerciseStandsKg: Record<string, LearnedWeightList> | undefined;
  if (isRecord(raw.exerciseStandsKg)) {
    const entries = Object.entries(raw.exerciseStandsKg)
      .filter(([id]) => id.length > 0 && id.length <= 60)
      .map(([id, v]): [string, LearnedWeightList | undefined] => [id, cleanLearnedWeights(v)])
      .filter((e): e is [string, LearnedWeightList] => !!e[1])
      .slice(0, LEARNED_WEIGHT_LIMITS.maxExercises);
    if (entries.length > 0) exerciseStandsKg = Object.fromEntries(entries);
  }
  const addOnKg = cleanAddOns(raw.addOnKg);
  let exerciseAddOnKg: Record<string, number[]> | undefined;
  if (isRecord(raw.exerciseAddOnKg)) {
    const entries = Object.entries(raw.exerciseAddOnKg)
      .filter(([id]) => id.length > 0 && id.length <= 60)
      .map(([id, list]): [string, number[] | undefined] => [id, cleanAddOnOverride(list)])
      .filter((e): e is [string, number[]] => !!e[1])
      .slice(0, 100);
    if (entries.length > 0) exerciseAddOnKg = Object.fromEntries(entries);
  }
  let exerciseMachine: Record<string, MachineSetup[]> | undefined;
  if (isRecord(raw.exerciseMachine)) {
    const entries = Object.entries(raw.exerciseMachine)
      .filter(([id]) => id.length > 0 && id.length <= 60)
      .map(([id, list]): [string, MachineSetup[] | undefined] => [id, cleanMachineSetups(list)])
      .filter((e): e is [string, MachineSetup[]] => !!e[1])
      .slice(0, 100);
    if (entries.length > 0) exerciseMachine = Object.fromEntries(entries);
  }
  return {
    id: raw.id,
    name: typeof raw.name === 'string' && raw.name.trim() !== '' ? raw.name.trim().slice(0, 40) : DEFAULT_PROFILE.name,
    barsKg: bars ?? DEFAULT_PROFILE.barsKg,
    platesKg: plates ?? DEFAULT_PROFILE.platesKg,
    dumbbells: normalizeRack(raw.dumbbells),
    stackStepKg: stepValue(raw.stackStepKg, DEFAULT_PROFILE.stackStepKg),
    ...(exerciseStepKg ? { exerciseStepKg } : {}),
    ...(exerciseWeightsKg ? { exerciseWeightsKg } : {}),
    ...(exerciseWeightRanges ? { exerciseWeightRanges } : {}),
    ...(exerciseStandsKg ? { exerciseStandsKg } : {}),
    ...(addOnKg ? { addOnKg } : {}),
    ...(exerciseAddOnKg ? { exerciseAddOnKg } : {}),
    ...(raw.spotterRack === true ? { spotterRack: true } : {}),
    ...cleanWarmupFields(raw),
    ...(exerciseMachine ? { exerciseMachine } : {}),
  };
}
