// The choices behind the charts on the screens of "Je stand". Drawing happens in StandingLineChart.tsx.

/** Both as a share of the width, 0 to 1. */
export function nearestIndex(xs: readonly number[], at: number): number {
  let best = 0;
  xs.forEach((x, i) => {
    if (Math.abs(x - at) < Math.abs(xs[best] - at)) best = i;
  });
  return best;
}

// Sideways is moving along the chart; up or down is ordinary scrolling, and then the chart does nothing. Which one it
// is shows only after a few pixels.
const SCRUB_START_PX = 8;
export function scrubIntent(dx: number, dy: number): 'scrub' | 'scroll' | undefined {
  if (Math.abs(dx) < SCRUB_START_PX && Math.abs(dy) < SCRUB_START_PX) return undefined;
  return Math.abs(dx) > Math.abs(dy) ? 'scrub' : 'scroll';
}

/**
 * The arrows go along the points, Home and End to the first and the last, Escape back to the fixed point (`rest`).
 * Undefined for any other key.
 */
export function keyStep(current: number, rest: number, count: number, key: string): number | undefined {
  if (count <= 0) return undefined;
  const clamp = (i: number) => Math.max(0, Math.min(count - 1, i));
  if (key === 'ArrowLeft' || key === 'ArrowDown') return clamp(current - 1);
  if (key === 'ArrowRight' || key === 'ArrowUp') return clamp(current + 1);
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  if (key === 'Escape') return rest;
  return undefined;
}

/**
 * The place on the height, where 0 is the top. `top` says what is at the top: for freshness the low index (fresher is
 * higher), for load the high value.
 */
export function yFraction(value: number, min: number, max: number, top: 'low' | 'high'): number {
  const range = max - min || 1;
  const f = (Math.min(max, Math.max(min, value)) - min) / range;
  return top === 'low' ? f : 1 - f;
}
