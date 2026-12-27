// The climb the loop on screen cannot give, as equal option tiles on the route screen: here with less climbing, a place
// further away that does have it, and later. Pure: it decides what stands there and changes nothing.

import type { AscentAskView } from '../running/ascentAsk';
import type { ClimbPlace } from './startPlaces';

export interface ClimbTiles {
  /** What the loop gives against what the training asks, or what it asks after Akkoord. */
  line: { kind: 'short'; got: number; asked: number } | { kind: 'lowered'; from: number; to: number };
  /** "Hier, met minder klimmen": the existing proposal, or chosen with "Terugzetten". */
  here?: { chosen: boolean; from: number; to: number };
  places: ClimbPlace[];
  /** "Niet nu": only while the proposal is open. */
  later: boolean;
}

/**
 * `short`: the loop on screen gives clearly less climb than the training now asks, `got` of `asked` metres. `places`
 * show whenever it is short, also after "Niet nu" and without an open proposal, but not with leg pain (the Briefing then
 * offers the flat version). Nothing to choose gives no tiles.
 */
export function climbTiles(i: { view: AscentAskView | undefined; short: boolean; got: number; asked: number; places: readonly ClimbPlace[]; pain: boolean }): ClimbTiles | undefined {
  const { view, short, got, asked } = i;
  const places = short && !i.pain ? [...i.places] : [];
  const here = view ? { chosen: view.kind === 'lowered', from: view.from, to: view.to } : undefined;
  if (!short) return view?.kind === 'lowered' && here ? { line: { kind: 'lowered', from: view.from, to: view.to }, here, places, later: false } : undefined;
  if (!here && places.length === 0) return undefined;
  return { line: { kind: 'short', got, asked }, ...(here ? { here } : {}), places, later: view?.kind === 'offer' };
}

/**
 * The place tiles in sight. In the half panel there is one row of at most two tiles, so beside "Hier" only the best
 * place, and none once "Hier" is chosen and takes the row; the rest waits in the open panel.
 */
export function placesShown(tiles: ClimbTiles, open: boolean): ClimbPlace[] {
  if (open) return tiles.places;
  return tiles.places.slice(0, tiles.here ? (tiles.here.chosen ? 0 : 1) : 2);
}
