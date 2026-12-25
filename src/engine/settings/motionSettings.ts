// The setting "Beweging". 'full' has tap feedback, transitions, filling and counting up, and the breath of the mission
// card. 'calm' has only tap feedback and transitions. 'off' puts everything at its end state at once. A missing or
// damaged value means 'full', and `prefers-reduced-motion: reduce` always acts as 'off'.
export type MotionMode = 'full' | 'calm' | 'off';

const MOTION_MODES: MotionMode[] = ['full', 'calm', 'off'];
const DEFAULT_MOTION: MotionMode = 'full';

export function resolveMotion(raw: { motion?: unknown } | undefined, prefersReduced = false): MotionMode {
  if (prefersReduced) return 'off';
  return MOTION_MODES.find((m) => m === raw?.motion) ?? DEFAULT_MOTION;
}

// The shortest time the opening screen stays, so a fast start does not cut off the logo. Loading never waits for it.
// 'full': the logo takes 2.2 s (.alogo-play in index.css) plus a short silence. 'calm': the short drawing of 0.8 s.
// 'off': the logo is there at once and stays for a moment.
export function splashMinimumMs(mode: MotionMode): number {
  if (mode === 'off') return 600;
  if (mode === 'calm') return 1200;
  return 2600;
}
