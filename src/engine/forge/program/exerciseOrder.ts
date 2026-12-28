// The order of the exercises within a training. The most important big exercise opens, while you are fresh. After it
// two exercises for the same muscles do not stand next to each other as long as something else can go in between, a
// small muscle never tires before a big exercise that needs it, and further the big exercises and the emphasis go
// first. Deterministic: with an equal cost the order it was given.

import { loadMusclesOf } from '../../../data/loadMuscles';
import type { Exercise } from '../../../models/exercise';
import { muscleShare } from '../session/muscleShare';
import { COMPOUND } from './fillWeek';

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
/** A small exercise before a big one it does not tire: worth it between two presses, not for a muscle that only helps. */
const COST_SMALL_FIRST = 60;
/** Per place an exercise of the emphasis waits for one that is not. */
const COST_EMPHASIS_WAITS = 3;
const COST_OTHER_ORDER = 1;
/** Above this many exercises the order stays as it was given, so the count of possible orders stays small. */
const MAX_EXERCISES = 12;

export interface OrderItem {
  exercise: Exercise;
  /** Of a muscle group with the emphasis. */
  emphasis: boolean;
}

const isBig = (e: Exercise): boolean => COMPOUND.has(e.pattern);
const neighbourCost = (a: Exercise, b: Exercise): number => (isBig(a) && isBig(b) ? COST_NEIGHBOUR : COST_SMALL_NEIGHBOUR) * Math.max(muscleShare(a, b), muscleShare(b, a));

function tiresHelper(small: Exercise, big: Exercise): boolean {
  const needed = loadMusclesOf(big);
  return loadMusclesOf(small).primary.some((m) => needed.primary.includes(m) || needed.secondary.includes(m));
}

// What it costs that `first` stands somewhere before `later`; `swapped` when it was given the other way round.
function beforeCost(first: OrderItem, later: OrderItem, swapped: boolean): number {
  const smallFirst = !isBig(first.exercise) && isBig(later.exercise);
  return (smallFirst ? COST_SMALL_FIRST + (tiresHelper(first.exercise, later.exercise) ? COST_TIRED_HELPER : 0) : 0)
    + (later.emphasis && !first.emphasis ? COST_EMPHASIS_WAITS : 0)
    + (swapped ? COST_OTHER_ORDER + (isBig(first.exercise) && isBig(later.exercise) && muscleShare(first.exercise, later.exercise) === 1 ? COST_SAME_MUSCLE_SWAPPED : 0) : 0);
}

/**
 * The items in the order you do them. `items` come in order of importance; the first big exercise stays the first.
 * It tries every order through the sets of exercises already placed, so the outcome is the best one and not a guess.
 */
export function exerciseOrder<T extends OrderItem>(items: readonly T[]): T[] {
  const n = items.length;
  if (n < 2 || n > MAX_EXERCISES) return [...items];
  const start = Math.max(0, items.findIndex((x) => isBig(x.exercise)));
  const before = items.map((a, i) => items.map((b, j) => (i === j ? 0 : beforeCost(a, b, i > j))));
  const beside = items.map((a) => items.map((b) => neighbourCost(a.exercise, b.exercise)));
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
        const cost = path.cost + beside[last][i] + path.order.reduce((sum, p) => sum + before[p][i], 0);
        const to = (set | (1 << i)) * n + i;
        const known = next.get(to);
        if (!known || cost < known.cost) next.set(to, { cost, order: [...path.order, i] });
      }
    }
    paths = next;
  }
  const best = [...paths.values()].reduce((a, b) => (b.cost < a.cost ? b : a));
  return best.order.map((i) => items[i]);
}
