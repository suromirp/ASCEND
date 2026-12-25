import type { MotionMode } from '../../engine/settings/motionSettings';
import type { Rect } from '../planning/growPlan';

// A moved training slides to its new day. Only the calculation, without a DOM; utils/flipDom.ts measures and plays.
// The rectangles are in page space (with the scroll of the page), so that scrolling does not give a false shift.

export type { Rect };

export interface FlipDelta {
  dx: number;
  dy: number;
}

// A smaller shift does not count.
const FLIP_MIN_PX = 4;
export const FLIP_MIN_MS = 220;
export const FLIP_MAX_MS = 400;
// From this distance on, about a whole screen, sliding takes the longest.
const FLIP_FULL_AT_PX = 640;
export const FLIP_FADE_MS = 150;
// A preparation stays valid this long, so that a sync that changes the data later never animates.
export const FLIP_ARM_MS = 1000;
// Playing waits this long for a sheet that still covers the page.
export const FLIP_WAIT_MS = 600;

// Per id how far the row has to be put back: old place minus new place. An id that is new or gone gets nothing.
export function flipDeltas(before: Map<string, Rect>, after: Map<string, Rect>, minPx = FLIP_MIN_PX): Map<string, FlipDelta> {
  const out = new Map<string, FlipDelta>();
  for (const [id, now] of after) {
    const was = before.get(id);
    if (!was) continue;
    const dx = was.left - now.left;
    const dy = was.top - now.top;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < minPx) continue;
    out.set(id, { dx, dy });
  }
  return out;
}

// 220 ms for a short step, up to 400 ms for the distance of a whole screen; it only rises.
export function flipDuration(distancePx: number): number {
  const d = Number.isFinite(distancePx) ? Math.max(0, Math.abs(distancePx)) : 0;
  const t = Math.min(1, d / FLIP_FULL_AT_PX);
  return Math.round(FLIP_MIN_MS + (FLIP_MAX_MS - FLIP_MIN_MS) * t);
}

// The row that was let go starts where the floating row was, not at its old place.
export function applyOverride(before: Map<string, Rect>, id: string, top: number): Map<string, Rect> {
  const was = before.get(id);
  if (!was) return before;
  const next = new Map(before);
  next.set(id, { ...was, top });
  return next;
}

export type FlipStyle = 'slide' | 'fade' | 'none';

// Full slides, calm only fades the moved row in, off does nothing.
export function flipStyle(mode: MotionMode): FlipStyle {
  return mode === 'full' ? 'slide' : mode === 'calm' ? 'fade' : 'none';
}

export function isArmed(armedAt: number | null, now: number): boolean {
  return armedAt !== null && now >= armedAt && now - armedAt <= FLIP_ARM_MS;
}

// Waits until the proposal sheet is gone and then plays; after the limit everything is just at its end place. When a
// newer round has started (`current` is no longer true) the old poll does nothing, not even cleaning up: the new
// round does that with its own rows.
export function waitForClear(o: { busy: () => boolean; play: () => void; giveUp: () => void; current: () => boolean; now: () => number; later: (fn: () => void, ms: number) => void; stepMs?: number }): void {
  const step = o.stepMs ?? 40;
  const started = o.now();
  const poll = () => {
    if (!o.current()) return;
    if (!o.busy()) o.play();
    else if (o.now() - started >= FLIP_WAIT_MS) o.giveUp();
    else o.later(poll, step);
  };
  o.later(poll, step);
}
