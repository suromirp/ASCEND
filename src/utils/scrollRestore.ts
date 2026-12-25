// Back at the same height. A page that is loaded on demand or waits for storage is not long enough at first, so this
// waits until it is, within a time limit, and stops as soon as you scroll or tap yourself.

export interface RestoreInput {
  target: number;
  scrollHeight: number;
  clientHeight: number;
  elapsedMs: number;
  timeoutMs: number;
}

/** `set` is the height to scroll to now; null means wait. */
export function planRestore(input: RestoreInput): { set: number | null; done: boolean } {
  const target = Math.max(0, Math.round(input.target));
  if (target === 0) return { set: 0, done: true };
  const max = Math.max(0, input.scrollHeight - input.clientHeight);
  if (max >= target) return { set: target, done: true };
  // The page stays shorter than it was: go as far as possible.
  if (input.elapsedMs >= input.timeoutMs) return { set: max, done: true };
  return { set: null, done: false };
}

const USER_EVENTS = ['touchstart', 'wheel', 'pointerdown', 'keydown'] as const;

export interface RestoreHandle {
  cancel: () => void;
}

/** `onSettled` comes exactly once: done, too late, interrupted or cancelled. */
export function restoreScroll(el: HTMLElement, target: number, onSettled: () => void, timeoutMs = 2500): RestoreHandle {
  const start = performance.now();
  let frame = 0;
  let finished = false;

  function finish() {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(frame);
    for (const type of USER_EVENTS) el.removeEventListener(type, finish);
    onSettled();
  }

  function tick() {
    if (finished) return;
    const plan = planRestore({ target, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight, elapsedMs: performance.now() - start, timeoutMs });
    if (plan.set !== null) el.scrollTop = plan.set;
    if (plan.done) {
      finish();
      return;
    }
    frame = requestAnimationFrame(tick);
  }

  for (const type of USER_EVENTS) el.addEventListener(type, finish, { passive: true });
  tick();
  return { cancel: finish };
}
