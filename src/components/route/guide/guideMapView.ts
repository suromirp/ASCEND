// Controls the map of a guided run without React: it follows you, looks from above or tilted, and shows the whole loop
// while the graph is open.

import type { RoutePoint } from '../../../models/route';
import type { Jump } from '../../../models/turnCue';
import { bearing, cumulative, metersBetween } from '../../../engine/route/routeGeometry';
import { wayLabelM, type OpenMap } from '../../../engine/route/turns/wayLabel';
import { bothCamera, chosenZoom, metresPerPx, stepZoom, wholeCamera, zoomFor } from '../../../engine/route/turns/guideCamera';
import { ON_LINE, ownPlace } from '../../../engine/route/turns/ownPlace';
import { onLine } from '../../../engine/route/turns/otherWays';
import { signedAngle } from '../../../engine/route/turns/turnRequest';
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
  originalEvent?: { touches?: { length: number } };
  sourceId?: string;
  tile?: unknown;
}
interface GuideMapLike {
  on(type: string, listener: (e: MapEvent) => void): unknown;
  getSource(id: string): { setData?: (data: unknown) => unknown } | undefined;
  easeTo(options: Record<string, unknown>): unknown;
  getZoom(): number;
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
  /** How sure the phone is of it. */
  accuracyM?: number;
  heading?: number;
  /** Off the route: the piece ahead of you that you go back to. */
  backM?: number;
  off: boolean;
  /** False before the phone has found you on the line; then the start is marked instead of you. */
  found: boolean;
  /** At the finish: the whole loop is behind you. */
  ended?: boolean;
  /** Metres along the line of the next turn. */
  turnM?: number;
  /** Without a route the line is the way you went: you are where the phone says, and your start stays marked. */
  free?: boolean;
}

/** Something just above the sheet, in pixels from the left and up from the sheet. */
interface MapCorner {
  left: number;
  right: number;
  high: number;
}

type GuideCamera = 'follow' | 'whole' | 'free';

/** Another way at a crossing ahead: a grey line with what it costs, and a tap takes it. */
interface GuideMapWay {
  way: readonly RoutePoint[];
  text: string;
  label: string;
}

export interface GuideMapView {
  /** Another line under the same map; its jumps are not drawn. */
  route(points: readonly RoutePoint[], jumps?: readonly Jump[]): void;
  /** The label waits as long as `onTake` does. */
  ways(ways: readonly GuideMapWay[], onTake: (index: number) => Promise<unknown>): void;
  /** The ways home to choose from, the first one as the line to follow; nothing puts the map back. */
  homes(ways?: readonly (readonly RoutePoint[])[]): void;
  show(place: GuidePlace): void;
  camera(mode: GuideCamera): void;
  tilt(on: boolean): void;
  /** One step closer or further; that size stays. */
  resize(step: 1 | -1): void;
  mark(alongM: number | undefined): void;
  /** What the strip and the sheet cover. */
  insets(top: number, bottom: number, corners?: MapCorner[]): void;
  destroy(): void;
}

const TILT_DEG = 50;
// The share of the open map that lies ahead of you.
const LOW = 0.775;
// The turn arrow on the line: this far before and after the corner.
const ARROW_M = 17;
const AHEAD_M = 12;
const MOVE_MS = 400;
// A shorter line to the route would be two loose dots beside your own.
const GAP_M = 30;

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

export function createGuideMapView(container: HTMLElement, first: readonly RoutePoint[], lib: GuideMapLib, options: { colors: GuideColors; still: () => boolean; /** The size chosen by hand before. */ size?: number; onSize: (zoom: number) => void; onFree: () => void; onReady: () => void; onTiles: (good: boolean) => void }): GuideMapView {
  let points = first;
  let along = cumulative([...points]);
  let total = along[along.length - 1];
  let jumps: readonly Jump[] = [];
  const cut = (from: number, to: number): RoutePoint[] =>
    to <= from ? [] : [pointAt(points, along, from), ...points.filter((_, i) => along[i] > from && along[i] < to), pointAt(points, along, to)];
  const pieces = (from: number, to: number): RoutePoint[][] => {
    const lines: RoutePoint[][] = [];
    let at = from;
    for (const j of jumps) {
      if (j.toM <= at || j.fromM >= to) continue;
      lines.push(cut(at, j.fromM));
      at = j.toM;
    }
    return [...lines, cut(at, to)];
  };
  const lineHeading = (m: number) => bearing(pointAt(points, along, Math.max(0, Math.min(total - 1, m) - 2)), pointAt(points, along, Math.min(total, m + AHEAD_M)));

  let destroyed = false;
  let place: GuidePlace = { alongM: 0, off: false, found: false };
  let mode: GuideCamera = 'whole';
  let tilted = false;
  let top = 0;
  let bottom = 0;
  let corners: MapCorner[] = [];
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
  const set = (id: string, ...lines: (readonly RoutePoint[])[]) => map.getSource(id)?.setData?.(lineData(...lines));
  let others: { way: readonly RoutePoint[]; steps: number[]; marker: MarkerLike; m?: number }[] = [];
  let zoom = 16;
  // Chosen by hand: from then on the map never picks a size itself.
  let size = options.size === undefined ? undefined : chosenZoom(options.size);
  let pinching = false;
  const choose = (next: number) => {
    size = chosenZoom(next);
    options.onSize(size);
  };

  let own = ON_LINE;
  // How far to look along the line for where you really are.
  const BESIDE_M = 60;
  function follow(next: GuidePlace) {
    if (next.off || !next.found || !next.me) own = ON_LINE;
    else if (next.me.lat !== place.me?.lat || next.me.lon !== place.me?.lon) {
      const { m, far } = onLine(points, along, next.me, Math.max(0, next.alongM - BESIDE_M), Math.min(total, next.alongM + BESIDE_M));
      own = ownPlace(own, { farM: far, accuracyM: next.accuracyM, turnDeg: next.heading === undefined ? undefined : Math.abs(signedAngle(lineHeading(m), next.heading)) });
    }
  }
  const mine = () => place.off || own.free || place.free === true;
  const backAt = () => pointAt(points, along, place.backM ?? place.alongM);
  const heading = () => (mine() && place.heading !== undefined ? place.heading : lineHeading(place.alongM));
  // Before you are on the line your own place, if there is one.
  let homes: readonly (readonly RoutePoint[])[] = [];
  const spot = () => (place.me && (mine() || !place.found) ? place.me : pointAt(points, along, place.alongM));

  const nearZoom = () => {
    if (size !== undefined) return size;
    const above = Math.max(0, container.clientHeight - top - bottom) * LOW;
    return zoomFor(spot().lat, above, place.turnM === undefined ? undefined : place.turnM - place.alongM);
  };

  /** Off the route you and the way back are both in sight. */
  const wayBack = () => {
    if (!place.off || !place.me) return undefined;
    const padding = { top: top + 40, bottom: bottom + 40, left: 72, right: 72 };
    return { padding, ...bothCamera(place.me, backAt(), Math.min(container.clientWidth - 144, container.clientHeight - padding.top - padding.bottom)) };
  };

  /** On which pixel a place comes to lie once the camera that follows you has come to rest. */
  const openMap = (): OpenMap => {
    const me = spot();
    const turned = (heading() * Math.PI) / 180;
    const px = metresPerPx(me.lat, zoom);
    const width = container.clientWidth;
    const height = container.clientHeight;
    const meY = top + Math.max(0, height - top - bottom) * LOW;
    return {
      left: 0, right: width, top, bottom: height - bottom,
      taken: corners.map(({ left, right, high }) => ({ left, right, top: height - bottom - high })),
      at: (p) => {
        const east = ((p.lon - me.lon) * 111_195 * Math.cos((me.lat * Math.PI) / 180)) / px;
        const north = ((p.lat - me.lat) * 111_195) / px;
        return { x: width / 2 + east * Math.cos(turned) - north * Math.sin(turned), y: meY - (east * Math.sin(turned) + north * Math.cos(turned)) * (tilted ? Math.cos((TILT_DEG * Math.PI) / 180) : 1) };
      },
    };
  };
  function label() {
    const taken: RoutePoint[] = [];
    // Off your route, and with the map moved by hand, the camera is not where this counts with.
    const open = mode === 'follow' && !place.off ? openMap() : undefined;
    for (const o of others) {
      if (mode !== 'whole' && (mode === 'follow' || o.m === undefined)) o.m = wayLabelM(o.way, o.steps, points, metresPerPx(o.way[0].lat, zoom), taken, open, o.m);
      const at = mode === 'whole' || o.m === undefined ? undefined : pointAt(o.way, o.steps, o.m);
      put(o.marker, at);
      if (at) taken.push(at);
    }
  }

  function draw() {
    if (destroyed) return;
    const at = spot();
    if (mode === 'follow') zoom = nearZoom();
    set(GUIDE_SOURCES.done, ...(homes.length > 0 ? [] : pieces(0, place.alongM)));
    set(GUIDE_SOURCES.ahead, ...(homes.length > 0 ? [homes[0]] : pieces(place.alongM, total)));
    const back = place.off && place.me ? backAt() : undefined;
    set(GUIDE_SOURCES.gap, back && place.me && metersBetween(place.me, back) > GAP_M ? [place.me, back] : []);
    put(puck, !place.ended && (place.found || place.me) ? at : undefined, heading());
    put(begin, place.ended ? points[points.length - 1] : place.found && !place.free ? undefined : points[0]);
    const turn = mode !== 'whole' && place.found && !place.off ? place.turnM : undefined;
    set(GUIDE_SOURCES.turn, turn === undefined ? [] : cut(Math.max(place.alongM, turn - ARROW_M), Math.min(total, turn + ARROW_M)));
    put(arrow, turn === undefined ? undefined : pointAt(points, along, turn + ARROW_M), turn === undefined ? undefined : bearing(pointAt(points, along, turn + ARROW_M - 4), pointAt(points, along, turn + ARROW_M)));
    put(mark, marked === undefined ? undefined : pointAt(points, along, marked));
    set(GUIDE_SOURCES.ways, ...others.map((o) => o.way), ...homes.slice(1));
    // Over the whole loop the labels would lie on top of each other.
    label();
  }

  function move() {
    // The map does not pull against your fingers.
    if (destroyed || pinching || mode === 'free') return;
    const duration = options.still() ? 0 : MOVE_MS;
    const height = container.clientHeight;
    if (mode === 'whole') {
      const padding = { top: top + 20, bottom: bottom + 36, left: 40, right: 72 };
      const { center, zoom } = wholeCamera(homes.length > 0 ? homes.flat() : points, container.clientWidth - padding.left - padding.right, height - padding.top - padding.bottom);
      map.easeTo({ center: [center.lon, center.lat], zoom, bearing: 0, pitch: 0, padding, duration });
      return;
    }
    const at = spot();
    const back = wayBack();
    if (back && size === undefined) {
      const { center, zoom, padding } = back;
      map.easeTo({ center: [center.lon, center.lat], zoom, bearing: heading(), pitch: 0, padding, duration });
      return;
    }
    // You stand low in the open part of the map: what lies ahead is what counts.
    const above = Math.max(0, height - top - bottom) * LOW;
    map.easeTo({ center: [at.lon, at.lat], bearing: heading(), pitch: tilted ? TILT_DEG : 0, zoom: nearZoom(), padding: { top: top + above * 2 - (height - top - bottom), bottom, left: 0, right: 0 }, duration });
  }

  map.on('load', () => {
    if (destroyed) return;
    draw();
    options.onReady();
  });
  map.on('style.load', draw);
  map.on('dragstart', (e) => {
    // Two fingers choose a size, one finger looks elsewhere.
    if (mode !== 'follow' || !e.originalEvent || pinching || (e.originalEvent.touches?.length ?? 1) > 1) return;
    mode = 'free';
    options.onFree();
  });
  map.on('zoomstart', (e) => {
    if (mode !== 'whole' && e.originalEvent) pinching = true;
  });
  const pinched = () => {
    if (!pinching || destroyed) return;
    pinching = false;
    choose(map.getZoom());
    draw();
    move();
  };
  map.on('zoomend', pinched);
  // The end of every gesture, should the one above stay away.
  map.on('moveend', pinched);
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
    route(next, nextJumps = []) {
      if (next === points && nextJumps === jumps) return;
      if (next === points && nextJumps.length === 0 && jumps.length === 0) return;
      jumps = nextJumps;
      points = next;
      along = cumulative([...points]);
      total = along[along.length - 1];
      own = ON_LINE;
      draw();
      move();
    },
    ways(next, onTake) {
      for (const o of others) put(o.marker, undefined);
      others = next.map(({ way, text, label }, i) => {
        const steps = cumulative([...way]);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'grid min-h-11 min-w-11 cursor-pointer place-items-center';
        button.setAttribute('aria-label', label);
        const pill = document.createElement('span');
        pill.className = 'whitespace-nowrap rounded-full border px-3 py-1 text-[15px] font-semibold leading-5';
        pill.style.cssText = 'background: var(--color-bg); border-color: var(--color-nav-way); color: var(--color-ink)';
        pill.textContent = text;
        button.append(pill);
        button.addEventListener('click', () => {
          button.setAttribute('aria-busy', 'true');
          pill.style.opacity = '.55';
          void onTake(i).finally(() => {
            button.removeAttribute('aria-busy');
            pill.style.opacity = '';
          });
        });
        return { way, steps, marker: new lib.Marker({ element: button }) };
      });
      draw();
    },
    homes(next = []) {
      homes = next;
      draw();
      move();
    },
    show(next) {
      follow(next);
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
      draw();
      if (mode === 'free') mode = 'follow';
      move();
    },
    resize(step) {
      pinching = false;
      const from = mode === 'free' ? map.getZoom() : (size ?? wayBack()?.zoom ?? nearZoom());
      choose(stepZoom(from, step));
      draw();
      // Looking elsewhere you stay there.
      if (mode === 'free') map.easeTo({ zoom: size, duration: options.still() ? 0 : MOVE_MS });
      else move();
    },
    mark(m) {
      marked = m;
      put(mark, m === undefined ? undefined : pointAt(points, along, m));
    },
    insets(nextTop, nextBottom, nextCorners = []) {
      const same = JSON.stringify(nextCorners) === JSON.stringify(corners);
      if (nextTop === top && nextBottom === bottom && same) return;
      corners = nextCorners;
      top = nextTop;
      bottom = nextBottom;
      draw();
      move();
    },
    destroy() {
      destroyed = true;
      map.remove();
    },
  };
}
