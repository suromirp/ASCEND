// Where the camera of the navigation map stands: over the whole loop, or close to you with the next turn in sight.

import type { RoutePoint } from '../../../models/route';
import { metersBetween } from '../routeGeometry';

const TILE_PX = 512;
// Metres in one pixel on the equator at zoom 0.
const METRES_PER_PX = 40_075_017 / TILE_PX;
export const metresPerPx = (lat: number, zoom: number): number => (METRES_PER_PX * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
const CLOSE = 16.75;
const FAR = 15.6;
const WHOLE_MAX = 16;
// A turn further away than this does not pull the camera back.
const LOOK_AHEAD_M = 220;
const ROOM_M = 25;

const x = (lon: number) => (lon + 180) / 360;
const y = (lat: number) => 0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI);
const latOf = (v: number) => (Math.atan(Math.exp((0.5 - v) * 2 * Math.PI)) * 360) / Math.PI - 90;

/** The whole loop in an open space of `width` by `height` pixels, north up. */
export function wholeCamera(points: readonly RoutePoint[], width: number, height: number): { center: RoutePoint; zoom: number } {
  const xs = points.map((p) => x(p.lon));
  const ys = points.map((p) => y(p.lat));
  const [west, east, north, south] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const fits = Math.min(Math.max(40, width) / Math.max(east - west, 1e-9), Math.max(40, height) / Math.max(south - north, 1e-9));
  return { center: { lat: latOf((north + south) / 2), lon: ((west + east) / 2) * 360 - 180 }, zoom: Math.min(WHOLE_MAX, Math.log2(fits / TILE_PX)) };
}

/** You and the place where the way back meets the line, `room` pixels apart at most. */
export function bothCamera(me: RoutePoint, line: RoutePoint, room: number): { center: RoutePoint; zoom: number } {
  const zoom = Math.log2((METRES_PER_PX * Math.cos((me.lat * Math.PI) / 180) * Math.max(40, room)) / (metersBetween(me, line) + ROOM_M));
  return { center: { lat: (me.lat + line.lat) / 2, lon: (me.lon + line.lon) / 2 }, zoom: Math.min(CLOSE, zoom) };
}

// By hand: from a whole village in the picture to a single crossing.
const NEAREST = 18.5;
const FARTHEST = 13;
const STEP = 0.7;

/** A size that you choose yourself, kept within what the map can show. */
export const chosenZoom = (zoom: number): number => Math.max(FARTHEST, Math.min(NEAREST, zoom));
/** 1: it cannot come closer, -1: not further away. */
export const zoomEnd = (zoom: number | undefined): 1 | -1 | 0 => (zoom === undefined ? 0 : zoom >= NEAREST ? 1 : zoom <= FARTHEST ? -1 : 0);
/** One tap on plus (1) or minus (-1). */
export const stepZoom = (zoom: number, step: 1 | -1): number => chosenZoom(zoom + step * STEP);

/** `abovePx`: the open map ahead of you. `turnM`: how far the next turn is. */
export function zoomFor(lat: number, abovePx: number, turnM: number | undefined): number {
  if (turnM === undefined || turnM > LOOK_AHEAD_M || abovePx <= 0) return CLOSE;
  const zoom = Math.log2((METRES_PER_PX * Math.cos((lat * Math.PI) / 180) * abovePx) / (Math.max(0, turnM) + ROOM_M));
  return Math.max(FAR, Math.min(CLOSE, zoom));
}
