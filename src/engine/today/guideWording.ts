// The fixed texts of the training guide say "je tocht", which is only true when the goal is a trek. Without a trek
// they say "je doel". The guide data itself stays as it is.

import type { TrainingDayGuide } from '../../data/trainingGuide';

const SWAPS: readonly [RegExp, string][] = [
  [/\bop je tocht\b/g, 'bij je doel'],
  [/\bje bergtocht\b/g, 'je doel'],
  [/\bje tocht\b/g, 'je doel'],
];

export function goalWords(text: string): string {
  return SWAPS.reduce((t, [from, to]) => t.replace(from, to), text);
}

function walk<T>(value: T): T {
  if (typeof value === 'string') return goalWords(value) as T;
  if (Array.isArray(value)) return value.map(walk) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, k === 'url' ? v : walk(v)])) as T;
  }
  return value;
}

export function guideForGoal(guide: TrainingDayGuide | undefined, hasTrek: boolean): TrainingDayGuide | undefined {
  return guide && !hasTrek ? walk(guide) : guide;
}
