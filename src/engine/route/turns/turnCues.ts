// From the hints of the route planner to the few cues you hear: nothing for straight on or a
// bend without a choice, and two turns close together are one cue.

import type { CueKey, TurnCue, TurnHint, TurnLine, TurnSide } from '../../../models/turnCue';
import { cumulative } from '../routeGeometry';

// Below this a turn feels like straight on. A fork is always a choice, whatever its angle.
export const MIN_TURN_DEG = 40;
// Turns this close together leave no room for a second cue: it sounds up to 45 m before its turn.
const JOIN_TURNS_M = 45;

type Move = TurnSide | 'around';

export function moveOf(hint: TurnHint): Move | undefined {
  if (hint.kind === 'straight') return undefined;
  if (hint.kind === 'around') return 'around';
  if (hint.kind === 'keep') return hint.side;
  if (Math.abs(hint.angle) < MIN_TURN_DEG) return undefined;
  if (hint.kind === 'roundabout') return hint.angle < 0 ? 'left' : 'right';
  return hint.side;
}

export function turnCues(line: TurnLine): TurnCue[] {
  const along = cumulative(line.points);
  const cues: TurnCue[] = [];
  for (const hint of [...line.hints].sort((a, b) => a.at - b.at)) {
    const move = moveOf(hint);
    const atM = along[hint.at];
    if (move === undefined || atM === undefined) continue;
    const last = cues[cues.length - 1];
    // Only a single turn takes a second one: three words are too many to remember.
    if (last && move !== 'around' && (last.key === 'left' || last.key === 'right') && atM - last.atM <= JOIN_TURNS_M) {
      last.key = `${last.key}-${move}` as CueKey;
      last.lastM = atM;
    } else cues.push({ key: move, atM, lastM: atM });
  }
  return cues;
}
