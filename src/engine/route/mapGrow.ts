// The quiet map of the Briefing grows into the screen where you choose a route, and shrinks back to it. Here only the
// measures; the screen clips and the map moves its camera, both from the same progress.

export const GROW_MS = 280;
export const SHRINK_MS = 180;
// Opening starts while the screen is still being built: a slow frame never skips more than this much of it.
export const GROW_STEP_MS = 40;
// Ease-out.
export const growEase = (t: number): number => 1 - (1 - t) ** 3;

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}
export interface Point {
  x: number;
  y: number;
}
// What a map shows: the place in the middle of it (or of the quiet map within it) and the zoom.
export interface Look {
  lon: number;
  lat: number;
  zoom: number;
}
export type Edges = Record<'top' | 'bottom' | 'left' | 'right', number>;

// The corner of the quiet map (rounded-xl).
const CORNER_PX = 12;
// The size of the world in pixels at zoom 0, as MapLibre has it.
const WORLD_PX = 512;

export const middle = (box: Box): Point => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });

// The bar with "Terug" that the screen puts at the top (h-11): a map behind it does not count as in view.
const HEAD_PX = 44;

// Grow from the quiet map only when at least half of it shows below that bar and none of it lies under the bar of the
// Briefing that starts at `floor`.
export function wellSeen(box: Box, viewport: { width: number; height: number }, floor = viewport.height): boolean {
  const w = Math.min(box.left + box.width, viewport.width) - Math.max(box.left, 0);
  const h = Math.min(box.top + box.height, floor) - Math.max(box.top, HEAD_PX);
  return box.top + box.height <= floor + 1 && w >= box.width / 2 && h >= box.height / 2;
}

// The clip of a full screen at `p` of the way from showing only `box` (0) to showing all of it (1).
export function growClip(box: Box, viewport: { width: number; height: number }, p: number): string {
  const px = (n: number) => `${Math.max(0, Math.round(n * (1 - p) * 100) / 100)}px`;
  return `inset(${px(box.top)} ${px(viewport.width - box.left - box.width)} ${px(viewport.height - box.top - box.height)} ${px(box.left)} round ${px(CORNER_PX)})`;
}

const mercX = (lon: number) => (lon + 180) / 360;
const mercY = (lat: number) => (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2;
const lonOf = (x: number) => x * 360 - 180;
const latOf = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

// What a fit of `bounds` ([west, south], [east, north]) shows in a map of `size` with `padding` kept free.
export function fitLook(bounds: [[number, number], [number, number]], size: { width: number; height: number }, padding: Edges, maxZoom: number, pointZoom: number): Look {
  const [[w, s], [e, n]] = bounds;
  const dx = (mercX(e) - mercX(w)) * WORLD_PX;
  const dy = (mercY(s) - mercY(n)) * WORLD_PX;
  const wide = Math.max(1, size.width - padding.left - padding.right);
  const high = Math.max(1, size.height - padding.top - padding.bottom);
  const zoom = dx <= 0 && dy <= 0 ? pointZoom : Math.min(maxZoom, Math.log2(Math.min(wide / dx, high / dy)));
  const world = WORLD_PX * 2 ** zoom;
  return {
    lon: lonOf((mercX(w) + mercX(e)) / 2 + (padding.right - padding.left) / 2 / world),
    lat: latOf((mercY(s) + mercY(n)) / 2 + (padding.bottom - padding.top) / 2 / world),
    zoom,
  };
}

// The camera at `p` between two: the place `a.look` at `a.at` of the screen becomes `b.look` at `b.at`.
export function mixLook(a: { look: Look; at: Point }, b: { look: Look; at: Point }, p: number): { look: Look; at: Point } {
  const mix = (x: number, y: number) => x + (y - x) * p;
  return {
    look: { lon: mix(a.look.lon, b.look.lon), lat: mix(a.look.lat, b.look.lat), zoom: mix(a.look.zoom, b.look.zoom) },
    at: { x: mix(a.at.x, b.at.x), y: mix(a.at.y, b.at.y) },
  };
}

export const sameLook = (a: Look, b: Look): boolean => Math.abs(a.lon - b.lon) < 1e-7 && Math.abs(a.lat - b.lat) < 1e-7 && Math.abs(a.zoom - b.zoom) < 1e-6;
