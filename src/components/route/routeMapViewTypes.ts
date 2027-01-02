// What the control of the route map takes and gives (routeMapView.ts).

import type { MapColors, MapDot, MapRoute, MapSketch, MapStage, StyleSpec } from '../../engine/route/routeMap';
import type { RoutePoint, RouteStyle } from '../../models/route';
import type { AerialId } from '../../integrations/aerialImagery';

// The part of MapLibre this uses.
export type Listener = (e: never) => void;
export interface MapLike {
  on(type: string, listener: Listener): unknown;
  setStyle(style: StyleSpec, options?: { diff?: boolean }): unknown;
  getSource(id: string): { setData?: (data: unknown) => unknown } | undefined;
  fitBounds(bounds: [[number, number], [number, number]], options?: Record<string, unknown>): unknown;
  easeTo(options: Record<string, unknown>): unknown;
  queryRenderedFeatures(point: unknown, options: { layers: string[] }): { properties?: Record<string, unknown> | null }[];
  remove(): void;
  resize?(): unknown;
  getCenter?(): { lng: number; lat: number };
  getZoom?(): number;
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
  // The piece is a stretch you avoided, drawn quietly.
  pieceAvoided?: boolean;
  // What a running search knows.
  sketch?: MapSketch;
  // The centre without loop or start (your position failed): for the camera only, no ring or
  // start point.
  // `zoom`: for a center that asks for another look than a town.
  center?: RoutePoint & { zoom?: number };
  // A tap on the chosen loop is a tap on that point of the map.
  tapOnLoop?: boolean;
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
