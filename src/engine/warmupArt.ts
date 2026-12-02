// ASCEND: het plaatje bij een opwarmbeweging (I-270 stap 1, docs/beslissingen/2026-12-02-plaatjes-bij-opwarmen.md).
// Een beweging wijst naar een oefening uit de bibliotheek (haar tekening als die er is, anders haar spierkaart) of heeft
// eigen spieren voor de spierkaart. Zuiver en getest.

import { exerciseArt } from '../data/exerciseArt';
import { exerciseById } from '../data/exercises';
import type { WarmupMove } from '../data/strengthWarmup';
import type { MuscleMark } from './muscleMap';
import { muscleMarks } from './muscleMap';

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
