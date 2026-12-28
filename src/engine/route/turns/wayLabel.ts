// Where the label of another way stands on the map of a guided run: on its own grey line, clear of your route, of what
// lies over the map and of the other label.

import type { RoutePoint } from '../../../models/route';
import { toSegment } from './turnRequest';
import { pointAt } from './terrain';

interface ScreenSpot {
  x: number;
  y: number;
}

const FIRST_PX = 48;
const MOST_PX = 420;
const STEP_PX = 15;
// Half the label with some room around it.
const HALF_WIDTH_PX = 44;
const HALF_HEIGHT_PX = 24;

/** `open`: the free part of the map, and the places on it that are taken. Left out when the map is moved by hand. */
export interface OpenMap {
  left: number;
  right: number;
  top: number;
  bottom: number;
  taken: { left: number; right: number; top: number }[];
  at: (p: RoutePoint) => ScreenSpot;
}

function fits(spot: ScreenSpot, open: OpenMap): boolean {
  if (spot.x < open.left + HALF_WIDTH_PX || spot.x > open.right - HALF_WIDTH_PX || spot.y < open.top + HALF_HEIGHT_PX || spot.y > open.bottom - HALF_HEIGHT_PX) return false;
  // From there down to the sheet: the round buttons, and who made the map.
  return !open.taken.some((box) => spot.x > box.left - HALF_WIDTH_PX && spot.x < box.right + HALF_WIDTH_PX && spot.y > box.top - HALF_HEIGHT_PX);
}

/**
 * Metres along the way, or nothing when no part of it is in the open map. `others` are labels that stand there already,
 * `before` is where it stood: it stays there as long as it can, so that it does not walk away from your finger.
 */
export function wayLabelM(way: readonly RoutePoint[], steps: readonly number[], route: readonly RoutePoint[], metresPerPx: number, others: readonly RoutePoint[], open?: OpenMap, before?: number): number | undefined {
  const lengthM = steps[steps.length - 1];
  const clear = (p: RoutePoint) => Math.min(...route.slice(1).map((q, i) => toSegment(p, route[i], q))) / metresPerPx;
  let best: { m: number; clear: number } | undefined;
  const spots = Array.from({ length: Math.floor((MOST_PX - FIRST_PX) / STEP_PX) + 1 }, (_, i) => (FIRST_PX + i * STEP_PX) * metresPerPx).filter((m) => m < lengthM);
  for (const m of [...(before === undefined ? [] : [before]), ...(spots.length > 0 ? spots : [lengthM / 2])]) {
    const p = pointAt(way, steps, m);
    if (open && !fits(open.at(p), open)) continue;
    if (others.some((o) => toSegment(p, o, o) < 2 * HALF_WIDTH_PX * metresPerPx)) continue;
    const free = clear(p);
    if (free >= HALF_WIDTH_PX) return m;
    if (!best || free > best.clear) best = { m, clear: free };
  }
  // Beside your route all the way: then where it is furthest from it, but never on it.
  return best && best.clear >= HALF_HEIGHT_PX ? best.m : undefined;
}
