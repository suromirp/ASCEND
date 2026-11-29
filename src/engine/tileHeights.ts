// ASCEND: hoogte langs een lijn uit hoogtetegels (stap 2 van Hoogtemeters met precisie). Puur: geen netwerk, geen
// DOM. Het ophalen en uitpakken van de tegels staat in integrations/elevationTiles.ts; hier staat de rekenkunde:
// welke tegels een lijn raakt, hoe een pixel een hoogte wordt (Terrarium), de lijn elke 10 m bemonsteren, over 30 m
// gladmaken, en welke drempel daarbij hoort. Besluit: docs/beslissingen/2026-11-29-hoogte-uit-tegels.md.
// Onderzoek: docs/onderzoek/Hoogtemeters met precisie.md (punt 3, 4 en advies 4).

import type { LineHeightKind, RoutePoint } from '../models/route';
import { cumulative, metersBetween } from './routeGeometry';
import { smoothOverTime } from './elevation';

// Zoom 13: een tegel van 512 pixels is rond 50 graden noord ongeveer 3 km breed, 6 m per pixel. Fijner heeft voor
// een lus geen zin (de lijn ligt zelf een paar meter naast het pad); grover verliest hellingen.
export const TILE_ZOOM = 13;
// Bestaat een tegel op zoom 13 niet (buiten Lidar zijn er minder zoomstappen), dan die op zoom 12.
export const TILE_FALLBACK_ZOOM = 12;
// Zoveel tegels mag één lijn vragen. Een lus van 10 km raakt er vier tot negen; meer is een lijn door een
// heel gebied, en dan blijft de hoogte van de routeplanner staan.
export const MAX_TILES_PER_LINE = 16;
// Elke zoveel meter een hoogte langs de lijn (onderzoek punt 4: niet fijner dan het raster zin heeft).
export const SAMPLE_STEP_M = 10;
// Over zoveel meter langs de lijn gemiddeld, voor het tellen: haalt de sprongen weg die ontstaan doordat de
// kaartlijn een paar meter naast het pad ligt (onderzoek punt 4, een aanname).
export const SMOOTH_M = 30;

export interface TileKey {
  z: number;
  x: number;
  y: number;
}

export const tileKeyText = (k: TileKey): string => `${k.z}/${k.x}/${k.y}`;

// De plek in tegels (met breuk) van een punt op zoom z, in Web Mercator.
export function tileCoord(lat: number, lon: number, z: number): { x: number; y: number } {
  const n = 2 ** z;
  const r = (Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI) / 180;
  return { x: ((lon + 180) / 360) * n, y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n };
}

// Terrarium: hoogte = rood * 256 + groen + blauw / 256 - 32768, in meters.
export const terrariumHeight = (r: number, g: number, b: number): number => r * 256 + g + b / 256 - 32768;

// Hoogtes onder en boven deze grenzen bestaan op land niet: een pixel daarbuiten is geen meting.
export const LOWEST_M = -450;
export const HIGHEST_M = 9000;
// Twee buurpixels die zoveel meter verschillen zijn op 6 m per pixel geen helling maar ruis. Een browser die
// pixels een beetje verandert (bescherming tegen herkenning) verschuift het rode kanaal en dus de hoogte met
// 256 m: dat valt hier op.
export const NEIGHBOUR_JUMP_M = 100;
// Zoveel van de buren mag zo springen (een echte steile wand); meer en de tegel geldt niet.
export const JUMP_SHARE = 0.001;

export interface HeightGrid {
  size: number;
  heights: Float32Array;
}

// Een tegel van RGBA-pixels naar hoogtes. Undefined als de tegel niet te vertrouwen is: verkeerde maat, een
// doorzichtige pixel, hoogtes buiten wat op land bestaat, of te veel sprongen tussen buren.
export function decodeTerrarium(rgba: ArrayLike<number>, width: number, height: number): HeightGrid | undefined {
  if (width !== height || width < 2 || rgba.length !== width * height * 4) return undefined;
  const heights = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    if (rgba[i * 4 + 3] !== 255) return undefined;
    const h = terrariumHeight(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);
    if (!(h >= LOWEST_M && h <= HIGHEST_M)) return undefined;
    heights[i] = h;
  }
  let jumps = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 1; x < width; x++) if (Math.abs(heights[y * width + x] - heights[y * width + x - 1]) > NEIGHBOUR_JUMP_M) jumps++;
  }
  if (jumps > JUMP_SHARE * width * height) return undefined;
  return { size: width, heights };
}

// De hoogte op een plek in een tegel, tussen de vier dichtstbijzijnde pixels in (bilineair). `fx` en `fy` zijn de
// plek binnen de tegel, 0 tot 1. Het midden van een pixel ligt op een halve pixel.
export function heightInGrid(grid: HeightGrid, fx: number, fy: number): number {
  const n = grid.size;
  const px = Math.max(0, Math.min(n - 1, fx * n - 0.5));
  const py = Math.max(0, Math.min(n - 1, fy * n - 0.5));
  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  const x1 = Math.min(n - 1, x0 + 1);
  const y1 = Math.min(n - 1, y0 + 1);
  const tx = px - x0;
  const ty = py - y0;
  const h = (x: number, y: number) => grid.heights[y * n + x];
  return (h(x0, y0) * (1 - tx) + h(x1, y0) * tx) * (1 - ty) + (h(x0, y1) * (1 - tx) + h(x1, y1) * tx) * ty;
}

// De lijn met een punt elke `stepM` meter ertussen: dezelfde lijn, alleen dichter. De punten van de routeplanner
// blijven staan (met hun grote weg en ondergrond); een tussenpunt neemt de ondergrond en de grote weg van het
// punt waar zijn stuk eindigt, net als het punt zelf.
export function densify(points: readonly RoutePoint[], stepM = SAMPLE_STEP_M): RoutePoint[] {
  if (points.length < 2) return points.map((p) => ({ ...p }));
  const out: RoutePoint[] = [{ ...points[0] }];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const span = metersBetween(a, b);
    const parts = Math.floor(span / stepM);
    for (let k = 1; k <= parts; k++) {
      const t = (k * stepM) / span;
      if (t >= 1 - 1e-9) break;
      const mid: RoutePoint = { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t };
      if (b.bigRoad && a.bigRoad) mid.bigRoad = true;
      if (b.surface) mid.surface = b.surface;
      out.push(mid);
    }
    out.push({ ...b });
  }
  return out;
}

// De tegels die een rij punten raakt, op zoom z, zonder dubbele.
export function tilesFor(points: readonly RoutePoint[], z = TILE_ZOOM): TileKey[] {
  const seen = new Map<string, TileKey>();
  for (const p of points) {
    const c = tileCoord(p.lat, p.lon, z);
    const key = { z, x: Math.floor(c.x), y: Math.floor(c.y) };
    seen.set(tileKeyText(key), key);
  }
  return [...seen.values()];
}

// De tegel van een punt op een lagere zoom (de ouder): bij een tegel die op zoom 13 niet bestaat.
export function parentKey(k: TileKey, z: number): TileKey {
  const shift = k.z - z;
  return { z, x: k.x >> shift, y: k.y >> shift };
}

// De hoogte van een punt uit de tegels die er zijn: per tegel van zoom 13 de tegel zelf, of de ouder die ervoor in
// de plaats kwam. Undefined als geen van beide er is.
export type GridLookup = (key: TileKey) => HeightGrid | undefined;

export function heightAt(lat: number, lon: number, lookup: GridLookup, z = TILE_ZOOM): number | undefined {
  const c = tileCoord(lat, lon, z);
  const key = { z, x: Math.floor(c.x), y: Math.floor(c.y) };
  const grid = lookup(key);
  if (grid) return heightInGrid(grid, c.x - key.x, c.y - key.y);
  const up = parentKey(key, TILE_FALLBACK_ZOOM);
  const parent = lookup(up);
  if (!parent) return undefined;
  const pc = tileCoord(lat, lon, up.z);
  return heightInGrid(parent, pc.x - up.x, pc.y - up.y);
}

// Lopend gemiddelde over `windowM` meter langs de lijn, gecentreerd (dezelfde rekenwijze als het horloge over de
// tijd, engine/elevation.ts#smoothOverTime, met meters in plaats van seconden).
export function smoothAlong(points: readonly RoutePoint[], windowM = SMOOTH_M): RoutePoint[] {
  const cum = cumulative([...points]);
  const smooth = smoothOverTime(points.map((p) => p.ele), cum, windowM);
  return points.map((p, i) => {
    const e = smooth[i];
    if (e === null || e === undefined) {
      const { ele: _gone, ...rest } = p;
      return rest;
    }
    return { ...p, ele: e };
  });
}

// Waar Mapterhorn een maaiveldmodel uit Lidar (of een ander fijn maaiveld) heeft: ruwe vakken [west, zuid, oost,
// noord]. Een vak loopt over de grens, maar de buren in die vakken hebben bij Mapterhorn ook een fijn maaiveld
// (Tsjechië, west-Polen, Denemarken, Noord-Italië, Slovenië, Engeland), op de oostrand van Oostenrijk na (een
// strook van Hongarije). Buiten de vakken komt de tegel uit Copernicus GLO-30, een oppervlaktemodel van 30 m:
// dan geldt de drempel van een model van 30 m. Lijst van bronnen: https://download.mapterhorn.com/attribution.json.
export const LIDAR_BOXES: readonly (readonly [number, number, number, number])[] = [
  [2.54, 49.44, 15.04, 55.06], // Nederland, België, Luxemburg, Duitsland
  [-4.8, 42.33, 8.23, 51.09], // Frankrijk
  [5.96, 45.82, 17.16, 49.02], // Zwitserland en Oostenrijk
  [-9.5, 36.0, 3.33, 43.8], // Spanje en Portugal
  [-6.4, 49.9, 1.77, 58.7], // Groot-Brittannië
];

const inBox = (p: RoutePoint, [w, s, e, n]: readonly [number, number, number, number]): boolean => p.lon >= w && p.lon <= e && p.lat >= s && p.lat <= n;

export const inLidarArea = (points: readonly RoutePoint[]): boolean =>
  points.length > 0 && points.every((p) => LIDAR_BOXES.some((b) => inBox(p, b)));

// Nederland, ruim: PDOK geeft buiten Nederland geen hoogte, dus een punt net over de grens kost alleen een
// aanroep zonder antwoord.
export const NL_BOX = [3.36, 50.75, 7.23, 53.56] as const;
export const inNetherlands = (p: RoutePoint): boolean => inBox(p, NL_BOX);

// Een controle bij PDOK (AHN, 0,5 m) op het hoogste en het laagste punt van de lijn: wijkt de tegel daar meer dan
// zoveel af, dan is de tegel niet goed uitgepakt en blijft de hoogte van de routeplanner staan. AHN5 in de tegel
// is 5 m per pixel, dus op een dijk of talud kan een paar meter verschil echt zijn.
export const PDOK_AGREE_M = 5;

// Het hoogste en het laagste punt van een lijn met hoogte (ongeglad, zoals de tegel hem gaf).
export function topAndFoot(points: readonly RoutePoint[]): RoutePoint[] {
  let top: RoutePoint | undefined;
  let foot: RoutePoint | undefined;
  for (const p of points) {
    if (p.ele === undefined || !Number.isFinite(p.ele)) continue;
    if (!top || p.ele > (top.ele as number)) top = p;
    if (!foot || p.ele < (foot.ele as number)) foot = p;
  }
  if (!top || !foot) return [];
  return top === foot ? [top] : [top, foot];
}

// Wat de controle zegt: 'agree' (alle punten binnen de marge), 'disagree' (een punt erbuiten), of undefined (geen
// punt kreeg een antwoord: niet gecontroleerd).
export function pdokVerdict(points: readonly RoutePoint[], answers: readonly (number | undefined)[]): 'agree' | 'disagree' | undefined {
  let any = false;
  for (let i = 0; i < points.length; i++) {
    const a = answers[i];
    const e = points[i].ele;
    if (a === undefined || !Number.isFinite(a) || e === undefined) continue;
    any = true;
    if (Math.abs(a - e) > PDOK_AGREE_M) return 'disagree';
  }
  return any ? 'agree' : undefined;
}

// Een lijn met de hoogte uit de tegels: elke 10 m een punt, elk punt een hoogte, en gladgemaakt over 30 m.
// Undefined als een punt geen hoogte kreeg (een tegel die er niet is): dan geldt de hele lijn niet, nooit een lijn
// half uit tegels en half uit de routeplanner. `raw` is de lijn voor het gladmaken, voor de controle bij PDOK.
export function elevateLine(points: readonly RoutePoint[], lookup: GridLookup): { points: RoutePoint[]; raw: RoutePoint[]; kind: LineHeightKind } | undefined {
  if (points.length < 2) return undefined;
  const dense = densify(points);
  const raw: RoutePoint[] = [];
  for (const p of dense) {
    const h = heightAt(p.lat, p.lon, lookup);
    if (h === undefined) return undefined;
    raw.push({ ...p, ele: h });
  }
  return { points: smoothAlong(raw), raw, kind: inLidarArea(points) ? 'lidar' : 'model30' };
}
