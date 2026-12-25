import type { MotionMode } from '../../engine/settings/motionSettings';

// Calculates how a sheet grows out of the row you tapped. Measuring and playing it happens in
// utils/sheetGrowDom.ts.

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Viewport {
  width: number;
  height: number;
}

export type GrowPhase = 'open' | 'close';

export interface GrowPlan {
  from: Rect;
  to: Rect;
  durationMs: number;
  // How long the content of the sheet waits before it shows; 0 when closing.
  delayContentMs: number;
}

export const GROW_OPEN_MS = 280;
export const GROW_CLOSE_MS = 240;
const GROW_CONTENT_DELAY_MS = 100;
// Share of the row that has to be on screen for the sheet to grow out of it.
const MIN_VISIBLE = 0.5;
// After this long, a remembered row is no longer the one you just tapped.
export const ORIGIN_MAX_AGE_MS = 600;

const hasSize = (r: Rect) => Number.isFinite(r.width) && Number.isFinite(r.height) && r.width > 0 && r.height > 0;

function visibleShare(r: Rect, viewport: Viewport): number {
  const w = Math.min(r.left + r.width, viewport.width) - Math.max(r.left, 0);
  const h = Math.min(r.top + r.height, viewport.height) - Math.max(r.top, 0);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / (r.width * r.height);
}

// Null when the sheet has nothing to grow out of: motion is not "Normaal", a rectangle has no size, too little of
// the row is on screen, or the row is larger than the sheet.
export function growPlan(mode: MotionMode, from: Rect, to: Rect, viewport: Viewport, phase: GrowPhase = 'open'): GrowPlan | null {
  if (mode !== 'full') return null;
  if (!hasSize(from) || !hasSize(to) || viewport.width <= 0 || viewport.height <= 0) return null;
  if (visibleShare(from, viewport) < MIN_VISIBLE) return null;
  if (from.width > to.width + 0.5 || from.height > to.height + 0.5) return null;
  return {
    from,
    to,
    durationMs: phase === 'open' ? GROW_OPEN_MS : GROW_CLOSE_MS,
    delayContentMs: phase === 'open' ? GROW_CONTENT_DELAY_MS : 0,
  };
}

// The plane has the size of the sheet, starts at (0, 0) and scales around its top left corner.
export function growKeyframes(from: Rect, to: Rect, phase: GrowPhase = 'open'): { transform: string }[] {
  const small = `translate(${from.left}px, ${from.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;
  const big = `translate(${to.left}px, ${to.top}px) scale(1, 1)`;
  return phase === 'open' ? [{ transform: small }, { transform: big }] : [{ transform: big }, { transform: small }];
}

// The plane fades in over 60 ms, so that the text of the row does not vanish in one frame. When opening it fades
// out over the last 100 ms, with the sheet visible below it. When closing it is gone in the last 60 ms, or an empty
// rectangle flashes on the row while the sheet is still leaving the screen.
export function growOpacity(durationMs: number, phase: GrowPhase = 'open'): { opacity: number; offset: number }[] {
  const fadeIn = Math.min(60 / durationMs, 0.5);
  if (phase === 'close') {
    const fadeOutClose = Math.max(1 - 60 / durationMs, fadeIn);
    return [{ opacity: 0, offset: 0 }, { opacity: 1, offset: fadeIn }, { opacity: 1, offset: fadeOutClose }, { opacity: 0, offset: 1 }];
  }
  const fadeOut = Math.max(1 - 100 / durationMs, fadeIn);
  return [{ opacity: 0, offset: 0 }, { opacity: 1, offset: fadeIn }, { opacity: 1, offset: fadeOut }, { opacity: 0, offset: 1 }];
}

export interface Origin {
  at: number;
}

export function isFreshOrigin(origin: Origin | null | undefined, now: number, el: { isConnected: boolean; width: number; height: number } | null | undefined): boolean {
  if (!origin || !el) return false;
  const age = now - origin.at;
  if (age < 0 || age > ORIGIN_MAX_AGE_MS) return false;
  return el.isConnected && el.width > 0 && el.height > 0;
}
