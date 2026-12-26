import { describe, expect, it, vi } from 'vitest';
import { createRouteMapView, whereAmI, type MapLib, type MapLike, type MapViewDeps, type MapViewState } from './routeMapView';
import { DOUBLE_TAP_MS, MAP_LOAD_LIMIT_MS, MAP_RETRY_LATER_MS, MAP_RETRY_MAX, MAP_RETRY_MS, MAP_SOURCE_LIMIT_MS, OPENFREEMAP_STYLE, readMapColors, type MapBase } from '../../engine/route/routeMap';
import { LocateError } from '../../utils/geolocation';
import type { RouteStyle } from '../../models/route';

// Made-up points near the tripoint of the Netherlands, Belgium and Germany, a public place.
const A = { lat: 51.0548, lon: 5.0207 };
const B = { lat: 51.0601, lon: 5.0302 };

type Handler = (e: unknown) => void;
class FakeMap implements MapLike {
  static made: FakeMap[] = [];
  handlers: Record<string, Handler[]> = {};
  styles: unknown[] = [];
  fits: unknown[] = [];
  eases: Record<string, unknown>[] = [];
  removed = false;
  hit: string | string[] | undefined;
  rotationOff = 0;
  data: Record<string, unknown> = {};
  options: Record<string, unknown>;
  constructor(options: Record<string, unknown>) {
    this.options = options;
    FakeMap.made.push(this);
  }
  touchZoomRotate = { disableRotation: () => { this.rotationOff++; } };
  keyboard = { disableRotation: () => { this.rotationOff++; } };
  on(type: string, listener: unknown) {
    (this.handlers[type] ??= []).push(listener as Handler);
  }
  emit(type: string, e: unknown) {
    for (const h of this.handlers[type] ?? []) h(e);
  }
  setStyle(style: unknown) {
    this.styles.push(style);
  }
  getSource(id: string) {
    return { setData: (d: unknown) => { this.data[id] = d; } };
  }
  fitBounds(b: unknown, o?: Record<string, unknown>) {
    this.fits.push([b, o]);
  }
  easeTo(o: Record<string, unknown>) {
    this.eases.push(o);
  }
  queryRenderedFeatures() {
    return (Array.isArray(this.hit) ? this.hit : this.hit ? [this.hit] : []).map((style) => ({ properties: { style } }));
  }
  remove() {
    this.removed = true;
  }
  project([lon, lat]: [number, number]) {
    return { x: lon * 10, y: lat * 10 };
  }
  resized = 0;
  resize() {
    this.resized++;
  }
}

// A clock in hand: timers run only when the test advances them.
function clock() {
  let now = 0;
  let timers: { at: number; fn: () => void; id: number }[] = [];
  let next = 1;
  return {
    setTimer: (fn: () => void, ms: number) => { const id = next++; timers.push({ at: now + ms, fn, id }); return id; },
    clearTimer: (id: unknown) => { timers = timers.filter((t) => t.id !== id); },
    advance(ms: number) {
      now += ms;
      const due = timers.filter((t) => t.at <= now);
      timers = timers.filter((t) => t.at > now);
      due.forEach((t) => t.fn());
    },
    pending: () => timers.length,
  };
}

const lib: MapLib = { Map: FakeMap as unknown as MapLib['Map'] };
const flush = () => new Promise((r) => setTimeout(r, 0));

// The OpenFreeMap style file, made up and small.
const OFM_STYLE = { version: 8, sources: { openmaptiles: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } }, layers: [{ id: 'background', type: 'background', paint: {} }] };

function setup(opts: { base?: MapBase; online?: boolean; webgl?: boolean; load?: () => Promise<MapLib>; routes?: number; fetchStyle?: MapViewDeps['fetchStyle']; photo?: boolean; height?: number; points?: { lat: number; lon: number }[] } = {}) {
  FakeMap.made = [];
  const c = clock();
  const states: MapViewState[] = [];
  const taps: { route: RouteStyle[]; map: unknown[] } = { route: [], map: [] };
  const back: { fn: () => void; stopped: number } = { fn: () => undefined, stopped: 0 };
  const load = vi.fn(opts.load ?? (() => Promise.resolve(lib)));
  const deps: MapViewDeps = {
    load,
    colors: () => readMapColors((t) => t),
    online: () => opts.online ?? true,
    webgl: () => opts.webgl ?? true,
    motion: () => 'off',
    setTimer: c.setTimer,
    clearTimer: c.clearTimer,
    fetchStyle: vi.fn(opts.fetchStyle ?? (async () => OFM_STYLE)),
    onReturn: (fn) => {
      back.fn = fn;
      return () => { back.stopped++; };
    },
  };
  const pts = opts.points ?? [A, B];
  const routes = [{ style: 'adventure' as const, points: pts }, { style: 'simple' as const, points: [...pts].reverse() }].slice(0, opts.routes ?? 2);
  const view = createRouteMapView({ clientHeight: opts.height } as HTMLElement, opts.base ?? 'dark', { routes, chosen: routes[0]?.style, dots: { start: pts[0] } }, {
    onState: (s) => states.push(s),
    onRouteTap: (s) => taps.route.push(s),
    onMapTap: (p) => taps.map.push(p),
  }, deps, opts.photo ?? false);
  return { view, states, taps, c, load, deps, back, map: () => FakeMap.made[0] };
}

describe('loading the map', () => {
  it('starts on the plain surface and then takes OpenFreeMap; rotate and tilt off, no own attribution of MapLibre', async () => {
    const t = setup();
    await flush();
    const m = t.map();
    expect(m.options.dragRotate).toBe(false);
    expect(m.options.touchPitch).toBe(false);
    expect(m.options.maxPitch).toBe(0);
    expect(m.options.attributionControl).toBe(false);
    expect(m.rotationOff).toBe(2);
    expect((m.options.style as { sources: object }).sources).not.toHaveProperty('openmaptiles');
    expect(t.deps.fetchStyle).toHaveBeenCalledWith(OPENFREEMAP_STYLE.dark, expect.anything());
    // The style goes to the map as an object with the loops in it, so they never disappear.
    const given = m.styles[0] as { sources: Record<string, unknown>; layers: { id: string }[] };
    expect(given.sources).toHaveProperty('openmaptiles');
    expect(given.layers.map((l) => l.id)).toContain('ascend-route-chosen');
    // No tile yet, so not ready.
    expect(t.states.at(-1)).toEqual({ kind: 'loading' });
    m.emit('sourcedata', { sourceId: 'openmaptiles', tile: {} });
    expect(t.states.at(-1)).toEqual({ kind: 'ready', stage: 'vector', attribution: '© OpenMapTiles © OpenStreetMap contributors' });
    expect(t.c.pending()).toBe(0);
  });

  it('source does not answer within the limit: OSM raster, then the plain surface, and the tries after it end', async () => {
    let there = true;
    const t = setup({ fetchStyle: async () => { if (there) return OFM_STYLE; throw new Error('offline'); } });
    await flush();
    const m = t.map();
    t.c.advance(MAP_SOURCE_LIMIT_MS);
    expect((m.styles[1] as { sources: object }).sources).toHaveProperty('osm-raster');
    t.c.advance(MAP_SOURCE_LIMIT_MS);
    expect(m.styles).toHaveLength(3);
    expect(t.states.at(-1)).toEqual({ kind: 'ready', stage: 'plain', attribution: '' });
    // Every try asks one small file and leaves the map alone; after a fixed number it is silent.
    there = false;
    for (let i = 0; i < MAP_RETRY_MAX + 5; i++) {
      t.c.advance(MAP_RETRY_LATER_MS);
      await flush();
    }
    expect(m.styles).toHaveLength(3);
    expect(t.deps.fetchStyle).toHaveBeenCalledTimes(1 + MAP_RETRY_MAX);
    expect(t.c.pending()).toBe(0);
  });

  it('an error of the source: the next step at once; an error of an old source does not count', async () => {
    const t = setup();
    await flush();
    const m = t.map();
    m.emit('error', { sourceId: 'openmaptiles' });
    expect(m.styles).toHaveLength(2);
    m.emit('error', { sourceId: 'openmaptiles' });
    expect(m.styles).toHaveLength(2);
    m.emit('sourcedata', { sourceId: 'osm-raster', tile: {} });
    expect(t.states.at(-1)).toMatchObject({ kind: 'ready', stage: 'raster', attribution: '© OpenStreetMap contributors' });
    // Once ready, a single tile error keeps the map.
    m.emit('error', { sourceId: 'osm-raster' });
    expect(m.styles).toHaveLength(2);
  });

  it('no network: only the plain surface, no tiles', async () => {
    const t = setup({ online: false });
    await flush();
    expect(t.map().styles).toHaveLength(1);
    expect(JSON.stringify(t.map().styles)).not.toContain('http');
    expect(t.states.at(-1)).toMatchObject({ kind: 'ready', stage: 'plain' });
  });

  it('Geen: never a tile', async () => {
    const t = setup({ base: 'none' });
    await flush();
    expect(JSON.stringify(t.map().styles)).not.toContain('http');
  });

  it('no WebGL: a tidy line, MapLibre is not even loaded', async () => {
    const t = setup({ webgl: false });
    await flush();
    expect(t.states).toEqual([{ kind: 'unsupported' }]);
    expect(t.load).not.toHaveBeenCalled();
  });

  it('MapLibre cannot make a map: the same tidy line', async () => {
    const t = setup({ load: () => Promise.resolve({ Map: class { constructor() { throw new Error('webgl'); } } } as unknown as MapLib) });
    await flush();
    expect(t.states.at(-1)).toEqual({ kind: 'unsupported' });
  });

  it('the separate chunk does not arrive (no network) or not in time: one line, no repeat', async () => {
    const failed = setup({ load: () => Promise.reject(new Error('offline')) });
    await flush();
    expect(failed.states.at(-1)).toEqual({ kind: 'failed' });
    const slow = setup({ load: () => new Promise<MapLib>(() => {}) });
    slow.c.advance(MAP_LOAD_LIMIT_MS);
    await flush();
    expect(slow.states.at(-1)).toEqual({ kind: 'failed' });
    expect(slow.load).toHaveBeenCalledTimes(1);
  });
});

describe('the network comes back while the map is open', () => {
  const opened = async (opts: Parameters<typeof setup>[0] = {}) => {
    const net = { there: false };
    const t = setup({ online: false, fetchStyle: async () => { if (net.there) return OFM_STYLE; throw new Error('offline'); }, ...opts });
    await flush();
    return { ...t, net };
  };

  it('looks again by itself, also when the phone never tells: the loops stay and the map comes under them', async () => {
    const t = await opened();
    const m = t.map();
    expect(t.states.at(-1)).toMatchObject({ kind: 'ready', stage: 'plain' });
    t.c.advance(MAP_RETRY_MS[0]);
    await flush();
    expect(m.styles).toHaveLength(1);
    t.net.there = true;
    t.c.advance(MAP_RETRY_MS[1]);
    await flush();
    expect(sourcesOf(m.styles.at(-1))).toHaveProperty('openmaptiles');
    expect(JSON.stringify(m.styles.at(-1))).toContain('ascend-route-chosen');
    m.emit('sourcedata', { sourceId: 'openmaptiles', tile: {} });
    expect(t.states.at(-1)).toMatchObject({ kind: 'ready', stage: 'vector' });
    expect(t.c.pending()).toBe(0);
  });

  it('at once when the phone does tell, or when you come back to the app', async () => {
    const t = await opened();
    t.net.there = true;
    t.back.fn();
    await flush();
    expect(sourcesOf(t.map().styles.at(-1))).toHaveProperty('openmaptiles');
  });

  it('Luchtfoto comes back as the photo', async () => {
    const t = await opened({ photo: true, points: UTRECHT });
    t.map().emit('error', { sourceId: 'ascend-aerial' });
    t.net.there = true;
    t.back.fn();
    await flush();
    expect(sourcesOf(t.map().styles.at(-1))).toHaveProperty('ascend-aerial');
  });

  it('a map that missed tiles loads them again; a whole map is left alone', async () => {
    const t = setup();
    await flush();
    const m = t.map();
    m.emit('sourcedata', { sourceId: 'openmaptiles', tile: {} });
    t.back.fn();
    await flush();
    expect(m.styles).toHaveLength(1);
    m.emit('error', { sourceId: 'openmaptiles' });
    t.back.fn();
    await flush();
    expect(m.styles).toHaveLength(2);
  });

  it('Geen asks nothing, and after closing nothing runs anymore', async () => {
    const none = await opened({ base: 'none' });
    none.back.fn();
    none.c.advance(MAP_RETRY_LATER_MS);
    await flush();
    expect(none.deps.fetchStyle).not.toHaveBeenCalled();
    const t = await opened();
    t.view.destroy();
    expect(t.back.stopped).toBe(1);
    expect(t.c.pending()).toBe(0);
  });
});

describe('the style file', () => {
  it('does not arrive or is broken: OSM raster at once, and the old style with the loops stayed', async () => {
    const t = setup({ fetchStyle: async () => { throw new Error('offline'); } });
    await flush();
    const m = t.map();
    expect(m.styles).toHaveLength(1);
    expect((m.styles[0] as { sources: object }).sources).toHaveProperty('osm-raster');
    const broken = setup({ fetchStyle: async () => ({ nee: true }) });
    await flush();
    expect((broken.map().styles[0] as { sources: object }).sources).toHaveProperty('osm-raster');
  });

  it('it hangs: after the limit it is aborted and the raster comes', async () => {
    let signal: AbortSignal | undefined;
    const t = setup({ fetchStyle: (_url, s) => { signal = s; return new Promise(() => {}); } });
    await flush();
    t.c.advance(MAP_SOURCE_LIMIT_MS);
    expect(signal?.aborted).toBe(true);
    expect((t.map().styles[0] as { sources: object }).sources).toHaveProperty('osm-raster');
  });
});

describe('closing the panel', () => {
  it('during loading: no map, no tiles, no notice anymore', async () => {
    let resolve: (l: MapLib) => void = () => {};
    const t = setup({ load: () => new Promise<MapLib>((r) => { resolve = r; }) });
    const before = t.states.length;
    t.view.destroy();
    resolve(lib);
    await flush();
    expect(FakeMap.made).toHaveLength(0);
    expect(t.states).toHaveLength(before);
    // The load limit no longer runs either.
    expect(t.c.pending()).toBe(0);
  });

  it('while the style file is on its way: aborted, and a late answer does nothing', async () => {
    let signal: AbortSignal | undefined;
    let answer: (v: unknown) => void = () => {};
    const t = setup({ fetchStyle: (_url, s) => { signal = s; return new Promise((r) => { answer = r; }); } });
    await flush();
    t.view.destroy();
    expect(signal?.aborted).toBe(true);
    answer(OFM_STYLE);
    await flush();
    expect(t.map().styles).toHaveLength(0);
  });

  it('while the source loads: the map goes away and the limit no longer runs out', async () => {
    const t = setup();
    await flush();
    const m = t.map();
    t.view.destroy();
    expect(m.removed).toBe(true);
    expect(t.c.pending()).toBe(0);
    m.emit('error', { sourceId: 'openmaptiles' });
    expect(m.styles).toHaveLength(1);
  });
});

describe('taps and camera', () => {
  it('a tap on a loop chooses it; a tap beside it gives a point', async () => {
    const t = setup();
    await flush();
    const m = t.map();
    m.hit = 'simple';
    m.emit('click', { point: {}, lngLat: { lat: 1, lng: 2 } });
    t.c.advance(DOUBLE_TAP_MS);
    m.hit = undefined;
    m.emit('click', { point: {}, lngLat: { lat: 51.05, lng: 5.02 } });
    t.c.advance(DOUBLE_TAP_MS);
    // After going around the world a few times: back within -180 to 180.
    m.emit('click', { point: {}, lngLat: { lat: 51.05, lng: 365.02, wrap: () => ({ lat: 51.05, lng: 5.02 }) } });
    t.c.advance(DOUBLE_TAP_MS);
    expect(t.taps.route).toEqual(['simple']);
    expect(t.taps.map).toEqual([{ lat: 51.05, lon: 5.02 }, { lat: 51.05, lon: 5.02 }]);
  });

  it('a double tap zooms and drops no pin, nor does a held second tap or two fingers', async () => {
    const t = setup();
    await flush();
    const m = t.map();
    const click = () => m.emit('click', { point: {}, lngLat: { lat: 51.05, lng: 5.02 } });
    click();
    t.c.advance(DOUBLE_TAP_MS - 100);
    click();
    t.c.advance(DOUBLE_TAP_MS * 2);
    for (const next of ['touchstart', 'zoomstart']) {
      click();
      m.emit(next, {});
      t.c.advance(DOUBLE_TAP_MS * 2);
    }
    expect(t.taps.map).toEqual([]);
    click();
    t.c.advance(DOUBLE_TAP_MS);
    expect(t.taps.map).toHaveLength(1);
  });

  it('a row that comes under the map leaves your own view alone; a turn of the phone or Alles in beeld fits everything', async () => {
    const t = setup();
    await flush();
    const m = t.map();
    const n = m.fits.length;
    m.emit('movestart', {});
    t.view.resize(false);
    expect(m.fits).toHaveLength(n + 1);
    m.emit('movestart', { originalEvent: {} });
    t.view.resize(false);
    expect(m.fits).toHaveLength(n + 1);
    t.view.resize(true);
    expect(m.fits).toHaveLength(n + 2);
  });

  it('if a tap hits two loops, the loop not yet chosen wins', async () => {
    const t = setup();
    await flush();
    // The chosen loop ("Avontuurlijk") is on top and comes back first.
    t.map().hit = ['adventure', 'simple'];
    t.map().emit('click', { point: {}, lngLat: { lat: 1, lng: 2 } });
    t.map().hit = ['adventure'];
    t.map().emit('click', { point: {}, lngLat: { lat: 1, lng: 2 } });
    expect(t.taps.route).toEqual(['simple', 'adventure']);
  });

  it('new loops go to the map; Alles in beeld fits them in, without movement in Uit', async () => {
    const t = setup({ routes: 1 });
    await flush();
    const m = t.map();
    t.view.update({ routes: [], chosen: undefined, dots: { start: A, me: B } });
    expect((m.data['ascend-routes'] as { features: unknown[] }).features).toEqual([]);
    expect((m.data['ascend-dots'] as { features: unknown[] }).features).toHaveLength(2);
    t.view.fitAll();
    expect(m.fits.at(-1)).toEqual([[[A.lon, A.lat], [B.lon, B.lat]], { padding: { top: 60, bottom: 36, left: 36, right: 60 }, maxZoom: 16, duration: 0 }]);
    t.view.goTo(B);
    expect(m.eases.at(-1)).toMatchObject({ center: [B.lon, B.lat], duration: 0 });
  });

  it('a panel over the bottom of the map: everything fits above it, and the map follows the panel until you move it yourself', async () => {
    const t = setup({ height: 640 });
    t.view.setCover(300);
    await flush();
    const m = t.map();
    const opts = () => (m.fits.at(-1) as unknown[])[1];
    // The first fit already knows the panel.
    expect(opts()).toMatchObject({ padding: { top: 60, bottom: 348, left: 36, right: 60 } });
    const n = m.fits.length;
    t.view.setCover(300);
    expect(m.fits).toHaveLength(n);
    t.view.setCover(120);
    expect(opts()).toMatchObject({ padding: { top: 60, bottom: 168, left: 36, right: 60 } });
    // A panel over nearly all of the map still leaves room to fit in.
    t.view.setCover(620);
    expect(opts()).toMatchObject({ padding: { top: 8, bottom: 536, left: 36, right: 60 } });
    t.view.goTo(B);
    expect(m.eases.at(-1)).toMatchObject({ center: [B.lon, B.lat], offset: [0, -272] });
    // You moved the map: the panel no longer moves it. Alles in beeld fits above the panel again.
    const k = m.fits.length;
    m.emit('movestart', { originalEvent: {} });
    t.view.setCover(200);
    expect(m.fits).toHaveLength(k);
    t.view.fitAll();
    expect(opts()).toMatchObject({ padding: { bottom: 248 } });
    // Without a panel the map is as it was.
    t.view.setCover(0);
    t.view.fitAll();
    expect(opts()).toEqual({ padding: { top: 60, bottom: 36, left: 36, right: 60 }, maxZoom: 16, duration: 0 });
    t.view.goTo(B);
    expect(m.eases.at(-1)).not.toHaveProperty('offset');
  });

  it('no loop and only a start: zoom in on that point', async () => {
    const t = setup({ routes: 0 });
    await flush();
    t.view.fitAll();
    expect(t.map().eases.at(-1)).toMatchObject({ center: [A.lon, A.lat] });
  });
});

describe('your place for the map', () => {
  it('gives a point', async () => {
    expect(await whereAmI(() => Promise.resolve({ lat: A.lat, lon: A.lon, accuracyM: 8 }))).toEqual({ ok: true, point: A });
  });

  it('permission refused or no location: a line, never an error', async () => {
    expect(await whereAmI(() => Promise.reject(new LocateError('denied')))).toEqual({ ok: false, line: 'Geen toegang tot je locatie.' });
    expect(await whereAmI(() => Promise.reject(new LocateError('unsupported')))).toEqual({ ok: false, line: 'Je locatie is nu niet beschikbaar.' });
  });

  it('does not come in time: a line after the limit', async () => {
    expect(await whereAmI(() => new Promise(() => {}), 5)).toEqual({ ok: false, line: 'Je locatie kwam niet op tijd.' });
  });
});

// Made-up loops around public city centres.
const UTRECHT = [{ lat: 52.09, lon: 5.12 }, { lat: 52.1, lon: 5.13 }];
const ANNECY = [{ lat: 45.9, lon: 6.12 }, { lat: 45.91, lon: 6.13 }];
const sourcesOf = (style: unknown) => (style as { sources: Record<string, { tiles?: string[]; attribution?: string; maxzoom?: number }> }).sources;

describe('Luchtfoto', () => {
  it('in the Netherlands PDOK, with the loops on it; done at the first tile, with the attribution of PDOK', async () => {
    const t = setup({ photo: true, points: UTRECHT });
    await flush();
    const m = t.map();
    const src = sourcesOf(m.styles[0])['ascend-aerial'];
    expect(src.tiles?.[0]).toContain('service.pdok.nl');
    expect(src.maxzoom).toBe(19);
    expect((m.styles[0] as { layers: { id: string }[] }).layers.map((l) => l.id)).toContain('ascend-route-chosen');
    // Not OpenFreeMap first: the map fetches only the aerial photo.
    expect(t.deps.fetchStyle).not.toHaveBeenCalled();
    m.emit('sourcedata', { sourceId: 'ascend-aerial', tile: {} });
    expect(t.states.at(-1)).toEqual({ kind: 'ready', stage: 'aerial', attribution: 'Luchtfoto: Beeldmateriaal Nederland, via PDOK, CC BY 4.0', aerial: 'pdok' });
    expect(t.c.pending()).toBe(0);
  });

  it('in France IGN, elsewhere EOX', async () => {
    const fr = setup({ photo: true, points: ANNECY });
    await flush();
    expect(sourcesOf(fr.map().styles[0])['ascend-aerial'].tiles?.[0]).toContain('data.geopf.fr');
    const eox = setup({ photo: true });
    await flush();
    expect(sourcesOf(eox.map().styles[0])['ascend-aerial'].tiles?.[0]).toContain('tiles.maps.eox.at');
  });

  it('a tile error (CORS, 404): back to the map, with photoFailed for the line; never an empty map', async () => {
    const t = setup({ photo: true, points: UTRECHT });
    await flush();
    const m = t.map();
    m.emit('error', { sourceId: 'ascend-aerial' });
    expect(t.deps.fetchStyle).toHaveBeenCalledTimes(1);
    await flush();
    m.emit('sourcedata', { sourceId: 'openmaptiles', tile: {} });
    expect(t.states.at(-1)).toMatchObject({ kind: 'ready', stage: 'vector', photoFailed: true });
    expect(t.states.at(-1)).not.toHaveProperty('aerial');
  });

  it('the aerial photo does not answer within the limit: back to the map too', async () => {
    const t = setup({ photo: true, points: UTRECHT });
    await flush();
    t.c.advance(MAP_SOURCE_LIMIT_MS);
    await flush();
    t.map().emit('sourcedata', { sourceId: 'openmaptiles', tile: {} });
    expect(t.states.at(-1)).toMatchObject({ stage: 'vector', photoFailed: true });
  });

  it('offline with an empty cache: it tries the aerial photo (the cache may have tiles), then falls to the plain surface, with the line', async () => {
    const t = setup({ photo: true, points: UTRECHT, online: false });
    await flush();
    const m = t.map();
    expect(sourcesOf(m.styles[0])).toHaveProperty('ascend-aerial');
    m.emit('error', { sourceId: 'ascend-aerial' });
    expect(t.states.at(-1)).toEqual({ kind: 'ready', stage: 'plain', attribution: '', photoFailed: true });
    // No OpenFreeMap without a network; only the next look is planned.
    expect(t.deps.fetchStyle).not.toHaveBeenCalled();
    expect(t.c.pending()).toBe(1);
  });

  it('switching keeps the same map; a tap on Luchtfoto after an error tries again, without the old line', async () => {
    const t = setup({ points: UTRECHT });
    await flush();
    const m = t.map();
    m.emit('sourcedata', { sourceId: 'openmaptiles', tile: {} });
    t.view.setPhoto(true);
    expect(FakeMap.made).toHaveLength(1);
    expect(sourcesOf(m.styles.at(-1))).toHaveProperty('ascend-aerial');
    m.emit('error', { sourceId: 'ascend-aerial' });
    await flush();
    m.emit('sourcedata', { sourceId: 'openmaptiles', tile: {} });
    expect(t.states.at(-1)).toMatchObject({ photoFailed: true });
    t.view.setPhoto(true);
    m.emit('sourcedata', { sourceId: 'ascend-aerial', tile: {} });
    expect(t.states.at(-1)).toEqual(expect.objectContaining({ stage: 'aerial', aerial: 'pdok' }));
    expect(t.states.at(-1)).not.toHaveProperty('photoFailed');
    t.view.setPhoto(false);
    await flush();
    m.emit('sourcedata', { sourceId: 'openmaptiles', tile: {} });
    expect(t.states.at(-1)).toEqual({ kind: 'ready', stage: 'vector', attribution: '© OpenMapTiles © OpenStreetMap contributors' });
  });

  it('Geen: never a tile, with Luchtfoto either', async () => {
    const t = setup({ photo: true, base: 'none', points: UTRECHT });
    await flush();
    t.view.setPhoto(true);
    expect(JSON.stringify(t.map().styles)).not.toContain('http');
  });

  it('a new starting point in another country: the source that fits there', async () => {
    const t = setup({ photo: true, points: UTRECHT });
    await flush();
    const m = t.map();
    t.view.update({ routes: [], chosen: undefined, dots: { start: ANNECY[0] } });
    expect(sourcesOf(m.styles.at(-1))['ascend-aerial'].tiles?.[0]).toContain('data.geopf.fr');
    // The same source: no new style, only new loops.
    const n = m.styles.length;
    t.view.update({ routes: [], chosen: undefined, dots: { start: ANNECY[1] } });
    expect(m.styles).toHaveLength(n);
  });

  it('after closing: no style and no tile anymore', async () => {
    const t = setup({ points: UTRECHT });
    await flush();
    const m = t.map();
    t.view.destroy();
    t.view.setPhoto(true);
    expect(JSON.stringify(m.styles)).not.toContain('pdok');
  });
});

describe('Groter: rotating and a piece', () => {
  it('the phone turns back to portrait: the map recalculates and puts the loop in view again', async () => {
    const t = setup();
    await flush();
    const before = t.map().fits.length;
    t.view.resize(true);
    expect(t.map().resized).toBe(1);
    expect(t.map().fits.length).toBe(before + 1);
    t.view.destroy();
    // Nothing happens after closing.
    t.view.resize(true);
    expect(t.map().resized).toBe(1);
  });

  it('a chosen piece goes as a line to its own source; without a piece that source is empty', async () => {
    const t = setup();
    await flush();
    t.view.update({ routes: [{ style: 'adventure', points: [A, B] }], chosen: 'adventure', dots: { start: A }, piece: [A, B] });
    expect((t.map().data['ascend-piece'] as { features: unknown[] }).features).toHaveLength(1);
    t.view.update({ routes: [{ style: 'adventure', points: [A, B] }], chosen: 'adventure', dots: { start: A } });
    expect((t.map().data['ascend-piece'] as { features: unknown[] }).features).toHaveLength(0);
  });
});

describe('the map without a loop: only a centre (your place failed)', () => {
  function bare(center?: { lat: number; lon: number }, still = false) {
    FakeMap.made = [];
    const c = clock();
    const deps: MapViewDeps = { load: () => Promise.resolve(lib), colors: () => readMapColors((t) => t), online: () => true, webgl: () => true, motion: () => 'off', setTimer: c.setTimer, clearTimer: c.clearTimer, fetchStyle: async () => OFM_STYLE, ...(still ? { still: true } : {}) };
    const taps: unknown[] = [];
    const view = createRouteMapView({} as HTMLElement, 'dark', { routes: [], chosen: undefined, dots: {}, ...(center ? { center } : {}) }, { onState: () => undefined, onRouteTap: () => undefined, onMapTap: (p) => taps.push(p) }, deps);
    return { view, taps, map: () => FakeMap.made[0] };
  }

  it('the centre sets the camera, without ring or dot: it is no starting point', async () => {
    const t = bare(A);
    await flush();
    const m = t.map();
    expect(m.options.center).toEqual([A.lon, A.lat]);
    expect(m.options.zoom).toBe(14);
    t.view.update({ routes: [], chosen: undefined, dots: {}, center: A });
    expect((m.data['ascend-dots'] as { features: unknown[] }).features).toEqual([]);
    t.view.fitAll();
    expect(m.eases.at(-1)).toMatchObject({ center: [A.lon, A.lat], zoom: 14 });
  });

  it('a tap sets the ring; then the centre no longer counts for Alles in beeld', async () => {
    const t = bare(A);
    await flush();
    const m = t.map();
    t.view.update({ routes: [], chosen: undefined, dots: { pick: B }, center: A });
    expect((m.data['ascend-dots'] as { features: unknown[] }).features).toHaveLength(1);
    t.view.fitAll();
    expect(m.eases.at(-1)).toMatchObject({ center: [B.lon, B.lat], zoom: 15 });
  });

  it('still (in the page): no dragging, pinching or double tap zoom, and a tap still chooses a point', async () => {
    const t = bare(A, true);
    await flush();
    const m = t.map();
    expect(m.options).toMatchObject({ dragPan: false, touchZoomRotate: false, doubleClickZoom: false, scrollZoom: false });
    m.emit('click', { point: {}, lngLat: { lat: 51.05, lng: 5.02 } });
    expect(t.taps).toEqual([{ lat: 51.05, lon: 5.02 }]);
  });

  it('not still (sheet and Hele kaart): dragging and pinching stay on', async () => {
    const t = bare(A);
    await flush();
    expect(t.map().options).not.toHaveProperty('dragPan');
    expect(t.map().options).not.toHaveProperty('touchZoomRotate');
  });

  it('without anything: an overview', async () => {
    const t = bare();
    await flush();
    expect(t.map().options).toMatchObject({ center: [0, 0], zoom: 1 });
  });
});

describe('what lies over the map', () => {
  it('hears every move and gets the place of a point on the screen', async () => {
    const onMove = vi.fn();
    FakeMap.made = [];
    const view = createRouteMapView({} as HTMLElement, 'none', { routes: [], chosen: undefined, dots: { start: A } }, { onState: () => undefined, onRouteTap: () => undefined, onMapTap: () => undefined, onMove }, {
      load: () => Promise.resolve(lib), colors: () => readMapColors((t) => t), online: () => true, webgl: () => true, motion: () => 'off',
    });
    expect(view.project(A)).toBeUndefined();
    await flush();
    FakeMap.made[0].emit('move', {});
    expect(onMove).toHaveBeenCalledTimes(1);
    expect(view.project(A)).toEqual({ x: A.lon * 10, y: A.lat * 10 });
    view.destroy();
    expect(view.project(A)).toBeUndefined();
  });
  it('a tap on the quiet map finds only another loop, never the chosen one', async () => {
    const t = setup();
    expect(t.view.otherAt(1, 1)).toBeUndefined();
    await flush();
    t.map().hit = 'adventure';
    expect(t.view.otherAt(1, 1)).toBeUndefined();
    // Where both run, a tap opens the large map.
    t.map().hit = ['adventure', 'simple'];
    expect(t.view.otherAt(1, 1)).toBeUndefined();
    t.map().hit = 'simple';
    expect(t.view.otherAt(1, 1)).toBe('simple');
    t.map().hit = undefined;
    expect(t.view.otherAt(1, 1)).toBeUndefined();
  });
});

describe('growing into another box', () => {
  it('waits with fitting until the screen is painted, then moves on the curve of the screen', async () => {
    const s = setup();
    await flush();
    const map = FakeMap.made[0]!;
    s.view.hold();
    const before = map.fits.length;
    s.view.fitAll();
    s.view.setCover(200);
    expect(map.fits.length).toBe(before);
    s.view.enter(280);
    expect(map.fits.at(-1)).toEqual([expect.anything(), expect.objectContaining({ duration: 280, linear: true })]);
    s.c.advance(280);
    s.view.fitAll();
    expect(map.fits.at(-1)).toEqual([expect.anything(), expect.objectContaining({ duration: 0 })]);
  });

  it('frames the loops in the part of the map where the quiet map lies, and leaves them there', async () => {
    const s = setup({ height: 700 });
    await flush();
    const map = FakeMap.made[0]!;
    s.view.frame({ left: 17, top: 290, width: 378, height: 210 }, { top: 24, bottom: 40, left: 24, right: 24 }, 0);
    expect(map.fits.at(-1)).toEqual([expect.anything(), expect.objectContaining({ padding: expect.objectContaining({ top: 314, left: 41, bottom: 240 }) })]);
    const framed = map.fits.length;
    s.view.setCover(300);
    expect(map.fits.length).toBe(framed);
  });
});
