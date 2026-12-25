import { EXERCISES } from '../../../../data/exercises';
import { FAMILY_ONLY } from '../../../../data/exerciseFamilies';
import type { Exercise, MuscleGroup, Resistance } from '../../../../models/exercise';
import type { GymProfile } from '../../program/strengthSettings/gymProfile';
import { servesMuscle, topMuscles } from '../../muscles/muscleVolume';

/**
 * How well `e` can take the place of `current`: shared main muscles weigh most, then the same movement. Zero when
 * they share no main muscle.
 */
export function swapScore(current: Exercise, e: Exercise): number {
  // The main muscles from the heaviest list there is.
  const top = topMuscles(current);
  const eTop = topMuscles(e);
  const primary = eTop.filter((m) => top.includes(m)).length;
  if (primary === 0) return 0;
  // Helpers only count when they are no main muscle already. An exercise without primary muscles has its secondary
  // list as main list, and a shared muscle would count twice.
  const secondary = e.secondary.filter((m) => !eTop.includes(m) && (current.secondary.includes(m) || current.primary.includes(m))).length;
  return primary * 3 + secondary + (e.pattern === current.pattern ? 4 : 0) + (e.loadsLegs === current.loadsLegs ? 1 : 0);
}

// A real substitute: the same movement (family), with a short reason.
interface SwapChoice {
  exercise: Exercise;
  // The plain fact first: what is the same, then what differs.
  reason: string;
}

export interface SwapGroups {
  // Does the same; the first is the recommended choice.
  same: SwapChoice[];
  // The same main muscle, another movement.
  other: Exercise[];
}

const EQUIPMENT_TEXT: Record<Resistance, string> = {
  barbell: 'met een stang',
  dumbbell: 'met dumbbells',
  cable: 'aan de kabel',
  machine_stack: 'op een toestel',
  machine_plates: 'op een toestel met schijven',
  bodyweight: 'met je eigen gewicht',
  assisted_bodyweight: 'met hulp',
  pack_or_vest: 'met een rugzak of vest',
};

/** What a nuance says when the substitute has it (`on`) or lacks it (`off`). */
export const NUANCE_TEXT: Record<string, { on: string; off: string }> = {
  pause: { on: 'met een pauze', off: 'zonder pauze' },
  wide: { on: 'met een brede greep', off: 'zonder brede greep' },
  close: { on: 'met een smalle greep', off: 'zonder smalle greep' },
  low: { on: 'op een lage helling', off: 'zonder lage helling' },
  front: { on: 'met de last voor', off: 'met de last op je rug' },
  light: { on: 'met een lichtere last', off: 'met een zwaardere last' },
  single: { on: 'op één arm of been', off: 'op twee armen of benen' },
  underhand: { on: 'met onderhandse greep', off: 'met bovenhandse greep' },
  preacher: { on: 'met je armen op een steun', off: 'zonder steun voor je armen' },
  floor: { on: 'met een kleiner bereik', off: 'met een groter bereik' },
  step: { on: 'met een stap', off: 'zonder stap' },
  walking: { on: 'al lopend', off: 'op één plek' },
  elevated: { on: 'met je voet verhoogd', off: 'met je voet op de grond' },
  feet: { on: 'met je voeten verhoogd', off: 'met je voeten op de grond' },
  trap: { on: 'met een trapbar', off: 'met een rechte stang' },
  sumo: { on: 'met brede stand', off: 'met smalle stand' },
  quad: { on: 'meer voor je quadriceps', off: 'minder voor je quadriceps' },
  hinged: { on: 'met je romp voorovergebogen', off: 'zonder voorovergebogen romp' },
  legs: { on: 'met hulp van je benen', off: 'zonder hulp van je benen' },
  negative: { on: 'alleen het zakken', off: 'het hele bereik' },
  lying: { on: 'liggend', off: 'zittend' },
  frog: { on: 'met je voeten tegen elkaar', off: 'met je voeten naast elkaar' },
  y: { on: 'met je armen in een Y', off: 'met je armen langs je zij' },
  added: { on: 'met extra gewicht', off: 'zonder extra gewicht' },
};

const nuancesOf = (e: Exercise): string[] => e.nuance ?? [];

// The distance within one family: 1 for other equipment, 1 when only one of both is your own weight, and 1 per nuance
// only one of both has.
function swapDistance(current: Exercise, e: Exercise): number {
  const ownWeight = (x: Exercise) => x.resistance === 'bodyweight';
  const cn = nuancesOf(current);
  const en = nuancesOf(e);
  const differing = cn.filter((n) => !en.includes(n)).length + en.filter((n) => !cn.includes(n)).length;
  return (e.resistance !== current.resistance ? 1 : 0) + (ownWeight(e) !== ownWeight(current) ? 1 : 0) + differing;
}

export function swapReasonSame(current: Exercise, e: Exercise): string {
  const parts: string[] = [];
  if (e.resistance !== current.resistance) parts.push(EQUIPMENT_TEXT[e.resistance]);
  const cn = nuancesOf(current);
  const en = nuancesOf(e);
  for (const n of en) if (!cn.includes(n) && NUANCE_TEXT[n]) parts.push(NUANCE_TEXT[n].on);
  for (const n of cn) if (!en.includes(n) && NUANCE_TEXT[n]) parts.push(NUANCE_TEXT[n].off);
  return parts.length === 0 ? 'Zelfde beweging en spieren.' : `Zelfde beweging en spieren, ${parts.join(', ')}.`;
}

// Too hard for someone who just starts, although they need no weight.
export const ADVANCED = new Set(['nordic-curl', 'glute-ham-raise', 'reverse-nordic-curl', 'pistol-squat', 'muscle-up', 'negative-muscle-up']);

/** Whether the first steps of the light start with strength leave it out. A bar can also hide in an own weight exercise. */
export const tooSoonForLight = (e: Exercise): boolean => e.resistance === 'barbell' || /barbell/i.test(e.name) || ADVANCED.has(e.id);

/**
 * Two groups to swap to: first the same family, nearest first, then the rest that shares a main muscle, with `prefer`
 * as the tie-breaker. Never the exercise itself or one that is already in the training, and no barbell exercise
 * without a bar. A step from `FAMILY_ONLY` is only offered in the first group. `limit` counts over both groups. Forge
 * never swaps by itself. `light`: during the first steps of the light start with strength, no barbell, and what needs no
 * machine goes first.
 */
export function swapGroups(current: Exercise | undefined, profile: GymProfile, inTraining: string[] = [], limit = 8, prefer: readonly MuscleGroup[] = [], light = false): SwapGroups {
  if (!current) return { same: [], other: [] };
  const taken = new Set([current.id, ...inTraining]);
  const serves = (e: Exercise) => (prefer.some((m) => servesMuscle(e, m)) ? 0 : 1);
  const same: { e: Exercise; distance: number; order: number }[] = [];
  const other: { e: Exercise; score: number }[] = [];
  EXERCISES.forEach((e, order) => {
    if (taken.has(e.id)) return;
    if ((light && tooSoonForLight(e)) || (e.resistance === 'barbell' && profile.barsKg.length === 0)) return;
    const score = swapScore(current, e);
    if (score === 0) return;
    // A ladder step in an existing family is only a substitute for an exercise on the same ladder.
    if (current.family && e.family === current.family && (!FAMILY_ONLY.has(e.id) || current.ladder?.id === e.ladder?.id)) same.push({ e, distance: swapDistance(current, e), order });
    else if (!FAMILY_ONLY.has(e.id)) other.push({ e, score });
  });
  const machine = (e: Exercise) => (light && e.resistance !== 'dumbbell' && e.resistance !== 'bodyweight' ? 1 : 0);
  same.sort((a, b) => machine(a.e) - machine(b.e) || a.distance - b.distance || a.order - b.order);
  other.sort((a, b) => machine(a.e) - machine(b.e) || b.score - a.score || serves(a.e) - serves(b.e) || a.e.name.localeCompare(b.e.name));
  const first = same.slice(0, limit).map((s) => ({ exercise: s.e, reason: swapReasonSame(current, s.e) }));
  return { same: first, other: other.slice(0, Math.max(0, limit - first.length)).map((s) => s.e) };
}

/** Both groups in one list. */
export function swapOptions(current: Exercise | undefined, profile: GymProfile, inTraining: string[] = [], limit = 8, prefer: readonly MuscleGroup[] = []): Exercise[] {
  const g = swapGroups(current, profile, inTraining, limit, prefer);
  return [...g.same.map((s) => s.exercise), ...g.other];
}
