import type { Exercise } from '../../../../models/exercise';
import type { WarmKind } from '../../session/warmup';
import type { ResolvedStrengthSettings } from '../strengthSettings/strengthSettingsShape';
import { externalFromLoad, loadFromExternal, nearestIndex, type Candidate } from '../strengthWeights';

export interface WarmupSet {
  weightKg: number;
  reps: number;
}

const NO_WARMUP_PATTERNS = new Set(['isolation_arm', 'isolation_shoulder', 'isolation_leg', 'calf', 'shin', 'core', 'hip']);

/** A weight that needs no warm-up: the empty bar plus 10 kg, or 10 kg without a bar. */
export function isLightWeight(exercise: Exercise | undefined, weightKg: number, barKg: number): boolean {
  return exercise?.resistance === 'barbell' ? weightKg <= barKg + 10 : weightKg <= 10;
}

// No warm-up sets when it is mostly your own body (pull-ups, dips), nor for the patterns that never warm up (arms,
// shoulders, legs on a machine, calves, shins, core, hips). A row or a hinge with a small share of the body, 8 to
// 40%, is a loaded lift and does get them.
function canWarmUp(settings: ResolvedStrengthSettings, exercise: Exercise | undefined, kind: WarmKind = 'full'): exercise is Exercise {
  if (settings.warmup === 'off' || !exercise || kind === 'none') return false;
  if (exercise.resistance === 'bodyweight' || exercise.resistance === 'assisted_bodyweight') return false;
  if (NO_WARMUP_PATTERNS.has(exercise.pattern)) return false;
  // One light set before an isolation exercise is not about body weight; for the rest it is.
  return kind === 'light' || (exercise.bodyweightFraction ?? 0) < 0.5;
}

interface WarmStep {
  // A share of the first working load, or of the estimated strength.
  pct: number;
  reps: number;
  of: 'work' | 'strength';
}

// The sets of a kind of warm-up, as shares. With no estimate (no history) the build-up is 50% x 8 and 80% x 3 of the
// working weight.
function warmupPlan(kind: WarmKind, settings: ResolvedStrengthSettings, hasStrength: boolean, heavy: boolean): WarmStep[] {
  if (kind === 'none') return [];
  if (kind === 'feel') return [{ pct: 0.65, reps: 5, of: 'work' }];
  if (kind === 'ramp') return [{ pct: 0.7, reps: 4, of: 'work' }];
  if (kind === 'light') return [{ pct: 0.5, reps: 8, of: 'work' }];
  if (settings.warmup === 'scheme') {
    // Percentages of the first working weight: 40, 60 and 80% for 5, 5 and 3.
    return [{ pct: 0.4, reps: 5, of: 'work' }, { pct: 0.6, reps: 5, of: 'work' }, { pct: 0.8, reps: 3, of: 'work' }];
  }
  if (!hasStrength) return [{ pct: 0.5, reps: 8, of: 'work' }, { pct: 0.8, reps: 3, of: 'work' }];
  // Smart: percentages of the estimated strength, so a heavier day gets heavier warm-up sets; only what lies under
  // the working weight stays. The reps only go down as the weight goes up: 40% x 8 and 58% x 4, and for a heavy
  // weight a light 27% x 10 in front.
  const plan: WarmStep[] = [{ pct: 0.4, reps: 8, of: 'strength' }, { pct: 0.58, reps: 4, of: 'strength' }];
  if (heavy) plan.unshift({ pct: 0.27, reps: 10, of: 'strength' });
  return plan;
}

/** The rows to show when the working weight is not known yet: they fill in as soon as set 1 gets a weight. */
export function warmupShapes(settings: ResolvedStrengthSettings, exercise: Exercise | undefined, kind: WarmKind): { share: number; reps: number }[] {
  if (!canWarmUp(settings, exercise, kind)) return [];
  return warmupPlan(kind, settings, false, false).map((p) => ({ share: p.pct, reps: p.reps }));
}

/**
 * KR-7. Nothing for a light weight, an isolation exercise or a load made of body weight. `kind` says how much: the
 * whole build-up for the first heavy exercise of a body part, one set after that (warmup.ts). Everything is counted
 * in load and turned into the weight on the bar or the stack at the end, so a row with a small share of the body (8%)
 * is not rounded as if it were all on the bar.
 */
export function warmupSets(
  settings: ResolvedStrengthSettings,
  exercise: Exercise | undefined,
  candidates: Candidate[],
  firstWeightKg: number,
  strengthKg: number | undefined,
  kind: WarmKind = 'full',
  bodyKg?: number,
  dumbbellTotal = false,
): WarmupSet[] {
  if (!canWarmUp(settings, exercise, kind)) return [];
  const bars = settings.profile.barsKg;
  const bar = exercise.resistance === 'barbell' ? Math.min(...candidates.map((c) => c.externalKg)) : 0;
  if (isLightWeight(exercise, dumbbellTotal ? firstWeightKg / 2 : firstWeightKg, bar)) return [];
  const heavy = exercise.resistance === 'barbell' && firstWeightKg > 3 * Math.max(...bars);
  return buildWarmups(warmupPlan(kind, settings, strengthKg !== undefined, heavy), exercise, candidates, firstWeightKg, strengthKg, bodyKg, dumbbellTotal);
}

/**
 * What was done earlier in the same training on the muscles of a heavy top set: the heaviest working weight on the
 * same movement (pattern), and on another movement that shares a main muscle.
 */
export interface DoneBefore {
  samePatternKg?: number;
  otherPatternKg?: number;
}

/** A cold full ladder for a heavy top set has this many steps (20, 60 and 80 before 105 kg). */
export const TOP_SET_LADDER = 3;
// A warm-up set is at least this share of the first working weight heavier than the one before it.
const WARMUP_MIN_STEP = 0.15;

/** Whether a warm-up set still warms something up: clearly lighter than the first work set and heavier than the one before. */
export function warmupStepCounts(kg: number, beforeKg: number | undefined, firstWeightKg: number): boolean {
  if (kg >= firstWeightKg * 0.92) return false;
  return beforeKg === undefined || (kg > beforeKg && kg - beforeKg >= WARMUP_MIN_STEP * firstWeightKg - 1e-9);
}
// Already on about the weight of the top set in the same movement: no warm-up set.
const SAME_WEIGHT_SHARE = 0.9;

/**
 * The warm-up for a heavy top set (0 or 1 in reserve, or to failure) on a compound exercise, sized to the jump from
 * what you already did to the top set.
 * - Cold, or the first exercise for these muscles: the empty bar (or a fifth of the weight), then about 57% and 76%
 *   of the top set, for 8, 5 and 3.
 * - Warm from the same movement: only the steps of about 60% and 80% that lie above what you did; none from 90% of
 *   the top set on.
 * - Warm from another movement on the same muscles: about 60% and 80% for 3 and 2 when the top set is heavier than
 *   what you just did, only the 80% step when not.
 */
export function topSetWarmups(
  settings: ResolvedStrengthSettings,
  exercise: Exercise | undefined,
  candidates: Candidate[],
  firstWeightKg: number,
  done: DoneBefore | undefined,
  bodyKg?: number,
  dumbbellTotal = false,
): WarmupSet[] {
  if (!canWarmUp(settings, exercise, 'full')) return [];
  const bar = exercise.resistance === 'barbell' ? Math.min(...candidates.map((c) => c.externalKg)) : 0;
  if (isLightWeight(exercise, dumbbellTotal ? firstWeightKg / 2 : firstWeightKg, bar)) return [];
  const jump: WarmStep[] = [{ pct: 0.6, reps: 3, of: 'work' }, { pct: 0.8, reps: 2, of: 'work' }];
  let plan: WarmStep[];
  if (done?.samePatternKg !== undefined) {
    if (done.samePatternKg >= SAME_WEIGHT_SHARE * firstWeightKg) return [];
    plan = jump.filter((p) => p.pct * firstWeightKg > done.samePatternKg! + 1e-9);
  } else if (done?.otherPatternKg !== undefined) {
    plan = firstWeightKg > done.otherPatternKg + 1e-9 ? jump : jump.slice(1);
  } else {
    plan = [0.2, 0.57, 0.76].map((pct, i) => ({ pct, reps: [8, 5, 3][i], of: 'work' as const }));
  }
  return buildWarmups(plan, exercise, candidates, firstWeightKg, undefined, bodyKg, dumbbellTotal);
}

function buildWarmups(plan: WarmStep[], exercise: Exercise, candidates: Candidate[], firstWeightKg: number, strengthKg: number | undefined, bodyKg: number | undefined, dumbbellTotal: boolean): WarmupSet[] {
  const firstLoad = loadFromExternal(exercise, firstWeightKg, bodyKg, dumbbellTotal) ?? firstWeightKg;
  const out: WarmupSet[] = [];
  for (const p of plan) {
    const load = p.pct * (p.of === 'strength' ? (strengthKg ?? firstLoad) : firstLoad);
    const external = externalFromLoad(exercise, load, bodyKg, -1, dumbbellTotal) ?? load;
    // A share of the body that is already more than the load: nothing to put on the bar.
    if (external <= 0) continue;
    const rounded = candidates[nearestIndex(candidates, external)].externalKg;
    // A step that barely adds weight warms nothing more up (the empty bar of 20, then 25 before 50 kg), so it is
    // skipped.
    if (!warmupStepCounts(rounded, out.at(-1)?.weightKg, firstWeightKg)) continue;
    // Never more reps than the set before it, whatever the plan above says.
    const reps = out.length > 0 ? Math.min(p.reps, out[out.length - 1].reps) : p.reps;
    out.push({ weightKg: rounded, reps });
  }
  return out;
}
