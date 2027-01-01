// Whether the dot of a guided run stands on the route or on your own place. On the route it is steadier, but once you
// are clearly beside it the dot has to go with you. The cues have limits of their own and hear nothing of this.

export interface OwnPlace {
  /** The dot stands on your own place. */
  free: boolean;
  /** So many places in a row that say otherwise. */
  votes: number;
}
export const ON_LINE: OwnPlace = { free: false, votes: 0 };

// A phone says it is right to 4 m also beside houses and trees, and the line can lie on the other side of the street.
const LEAST_UNSURE_M = 12;
const CLEARLY = 1.6;
const OTHER_WAY_DEG = 40;
const VOTES = 3;

/** One new place: how far it is from the line, how sure, and how much you run another way than the line there. */
export function ownPlace(now: OwnPlace, { farM, accuracyM, turnDeg }: { farM: number; accuracyM?: number; turnDeg?: number }): OwnPlace {
  const unsure = Math.max(LEAST_UNSURE_M, accuracyM ?? 0);
  const away = farM > unsure * CLEARLY || (farM > unsure && turnDeg !== undefined && turnDeg > OTHER_WAY_DEG);
  // Back only when you are well within it, so that the dot never flickers between the two.
  const other = now.free ? farM < unsure * 0.8 : away;
  if (!other) return { free: now.free, votes: 0 };
  return now.votes + 1 >= VOTES ? { free: !now.free, votes: 0 } : { free: now.free, votes: now.votes + 1 };
}
