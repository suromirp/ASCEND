// Swiping a set to the left: only the calculation, without a DOM (the gesture is in forge/SwipeRow.tsx). A short
// swipe leaves the row open with a button, and a long or fast one deletes at once.

// After this many pixels it is clear whether the movement is horizontal or vertical.
const DIRECTION_SLOP = 8;
// The width of the button when the row is open.
export const OPEN_PX = 72;
// Past the first share of the width the row stays open, past the second it deletes.
const OPEN_SHARE = 0.25;
const DELETE_SHARE = 0.6;
// A swipe starts on the left of the row, so the line to delete may not lie further than the finger can reach. `reach`
// is how far the row can still go when the finger gets to the edge of the screen. The line lies `EDGE_PX` before
// that, and never closer than `DELETE_MIN_PX`, so that open and delete stay apart.
const EDGE_PX = 24;
const DELETE_MIN_PX = OPEN_PX + 24;
// A closed row opens past three quarters of the button.
const OPEN_AT_PX = 54;
// A fast swipe to the left (pixels per millisecond) deletes, when it also went far enough.
const FLING_SPEED = 1;

export type Axis = 'undecided' | 'horizontal' | 'vertical';

export function decideAxis(dx: number, dy: number): Axis {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (Math.max(ax, ay) < DIRECTION_SLOP) return 'undecided';
  return ax > ay ? 'horizontal' : 'vertical';
}

// Follows the finger one to one, never right of the rest position and never past the width. `startOffset` is 0
// (closed) or -OPEN_PX (open).
export function followOffset(dx: number, startOffset: number, width: number): number {
  return Math.max(-width, Math.min(0, startOffset + dx));
}

export type SwipeEnd = 'delete' | 'open' | 'close';

const deleteLine = (width: number, reach = Infinity) => Math.max(DELETE_MIN_PX, Math.min(width * DELETE_SHARE, reach - EDGE_PX));
const openLine = (width: number, wasOpen: boolean) => (wasOpen ? OPEN_PX / 2 : Math.min(OPEN_AT_PX, Math.max(OPEN_PX / 2, width * OPEN_SHARE)));

// `velocity` in pixels per millisecond; negative is to the left.
export function swipeEnd(offset: number, width: number, velocity: number, wasOpen: boolean, reach?: number): SwipeEnd {
  const pulled = -offset;
  if (pulled >= deleteLine(width, reach)) return 'delete';
  if (velocity <= -FLING_SPEED && pulled >= OPEN_PX) return 'delete';
  if (velocity >= FLING_SPEED) return 'close';
  return pulled >= openLine(width, wasOpen) ? 'open' : 'close';
}

// Where the row comes to rest.
export function restOffset(end: SwipeEnd, width: number): number {
  return end === 'open' ? -OPEN_PX : end === 'delete' ? -width : 0;
}

// For the vibration when the finger passes a threshold.
export type Zone = 'closed' | 'open' | 'delete';
export function zoneAt(offset: number, width: number, wasOpen: boolean, reach?: number): Zone {
  const pulled = -offset;
  if (pulled >= deleteLine(width, reach)) return 'delete';
  return pulled >= openLine(width, wasOpen) ? 'open' : 'closed';
}
