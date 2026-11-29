// ASCEND: avontuurlijke plekken (I-216). Benoemde plekken uit OpenStreetMap binnen bereik van de training (top, kam,
// uitkijkpunt, natuurgebied, nationaal park), met het hoogteverschil in de buurt uit één hoogtetegel per plek.
// Besluiten docs/beslissingen/2026-11-29-hoogte-per-plek.md (stap 4 van Hoogtemeters) en ontwerp
// docs/visie/Ontwerp Avontuurlijke plekken.md. Puur en deterministisch: geen netwerk, geen klok, geen React. Plant
// niets en verandert geen training: een plek is alleen een startkeuze in het blad Andere plek.
//
// API
//   ADVENTURE_KINDS, adventureKindWord(kind)          de soorten en hun woord (Top, Kam, Uitkijkpunt, ...)
//   reliefInGrid(grid, key, point, radiusM?)          hoogste min laagste binnen de straal, binnen één tegel
//   reliefTileOf(point)                               de tegel (zoom 13) waar het reliëf van een plek uit komt
//   candidatePool(found, exclude, max?)               de dichtstbijzijnde benoemde plekken, zonder dubbele namen
//   rankAdventurePlaces(pool, reliefs, needsClimb)    hoogstens drie, de echte heuvels bovenaan
//   reliefLabel(reliefM)                              "ca. 80 m" of "vlak"

import type { HeightGrid, TileKey } from './tileHeights';
import { heightInGrid, tileCoord, TILE_ZOOM } from './tileHeights';

export const ADVENTURE_KINDS = ['peak', 'ridge', 'viewpoint', 'reserve', 'park'] as const;
export type AdventureKind = (typeof ADVENTURE_KINDS)[number];

export interface AdventureCandidate {
  kind: AdventureKind;
  name: string;
  // Positie van de plek zelf (openbare kaartgegevens), op vier decimalen.
  lat: number;
  lon: number;
  // Hemelsbreed vanaf de afgeronde start.
  distanceM: number;
}

export interface AdventurePlace extends AdventureCandidate {
  // Hoogteverschil in de buurt, afgerond op 10 m; ontbreekt als de tegel niet kwam of uit staat.
  reliefM?: number;
  flat?: boolean;
}

// Zoveel plekken krijgen een tegel: de dichtstbijzijnde. Elke tegel is een aanvraag van ongeveer een halve MB.
export const MAX_CANDIDATES = 12;
// Zoveel plekken staan in de lijst.
export const MAX_SHOWN = 3;
// Het reliëf van een plek: binnen deze straal om het punt.
export const RELIEF_RADIUS_M = 1500;
// Onder dit hoogteverschil is een plek vlak (ontwerp Hoogtemeters ijken en plekken, deel 3).
export const FLAT_BELOW_M = 30;

const KIND_WORD: Record<AdventureKind, string> = { peak: 'Top', ridge: 'Kam', viewpoint: 'Uitkijkpunt', reserve: 'Natuurgebied', park: 'Nationaal park' };
export const adventureKindWord = (kind: AdventureKind): string => KIND_WORD[kind];

// Hoogte bij voorrang: zonder reliëf gaan plekken die op hoogte wijzen voor een gebied.
const HILL_KIND: Record<AdventureKind, boolean> = { peak: true, ridge: true, viewpoint: true, reserve: false, park: false };

export const reliefTileOf = (point: { lat: number; lon: number }): TileKey => {
  const t = tileCoord(point.lat, point.lon, TILE_ZOOM);
  return { z: TILE_ZOOM, x: Math.floor(t.x), y: Math.floor(t.y) };
};

// Hoogste min laagste hoogte binnen de straal, alleen binnen deze ene tegel (wat erbuiten valt telt niet mee).
// Op een raster van 16 bij 16 stappen over de straal: genoeg voor een getal afgerond op 10 m.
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

// De dichtstbijzijnde benoemde plekken, één per naam (een top en een uitkijkpunt met dezelfde naam zijn één plek), zonder
// namen die al bewaard zijn of in de vaste lijst staan.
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

// Hoogstens drie plekken. Met reliëf: de hoogste eerst, vlak onderaan. Zonder reliëf: bij een training met
// hoogtemeters eerst top, kam en uitkijkpunt, anders eerst de gebieden; daarbinnen op afstand.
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
