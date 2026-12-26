// The quiet map of the Briefing grows into the screen where you choose a route, and shrinks back to it. Here only the
// measures; the screen animates and the map moves its camera.

export const GROW_MS = 280;
// Ease-out, the same curve for the CSS of the screen and the camera of the map.
export const GROW_EASING = 'cubic-bezier(0.33, 1, 0.68, 1)';
export const growEase = (t: number): number => 1 - (1 - t) ** 3;

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

// The corner of the quiet map (rounded-xl).
const CORNER_PX = 12;
// Less than this in view is nothing to grow from.
const MIN_SEEN_PX = 44;

export function onScreen(box: Box, viewport: { width: number; height: number }): boolean {
  const w = Math.min(box.left + box.width, viewport.width) - Math.max(box.left, 0);
  const h = Math.min(box.top + box.height, viewport.height) - Math.max(box.top, 0);
  return w >= MIN_SEEN_PX && h >= MIN_SEEN_PX;
}

// The clip of a full screen that shows only `box`, and the clip that shows all of it.
export function growClip(box: Box, viewport: { width: number; height: number }): [string, string] {
  const px = (n: number) => `${Math.max(0, Math.round(n * 100) / 100)}px`;
  const from = `inset(${px(box.top)} ${px(viewport.width - box.left - box.width)} ${px(viewport.height - box.top - box.height)} ${px(box.left)} round ${CORNER_PX}px)`;
  return [from, 'inset(0px 0px 0px 0px round 0px)'];
}

// Where `box` of the screen lies on a map whose own box is `map`.
export const growFrame = (box: Box, map: { left: number; top: number }): Box => ({ left: box.left - map.left, top: box.top - map.top, width: box.width, height: box.height });

// The margins with which a fit of a `wide` by `high` map lands inside `box`, keeping `keep` free within it.
export function aroundBox(box: Box, keep: { top: number; bottom: number; left: number; right: number }, wide: number, high: number) {
  return {
    top: Math.max(0, box.top + keep.top),
    left: Math.max(0, box.left + keep.left),
    right: Math.max(0, wide - box.left - box.width + keep.right),
    bottom: Math.max(0, high - box.top - box.height + keep.bottom),
  };
}
