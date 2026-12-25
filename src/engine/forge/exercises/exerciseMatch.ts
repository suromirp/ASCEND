// A name matches only when it is, after tidying, exactly the name or an alias of one exercise. A name that fits two
// or none gives nothing: volume and progression read from this, so no answer is better than a wrong one.

import { EXERCISES } from '../../../data/exercises';

/**
 * MacroFactor writes a superset as "Hanging Leg Raise ∈ SS1". That code says which superset the exercise belongs to,
 * not what it is, so it leaves the name.
 */
export function cleanExerciseName(name: string): string {
  return name.replace(/\s*[\u2208\u220A]\s*SS\s*\d+\b.*$/i, '').trim();
}

/** "BARBELL  BACK-SQUAT." becomes "barbell back squat", and "45° Incline" becomes "45 incline". */
export function normalizeExerciseName(name: string): string {
  return cleanExerciseName(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’‘ʼ`´]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const AMBIGUOUS = Symbol('ambiguous');
let index: Map<string, string | typeof AMBIGUOUS> | undefined;

function buildIndex(): Map<string, string | typeof AMBIGUOUS> {
  const map = new Map<string, string | typeof AMBIGUOUS>();
  for (const exercise of EXERCISES) {
    for (const key of new Set([exercise.name, ...exercise.aliases].map(normalizeExerciseName))) {
      const known = map.get(key);
      map.set(key, known === undefined || known === exercise.id ? exercise.id : AMBIGUOUS);
    }
  }
  return map;
}

function lookup(key: string): string | undefined {
  index ??= buildIndex();
  const found = index.get(key);
  return found === undefined || found === AMBIGUOUS ? undefined : found;
}

/** "Back Squat (Barbell)", the way some exports write it, is also read as "Barbell Back Squat". */
export function matchExercise(name: string): string | undefined {
  const direct = lookup(normalizeExerciseName(name));
  if (direct) return direct;
  const bracket = cleanExerciseName(name).match(/^(.*?)\s*\(([^)]*)\)$/);
  if (!bracket) return undefined;
  return lookup(normalizeExerciseName(`${bracket[2]} ${bracket[1]}`));
}
