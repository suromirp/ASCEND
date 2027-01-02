// The hill a route starts at, from the list for the whole country (data/openPlaces/hills.json): its top and the foot of
// up to three ways up. Pure; the place stays on the phone.

import type { OpenHillRow } from '../../data/openPlaces/load';
import type { HillSpot, RoutePoint } from '../../models/route';
import { metersBetween } from './routeGeometry';

// A hill this close to the start is where you run; further away the way there would eat the time.
const HILL_NEAR_M = 1_000;
// About the same in degrees, so a row far away costs no sum.
const ROUGH_DEG = 0.03;

const point = (lat: number, lon: number): RoutePoint => ({ lat: lat / 100_000, lon: lon / 100_000 });

/** The hill with a foot nearest to the start, its feet in the order of the list. */
export function hillAt(rows: readonly OpenHillRow[], start: RoutePoint): HillSpot | undefined {
  let best: { spot: HillSpot; off: number } | undefined;
  for (const [lat, lon, feet] of rows) {
    if (Math.abs(lat / 100_000 - start.lat) > ROUGH_DEG || Math.abs(lon / 100_000 - start.lon) > ROUGH_DEG) continue;
    const spot = { top: point(lat, lon), feet: feet.map(([a, b]) => point(a, b)) };
    const off = Math.min(...spot.feet.map((f) => metersBetween(start, f)));
    if (off <= HILL_NEAR_M && (!best || off < best.off)) best = { spot, off };
  }
  if (!best) return undefined;
  // You go up from the foot you are at.
  const feet = [...best.spot.feet].sort((a, b) => metersBetween(start, a) - metersBetween(start, b));
  return { top: best.spot.top, feet: [feet[0], ...best.spot.feet.filter((f) => f !== feet[0])] };
}
