export type Step = 1 | 2 | 3;

// Goes round. Anything but 1, 2 or 3 counts as 3, the end position.
export function stepBy(current: number, delta: number): Step {
  const base = current === 1 || current === 2 || current === 3 ? current : 3;
  return ((((base - 1 + delta) % 3) + 3) % 3 + 1) as Step;
}

// Keeps fast swiping from buzzing.
const STEP_TAP_GAP_MS = 140;
export function mayTap(lastAt: number, now: number, gapMs = STEP_TAP_GAP_MS): boolean {
  return now - lastAt >= gapMs;
}

// A swipe also has to be more horizontal than vertical.
const SWIPE_MIN_PX = 36;
export function swipeDelta(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}

const OPENING_MS = 900;
export function openingMs(mode: 'full' | 'calm' | 'off'): number {
  return mode === 'full' ? OPENING_MS : mode === 'calm' ? OPENING_MS / 2 : 0;
}
