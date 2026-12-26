// Controls the route map without React. MapLibre loads when the panel opens. The base layer only
// falls forward: OpenFreeMap, then OSM raster tiles, then a plain surface; with "Luchtfoto" the
// photo comes first. After `destroy` no more calls go out. MapLibre and the clock are deps so
// tests can fake the map.

import {
  AERIAL_LIMIT_MS, aerialStyle, attributionFor, baseSourcesOf, boundsOf, cameraDuration, DOT_SOURCE, dotFeatures, DOUBLE_TAP_MS, MAP_LOAD_LIMIT_MS, MAP_RETRY_LATER_MS, MAP_RETRY_MAX, MAP_RETRY_MS, MAP_SOURCE_LIMIT_MS,
  nextStage, OPENFREEMAP_STYLE, paintOpenFreeMap, PIECE_SOURCE, pieceFeatures, plainStyle, rasterStyle, ROUTE_HIT_LAYER, ROUTE_SOURCE, routeFeatures, stagesFor,
  type MapBase, type MapColors, type MapDot, type MapRoute, type MapStage, type StyleSpec,
} from '../../engine/route/routeMap';
import { aroundBox, growEase, type Box } from '../../engine/route/mapGrow';
import type { RoutePoint, RouteStyle } from '../../models/route';
import { aerialSourceFor, type AerialId, type AerialSource } from '../../integrations/aerialImagery';
import { startFailureReason } from '../../engine/route/routeStart';
import { locateMe, LocateError, type Position2 } from '../../utils/geolocation';
import { onReturn } from '../../utils/onReturn';
import { withTimeout } from '../../utils/withTimeout';

// The part of MapLibre this uses.
type Listener = (e: never) => void;
export interface MapLike {
  on(type: string, listener: Listener): unknown;
  setStyle(style: StyleSpec, options?: { diff?: boolean }): unknown;
  getSource(id: string): { setData?: (data: unknown) => unknown } | undefined;
  fitBounds(bounds: [[number, number], [number, number]], options?: Record<string, unknown>): unknown;
  easeTo(options: Record<string, unknown>): unknown;
  queryRenderedFeatures(point: unknown, options: { layers: string[] }): { properties?: Record<string, unknown> | null }[];
  remove(): void;
  resize?(): unknown;
  redraw?(): unknown;
  unproject?(point: [number, number]): { lat: number; lng: number; wrap?: () => { lat: number; lng: number } };
  project?(lngLat: [number, number]): { x: number; y: number };
  touchZoomRotate?: { disableRotation(): void };
  keyboard?: { disableRotation(): void };
}
export interface MapLib {
  Map: new (options: Record<string, unknown>) => MapLike;
}

export type MapViewState =
  | { kind: 'loading' }
  // `aerial` is the photo source (only at that stage). `photoFailed` means the photo was on but
  // failed, so the map shows. Both are absent when they say nothing.
  | { kind: 'ready'; stage: MapStage; attribution: string; aerial?: AerialId; photoFailed?: true }
  // No WebGL, or MapLibre could not create a map.
  | { kind: 'unsupported' }
  // The separate MapLibre chunk did not arrive (no network, or too late).
  | { kind: 'failed' };

export interface MapViewData {
  routes: MapRoute[];
  chosen: RouteStyle | undefined;
  dots: Partial<Record<MapDot, RoutePoint>>;
  // The piece chosen in "Per stuk".
  piece?: RoutePoint[];
  // The centre without loop or start (your position failed): for the camera only, no ring or
  // start point.
  center?: RoutePoint;
}

export type Padding = Record<'top' | 'bottom' | 'left' | 'right', number>;

export interface MapViewDeps {
  load: () => Promise<MapLib>;
  colors: () => MapColors;
  online: () => boolean;
  webgl: () => boolean;
  motion: () => 'full' | 'calm' | 'off';
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
  // The margin around the loops when fitting; FIT_PADDING leaves room for the buttons top right.
  padding?: Padding;
  // A still map in the page: no drag, pinch or double-tap zoom, so a swipe scrolls the page; a
  // tap still picks a point.
  still?: boolean;
  // `fresh`: past the cache of the browser, to know whether the network is really there.
  // The OpenFreeMap style file, by default via fetch. Throws on an error or abort.
  fetchStyle?: (url: string, signal: AbortSignal, fresh?: boolean) => Promise<unknown>;
  // Calls when the network is back or the app is in view again; returns how to stop.
  onReturn?: (fn: () => void) => () => void;
}

async function fetchJson(url: string, signal: AbortSignal, fresh = false): Promise<unknown> {
  const res = await fetch(url, { signal, ...(fresh ? { cache: 'no-store' as const } : {}) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export interface MapViewEvents {
  onState: (state: MapViewState) => void;
  onRouteTap: (style: RouteStyle) => void;
  onMapTap: (point: RoutePoint) => void;
  // The camera moved: what lies over the map moves along.
  onMove?: () => void;
}

export interface RouteMapView {
  update(data: MapViewData): void;
  // Switching between "Kaart" and "Luchtfoto" restarts the chain with the same camera.
  setPhoto(on: boolean): void;
  fitAll(animate?: boolean): void;
  // Moved to another box (mapShare.ts): that size and margin, without the panel and your own pan.
  adopt(padding?: Padding): void;
  // Draws at once, a resized canvas is empty until it does.
  redraw(): void;
  // The loops as the quiet map shows them, in that part of this map (`spot` in its pixels), for growing and shrinking.
  frame(spot: Box, padding: Padding | undefined, ms: number): void;
  // No fit until `enter`: the screen around the map has not been painted yet.
  hold(): void;
  // Fits the screen, and for this long every fit moves with the screen that grows.
  enter(ms: number): void;
  // The box changed size: the map recalculates. It fits everything again after a turn of the phone, or as long as you
  // did not move the map yourself.
  resize(turned: boolean): void;
  // A panel lies over the bottom of the map, this many pixels high: everything fits in the part above it. The map
  // follows the panel as long as you did not move the map yourself.
  setCover(px: number): void;
  goTo(point: RoutePoint): void;
  // A tap on the layer above the still map, in pixels, becomes a tap on the map.
  tapAt(x: number, y: number): void;
  // Where a point lies on the screen, in pixels of the map; undefined while there is no map.
  project(point: RoutePoint): { x: number; y: number } | undefined;
  // The other loop under a tap on the layer above the quiet map; not where the chosen loop runs as well.
  otherAt(x: number, y: number): RouteStyle | undefined;
  destroy(): void;
}

// The two round buttons sit on the right (44 px plus edge) and the map switch top right, so no
// loop falls under them.
const FIT_PADDING = { top: 60, bottom: 36, left: 36, right: 60 };
// The quiet Briefing map has no buttons, but the attribution strip at the bottom must never
// cover the loop.
// What a fit keeps free of the map above a panel that covers nearly all of it.
const MIN_FIT_ROOM = 96;
// Above a panel: its grip and the attribution lie there, and no loop runs under them.
const COVER_FIT_GAP = 48;
// The top margin on a screen too low for the buttons and the panel both: the loop rather runs under a button.
const TIGHT_FIT_TOP = 8;
export const QUIET_FIT_PADDING = { top: 24, bottom: 40, left: 24, right: 24 };
const FIT_MAX_ZOOM = 16;
const POINT_ZOOM = 15;
// With only a centre (map without loop) a bit wider, to see the area and tap a start.
const CENTER_ZOOM = 14;

export function createRouteMapView(container: HTMLElement, base: MapBase, data: MapViewData, events: MapViewEvents, deps: MapViewDeps, photo = false): RouteMapView {
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((id) => clearTimeout(id as ReturnType<typeof setTimeout>));
  let destroyed = false;
  let map: MapLike | undefined;
  let current: MapStage | undefined;
  let settled = false;
  let timer: unknown;
  let latest = data;
  let colors: MapColors | undefined;
  let loadTimer: unknown;
  let styleStop: AbortController | undefined;
  const fetchStyle = deps.fetchStyle ?? fetchJson;
  let stages = stagesFor(base, deps.online(), photo);
  let aerial: AerialSource | undefined;
  let photoFailed = false;
  let photoOn = photo;
  // The base layer is not there (or misses tiles) and the app looks again by itself.
  let retryTimer: unknown;
  let retryStop: AbortController | undefined;
  let tries = 0;
  let missedTiles = false;
  // A tap waits a moment: a second one makes it a zoom. `tapPoint` is gone once it is no tap on a point anymore.
  let tapTimer: unknown;
  let tapPoint: RoutePoint | undefined;
  // You chose this view yourself, by hand or with "Naar mijn plek".
  let moved = false;
  let cover = 0;
  let coverKnown = false;
  let own = deps.padding;
  let entering = 0; // above 0 while the screen around the map grows
  let enterTimer: unknown;
  let held = false;
  // A linear move, not a flight, on the curve of the screen around the map.
  const along = (ms: number) => ({ duration: ms, ...(ms > 0 ? { linear: true, easing: growEase } : {}) });
  const resizeNow = () => {
    try {
      map?.resize?.();
    } catch {
      // Without a size: next time.
    }
  };
  // The margin for a fit, with the covered strip at the bottom. A panel that leaves almost nothing free still leaves
  // MIN_FIT_ROOM of map to fit in, or MapLibre refuses the fit.
  function fitPadding() {
    const p = own ?? FIT_PADDING;
    if (cover <= 0) return p;
    const want = cover + COVER_FIT_GAP;
    const high = container.clientHeight;
    if (!(high > 0) || high - p.top - want >= MIN_FIT_ROOM) return { ...p, bottom: want };
    return { ...p, top: TIGHT_FIT_TOP, bottom: Math.min(want, Math.max(p.bottom, high - TIGHT_FIT_TOP - MIN_FIT_ROOM)) };
  }
  // The middle of the part of the map that shows, against the middle of the box.
  function coverOffset(): [number, number] {
    const high = container.clientHeight;
    return [0, -(high > 0 ? Math.min(cover, Math.max(0, high - MIN_FIT_ROOM)) : cover) / 2];
  }

  const overlay = () => ({ routes: routeFeatures(latest.routes, latest.chosen), dots: dotFeatures(latest.dots), piece: pieceFeatures(latest.piece) });
  const allPoints = () => {
    const points = [...latest.routes.flatMap((r) => r.points), ...Object.values(latest.dots).filter((p): p is RoutePoint => !!p)];
    return points.length === 0 && latest.center ? [latest.center] : points;
  };
  const onlyCenter = () => latest.routes.length === 0 && !Object.values(latest.dots).some(Boolean) && !!latest.center;
  const report = (state: MapViewState) => {
    if (!destroyed) events.onState(state);
  };
  const stopTimer = () => {
    if (timer !== undefined) clearTimer(timer);
    timer = undefined;
  };
  const stopStyleFetch = () => {
    styleStop?.abort();
    styleStop = undefined;
  };

  function settle() {
    if (settled || !current) return;
    settled = true;
    stopTimer();
    report({
      kind: 'ready', stage: current, attribution: attributionFor(current, aerial),
      ...(current === 'aerial' && aerial ? { aerial: aerial.id } : {}),
      ...(photoFailed ? { photoFailed: true as const } : {}),
    });
  }

  const stopRetry = () => {
    if (retryTimer !== undefined) clearTimer(retryTimer);
    retryTimer = undefined;
    retryStop?.abort();
    retryStop = undefined;
  };
  // Only a small file is asked first, so the map you look at does not flash on every try.
  async function lookAgain() {
    stopRetry();
    if (destroyed || base === 'none' || !map) return;
    const stop = new AbortController();
    retryStop = stop;
    const limit = setTimer(() => stop.abort(), MAP_SOURCE_LIMIT_MS);
    const there = await new Promise<boolean>((resolve) => {
      stop.signal.addEventListener('abort', () => resolve(false));
      fetchStyle(OPENFREEMAP_STYLE[base === 'light' ? 'light' : 'dark'], stop.signal, true).then(() => resolve(true), () => resolve(false));
    });
    clearTimer(limit);
    if (destroyed || retryStop !== stop) return;
    retryStop = undefined;
    if (!there) return planRetry();
    photoFailed = false;
    stages = stagesFor(base, true, photoOn);
    show(stages[0]);
  }
  function planRetry() {
    if (destroyed || base === 'none' || current !== 'plain' || tries >= MAP_RETRY_MAX) return;
    retryTimer = setTimer(() => void lookAgain(), MAP_RETRY_MS[tries] ?? MAP_RETRY_LATER_MS);
    tries++;
  }
  const stopListening = (deps.onReturn ?? onReturn)(() => {
    if (!settled || (current !== 'plain' && !missedTiles)) return;
    tries = 0;
    void lookAgain();
  });

  // This stage's base layer failed: go to the next, never back.
  function fallBack() {
    if (destroyed || settled || !current) return;
    const next = nextStage(stages, current);
    if (current === 'aerial') photoFailed = true;
    if (next) show(next);
  }

  function show(stage: MapStage) {
    if (destroyed || !map || !colors) return;
    stopTimer();
    stopStyleFetch();
    stopRetry();
    current = stage;
    settled = false;
    missedTiles = false;
    const c = colors;
    try {
      if (stage === 'plain') {
        map.setStyle(plainStyle(c, overlay()), { diff: false });
        settle();
        planRetry();
        return;
      }
      timer = setTimer(fallBack, stage === 'aerial' ? AERIAL_LIMIT_MS : MAP_SOURCE_LIMIT_MS);
      if (stage === 'aerial') {
        aerial = aerialSourceFor(allPoints());
        map.setStyle(aerialStyle(c, aerial, overlay()), { diff: false });
      } else if (stage === 'raster') map.setStyle(rasterStyle(c, base, overlay()), { diff: false });
      else {
        // Fetch the style ourselves within the same limit: an address given to setStyle removes
        // the old style at once, and the loops and ring would vanish meanwhile.
        const stop = new AbortController();
        styleStop = stop;
        const m = map;
        fetchStyle(OPENFREEMAP_STYLE[base === 'light' ? 'light' : 'dark'], stop.signal).then((json) => {
          if (destroyed || stop.signal.aborted || current !== 'vector') return;
          if (!json || typeof json !== 'object' || !Array.isArray((json as StyleSpec).layers)) throw new Error('geen stijl');
          m.setStyle(paintOpenFreeMap(json as StyleSpec, c, base, overlay()), { diff: false });
        }).catch(() => {
          if (!stop.signal.aborted && current === 'vector') fallBack();
        });
      }
    } catch {
      fallBack();
    }
  }

  function fit(animate: boolean) {
    if (held) return;
    moved = false;
    if (!map) return;
    const b = boundsOf(allPoints());
    if (!b) return;
    const move = entering > 0 ? along(entering) : { duration: animate ? cameraDuration(deps.motion()) : 0 };
    try {
      if (b[0][0] === b[1][0] && b[0][1] === b[1][1]) map.easeTo({ center: b[0], zoom: onlyCenter() ? CENTER_ZOOM : POINT_ZOOM, ...move, ...(cover > 0 ? { offset: coverOffset() } : {}) });
      else map.fitBounds(b, { padding: fitPadding(), maxZoom: FIT_MAX_ZOOM, ...move });
    } catch {
      // A map without size (not visible yet): the next fit-all tap tries again.
    }
  }

  // A tap on two loops where they run close picks the one not yet chosen: whoever taps a loop wants to switch.
  function loopAt(point: unknown): RouteStyle | undefined {
    const styles = loopsAt(point);
    return styles.find((st) => st !== latest.chosen) ?? styles[0];
  }
  function loopsAt(point: unknown): RouteStyle[] {
    try {
      return (map?.queryRenderedFeatures(point, { layers: [ROUTE_HIT_LAYER] }) ?? [])
        .map((f) => f.properties?.style)
        .filter((st): st is RouteStyle => st === 'simple' || st === 'adventure');
    } catch {
      // The layer can be gone during a style change: then it is a tap on the map.
      return [];
    }
  }

  function waitForSecondTap(point: RoutePoint | undefined) {
    if (tapTimer !== undefined) clearTimer(tapTimer);
    tapPoint = point;
    tapTimer = setTimer(() => {
      tapTimer = undefined;
      const chosen = tapPoint;
      tapPoint = undefined;
      if (chosen && !destroyed) events.onMapTap(chosen);
    }, DOUBLE_TAP_MS);
  }

  async function start() {
    if (!deps.webgl()) {
      report({ kind: 'unsupported' });
      return;
    }
    report({ kind: 'loading' });
    let lib: MapLib;
    try {
      lib = await new Promise<MapLib>((resolve, reject) => {
        loadTimer = setTimer(() => reject(new Error('timeout')), MAP_LOAD_LIMIT_MS);
        const done = () => { clearTimer(loadTimer); loadTimer = undefined; };
        deps.load().then((l) => { done(); resolve(l); }, (err: unknown) => { done(); reject(err); });
      });
    } catch {
      report({ kind: 'failed' });
      return;
    }
    // The panel closed while loading: no map, no tiles.
    if (destroyed) return;
    try {
      colors = deps.colors();
      const b = boundsOf(allPoints());
      const center = b ? [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2] : [0, 0];
      map = new lib.Map({
        container,
        style: plainStyle(colors, overlay()),
        center,
        zoom: b ? (onlyCenter() ? CENTER_ZOOM : 13) : 1,
        attributionControl: false,
        dragRotate: false,
        touchPitch: false,
        pitchWithRotate: false,
        rollEnabled: false,
        maxPitch: 0,
        fadeDuration: deps.motion() === 'full' ? 300 : 0,
        ...(deps.still ? { dragPan: false, touchZoomRotate: false, doubleClickZoom: false, scrollZoom: false } : {}),
      });
      map.touchZoomRotate?.disableRotation();
      map.keyboard?.disableRotation();
    } catch {
      map = undefined;
      report({ kind: 'unsupported' });
      return;
    }
    const m = map;
    m.on('sourcedata', ((e: { sourceId?: string; tile?: unknown }) => {
      if (!current || e.tile === undefined || !e.sourceId || !baseSourcesOf(current).includes(e.sourceId)) return;
      if (!settled) tries = 0;
      settle();
    }) as Listener);
    m.on('error', ((e: { sourceId?: string }) => {
      // An error from an old stage does not count; one without a source (style, font) does.
      if (!current) return;
      if (e.sourceId && !baseSourcesOf(current).includes(e.sourceId)) return;
      if (settled) missedTiles = current !== 'plain';
      else fallBack();
    }) as Listener);
    m.on('move', (() => events.onMove?.()) as Listener);
    m.on('click', ((e: { point: unknown; lngLat: { lat: number; lng: number; wrap?: () => { lat: number; lng: number } } }) => {
      const hit = loopAt(e.point);
      // Dragging around the world a few times: wrap back to -180 to 180.
      const p = typeof e.lngLat.wrap === 'function' ? e.lngLat.wrap() : e.lngLat;
      const second = tapTimer !== undefined;
      if (hit) events.onRouteTap(hit);
      // A map without zoom has no double tap to wait for.
      else if (deps.still) return events.onMapTap({ lat: p.lat, lon: p.lng });
      waitForSecondTap(hit || second ? undefined : { lat: p.lat, lon: p.lng });
    }) as Listener);
    // The second tap has begun, or two fingers or a held second tap zoom: no choice of a point.
    const noTap = (() => {
      if (tapTimer !== undefined) waitForSecondTap(undefined);
    }) as Listener;
    // Only a movement by hand carries the event it came from.
    m.on('movestart', ((e: { originalEvent?: unknown }) => {
      if (e.originalEvent) moved = true;
    }) as Listener);
    m.on('touchstart', noTap);
    m.on('zoomstart', noTap);
    fit(false);
    show(stages[0]);
  }

  void start();

  return {
    update(next) {
      latest = next;
      if (!map || destroyed) return;
      // Loops in another country need the photo source that fits there.
      if (current === 'aerial' && aerial && aerialSourceFor(allPoints()).id !== aerial.id) {
        show('aerial');
        return;
      }
      const o = overlay();
      try {
        map.getSource(ROUTE_SOURCE)?.setData?.(o.routes);
        map.getSource(DOT_SOURCE)?.setData?.(o.dots);
        map.getSource(PIECE_SOURCE)?.setData?.(o.piece);
      } catch {
        // During a style change the new style picks up the latest loops itself.
      }
    },
    setPhoto(on) {
      photoFailed = false;
      photoOn = on;
      tries = 0;
      stages = stagesFor(base, deps.online(), on);
      // Still loading: start() picks up the new stage.
      if (!map || destroyed) return;
      show(stages[0]);
    },
    fitAll: (animate = true) => fit(animate),
    adopt(padding) {
      own = padding;
      cover = 0;
      coverKnown = false;
      moved = false;
      entering = 0;
      held = false;
      if (destroyed) return;
      resizeNow();
    },
    redraw() {
      if (!destroyed) map?.redraw?.();
    },
    hold() {
      held = true;
    },
    frame(spot, padding, ms) {
      if (!map || destroyed) return;
      const b = boundsOf(allPoints());
      if (!b) return;
      const p = padding ?? FIT_PADDING;
      const wide = container.clientWidth;
      const high = container.clientHeight;
      // Later fits of the panel leave this view alone.
      moved = true;
      try {
        if (b[0][0] === b[1][0] && b[0][1] === b[1][1]) {
          map.easeTo({ center: b[0], zoom: onlyCenter() ? CENTER_ZOOM : POINT_ZOOM, ...along(ms), offset: [spot.left + spot.width / 2 - wide / 2, spot.top + spot.height / 2 - high / 2] });
        } else {
          map.fitBounds(b, { padding: aroundBox(spot, p, wide, high), maxZoom: FIT_MAX_ZOOM, ...along(ms) });
        }
        if (ms === 0) map.redraw?.();
      } catch {
        // Without a size there is no movement.
      }
    },
    enter(ms) {
      if (enterTimer !== undefined) clearTimer(enterTimer);
      entering = ms;
      held = false;
      enterTimer = setTimer(() => {
        entering = 0;
        enterTimer = undefined;
      }, ms);
      fit(true);
    },
    resize(turned) {
      if (!map || destroyed) return;
      resizeNow();
      if (turned || !moved) fit(false);
    },
    setCover(px) {
      const next = Math.max(0, Math.round(px));
      if (next === cover) return;
      // The first height of the panel is how the screen opens, not a movement.
      const first = !coverKnown;
      coverKnown = true;
      cover = next;
      if (map && !destroyed && !moved) fit(!first);
    },
    tapAt(x, y) {
      if (!map?.unproject) return;
      try {
        const raw = map.unproject([x, y]);
        const p = typeof raw.wrap === 'function' ? raw.wrap() : raw;
        if (Number.isFinite(p.lat) && Number.isFinite(p.lng)) events.onMapTap({ lat: p.lat, lon: p.lng });
      } catch {
        // Without a size there is no point.
      }
    },
    project(point) {
      try {
        const p = map?.project?.([point.lon, point.lat]);
        return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x, y: p.y } : undefined;
      } catch {
        return undefined;
      }
    },
    otherAt(x, y) {
      const styles = loopsAt([x, y]);
      return latest.chosen && styles.includes(latest.chosen) ? undefined : styles[0];
    },
    goTo(point) {
      if (!map) return;
      moved = true;
      try {
        map.easeTo({ center: [point.lon, point.lat], zoom: POINT_ZOOM, duration: cameraDuration(deps.motion()), ...(cover > 0 ? { offset: coverOffset() } : {}) });
      } catch {
        // Without a size there is no movement.
      }
    },
    destroy() {
      destroyed = true;
      stopTimer();
      stopStyleFetch();
      stopRetry();
      stopListening();
      if (enterTimer !== undefined) clearTimer(enterTimer);
      if (tapTimer !== undefined) clearTimer(tapTimer);
      if (loadTimer !== undefined) clearTimer(loadTimer);
      loadTimer = undefined;
      const m = map;
      map = undefined;
      try {
        m?.remove();
      } catch {
        // Already gone.
      }
    },
  };
}

const MAP_LOCATE_LIMIT_MS = 15_000;

// Your position for the dot and "Naar mijn plek": a coarse one is enough, without the precise
// question, with a time limit. Never throws and is not saved. A start point goes through
// startFromMap with a stricter limit.
export async function whereAmI(
  locate: () => Promise<Position2> = () => locateMe({ precise: true, timeoutMs: 10_000, maximumAge: 30_000 }),
  limitMs = MAP_LOCATE_LIMIT_MS,
): Promise<{ ok: true; point: RoutePoint } | { ok: false; line: string }> {
  try {
    const p = await withTimeout(locate(), limitMs);
    return { ok: true, point: { lat: p.lat, lon: p.lon } };
  } catch (err) {
    return { ok: false, line: startFailureReason(err instanceof LocateError ? err.reason : 'timeout') };
  }
}
