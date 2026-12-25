// Only for the text of a notice. Forge, logs and MacroFactor keep the English name (decision
// 2026-10-22-exercise-names-english.md).

import { exerciseById } from '../../../data/exercises';

// Matches the Dutch aliases that are in the data now. An exercise it misses keeps its own name in the notice.
const DUTCH = /(^|\s)(één|een|op|met|aan|naar|de|het|van|staand|liggend|hangend|zijwaarts|achterwaarts|langzame|wandelende|negatieve|extra)(\s|$)|kuitheffen|heffen|staan|bilbrug|beenpers|beenstrekken|heupabductie|heupadductie|bankdrukken|optrekken|rugstrekken|zijplank|steunhouding|reiken|roemeense|bulgaarse|spaanse|stang/i;

export function dutchExerciseAlias(id: string): string | undefined {
  return exerciseById(id)?.aliases.find((a) => DUTCH.test(a));
}

export function noticeExerciseName(id: string, fallback: string): string {
  return dutchExerciseAlias(id) ?? exerciseById(id)?.name ?? fallback;
}
