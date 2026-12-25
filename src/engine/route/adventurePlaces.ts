// Named OpenStreetMap places within reach of the training, with the local height difference: in the
// Netherlands from the ground grid (groundRelief.ts), else from one elevation tile per place. No network, clock or plan changes: a place is only a start
// choice in the sheet "Andere plek".

import type { HeightGrid, TileKey } from './tileHeights';
import { heightInGrid, tileCoord, TILE_ZOOM } from './tileHeights';

const ADVENTURE_KINDS = ['peak', 'ridge', 'viewpoint', 'reserve', 'park'] as const;
export type AdventureKind = (typeof ADVENTURE_KINDS)[number];

export interface AdventureCandidate {
  kind: AdventureKind;
  name: string;
  // Position of the place itself (public map data), to four decimals.
  lat: number;
  lon: number;
  // Straight line from the rounded start.
  distanceM: number;
}

export interface AdventurePlace extends AdventureCandidate {
  // Local height difference rounded to 10 m; absent when nothing answered or it is switched off.
  reliefM?: number;
  flat?: boolean;
}

// Only the closest ones get a tile; each is a request of about half a MB.
const MAX_CANDIDATES = 12;
// How many places the list holds.
const MAX_SHOWN = 3;
// Relief counts within this radius of the point.
const RELIEF_RADIUS_M = 1500;
// Below this height difference a place is flat.
export const FLAT_BELOW_M = 30;

const KIND_WORD: Record<AdventureKind, string> = { peak: 'Top', ridge: 'Kam', viewpoint: 'Uitkijkpunt', reserve: 'Natuurgebied', park: 'Nationaal park' };
export const adventureKindWord = (kind: AdventureKind): string => KIND_WORD[kind];

// Without relief, kinds that suggest height rank before areas.
const HILL_KIND: Record<AdventureKind, boolean> = { peak: true, ridge: true, viewpoint: true, reserve: false, park: false };

export const reliefTileOf = (point: { lat: number; lon: number }): TileKey => {
  const t = tileCoord(point.lat, point.lon, TILE_ZOOM);
  return { z: TILE_ZOOM, x: Math.floor(t.x), y: Math.floor(t.y) };
};

// Highest minus lowest height within the radius, inside this one tile only. A 16 by 16 grid over
// the radius is enough for a number rounded to 10 m.
export function reliefInGrid(grid: HeightGrid, key: TileKey, point: { lat: number; lon: number }, radiusM = RELIEF_RADIUS_M): number | undefined {
  const dLat = radiusM / 111_320;
  const dLon = radiusM / (111_320 * Math.max(0.1, Math.cos((point.lat * Math.PI) / 180)));
  let low = Infinity;
  let high = -Infinity;
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    for (let j = 0; j <= steps; j++) {
      const u = (i / steps) * 2 - 1;
      const v = (j / steps) * 2 - 1;
      if (u * u + v * v > 1) continue;
      const t = tileCoord(point.lat + v * dLat, point.lon + u * dLon, key.z);
      const fx = t.x - key.x;
      const fy = t.y - key.y;
      if (fx < 0 || fx >= 1 || fy < 0 || fy >= 1) continue;
      const h = heightInGrid(grid, fx, fy);
      if (h < low) low = h;
      if (h > high) high = h;
    }
  }
  return high >= low ? high - low : undefined;
}

const nameKey = (name: string) => name.trim().toLocaleLowerCase('nl');

// The closest named places, one per name (a peak and viewpoint of the same name are one),
// without names already saved or your own.
export function candidatePool(found: readonly AdventureCandidate[], exclude: readonly string[] = [], max = MAX_CANDIDATES): AdventureCandidate[] {
  const skip = new Set(exclude.map(nameKey));
  const seen = new Set<string>();
  const out: AdventureCandidate[] = [];
  const sorted = [...found].sort((a, b) => a.distanceM - b.distanceM || a.name.localeCompare(b.name, 'nl'));
  for (const c of sorted) {
    const k = nameKey(c.name);
    if (!k || skip.has(k) || seen.has(k)) continue;
    seen.add(k);
    out.push(c);
    if (out.length >= max) break;
  }
  return out;
}

const round10 = (m: number) => Math.round(m / 10) * 10;

// With relief: highest first, flat last. Without: for a training with climb peak, ridge and
// viewpoint first, otherwise areas first; then by distance.
export function rankAdventurePlaces(pool: readonly AdventureCandidate[], reliefs: ReadonlyMap<string, number | undefined>, needsClimb: boolean): AdventurePlace[] {
  const places: AdventurePlace[] = pool.map((c) => {
    const r = reliefs.get(adventureKey(c));
    if (r === undefined) return { ...c };
    const reliefM = round10(r);
    return r < FLAT_BELOW_M ? { ...c, reliefM, flat: true } : { ...c, reliefM };
  });
  const group = (p: AdventurePlace) => (p.flat ? 3 : p.reliefM !== undefined ? 0 : HILL_KIND[p.kind] === needsClimb ? 1 : 2);
  places.sort((a, b) => group(a) - group(b) || (b.reliefM ?? 0) - (a.reliefM ?? 0) || a.distanceM - b.distanceM || a.name.localeCompare(b.name, 'nl'));
  return places.slice(0, MAX_SHOWN);
}

export const adventureKey = (c: Pick<AdventureCandidate, 'name' | 'lat' | 'lon'>): string => `${c.name}|${c.lat}|${c.lon}`;

export const reliefLabel = (p: Pick<AdventurePlace, 'reliefM' | 'flat'>): string | undefined => (p.flat ? 'vlak' : p.reliefM !== undefined ? `ca. ${p.reliefM} m` : undefined);

export const distanceLabel = (m: number): string => `${Math.max(1, Math.round(m / 1000))} km`;
