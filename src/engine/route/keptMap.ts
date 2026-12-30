// Which pieces of the map belong to the square around a place that is kept on the phone, and which kept square a place
// lies in. Only sums; the pieces themselves are in integrations/keptMap.ts.

import type { RoutePoint } from '../../models/route';

/** The side of the square. */
export const KEPT_SIDE_KM = 20;
// The deepest level the map has; closer in it is the same piece, drawn larger.
const DEEPEST = 14;
// This far around the square a piece that is missing is simply empty, as long as there is no internet.
const AROUND_KM = 60;
const KM_PER_DEG = 111.195;

export interface KeptArea {
  id: string;
  /** What you called it, or the place it lies around. Stays on this phone. */
  name: string;
  lat: number;
  lon: number;
  /** ISO time. */
  at: string;
  bytes: number;
  /** False while it is still coming in, or when it stopped halfway. */
  whole: boolean;
}

export interface MapPiece {
  z: number;
  x: number;
  y: number;
}

const RAD = Math.PI / 180;
const column = (lon: number, z: number) => ((lon + 180) / 360) * 2 ** z;
const row = (lat: number, z: number) => ((1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2) * 2 ** z;

function boxAround({ lat, lon }: Pick<RoutePoint, 'lat' | 'lon'>, halfKm: number) {
  const dLat = halfKm / KM_PER_DEG;
  const dLon = dLat / Math.cos(lat * RAD);
  return { south: lat - dLat, north: lat + dLat, west: lon - dLon, east: lon + dLon };
}

/** From the whole world down to the streets, so zooming out never shows a hole. */
export function piecesAround(place: Pick<RoutePoint, 'lat' | 'lon'>): MapPiece[] {
  const box = boxAround(place, KEPT_SIDE_KM / 2);
  const pieces: MapPiece[] = [];
  for (let z = 0; z <= DEEPEST; z++) {
    const most = 2 ** z - 1;
    const end = Math.min(most, Math.floor(row(box.south, z)));
    for (let x = Math.floor(column(box.west, z)); x <= Math.floor(column(box.east, z)); x++) {
      for (let y = Math.max(0, Math.floor(row(box.north, z))); y <= end; y++) pieces.push({ z, x: (x + most + 1) % (most + 1), y });
    }
  }
  return pieces;
}

function kmBetween(a: Pick<RoutePoint, 'lat' | 'lon'>, b: Pick<RoutePoint, 'lat' | 'lon'>) {
  return { north: Math.abs(a.lat - b.lat) * KM_PER_DEG, east: Math.abs(a.lon - b.lon) * KM_PER_DEG * Math.cos(a.lat * RAD) };
}

/** The whole kept square this place lies in. */
export const areaAt = (areas: readonly KeptArea[], place: Pick<RoutePoint, 'lat' | 'lon'>): KeptArea | undefined =>
  areas.find((a) => {
    const { north, east } = kmBetween(a, place);
    return a.whole && north <= KEPT_SIDE_KM / 2 && east <= KEPT_SIDE_KM / 2;
  });

/** Whether this piece lies in or beside a kept square, where a hole in the map is no fault. */
export function besideArea(areas: readonly KeptArea[], { z, x, y }: MapPiece): boolean {
  const n = 2 ** z;
  const lonOf = (at: number) => (at / n) * 360 - 180;
  const latOf = (at: number) => Math.atan(Math.sinh(Math.PI * (1 - (2 * at) / n))) / RAD;
  return areas.some((a) => {
    const box = boxAround(a, AROUND_KM);
    return a.whole && lonOf(x) <= box.east && lonOf(x + 1) >= box.west && latOf(y + 1) <= box.north && latOf(y) >= box.south;
  });
}
