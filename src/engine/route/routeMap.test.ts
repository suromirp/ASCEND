import { describe, expect, it } from 'vitest';
import { closerFirst, attributionFor, boundsOf, cameraDuration, dotFeatures, MAP_TOKENS, nextStage, overlayLayers, overlayColors, paintOpenFreeMap, aerialStyle, photoFallbackLine, photoOffered, plainStyle, resolveMapPhoto, rasterStyle, readMapColors, resolveMapBase, ROUTE_HIT_LAYER, ROUTE_HIT_WIDTH, routeFeatures, stagesFor, type MapColors, type StyleSpec, mapStatusLine, MAKE_HOME_MOVE, MAKE_HOME_NEW, groundLine, fitRoutes , sketchFeatures, besideSearch, pieceFeatures } from './routeMap';
import { AERIAL_SOURCES } from '../../integrations/aerialImagery';

// Made-up points at the Drielandenpunt, a public place.
const A = { lat: 51.0548, lon: 5.0207 };
const B = { lat: 51.0601, lon: 5.0302 };
const C = { lat: 51.0499, lon: 5.0111 };
// Each colour is its token name, so the test shows which token lands where.
const colors = readMapColors((token) => ` ${token} `);
const overlay = { routes: routeFeatures([{ style: 'adventure', points: [A, B, C] }], 'adventure'), dots: dotFeatures({ start: A }) };

describe('background map: order and fallback', () => {
  it('Donker is the advice; an unknown value too', () => {
    expect(resolveMapBase(undefined)).toBe('dark');
    expect(resolveMapBase('onzin')).toBe('dark');
    expect(resolveMapBase('light')).toBe('light');
    expect(resolveMapBase('none')).toBe('none');
  });

  it('OpenFreeMap, then OSM raster, then the plain surface; only forwards', () => {
    const stages = stagesFor('dark', true);
    expect(stages).toEqual(['vector', 'raster', 'plain']);
    expect(nextStage(stages, 'vector')).toBe('raster');
    expect(nextStage(stages, 'raster')).toBe('plain');
    expect(nextStage(stages, 'plain')).toBeUndefined();
  });

  it('no network or Geen: the plain surface at once, without tiles', () => {
    expect(stagesFor('dark', false)).toEqual(['plain']);
    expect(stagesFor('light', false)).toEqual(['plain']);
    expect(stagesFor('none', true)).toEqual(['plain']);
  });

  it('attribution per source, on the map', () => {
    expect(attributionFor('vector')).toContain('© OpenMapTiles');
    expect(attributionFor('vector')).toContain('© OpenStreetMap contributors');
    expect(attributionFor('raster')).toBe('© OpenStreetMap contributors');
    expect(attributionFor('plain')).toBe('');
  });
});

describe('loops and dots', () => {
  it('no loop: no lines, but the start', () => {
    expect(routeFeatures([], undefined).features).toEqual([]);
    expect(dotFeatures({ start: A }).features.map((f) => f.properties.kind)).toEqual(['start']);
  });

  it('one loop: it is the chosen one', () => {
    const f = routeFeatures([{ style: 'simple', points: [A, B] }], 'simple').features;
    expect(f).toHaveLength(1);
    expect(f[0].properties).toEqual({ style: 'simple', chosen: true });
    expect(f[0].geometry.coordinates[0]).toEqual([A.lon, A.lat]);
  });

  it('two loops: the chosen one is on top, a line of one point drops out', () => {
    const f = routeFeatures([{ style: 'adventure', points: [A, B, C] }, { style: 'simple', points: [A, C] }, { style: 'simple', points: [A] }], 'adventure').features;
    expect(f.map((x) => x.properties.style)).toEqual(['simple', 'adventure']);
    expect(f.at(-1)?.properties.chosen).toBe(true);
  });

  it('your place above the start, a chosen point below it', () => {
    expect(dotFeatures({ me: B, start: A, pick: C }).features.map((f) => f.properties.kind)).toEqual(['pick', 'start', 'me']);
  });

  it('the box around everything', () => {
    expect(boundsOf([])).toBeUndefined();
    expect(boundsOf([A, B, C])).toEqual([[C.lon, C.lat], [B.lon, B.lat]]);
  });

  it('the tap layer is wide and invisible', () => {
    const hit = overlayLayers(overlayColors(colors, 'dark', 'vector')).find((l) => l.id === ROUTE_HIT_LAYER) as { paint: Record<string, unknown> };
    expect(ROUTE_HIT_WIDTH).toBeGreaterThanOrEqual(24);
    expect(hit.paint['line-width']).toBe(ROUTE_HIT_WIDTH);
    expect(hit.paint['line-opacity']).toBe(0);
  });

  it('chosen in mint, the other muted and thinner, dots in ice blue', () => {
    const layers = overlayLayers(overlayColors(colors, 'dark', 'vector')) as { id: string; paint: Record<string, unknown> }[];
    const by = (id: string) => layers.find((l) => l.id === id)!.paint;
    expect(by('ascend-route-chosen')['line-color']).toBe(MAP_TOKENS.action);
    // The other loop has its own token and a dark casing, and lies thinner under the chosen one.
    expect(by('ascend-route-other')['line-color']).toBe(MAP_TOKENS.routeOther);
    expect(by('ascend-route-other')['line-dasharray']).toBeUndefined();
    expect(by('ascend-route-other')['line-width']).toBeLessThan(by('ascend-route-chosen')['line-width'] as number);
    expect(layers.findIndex((l) => l.id === 'ascend-route-other')).toBeLessThan(layers.findIndex((l) => l.id === 'ascend-route-chosen'));
    expect(by('ascend-route-other-casing')['line-color']).toBe(MAP_TOKENS.bg);
    expect(overlayColors(colors, 'light', 'vector').other).toBe(MAP_TOKENS.routeOtherOnLight);
    // One mint accent: only the chosen loop is mint.
    expect(layers.filter((l) => JSON.stringify(l.paint).includes(MAP_TOKENS.action)).map((l) => l.id)).toEqual(['ascend-route-chosen']);
    expect(JSON.stringify(by('ascend-dots'))).toContain(MAP_TOKENS.status);
  });

  it('on Licht the variants for light', () => {
    expect(overlayColors(colors, 'light', 'vector').chosen).toBe(MAP_TOKENS.actionOnLight);
    // The plain fill is always dark.
    expect(overlayColors(colors, 'light', 'plain').chosen).toBe(MAP_TOKENS.action);
  });
});

describe('stijlen', () => {
  const tokenOnly = (style: StyleSpec) => {
    // Every colour is a token, never a hex or rgba.
    const json = JSON.stringify(style);
    expect(json).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
  };

  it('plain surface: no outside source, loops on it', () => {
    const s = plainStyle(colors, overlay);
    expect(Object.keys(s.sources)).toEqual(['ascend-routes', 'ascend-dots', 'ascend-piece', 'ascend-sketch']);
    expect(JSON.stringify(s)).not.toContain('http');
    tokenOnly(s);
  });

  it('OSM raster: inverted to dark, with attribution', () => {
    const s = rasterStyle(colors, 'dark', overlay);
    const src = s.sources['osm-raster'] as { tiles: string[]; attribution: string };
    expect(src.tiles[0]).toBe('https://tile.openstreetmap.org/{z}/{x}/{y}.png');
    expect(src.attribution).toBe('© OpenStreetMap contributors');
    const raster = s.layers.find((l) => l.id === 'osm-raster') as { paint: Record<string, number> };
    expect(raster.paint['raster-brightness-min']).toBeGreaterThan(raster.paint['raster-brightness-max']);
    tokenOnly(s);
    expect(JSON.stringify(rasterStyle(colors, 'light', overlay))).not.toContain('raster-brightness');
  });

  it('OpenFreeMap Dark in the tokens, paths visible, unknown layers untouched, loops on top', () => {
    const ofm: StyleSpec = {
      version: 8,
      sources: { openmaptiles: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
      layers: [
        { id: 'background', type: 'background', paint: { 'background-color': 'rgb(12,12,12)' } },
        { id: 'water', type: 'fill', paint: { 'fill-color': 'rgb(27,27,29)' } },
        { id: 'highway_path', type: 'line', paint: { 'line-color': 'rgb(27,27,29)', 'line-dasharray': [1.5, 1.5] } },
        { id: 'place_city', type: 'symbol', layout: { 'text-size': 10 }, paint: { 'text-color': 'rgb(101,101,101)' } },
        { id: 'landcover_wood', type: 'fill', paint: { 'fill-color': 'rgb(32,32,32)', 'fill-pattern': 'wood-pattern', 'fill-opacity': 0.4 } },
        { id: 'iets_nieuws', type: 'heatmap', paint: { a: 1 } },
      ],
    };
    const s = paintOpenFreeMap(ofm, colors, 'dark', overlay);
    const paint = (id: string) => (s.layers.find((l) => l.id === id) as { paint: Record<string, unknown> }).paint;
    expect(paint('background')['background-color']).toBe(MAP_TOKENS.bg);
    expect(paint('water')['fill-color']).toBe(MAP_TOKENS.mapWater);
    expect(paint('highway_path')['line-color']).toBe(MAP_TOKENS.control);
    expect(paint('highway_path')['line-dasharray']).toEqual([1.5, 1.5]);
    expect(paint('iets_nieuws')).toEqual({ a: 1 });
    // Wood has its own colour and stays when you zoom in.
    expect(paint('landcover_wood')).toEqual({ 'fill-color': MAP_TOKENS.mapGreen, 'fill-opacity': 1 });
    expect((s.layers.find((l) => l.id === 'place_city') as { layout: Record<string, unknown> }).layout['text-size']).toBe(12);
    expect(s.layers.at(-1)?.id).toBe('ascend-dots');
    expect(s.sources.openmaptiles).toBeDefined();
  });

  it('a style without layers does not break', () => {
    const s = paintOpenFreeMap({ version: 8 } as unknown as StyleSpec, colors as MapColors, 'dark', overlay);
    expect(s.layers.map((l) => l.id)).toContain(ROUTE_HIT_LAYER);
  });

  it('Licht leaves the colours of OpenFreeMap alone', () => {
    const s = paintOpenFreeMap({ version: 8, sources: {}, layers: [{ id: 'background', type: 'background', paint: { 'background-color': 'x' } }] }, colors, 'light', overlay);
    expect((s.layers[0] as { paint: Record<string, unknown> }).paint['background-color']).toBe('x');
  });
});

describe('beweging', () => {
  it('only in Vol does the camera move, within 150 to 400 ms', () => {
    expect(cameraDuration('full')).toBeGreaterThanOrEqual(150);
    expect(cameraDuration('full')).toBeLessThanOrEqual(400);
    expect(cameraDuration('calm')).toBe(0);
    expect(cameraDuration('off')).toBe(0);
  });
});

describe('Kaart or Luchtfoto', () => {
  const pdok = AERIAL_SOURCES.pdok;
  const overlay = { routes: routeFeatures([{ style: 'adventure', points: [A, B] }], 'adventure'), dots: dotFeatures({ start: A }) };

  it('the ladder: first the aerial photo, then the same steps as Kaart; without network the aerial photo (cache) and then the plain surface', () => {
    expect(stagesFor('dark', true, true)).toEqual(['aerial', 'vector', 'raster', 'plain']);
    expect(stagesFor('light', true, true)).toEqual(['aerial', 'vector', 'raster', 'plain']);
    expect(stagesFor('dark', false, true)).toEqual(['aerial', 'plain']);
    expect(stagesFor('none', true, true)).toEqual(['plain']);
    expect(stagesFor('dark', true)).toEqual(['vector', 'raster', 'plain']);
    expect(photoOffered('none')).toBe(false);
    expect(photoOffered('light')).toBe(true);
  });

  it('an old back-up without the field, or nonsense: Kaart', () => {
    expect(resolveMapPhoto(undefined)).toBe('map');
    expect(resolveMapPhoto('satelliet')).toBe('map');
    expect(resolveMapPhoto('photo')).toBe('photo');
  });

  it('the style: one raster source with its own maxzoom, bounds and attribution; the loop mint on a dark edge, with Licht too', () => {
    const s = aerialStyle(colors, pdok, overlay);
    const src = s.sources['ascend-aerial'] as { tiles: string[]; maxzoom: number; bounds: number[]; attribution: string };
    expect(src.tiles).toEqual([pdok.tiles]);
    expect(src.maxzoom).toBe(19);
    expect(src.bounds).toEqual(pdok.bounds);
    expect(src.attribution).toBe(pdok.attribution);
    const chosen = s.layers.find((l) => l.id === 'ascend-route-chosen') as { paint: Record<string, string> };
    const casing = s.layers.find((l) => l.id === 'ascend-route-casing') as { paint: Record<string, string> };
    expect(chosen.paint['line-color']).toBe(colors.action);
    expect(casing.paint['line-color']).toBe(colors.bg);
    expect(overlayColors(colors, 'light', 'aerial').casing).toBe(colors.bg);
    expect(JSON.stringify(s)).not.toMatch(/#[0-9a-f]{3,6}\b|rgba?\(/i);
  });

  it('the attribution and the line when falling back', () => {
    expect(attributionFor('aerial', pdok)).toBe(pdok.attribution);
    expect(attributionFor('aerial')).toBe('');
    expect(photoFallbackLine(false, true)).toBe('');
    expect(photoFallbackLine(true, true)).toBe('De luchtfoto laadt niet. Je ziet de kaart.');
    expect(photoFallbackLine(true, false)).toContain('Zonder netwerk');
  });
});

describe('the line under the map', () => {
  it('while saving a tapped point as Thuis there is a line', () => {
    const base = { saving: false, hasHome: true, line: '', photoLine: '' };
    expect(mapStatusLine({ ...base, busy: 'home' })).toBe('Thuis wordt bewaard.');
    expect(mapStatusLine({ ...base, busy: 'tap' })).toBe('De route wordt gezocht vanaf dit punt.');
    expect(mapStatusLine({ ...base, saving: true })).toBe(MAKE_HOME_MOVE);
    expect(mapStatusLine({ ...base, saving: true, hasHome: false })).toBe(MAKE_HOME_NEW);
    expect(mapStatusLine(base)).toBe('');
  });
  it('offline (tiles do not load): the map says it in one sentence', () => {
    const line = groundLine({ stage: 'plain', base: 'dark', photoFailed: false, online: false });
    expect(line).toBe('Zonder netwerk laadt de kaart niet. Je ziet alleen de route.');
    expect(mapStatusLine({ saving: false, hasHome: false, line: '', photoLine: line })).toBe(line);
    expect(groundLine({ stage: 'plain', base: 'dark', photoFailed: true, online: true })).toBe('De kaart laadt niet. Je ziet alleen de route.');
    expect(groundLine({ stage: 'vector', base: 'dark', photoFailed: true, online: false })).toBe('Zonder netwerk is er geen luchtfoto.');
    // Base map Geen: the plain fill is a choice, not an error.
    expect(groundLine({ stage: 'plain', base: 'none', photoFailed: false, online: false })).toBe('');
  });
});

describe('the camera beside the route that was on the map', () => {
  const old = { style: 'simple' as const, ghost: true as const, points: [{ lat: 52, lon: 6 }, { lat: 52.01, lon: 6 }] };
  const found = { style: 'simple' as const, points: [{ lat: 52, lon: 6 }, { lat: 52.02, lon: 6 }] };

  it('keeps that route in view when the start is still on it, so nothing jumps', () => {
    expect(fitRoutes([old], { lat: 52.001, lon: 6.001 })).toEqual([old]);
  });

  it('leaves it out of the fit when the start moved away, so the map goes there at once', () => {
    expect(fitRoutes([old], { lat: 52, lon: 6.05 })).toEqual([]);
    expect(fitRoutes([old], undefined)).toEqual([]);
  });

  it('always fits the loops themselves', () => {
    expect(fitRoutes([found], { lat: 53, lon: 7 })).toEqual([found]);
  });
});

describe('the sketch of a running search', () => {
  it('draws the aim as a line and only hills and paths as dots', () => {
    const at = { lat: 52, lon: 5 };
    const made = sketchFeatures({ aim: [at, { lat: 52.01, lon: 5 }, at], features: [{ ...at, kind: 'hill' }, { ...at, kind: 'dirt_path' }, { ...at, kind: 'water' }] });
    expect(made.features.map((f) => f.properties.kind)).toEqual(['hill', 'path', 'aim']);
    expect(sketchFeatures(undefined).features).toEqual([]);
    expect(sketchFeatures({ aim: [at] }).features).toEqual([]);
  });
});

describe('the loop that stays on the map while a new search runs', () => {
  const at = { lat: 52.4, lon: 6.9 };
  it('stays when it starts about where the search starts', () => {
    expect(besideSearch(at, { lat: 52.404, lon: 6.9 })).toBe(true);
  });
  it('goes when the search is somewhere else, or nobody knows where yet', () => {
    expect(besideSearch(at, { lat: 52.45, lon: 6.96 })).toBe(false);
    expect(besideSearch(at, undefined)).toBe(false);
    expect(besideSearch(undefined, at)).toBe(false);
  });
});

describe('the stretch you avoided on the map', () => {
  it('follows the stretch you tapped, thin and quiet, unlike the edge around a piece', () => {
    const points = [{ lat: 52.5, lon: 5.5 }, { lat: 52.501, lon: 5.501 }, { lat: 52.502, lon: 5.502 }];
    const [avoided] = pieceFeatures(points, true).features;
    expect(avoided.geometry.coordinates).toEqual(points.map((p) => [p.lon, p.lat]));
    expect(avoided.properties).toEqual({ avoided: true });
    expect(pieceFeatures(points).features[0].properties).toEqual({});
  });
});

it('a tap on the whole country comes closer first, in steps, and a tap on streets is the spot', () => {
  expect([6.2, 10.2, 12.9].map(closerFirst)).toEqual([10.2, 14.2, 15]);
  expect([13, 16, undefined].map(closerFirst)).toEqual([undefined, undefined, undefined]);
});
