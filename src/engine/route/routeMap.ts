// The pure part of the route map: base map order (OpenFreeMap, OpenStreetMap raster tiles, plain
// fill), MapLibre styles and GeoJSON. No DOM, no network, and no colour of its own: all come in
// as `MapColors` from src/index.css.

import { routeWayText } from '../../text/routeWay';
import type { HillRoute, RoutePoint, RouteStyle } from '../../models/route';
import type { AerialSource } from '../../integrations/aerialImagery';
import { metersBetween } from './routeGeometry';

export type MapBase = 'dark' | 'light' | 'none';
export const resolveMapBase = (raw: unknown): MapBase => (raw === 'light' || raw === 'none' ? raw : 'dark');

// Map or aerial photo (field `routeMapPhoto`, the switch on the map). Absent means map.
export type MapPhoto = 'map' | 'photo';
export const resolveMapPhoto = (raw: unknown): MapPhoto => (raw === 'photo' ? 'photo' : 'map');

// The base map setting. Stored in two fields, `routeMapBase` ("Donker", "Licht" or "Geen") and
// `routeMapPhoto`, so the switch can go back to the chosen map. Geen wins: no tiles and no
// photo. An old backup with only `routeMapPhoto` reads as Luchtfoto, so no migration is needed.
export type MapGround = 'dark' | 'light' | 'photo' | 'none';
export function resolveMapGround(s: { routeMapBase?: unknown; routeMapPhoto?: unknown }): MapGround {
  const base = resolveMapBase(s.routeMapBase);
  if (base === 'none') return 'none';
  return resolveMapPhoto(s.routeMapPhoto) === 'photo' ? 'photo' : base;
}
// What is stored for a choice in the setting. Choosing Luchtfoto from Geen puts the map back on
// the advice.
export function groundSettings(ground: MapGround, current: { routeMapBase?: unknown }): { routeMapBase?: 'dark' | 'light' | 'none'; routeMapPhoto?: 'photo' } {
  if (ground === 'photo') return { routeMapPhoto: 'photo', ...(resolveMapBase(current.routeMapBase) === 'none' ? { routeMapBase: undefined } : {}) };
  return { routeMapBase: ground, routeMapPhoto: undefined };
}
// With base map Geen no tiles are fetched, so there is no switch.
export const photoOffered = (base: MapBase): boolean => base !== 'none';

// One stage of the base map. 'plain' fetches nothing and so cannot fail. When 'aerial' fails,
// the map stages follow.
export type MapStage = 'aerial' | 'vector' | 'raster' | 'plain';

// Offline the aerial photo is still tried: tiles seen before are in the runtime cache.
export function stagesFor(base: MapBase, online: boolean, photo: boolean = false): MapStage[] {
  if (base === 'none') return ['plain'];
  const map: MapStage[] = online ? ['vector', 'raster', 'plain'] : ['plain'];
  return photo ? ['aerial', ...map] : map;
}

// Line shown when the aerial photo does not load and the map takes over.
export function photoFallbackLine(photoFailed: boolean, online: boolean): string {
  if (!photoFailed) return '';
  return online ? routeWayText.map.photoFailed : routeWayText.map.photoOffline;
}

// Line shown when there are no tiles; nothing for base map Geen.
export function groundLine(i: { stage: MapStage | undefined; base: MapBase; photoFailed: boolean; online: boolean }): string {
  if (i.stage === 'plain' && i.base !== 'none') return i.online ? routeWayText.map.plain : routeWayText.map.plainOffline;
  return photoFallbackLine(i.photoFailed, i.online);
}

// Undefined: there is no next stage, the plain fill stays.
export function nextStage(stages: MapStage[], current: MapStage): MapStage | undefined {
  const i = stages.indexOf(current);
  return i >= 0 && i < stages.length - 1 ? stages[i + 1] : undefined;
}

// A source that does not answer within this time gives way to the next stage.
export const MAP_SOURCE_LIMIT_MS = 6_000;
// The map stayed plain: the app looks again by itself after these waits and then every minute, at most this often in all.
// The Android app never hears that the network is back (no `online` event), so waiting for that alone is not enough.
export const MAP_RETRY_MS = [5_000, 10_000, 20_000, 40_000] as const;
export const MAP_RETRY_LATER_MS = 60_000;
export const MAP_RETRY_MAX = 14;
// Two taps this close are a zoom and no choice of a point.
export const DOUBLE_TAP_MS = 300;
// Shorter for the aerial photo, so that a failure does not cost two full waits before the map
// loads.
export const AERIAL_LIMIT_MS = 4_000;
// Time limit for loading the MapLibre chunk; after it there is a line instead of the map.
export const MAP_LOAD_LIMIT_MS = 15_000;

export const OPENFREEMAP_STYLE: Record<'dark' | 'light', string> = {
  dark: 'https://tiles.openfreemap.org/styles/dark',
  light: 'https://tiles.openfreemap.org/styles/positron',
};
const OSM_RASTER_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

// The attribution per stage, visible on the map.
export function attributionFor(stage: MapStage | undefined, aerial?: AerialSource): string {
  if (stage === 'aerial') return aerial?.attribution ?? '';
  if (stage === 'vector') return '© OpenMapTiles © OpenStreetMap contributors';
  if (stage === 'raster') return '© OpenStreetMap contributors';
  return '';
}

// The credit as every map in the app shows it: on one line, so it stays off the start marker. The word "contributors" is
// not required; the credit itself links to openstreetmap.org/copyright.
export const quietAttribution = (full: string): string => full.replace(/ contributors$/, '');

// `on-light` tokens are for a light base map.
export const MAP_TOKENS = {
  bg: '--color-bg',
  charcoal: '--color-charcoal',
  surface: '--color-surface',
  card: '--color-card',
  raised: '--color-raised',
  border: '--color-card-border',
  control: '--color-control-border',
  ink: '--color-ink',
  inkDim: '--color-ink-dim',
  action: '--color-action',
  status: '--color-status',
  actionOnLight: '--color-action-on-light',
  statusOnLight: '--color-status-on-light',
  onLight: '--color-on-light',
  onLightDim: '--color-on-light-dim',
  lightCard: '--color-light-card',
  routeOther: '--color-route-other',
  routeOtherOnLight: '--color-route-other-on-light',
  mapGreen: '--color-map-green',
  mapWater: '--color-map-water',
  mapBuilt: '--color-map-built',
} as const;
export type MapColors = Record<keyof typeof MAP_TOKENS, string>;

export function readMapColors(read: (token: string) => string): MapColors {
  const out = {} as MapColors;
  for (const [k, token] of Object.entries(MAP_TOKENS)) out[k as keyof MapColors] = read(token).trim();
  return out;
}

// Line and dot colours. An aerial photo always gets the dark casing, so the loop stays readable.
export function overlayColors(c: MapColors, base: MapBase, stage: MapStage) {
  const light = base === 'light' && stage !== 'plain' && stage !== 'aerial';
  return light
    ? { chosen: c.actionOnLight, other: c.routeOtherOnLight, otherCasing: c.lightCard, casing: c.lightCard, status: c.statusOnLight, ring: c.lightCard, pick: c.onLight }
    : { chosen: c.action, other: c.routeOther, otherCasing: c.bg, casing: c.bg, status: c.status, ring: c.bg, pick: c.ink };
}

export interface MapRoute {
  style: RouteStyle;
  points: RoutePoint[];
  // Stretches of a round loop that you walk twice (not counting the approach): dotted over the
  // chosen loop.
  repeat?: RoutePoint[][];
  // For the label of another loop, rounded as the line below the map shows them (routeAlternatives.ts#routeFigures).
  km?: number;
  ascentM?: number;
  // For a run on time, which is judged on its minutes and not on its length.
  minutes?: number;
  // A route over a hill: its marks on the map, and its name.
  hill?: Pick<HillRoute, 'top' | 'sides'>;
  // The route that was on the map before the search that runs now: drawn quietly until the answer is there.
  ghost?: true;
}

// The camera counts that old route only while the start is still on it: after another place it moves there at once.
const GHOST_NEAR_M = 300;
export function fitRoutes(routes: MapRoute[], start: RoutePoint | undefined): MapRoute[] {
  return routes.filter((r) => !r.ghost || (!!start && r.points.some((p) => metersBetween(p, start) <= GHOST_NEAR_M)));
}

interface LineFeature { type: 'Feature'; properties: { style: RouteStyle; chosen: boolean; repeat?: true }; geometry: { type: 'LineString'; coordinates: [number, number][] } }
interface PointFeature { type: 'Feature'; properties: { kind: MapDot }; geometry: { type: 'Point'; coordinates: [number, number] } }
// 'bail': where you can bail out on the way. A small ring, not a tap target.
export type MapDot = 'start' | 'me' | 'pick' | 'bail';

// A line needs at least two points. The chosen loop comes last so that it lies on top.
export function routeFeatures(routes: MapRoute[], chosen: RouteStyle | undefined): { type: 'FeatureCollection'; features: LineFeature[] } {
  const lines = routes
    .filter((r) => r.points.length >= 2)
    .map((r): LineFeature => ({ type: 'Feature', properties: { style: r.style, chosen: r.style === chosen }, geometry: { type: 'LineString', coordinates: r.points.map((p) => [p.lon, p.lat]) } }));
  lines.sort((a, b) => Number(a.properties.chosen) - Number(b.properties.chosen));
  // The double stretch of the chosen loop comes last.
  for (const r of routes) {
    if (r.style !== chosen) continue;
    for (const piece of r.repeat ?? []) {
      if (piece.length >= 2) lines.push({ type: 'Feature', properties: { style: r.style, chosen: true, repeat: true }, geometry: { type: 'LineString', coordinates: piece.map((p) => [p.lon, p.lat]) } });
    }
  }
  return { type: 'FeatureCollection', features: lines };
}

export function dotFeatures(dots: Partial<Record<MapDot, RoutePoint>>): { type: 'FeatureCollection'; features: PointFeature[] } {
  const order: MapDot[] = ['pick', 'bail', 'start', 'me'];
  return {
    type: 'FeatureCollection',
    features: order.flatMap((kind) => {
      const p = dots[kind];
      return p ? [{ type: 'Feature', properties: { kind }, geometry: { type: 'Point', coordinates: [p.lon, p.lat] } } as PointFeature] : [];
    }),
  };
}

// Bounding box as [[west, south], [east, north]]. Undefined without points.
export function boundsOf(points: RoutePoint[]): [[number, number], [number, number]] | undefined {
  if (points.length === 0) return undefined;
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const p of points) {
    w = Math.min(w, p.lon); e = Math.max(e, p.lon);
    s = Math.min(s, p.lat); n = Math.max(n, p.lat);
  }
  return [[w, s], [e, n]];
}

// Camera movement only in the full motion setting, within 150 to 400 ms.
export const cameraDuration = (motion: 'full' | 'calm' | 'off'): number => (motion === 'full' ? 300 : 0);

export const ROUTE_SOURCE = 'ascend-routes';
export const DOT_SOURCE = 'ascend-dots';
export const ROUTE_HIT_LAYER = 'ascend-route-hit';
// A 4 px line is too small to tap: an invisible wide line below it catches the tap.
export const ROUTE_HIT_WIDTH = 28;

type Json = Record<string, unknown>;
export interface StyleSpec extends Json {
  version: 8;
  sources: Record<string, Json>;
  layers: Json[];
}

interface Overlay { routes: ReturnType<typeof routeFeatures>; dots: ReturnType<typeof dotFeatures>; piece?: ReturnType<typeof pieceFeatures>; sketch?: ReturnType<typeof sketchFeatures> }

// The segment picked in the per-segment list gets a light edge. A stretch you avoided is the old way, which the loop
// now goes around: thin and in the colour of the other loop, so it never reads as the loop.
export const PIECE_SOURCE = 'ascend-piece';
const PIECE_WIDTH = 14;
const AVOIDED_WIDTH = 4;
export function pieceFeatures(points: RoutePoint[] | undefined, avoided = false): { type: 'FeatureCollection'; features: { type: 'Feature'; properties: { avoided?: true }; geometry: { type: 'LineString'; coordinates: [number, number][] } }[] } {
  if (!points || points.length < 2) return { type: 'FeatureCollection', features: [] };
  return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: avoided ? { avoided: true } : {}, geometry: { type: 'LineString', coordinates: points.map((p) => [p.lon, p.lat]) } }] };
}

// What a running search knows: the points the next route aims for, joined by a faint dashed line, and the hills and
// paths it found. Never a route.
export const SKETCH_SOURCE = 'ascend-sketch';
const SKETCH_DOTS = 150;
export interface MapSketch {
  aim?: RoutePoint[];
  features?: { lat: number; lon: number; kind: string }[];
}
type SketchFeature =
  | { type: 'Feature'; properties: { kind: 'aim' }; geometry: { type: 'LineString'; coordinates: [number, number][] } }
  | { type: 'Feature'; properties: { kind: 'hill' | 'path' }; geometry: { type: 'Point'; coordinates: [number, number] } };
export function sketchFeatures(sketch: MapSketch | undefined): { type: 'FeatureCollection'; features: SketchFeature[] } {
  const dots = (sketch?.features ?? []).filter((f) => f.kind === 'hill' || f.kind === 'dirt_path').slice(0, SKETCH_DOTS)
    .map((f): SketchFeature => ({ type: 'Feature', properties: { kind: f.kind === 'hill' ? 'hill' : 'path' }, geometry: { type: 'Point', coordinates: [f.lon, f.lat] } }));
  const aim = sketch?.aim ?? [];
  const line: SketchFeature[] = aim.length >= 2 ? [{ type: 'Feature', properties: { kind: 'aim' }, geometry: { type: 'LineString', coordinates: aim.map((p) => [p.lon, p.lat]) } }] : [];
  return { type: 'FeatureCollection', features: [...dots, ...line] };
}

// The other loops: thinner than the chosen one and under it.
const OTHER_WIDTH = 3;
const OTHER_CASING_WIDTH = 6;

// Loops and dots on top of any base map.
export function overlayLayers(colors: ReturnType<typeof overlayColors>): Json[] {
  // A repeat feature is only the dotted line: the other layers must not draw it again.
  const plain = ['!=', ['get', 'repeat'], true];
  const isChosen = ['all', ['==', ['get', 'chosen'], true], plain];
  const isOther = ['all', ['!=', ['get', 'chosen'], true], plain];
  return [
    { id: 'ascend-sketch-path', type: 'circle', source: SKETCH_SOURCE, filter: ['==', ['get', 'kind'], 'path'], paint: { 'circle-radius': 2, 'circle-color': colors.other, 'circle-opacity': 0.8 } },
    { id: 'ascend-sketch-hill', type: 'circle', source: SKETCH_SOURCE, filter: ['==', ['get', 'kind'], 'hill'], paint: { 'circle-radius': 4, 'circle-opacity': 0, 'circle-stroke-width': 1.5, 'circle-stroke-color': colors.other } },
    { id: 'ascend-sketch-aim', type: 'line', source: SKETCH_SOURCE, filter: ['==', ['get', 'kind'], 'aim'], layout: { 'line-cap': 'butt', 'line-join': 'round' }, paint: { 'line-color': colors.other, 'line-width': 2, 'line-dasharray': [2, 3], 'line-opacity': 0.8 } },
    { id: ROUTE_HIT_LAYER, type: 'line', source: ROUTE_SOURCE, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': colors.casing, 'line-width': ROUTE_HIT_WIDTH, 'line-opacity': 0 } },
    { id: 'ascend-route-other-casing', type: 'line', source: ROUTE_SOURCE, filter: isOther, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': colors.otherCasing, 'line-width': OTHER_CASING_WIDTH } },
    { id: 'ascend-route-other', type: 'line', source: ROUTE_SOURCE, filter: isOther, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': colors.other, 'line-width': OTHER_WIDTH } },
    // The picked segment is outlined in ink under the chosen loop, not a second mint.
    { id: 'ascend-piece', type: 'line', source: PIECE_SOURCE, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['case', ['has', 'avoided'], colors.other, colors.pick], 'line-width': ['case', ['has', 'avoided'], AVOIDED_WIDTH, PIECE_WIDTH] } },
    { id: 'ascend-route-casing', type: 'line', source: ROUTE_SOURCE, filter: isChosen, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': colors.casing, 'line-width': 8 } },
    { id: 'ascend-route-chosen', type: 'line', source: ROUTE_SOURCE, filter: isChosen, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': colors.chosen, 'line-width': 4.5 } },
    // The stretch walked twice is dotted over the chosen loop.
    { id: 'ascend-route-repeat', type: 'line', source: ROUTE_SOURCE, filter: ['==', ['get', 'repeat'], true], layout: { 'line-cap': 'butt', 'line-join': 'round' }, paint: { 'line-color': colors.casing, 'line-width': 5, 'line-dasharray': [1, 1] } },
    // Start point and picked point are rings, your position is a solid dot.
    {
      id: 'ascend-dots', type: 'circle', source: DOT_SOURCE,
      paint: {
        'circle-radius': ['match', ['get', 'kind'], 'me', 6, 'bail', 5, 7],
        'circle-color': ['match', ['get', 'kind'], 'me', colors.status, colors.ring],
        'circle-stroke-width': 3,
        'circle-stroke-color': ['match', ['get', 'kind'], 'me', colors.ring, 'pick', colors.pick, 'bail', colors.pick, colors.status],
      },
    },
  ];
}

function withOverlay(style: StyleSpec, overlay: Overlay, colors: ReturnType<typeof overlayColors>): StyleSpec {
  return {
    ...style,
    sources: { ...style.sources, [ROUTE_SOURCE]: { type: 'geojson', data: overlay.routes }, [DOT_SOURCE]: { type: 'geojson', data: overlay.dots }, [PIECE_SOURCE]: { type: 'geojson', data: overlay.piece ?? pieceFeatures(undefined) }, [SKETCH_SOURCE]: { type: 'geojson', data: overlay.sketch ?? sketchFeatures(undefined) } },
    layers: [...style.layers, ...overlayLayers(colors)],
  };
}

// Plain fill: no outside source.
export function plainStyle(c: MapColors, overlay: Overlay): StyleSpec {
  return withOverlay({ version: 8, sources: {}, layers: [{ id: 'background', type: 'background', paint: { 'background-color': c.charcoal } }] }, overlay, overlayColors(c, 'none', 'plain'));
}

// OpenStreetMap raster tiles. Dark: greyscale, inverted and half transparent over the
// background.
export function rasterStyle(c: MapColors, base: MapBase, overlay: Overlay): StyleSpec {
  const dark = base !== 'light';
  return withOverlay(
    {
      version: 8,
      sources: { 'osm-raster': { type: 'raster', tiles: [OSM_RASTER_TILES], tileSize: 256, maxzoom: 19, attribution: '© OpenStreetMap contributors' } },
      layers: [
        { id: 'background', type: 'background', paint: { 'background-color': dark ? c.bg : c.lightCard } },
        { id: 'osm-raster', type: 'raster', source: 'osm-raster', paint: dark ? { 'raster-saturation': -1, 'raster-brightness-min': 1, 'raster-brightness-max': 0, 'raster-opacity': 0.55 } : {} },
      ],
    },
    overlay,
    overlayColors(c, base, 'raster'),
  );
}

const AERIAL_SOURCE = 'ascend-aerial';

// One source's aerial photo, slightly muted so the loop and buttons keep attention.
export function aerialStyle(c: MapColors, aerial: AerialSource, overlay: Overlay): StyleSpec {
  return withOverlay(
    {
      version: 8,
      sources: { [AERIAL_SOURCE]: { type: 'raster', tiles: [aerial.tiles], tileSize: 256, maxzoom: aerial.maxzoom, bounds: aerial.bounds, attribution: aerial.attribution } },
      layers: [
        { id: 'background', type: 'background', paint: { 'background-color': c.charcoal } },
        { id: AERIAL_SOURCE, type: 'raster', source: AERIAL_SOURCE, paint: { 'raster-brightness-max': 0.85 } },
      ],
    },
    overlay,
    overlayColors(c, 'dark', 'aerial'),
  );
}

// The sources a stage waits for.
export const baseSourcesOf = (stage: MapStage): string[] => (stage === 'vector' ? ['openmaptiles'] : stage === 'raster' ? ['osm-raster'] : stage === 'aerial' ? [AERIAL_SOURCE] : []);

// The OpenFreeMap style in ASCEND colours, per layer by name and type. Paths stay visible
// because you walk on them. The ground has its own colours, so you see at a glance where the wood, the water and the
// houses are: a run through green reads differently from one through streets.
function darkPaint(id: string, type: string, c: MapColors): Json | undefined {
  if (type === 'background') return { 'background-color': c.bg };
  if (type === 'symbol') return { 'text-color': c.inkDim, 'text-halo-color': c.bg, 'text-opacity': 0.75 };
  if (type === 'raster') return { 'raster-opacity': 0.25 };
  if (id === 'water' || id === 'waterway') return type === 'fill' ? { 'fill-color': c.mapWater } : { 'line-color': c.mapWater };
  // The source fades wood out when you zoom in; here it stays, because that is when you choose a path.
  if (id === 'landcover_wood' || id === 'landuse_park') return { 'fill-color': c.mapGreen, 'fill-opacity': 1 };
  // Not opaque: the style draws built-up ground over the water, and a pond in a town must stay visible.
  if (id === 'landuse_residential') return { 'fill-color': c.mapBuilt, 'fill-opacity': 0.6 };
  if (/^(landcover|landuse)/.test(id)) return { 'fill-color': c.charcoal };
  if (id === 'building') return { 'fill-color': c.charcoal, 'fill-outline-color': c.surface };
  if (id === 'highway_path') return { 'line-color': c.control };
  if (/casing|boundary|railway|aeroway/.test(id)) return type === 'fill' ? { 'fill-color': c.card } : { 'line-color': c.border };
  if (/^(highway|road)/.test(id)) return type === 'fill' ? { 'fill-color': c.card } : { 'line-color': c.raised };
  return undefined;
}

// Nothing below 12 px: a fixed text size under it is raised. A zoom-dependent size stays (it
// must be top level in the expression).
const MIN_TEXT_PX = 12;
function readableText(l: Json): Json {
  const layout = l.layout as Json | undefined;
  const size = layout?.['text-size'];
  if (typeof size !== 'number' || size >= MIN_TEXT_PX) return l;
  return { ...l, layout: { ...layout, 'text-size': MIN_TEXT_PX } };
}

// Repaints what MapLibre gets from OpenFreeMap before drawing. An unknown shape leaves the style
// as it is, with the loops on top.
export function paintOpenFreeMap(style: StyleSpec, c: MapColors, base: MapBase, overlay: Overlay): StyleSpec {
  const layers = Array.isArray(style.layers) ? style.layers : [];
  const painted = base === 'light'
    ? layers
    : layers.map((layer) => {
      let l = layer;
      const id = String(l.id ?? '');
      const type = String(l.type ?? '');
      const paint = darkPaint(id, type, c);
      if (type === 'symbol') l = readableText(l);
      if (!paint) return l;
      // A fill pattern (forest) covers the colour and needs an image, so it is dropped when we
      // set a colour.
      const { 'fill-pattern': _pattern, ...rest } = (l.paint as Json | undefined) ?? {};
      return { ...l, paint: { ...(paint['fill-color'] ? rest : (l.paint as Json | undefined) ?? {}), ...paint } };
    });
  return withOverlay({ ...style, sources: style.sources ?? {}, layers: painted }, overlay, overlayColors(c, base, 'vector'));
}

// What happens on "Bewaar als plek", in one sentence.
export const MAKE_HOME_MOVE = routeWayText.map.homeMove;
export const MAKE_HOME_NEW = routeWayText.map.homeNew;

// The one line under the map: what is running now (also while saving a tapped point as home),
// else the save choice, the tap result or the aerial photo line.
export function mapStatusLine(i: { busy?: 'me' | 'tap' | 'home' | 'keep'; saving: boolean; hasHome: boolean; line: string; photoLine: string }): string {
  if (i.busy === 'me') return routeWayText.map.locating;
  if (i.busy === 'keep') return routeWayText.map.keeping;
  if (i.busy === 'home') return routeWayText.map.keepingHome;
  if (i.busy === 'tap') return routeWayText.map.searchingHere;
  if (i.saving) return i.hasHome ? MAKE_HOME_MOVE : MAKE_HOME_NEW;
  return i.line || i.photoLine;
}

// The loop you had stays on the map only while the search starts about there: a loop from elsewhere
// would pull the camera so far out that nothing of the new search can be seen.
const BESIDE_M = 1000;
export const besideSearch = (old: RoutePoint | undefined, start: RoutePoint | undefined): boolean => !!old && !!start && metersBetween(old, start) <= BESIDE_M;

// Further out than this a finger covers whole streets, so a tap is no spot to start yet.
const PIN_MIN_ZOOM = 13;
// A tap on the whole country points at a region, so the map comes closer in steps.
const CLOSER_STEP = 4;
const PIN_ZOOM = 15;

/** Choosing a start: the zoom a tap brings the map to first, or undefined when the map is close enough to point at a spot. */
export const closerFirst = (zoom: number | undefined): number | undefined =>
  zoom === undefined || zoom >= PIN_MIN_ZOOM ? undefined : Math.min(PIN_ZOOM, zoom + CLOSER_STEP);
