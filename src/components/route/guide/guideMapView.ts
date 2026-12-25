// Controls the map of a guided run without React: it follows you, looks from above or tilted, and shows the whole loop
// while the graph is open.

import type { RoutePoint } from '../../../models/route';
import { bearing, cumulative } from '../../../engine/route/routeGeometry';
import { bothCamera, wholeCamera, zoomFor } from '../../../engine/route/turns/guideCamera';
import { pointAt } from '../../../engine/route/turns/terrain';
import { GUIDE_SOURCES, TILE_SOURCE, guideStyle, lineData, type GuideColors } from '../../../engine/route/turns/guideMap';

interface MarkerLike {
  setLngLat(at: [number, number]): MarkerLike;
  setRotation(deg: number): MarkerLike;
  addTo(map: unknown): MarkerLike;
  remove(): MarkerLike;
}
interface MapEvent {
  /** Only when a person did it. */
  originalEvent?: unknown;
  sourceId?: string;
  tile?: unknown;
}
interface GuideMapLike {
  on(type: string, listener: (e: MapEvent) => void): unknown;
  getSource(id: string): { setData?: (data: unknown) => unknown } | undefined;
  easeTo(options: Record<string, unknown>): unknown;
  remove(): void;
}
export interface GuideMapLib {
  Map: new (options: Record<string, unknown>) => GuideMapLike;
  Marker: new (options: Record<string, unknown>) => MarkerLike;
}

interface GuidePlace {
  /** Metres along the line. */
  alongM: number;
  /** Where the phone says you are; on the route the line itself is steadier. */
  me?: RoutePoint;
  heading?: number;
  off: boolean;
  /** False before the phone has found you on the line; then the start is marked instead of you. */
  found: boolean;
  /** At the finish: the whole loop is behind you. */
  ended?: boolean;
  /** Metres along the line of the next turn. */
  turnM?: number;
}

type GuideCamera = 'follow' | 'whole' | 'free';

export interface GuideMapView {
  show(place: GuidePlace): void;
  camera(mode: GuideCamera): void;
  tilt(on: boolean): void;
  mark(alongM: number | undefined): void;
  /** What the strip and the sheet cover. */
  insets(top: number, bottom: number): void;
  destroy(): void;
}

const TILT_DEG = 50;
// The share of the open map that lies ahead of you.
const LOW = 0.775;
// The turn arrow on the line: this far before and after the corner.
const ARROW_M = 17;
const AHEAD_M = 12;
const MOVE_MS = 400;

function svg(size: number, body: string): HTMLElement {
  const box = document.createElement('div');
  box.style.pointerEvents = 'none';
  box.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">${body}</svg>`;
  return box;
}

const START = '<circle cx="15" cy="15" r="9" fill="var(--color-ink)" stroke="var(--color-nav-me)" stroke-width="6"/>';
const PUCK = '<circle cx="32" cy="32" r="28" fill="var(--color-nav-me)" opacity=".22"/><circle cx="32" cy="32" r="19" fill="var(--color-ink)"/><path d="M32 17 L43.5 44 L32 38 L20.5 44Z" fill="var(--color-nav-me)"/>';
const ARROW = '<path d="M15 4 26 23 15 18 4 23Z" fill="var(--color-ink)" stroke="var(--color-bg)" stroke-width="2.5" stroke-linejoin="round"/>';
const MARK = '<circle cx="13" cy="13" r="9" fill="var(--color-ink)" stroke="var(--color-bg)" stroke-width="4"/>';

export function createGuideMapView(container: HTMLElement, points: readonly RoutePoint[], lib: GuideMapLib, options: { colors: GuideColors; still: () => boolean; onFree: () => void; onReady: () => void; onTiles: (good: boolean) => void }): GuideMapView {
  const along = cumulative([...points]);
  const total = along[along.length - 1];
  const cut = (from: number, to: number): RoutePoint[] =>
    to <= from ? [] : [pointAt(points, along, from), ...points.filter((_, i) => along[i] > from && along[i] < to), pointAt(points, along, to)];
  const lineHeading = (m: number) => bearing(pointAt(points, along, Math.max(0, Math.min(total - 1, m) - 2)), pointAt(points, along, Math.min(total, m + AHEAD_M)));

  let destroyed = false;
  let place: GuidePlace = { alongM: 0, off: false, found: false };
  let mode: GuideCamera = 'whole';
  let tilted = false;
  let top = 0;
  let bottom = 0;
  let marked: number | undefined;
  const start = points[0];
  const map = new lib.Map({ container, style: guideStyle(options.colors, points), center: [start.lon, start.lat], zoom: 13, attributionControl: false, fadeDuration: 0, maxPitch: 60, dragRotate: false, pitchWithRotate: false });
  const puck = new lib.Marker({ element: svg(64, PUCK), rotationAlignment: 'map', pitchAlignment: 'viewport' });
  const arrow = new lib.Marker({ element: svg(30, ARROW), rotationAlignment: 'map', pitchAlignment: 'map' });
  const begin = new lib.Marker({ element: svg(30, START) });
  const mark = new lib.Marker({ element: svg(26, MARK) });
  const shown = new Set<MarkerLike>();
  const put = (marker: MarkerLike, at: RoutePoint | undefined, rotation?: number) => {
    if (!at) {
      if (shown.delete(marker)) marker.remove();
      return;
    }
    marker.setLngLat([at.lon, at.lat]);
    if (rotation !== undefined) marker.setRotation(rotation);
    if (!shown.has(marker)) {
      shown.add(marker);
      marker.addTo(map);
    }
  };
  const set = (id: string, line: readonly RoutePoint[]) => map.getSource(id)?.setData?.(lineData(line));

  const heading = () => (place.off && place.heading !== undefined ? place.heading : lineHeading(place.alongM));
  // Before you are on the line your own place, if there is one.
  const spot = () => (place.me && (place.off || !place.found) ? place.me : pointAt(points, along, place.alongM));

  function draw() {
    if (destroyed) return;
    const at = spot();
    set(GUIDE_SOURCES.done, cut(0, place.alongM));
    set(GUIDE_SOURCES.ahead, cut(place.alongM, total));
    set(GUIDE_SOURCES.gap, place.off && place.me ? [place.me, pointAt(points, along, place.alongM)] : []);
    put(puck, !place.ended && (place.found || place.me) ? at : undefined, heading());
    put(begin, place.ended ? points[points.length - 1] : place.found ? undefined : points[0]);
    const turn = mode !== 'whole' && place.found && !place.off ? place.turnM : undefined;
    set(GUIDE_SOURCES.turn, turn === undefined ? [] : cut(Math.max(place.alongM, turn - ARROW_M), Math.min(total, turn + ARROW_M)));
    put(arrow, turn === undefined ? undefined : pointAt(points, along, turn + ARROW_M), turn === undefined ? undefined : bearing(pointAt(points, along, turn + ARROW_M - 4), pointAt(points, along, turn + ARROW_M)));
    put(mark, marked === undefined ? undefined : pointAt(points, along, marked));
  }

  function move() {
    if (destroyed || mode === 'free') return;
    const duration = options.still() ? 0 : MOVE_MS;
    const height = container.clientHeight;
    if (mode === 'whole') {
      const padding = { top: top + 20, bottom: bottom + 36, left: 40, right: 72 };
      const { center, zoom } = wholeCamera(points, container.clientWidth - padding.left - padding.right, height - padding.top - padding.bottom);
      map.easeTo({ center: [center.lon, center.lat], zoom, bearing: 0, pitch: 0, padding, duration });
      return;
    }
    const at = spot();
    if (place.off && place.me) {
      // Off the route you and the way back are both in sight.
      const padding = { top: top + 40, bottom: bottom + 40, left: 72, right: 72 };
      const { center, zoom } = bothCamera(at, pointAt(points, along, place.alongM), Math.min(container.clientWidth - 144, height - padding.top - padding.bottom));
      map.easeTo({ center: [center.lon, center.lat], zoom, bearing: heading(), pitch: 0, padding, duration });
      return;
    }
    // You stand low in the open part of the map: what lies ahead is what counts.
    const above = Math.max(0, height - top - bottom) * LOW;
    const ahead = place.turnM === undefined ? undefined : place.turnM - place.alongM;
    map.easeTo({ center: [at.lon, at.lat], bearing: heading(), pitch: tilted ? TILT_DEG : 0, zoom: zoomFor(at.lat, above, ahead), padding: { top: top + above * 2 - (height - top - bottom), bottom, left: 0, right: 0 }, duration });
  }

  map.on('load', () => {
    if (destroyed) return;
    draw();
    options.onReady();
  });
  map.on('style.load', draw);
  const byHand = (e: MapEvent) => {
    if (mode !== 'follow' || !e.originalEvent) return;
    mode = 'free';
    options.onFree();
  };
  map.on('dragstart', byHand);
  map.on('zoomstart', byHand);
  // A map without its tiles is ready too, only empty.
  let tiles = false;
  map.on('sourcedata', (e) => {
    if (tiles || e.sourceId !== TILE_SOURCE || !e.tile) return;
    tiles = true;
    options.onTiles(true);
  });
  map.on('error', () => {
    if (!tiles && !destroyed) options.onTiles(false);
  });

  return {
    show(next) {
      place = next;
      draw();
      if (mode === 'follow') move();
    },
    camera(next) {
      mode = next;
      draw();
      move();
    },
    tilt(on) {
      tilted = on;
      if (mode === 'free') mode = 'follow';
      move();
    },
    mark(m) {
      marked = m;
      put(mark, m === undefined ? undefined : pointAt(points, along, m));
    },
    insets(nextTop, nextBottom) {
      if (nextTop === top && nextBottom === bottom) return;
      top = nextTop;
      bottom = nextBottom;
      move();
    },
    destroy() {
      destroyed = true;
      map.remove();
    },
  };
}
