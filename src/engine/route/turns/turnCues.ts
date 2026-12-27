// From the hints of the route planner to the few cues you hear: nothing for straight on or a
// bend without a choice, and two turns close together are one cue.

import type { CueKey, RoundKey, TurnCue, TurnHint, TurnLine, TurnSide } from '../../../models/turnCue';
import { cumulative } from '../routeGeometry';

// Below this a turn feels like straight on. A fork is always a choice, whatever its angle.
export const MIN_TURN_DEG = 40;
// Turns this close together leave no room for a second cue: it sounds up to 45 m before its turn.
const JOIN_TURNS_M = 45;

// Closer to the first bend than this the exit is no moment of its own.
const LEAST_EXIT_M = 25;
const AROUND_DEG = 150;

type Move = TurnSide | 'around';

export function moveOf(hint: TurnHint): Move | undefined {
  if (hint.kind === 'straight') return undefined;
  if (hint.kind === 'around') return 'around';
  if (hint.kind === 'keep') return hint.side;
  // Its place is known, so the side is that of the line itself.
  if (hint.kind === 'roundabout' && hint.untilM !== undefined) return hint.side;
  if (Math.abs(hint.angle) < MIN_TURN_DEG) return undefined;
  if (hint.kind === 'roundabout') return Math.abs(hint.angle) > AROUND_DEG ? 'around' : hint.angle < 0 ? 'left' : 'right';
  return hint.side;
}

const ROUND: Record<TurnSide | 'straight', RoundKey> = { left: 'roundLeft', right: 'roundRight', straight: 'roundStraight' };

const exitCue = (side: TurnSide, atM: number): TurnCue => ({ key: side === 'left' ? 'exitLeft' : 'exitRight', atM, lastM: atM });

export function turnCues(line: TurnLine): TurnCue[] {
  const along = cumulative(line.points);
  const cues: TurnCue[] = [];
  for (const hint of [...line.hints].sort((a, b) => a.at - b.at)) {
    const move = moveOf(hint);
    const atM = along[hint.at];
    if (atM === undefined) continue;
    if (hint.kind === 'roundabout' && move !== 'around') {
      // Straight across is only worth a cue where the bends of the path would make you doubt.
      if (move === undefined && hint.untilM === undefined) continue;
      const exitM = hint.exit && along[hint.exit.at];
      const twice = exitM !== undefined && exitM - atM >= LEAST_EXIT_M;
      const before = cues[cues.length - 1];
      // Right behind another turn there is no room for a word of its own.
      if (move && before && (before.key === 'left' || before.key === 'right') && atM - before.atM <= JOIN_TURNS_M) {
        before.key = `${before.key}-${move}`;
        before.lastM = atM;
        if (twice && hint.exit) cues.push(exitCue(hint.exit.side, exitM));
        continue;
      }
      cues.push({ key: ROUND[move ?? 'straight'], atM, lastM: twice ? atM : atM + (hint.untilM ?? 0) });
      if (twice && hint.exit) cues.push(exitCue(hint.exit.side, exitM));
      continue;
    }
    if (move === undefined) continue;
    const last = cues[cues.length - 1];
    // Only a single turn takes a second one: three words are too many to remember.
    if (last && move !== 'around' && (last.key === 'left' || last.key === 'right') && atM - last.atM <= JOIN_TURNS_M) {
      last.key = `${last.key}-${move}` as CueKey;
      last.lastM = atM;
    } else cues.push({ key: move, atM, lastM: atM });
  }
  return cues;
}

/** For an installed app from before roundabouts: it knows only the turns. */
export function withoutRounds(cues: readonly TurnCue[]): TurnCue[] {
  return cues.flatMap((cue): TurnCue[] => (cue.key === 'roundStraight' ? [] : [{ ...cue, key: cue.key === 'roundLeft' || cue.key === 'exitLeft' ? 'left' : cue.key === 'roundRight' || cue.key === 'exitRight' ? 'right' : cue.key, lastM: cue.key.startsWith('round') ? cue.atM : cue.lastM }]));
}
