// Turn cues while you run a loop. Silence means straight on, so only a real choice gives a cue.

import type { RoutePoint } from './route';

/** What the route planner says about one turn. `at` is the index of the point in the line. */
export interface TurnHint {
  at: number;
  kind: 'straight' | 'turn' | 'keep' | 'around' | 'roundabout';
  /** For a turn or a fork. A roundabout takes it from the angle, or when its place is known has it here, and none for straight on. */
  side?: 'left' | 'right';
  /** Degrees, left is negative. For a roundabout from the way in to the way out. */
  angle: number;
  /** Only for a roundabout whose place is known: how much further its last bend is, and the bend where you leave it. */
  untilM?: number;
  exit?: { at: number; side: 'left' | 'right' };
}

/** A roundabout on the map, as a circle. */
export interface Roundabout {
  lat: number;
  lon: number;
  radiusM: number;
}

export interface TurnLine {
  points: RoutePoint[];
  hints: TurnHint[];
  /** After a new route: the straight pieces from where you left your route to where you were then, in metres along the line. Nobody runs them. */
  jumps?: Jump[];
}
export interface Jump {
  fromM: number;
  toM: number;
}

/** 'busy': the service refuses or does not answer now, so waiting helps. 'none': it has no turns for this loop. */
export type TurnAnswer = { ok: true; line: TurnLine } | Failed;

/** A turn at a place on earth, from a source that knows the paths but not the line you follow. */
export interface NamedTurn extends Omit<TurnHint, 'at'> {
  lat: number;
  lon: number;
  /** The way you come from, in degrees from the north. */
  heading: number;
  /** For a roundabout: how far on you leave it. */
  lengthM: number;
  /** The source can answer in parts: which part, and how far along all parts together, without the gaps. */
  part: number;
  partM: number;
}

/** A point of a path, and whether you can go on there in another way. Unknown, where the source lost the way, counts as one. */
export interface PathPoint {
  lat: number;
  lon: number;
  choice: boolean;
  /** The path goes on from the point before this one. */
  joined: boolean;
}

interface Failed {
  ok: false;
  reason: 'offline' | 'busy' | 'none';
  /** It shut us out, so asking again soon only makes it worse. */
  shut?: true;
}
export type PathAnswer<T> = { ok: true; found: T[] } | Failed;

export type TurnSide = 'left' | 'right';
/** A roundabout ahead, and the place where you leave it. No dash: that joins two turns. */
export type RoundKey = 'roundLeft' | 'roundRight' | 'roundStraight' | 'exitLeft' | 'exitRight';
export type CueKey = TurnSide | 'left-left' | 'left-right' | 'right-left' | 'right-right' | 'around' | RoundKey;

/** One sound: a turn, or two that follow each other closely. In metres along the line. */
export interface TurnCue {
  key: CueKey;
  atM: number;
  /** The last turn this cue speaks of; the same as `atM` for a single turn. */
  lastM: number;
}

/** Everything a guided run can say. */
export type CueSound = CueKey | 'off' | 'wrongWay' | 'on' | 'lost' | 'end' | 'stop';
