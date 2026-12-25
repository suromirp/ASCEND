// A movement points at an exercise (its drawing, else its muscle map) or has muscles of its own.

import { exerciseArt } from '../../../data/exerciseArt';
import { exerciseById } from '../../../data/exercises';
import type { WarmupMove } from '../../../data/strengthWarmup';
import type { MuscleMark } from '../muscles/muscleMap';
import { muscleMarks } from '../muscles/muscleMap';

export type WarmupArt =
  | { kind: 'oefening'; exerciseId: string; drawing: boolean }
  | { kind: 'spieren'; marks: MuscleMark[] };

export function warmupArt(move: WarmupMove): WarmupArt | undefined {
  if (move.art && exerciseById(move.art)) return { kind: 'oefening', exerciseId: move.art, drawing: !!exerciseArt(move.art) };
  if (move.muscles) {
    const marks = muscleMarks({ primary: move.muscles.primary, secondary: move.muscles.secondary ?? [] });
    if (marks.length > 0) return { kind: 'spieren', marks };
  }
  return undefined;
}
