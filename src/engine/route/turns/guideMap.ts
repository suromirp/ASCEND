// The navigation map of a guided run: a full map with roads, water and names, light by day and dark after sunset. Only
// the MapLibre style; the colours come in from src/index.css and the control is in components/route/guide/guideMapView.ts.

import type { RoutePoint } from '../../../models/route';
import { isNightAt, sunDay } from '../sun';

const NIGHT = '--color-nav-night-';
const DAY = '--color-nav-';
const SHARED = ['ground', 'field', 'green', 'water', 'building', 'road', 'main', 'path', 'name', 'done', 'way'] as const;

export type GuideColors = Record<(typeof SHARED)[number] | 'roadEdge' | 'pathEdge' | 'line' | 'edge' | 'halo' | 'dark' | 'light' | 'back', string>;

/** `read` gives the value of a token. */
export function guideColors(night: boolean, read: (token: string) => string): GuideColors {
  const get = (token: string) => read(token).trim();
  const own = Object.fromEntries(SHARED.map((name) => [name, get(`${night ? NIGHT : DAY}${name}`)])) as Record<(typeof SHARED)[number], string>;
  const dark = get('--color-bg');
  const light = get('--color-ink');
  return {
    ...own,
    roadEdge: night ? dark : get('--color-nav-road-edge'),
    pathEdge: night ? dark : get('--color-nav-path-edge'),
    line: night ? get('--color-action') : get('--color-nav-line'),
    edge: dark,
    halo: night ? dark : light,
    dark,
    light,
    back: night ? get('--color-warning') : get('--color-warning-on-light'),
  };
}

/** Dark after sunset at the place of the run. */
export function isDarkOutside(place: RoutePoint, now: Date): boolean {
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return isNightAt(sunDay(date, place.lat, place.lon, -now.getTimezoneOffset()), now.getHours() * 60 + now.getMinutes());
}

export const GUIDE_SOURCES = { done: 'guide-done', ahead: 'guide-ahead', turn: 'guide-turn', gap: 'guide-gap', ways: 'guide-ways' } as const;

export const lineData = (...lines: (readonly RoutePoint[])[]) => ({
  type: 'FeatureCollection' as const,
  features: lines.filter((points) => points.length >= 2).map((points) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: points.map((p) => [p.lon, p.lat]) } })),
});

export const TILE_SOURCE = 'openmaptiles';
const TILES = 'https://tiles.openfreemap.org/planet';
const GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
export const GUIDE_ATTRIBUTION = '© OpenMapTiles © OpenStreetMap';

const fontFamily = 'Noto Sans Regular';

const ROADS = ['minor', 'service', 'tertiary', 'secondary', 'primary', 'trunk', 'motorway'];
const BIG = ['tertiary', 'secondary', 'primary', 'trunk', 'motorway'];
const ROUND = { 'line-cap': 'round', 'line-join': 'round' };
const kindIs = (...kinds: string[]) => ['match', ['get', 'class'], kinds, true, false];
// Thin on the whole loop, thick while you run.
const lineWidth = (far: number, near: number) => ['interpolate', ['linear'], ['zoom'], 13, far, 16, near];
const wide = (far: unknown, near: unknown) => ['interpolate', ['exponential', 1.6], ['zoom'], 12, far, 18, near];

/** `ahead` is the whole loop at the start. */
export function guideStyle(c: GuideColors, ahead: readonly RoutePoint[]): Record<string, unknown> {
  const tiles = (id: string, type: string, layer: string, rest: Record<string, unknown>) => ({ id, type, source: TILE_SOURCE, 'source-layer': layer, ...rest });
  const own = (id: string, source: string, paint: Record<string, unknown>) => ({ id, type: 'line', source, layout: ROUND, paint });
  return {
    version: 8,
    glyphs: GLYPHS,
    sources: {
      [TILE_SOURCE]: { type: 'vector', url: TILES },
      [GUIDE_SOURCES.done]: { type: 'geojson', data: lineData([]) },
      [GUIDE_SOURCES.ahead]: { type: 'geojson', data: lineData(ahead) },
      [GUIDE_SOURCES.turn]: { type: 'geojson', data: lineData([]) },
      [GUIDE_SOURCES.gap]: { type: 'geojson', data: lineData([]) },
      [GUIDE_SOURCES.ways]: { type: 'geojson', data: lineData([]) },
    },
    sky: { 'sky-color': c.water, 'horizon-color': c.ground, 'fog-color': c.ground, 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.5 },
    layers: [
      { id: 'ground', type: 'background', paint: { 'background-color': c.ground } },
      tiles('field', 'fill', 'landcover', { filter: kindIs('farmland'), paint: { 'fill-color': c.field } }),
      tiles('green', 'fill', 'landcover', { filter: kindIs('grass', 'wood'), paint: { 'fill-color': c.green } }),
      tiles('place', 'fill', 'landuse', { filter: kindIs('pitch', 'playground', 'cemetery', 'stadium'), paint: { 'fill-color': c.field } }),
      tiles('park', 'fill', 'park', { paint: { 'fill-color': c.green } }),
      tiles('water', 'fill', 'water', { paint: { 'fill-color': c.water } }),
      tiles('stream', 'line', 'waterway', { paint: { 'line-color': c.water, 'line-width': 3 } }),
      tiles('building', 'fill', 'building', { paint: { 'fill-color': c.building } }),
      tiles('path-edge', 'line', 'transportation', { filter: kindIs('path', 'track'), layout: ROUND, paint: { 'line-color': c.pathEdge, 'line-width': wide(1.5, 11) } }),
      tiles('path', 'line', 'transportation', { filter: kindIs('path', 'track'), layout: ROUND, paint: { 'line-color': c.path, 'line-width': wide(0.8, 7.5) } }),
      tiles('road-edge', 'line', 'transportation', { filter: kindIs(...ROADS), layout: ROUND, paint: { 'line-color': c.roadEdge, 'line-width': wide(3, ['match', ['get', 'class'], 'service', 12, 'minor', 22, 28]) } }),
      tiles('road', 'line', 'transportation', { filter: kindIs(...ROADS), layout: ROUND, paint: { 'line-color': ['match', ['get', 'class'], BIG, c.main, c.road], 'line-width': wide(2, ['match', ['get', 'class'], 'service', 9, 'minor', 18, 24]) } }),
      tiles('name', 'symbol', 'transportation_name', {
        minzoom: 14,
        layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': [fontFamily], 'text-size': 13 },
        paint: { 'text-color': c.name, 'text-halo-color': c.halo, 'text-halo-width': 1.6 },
      }),
      own('ways-edge', GUIDE_SOURCES.ways, { 'line-color': c.edge, 'line-width': lineWidth(5.5, 10) }),
      own('ways', GUIDE_SOURCES.ways, { 'line-color': c.way, 'line-width': lineWidth(4, 7) }),
      own('done', GUIDE_SOURCES.done, { 'line-color': c.done, 'line-width': lineWidth(4, 7) }),
      own('ahead-edge', GUIDE_SOURCES.ahead, { 'line-color': c.edge, 'line-width': lineWidth(7.5, 13) }),
      own('ahead', GUIDE_SOURCES.ahead, { 'line-color': c.line, 'line-width': lineWidth(4.5, 8) }),
      own('turn-edge', GUIDE_SOURCES.turn, { 'line-color': c.dark, 'line-width': 9 }),
      own('turn', GUIDE_SOURCES.turn, { 'line-color': c.light, 'line-width': 5 }),
      { ...own('gap', GUIDE_SOURCES.gap, { 'line-color': c.back, 'line-width': 5, 'line-dasharray': [0.1, 2] }) },
    ],
  };
}
