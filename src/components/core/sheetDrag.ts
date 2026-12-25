// Sheets that follow the finger. Only the calculation, without a DOM; the gesture is in utils/sheetDragDom.ts.

// How far down the sheet has to go before it closes, as a part of its height.
const CLOSE_FRACTION = 0.3;
// Or faster than this (px per ms), over at least `CLOSE_MIN_PX`.
const CLOSE_VELOCITY = 0.5;
const CLOSE_MIN_PX = 24;
// The movement in pixels at which the gesture shows itself.
const INTENT_PX = 8;
// Only the last samples count for the speed.
const VELOCITY_WINDOW_MS = 100;

// The sheet does not follow upwards; there is no stretch.
export function sheetFollow(dy: number): number {
  return Math.max(0, dy);
}

export function sheetRelease({ dy, velocity, height }: { dy: number; velocity: number; height: number }): 'close' | 'back' {
  if (dy <= 0) return 'back';
  if (height > 0 && dy > height * CLOSE_FRACTION) return 'close';
  if (velocity > CLOSE_VELOCITY && dy >= CLOSE_MIN_PX) return 'close';
  return 'back';
}

export interface DragSample { t: number; y: number }

// Speed downwards in px per ms. One sample, or samples without a time difference, give 0.
export function velocityOf(samples: DragSample[]): number {
  if (samples.length < 2) return 0;
  const last = samples[samples.length - 1];
  const recent = samples.filter((s) => last.t - s.t <= VELOCITY_WINDOW_MS);
  const first = recent.length >= 2 ? recent[0] : samples[samples.length - 2];
  const dt = last.t - first.t;
  if (dt <= 0) return 0;
  return (last.y - first.y) / dt;
}

// The content may start the gesture only when everything below it that can scroll is at its top.
export function canStartInContent(chain: { scrollTop: number }[]): boolean {
  return chain.every((c) => c.scrollTop <= 0);
}

// A movement upwards or sideways never belongs to the sheet.
export function dragIntent(dx: number, dy: number): boolean {
  return dy >= INTENT_PX && Math.abs(dy) > Math.abs(dx);
}
