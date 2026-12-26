// Is something open or being filled in? The app may only reload itself when it is not. Every sheet, dialog and full
// screen matches OVERLAY_SELECTOR (components/core/useOverlayA11y.ts uses the same rule). Typing counts for two
// minutes, also when the field has lost its focus, and a tap for half a minute. What lives only in the memory of the page
// (a tapped answer, a notice with Ongedaan maken, a training behind the pill) holds the app with useAppHold.

export const OVERLAY_SELECTOR = '.fixed.inset-0';

const EDITABLE_SELECTOR =
  'input:not([type=button]):not([type=submit]):not([type=reset]):not([type=checkbox]):not([type=radio]):not([type=range]), textarea, select, [contenteditable=""], [contenteditable="true"]';

export const RECENT_INPUT_MS = 2 * 60 * 1000;

export const RECENT_TAP_MS = 30 * 1000;

let lastInputAt = Number.NEGATIVE_INFINITY;
let lastTapAt = Number.NEGATIVE_INFINITY;
let tracking = false;

/** Listens in the capture phase, so no field can stop the event first. */
export function trackUserInput(): void {
  if (tracking || typeof document === 'undefined') return;
  tracking = true;
  const mark = () => {
    lastInputAt = Date.now();
  };
  document.addEventListener('input', mark, true);
  document.addEventListener('change', mark, true);
  document.addEventListener('click', () => (lastTapAt = Date.now()), true);
}

export function noteUserInput(at: number = Date.now()): void {
  lastInputAt = at;
}

const holds = new Set<{ until: number }>();

/** Busy until the returned function is called, or until a time, for something that no sheet or field shows. */
export function holdAppBusy(until = Number.POSITIVE_INFINITY): () => void {
  const hold = { until };
  holds.add(hold);
  return () => void holds.delete(hold);
}

/**
 * What a reload would lose: 'work' until it is let go, such as a training, or only a 'notice' with Ongedaan maken, which
 * holds for a limited time.
 */
export function appHold(now: number = Date.now()): 'work' | 'notice' | null {
  let found: 'notice' | null = null;
  for (const hold of holds) {
    if (hold.until === Number.POSITIVE_INFINITY) return 'work';
    if (now < hold.until) found = 'notice';
  }
  return found;
}

let work = 0;

/** Counts work in the background, such as a sync, that is better not cut off halfway. */
export function trackWork<T>(promise: Promise<T>): Promise<T> {
  work++;
  return promise.finally(() => {
    work--;
  });
}
export function workIsRunning(): boolean {
  return work > 0;
}

export function isAppBusy(now: number = Date.now(), doc: Document | undefined = typeof document === 'undefined' ? undefined : document): boolean {
  if (!doc) return false;
  if (appHold(now)) return true;
  if (doc.querySelector(OVERLAY_SELECTOR)) return true;
  const active = doc.activeElement;
  if (active && active !== doc.body && active.matches(EDITABLE_SELECTOR)) return true;
  // A clock that was set back does not count as just now.
  const within = (at: number, ms: number) => now >= at && now - at < ms;
  return within(lastInputAt, RECENT_INPUT_MS) || within(lastTapAt, RECENT_TAP_MS);
}
