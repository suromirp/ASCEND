// The order you do the exercises of a training in. The most important big exercise opens, while you are fresh. After it
// two big exercises for the same muscles do not stand next to each other as long as something else can go in between, and
// a small muscle never tires before a big exercise that needs it. Deterministic.
// A template keeps its exercises by importance (weekFromRules.ts), because shortening takes from the back. This order is
// only for doing them: put it on last, when the sets are known, and never store it in a template.

import { loadMusclesOf } from '../../../data/loadMuscles';
import type { Exercise } from '../../../models/exercise';
import type { ExercisePrescription } from '../../../models/training';
import { muscleShare } from '../session/muscleShare';
import { COMPOUND } from './fillWeek';
import { isGeneratedTemplateId } from './generatedTemplate';
import { exerciseKey } from './strengthHistory';

// Every step outweighs the ones below it for a training of normal length. The proportions are choices, not measured.
/** A small exercise before a big one that needs the same muscle: triceps before a chest press. */
const COST_TIRED_HELPER = 1000;
/**
 * Two big exercises for the same main muscle the other way round than given. Your history holds the fatigue of the usual
 * order (forgeCrossFatigue.ts), so this keeps the advised weights what they were.
 */
const COST_SAME_MUSCLE_SWAPPED = 200;
/** Two big exercises next to each other with a shared main muscle, times the share (a half when it only helps). */
const COST_NEIGHBOUR = 100;
/** The same when one of both is small: it costs less, so it never keeps two big ones together. */
const COST_SMALL_NEIGHBOUR = 25;
/** A small exercise while big ones are still to come, once: worth it between two presses, not for a muscle that only helps. */
const COST_SMALL_FIRST = 60;
const COST_OTHER_ORDER = 1;
/** Above this many exercises the order stays as it was given, so the count of possible orders stays small. */
const MAX_EXERCISES = 12;

const isBig = (e: Exercise): boolean => COMPOUND.has(e.pattern);
const neighbourCost = (a: Exercise, b: Exercise): number => (isBig(a) && isBig(b) ? COST_NEIGHBOUR : COST_SMALL_NEIGHBOUR) * Math.max(muscleShare(a, b), muscleShare(b, a));

function tiresHelper(small: Exercise, big: Exercise): boolean {
  const needed = loadMusclesOf(big);
  // The trunk holds you up in a squat and a hinge, also where the list of muscles does not name it.
  if (loadMusclesOf(small).primary.includes('core') && (big.pattern === 'squat' || big.pattern === 'hinge')) return true;
  return loadMusclesOf(small).primary.some((m) => needed.primary.includes(m) || needed.secondary.includes(m));
}

// What it costs that `first` stands somewhere before `later`; `swapped` when it was given the other way round.
function beforeCost(first: Exercise, later: Exercise, swapped: boolean): number {
  return (!isBig(first) && isBig(later) && tiresHelper(first, later) ? COST_TIRED_HELPER : 0)
    + (swapped ? COST_OTHER_ORDER + (isBig(first) && isBig(later) && muscleShare(first, later) === 1 ? COST_SAME_MUSCLE_SWAPPED : 0) : 0);
}

/**
 * The exercises in the order you do them, as places in `items`, which come in order of importance. The first big exercise
 * stays the first.
 * It tries every order through the sets of exercises already placed, so the outcome is the best one and not a guess.
 */
export function exerciseOrder(items: readonly Exercise[]): number[] {
  const n = items.length;
  if (n < 2 || n > MAX_EXERCISES) return items.map((_, i) => i);
  const start = Math.max(0, items.findIndex((x) => isBig(x)));
  const before = items.map((a, i) => items.map((b, j) => (i === j ? 0 : beforeCost(a, b, i > j))));
  const beside = items.map((a) => items.map((b) => neighbourCost(a, b)));
  const bigOnes = items.reduce((set, x, i) => (isBig(x) ? set | (1 << i) : set), 0);
  interface Path { cost: number; order: number[] }
  // Per set of placed exercises and the last one of them: the cheapest way there.
  let paths = new Map<number, Path>([[(1 << start) * n + start, { cost: 0, order: [start] }]]);
  for (let placed = 1; placed < n; placed++) {
    const next = new Map<number, Path>();
    for (const [key, path] of paths) {
      const set = Math.floor(key / n);
      const last = key % n;
      for (let i = 0; i < n; i++) {
        if (set & (1 << i)) continue;
        const early = !(bigOnes & (1 << i)) && (bigOnes & ~set) !== 0 ? COST_SMALL_FIRST : 0;
        const cost = path.cost + early + beside[last][i] + path.order.reduce((sum, p) => sum + before[p][i], 0);
        const to = (set | (1 << i)) * n + i;
        const known = next.get(to);
        if (!known || cost < known.cost) next.set(to, { cost, order: [...path.order, i] });
      }
    }
    paths = next;
  }
  const best = [...paths.values()].reduce((a, b) => (b.cost < a.cost ? b : a));
  return best.order;
}

/**
 * The slots of a training of the strength block in the order you do them. Any other training, or one with an exercise
 * without data, keeps its own order.
 */
export function inDoingOrder(templateId: string, slots: readonly ExercisePrescription[]): ExercisePrescription[] {
  const exercises = slots.flatMap((s) => exerciseKey(s.id, s.exerciseName).exercise ?? []);
  if (!isGeneratedTemplateId(templateId) || exercises.length !== slots.length) return [...slots];
  return exerciseOrder(exercises).map((i) => slots[i]);
}

/** The slots in a fixed order of ids; one that is not in it goes to the end. Without an order they stay as they are. */
export function inFixedOrder(slots: readonly ExercisePrescription[], order: readonly string[] | undefined): ExercisePrescription[] {
  if (!order) return [...slots];
  const place = (s: ExercisePrescription) => (order.includes(s.id) ? order.indexOf(s.id) : order.length);
  return [...slots].sort((a, b) => place(a) - place(b));
}
