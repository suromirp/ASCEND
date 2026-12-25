// When a waiting version may be activated without a tap: in the first minute after a cold start, or in the first
// minute after the app was away for half an hour. Never while something is open or being filled in, and never out of
// view, because a hidden reload would have to wait for storage. Otherwise the update button remains.

export const COLD_START_WINDOW_MS = 60 * 1000;
export const AWAY_THRESHOLD_MS = 30 * 60 * 1000;
export const RESUME_WINDOW_MS = 60 * 1000;

export interface UpdateControllerDeps {
  now: () => number;
  isBusy: () => boolean;
  /** Without it only hidden() and visible() count. */
  isVisible?: () => boolean;
  applyUpdate: () => void;
}

export interface UpdateController {
  /** The new version is ready. */
  updateWaiting(): void;
  /** The app goes to the background, or comes back into view. */
  hidden(): void;
  visible(): void;
  /** Call this every few seconds: it tries again when it was busy before. */
  tick(): void;
}

export function createUpdateController(deps: UpdateControllerDeps): UpdateController {
  let waiting = false;
  let applied = false;
  let hiddenAt: number | null = null;
  let quietUntil = deps.now() + COLD_START_WINDOW_MS;

  const tryApply = () => {
    if (!waiting || applied) return;
    // Outside the quiet window the button remains.
    if (deps.now() > quietUntil) return;
    // Out of view: wait until it is back.
    if (hiddenAt !== null || deps.isVisible?.() === false) return;
    if (deps.isBusy()) return;
    applied = true;
    deps.applyUpdate();
  };

  return {
    updateWaiting() {
      waiting = true;
      tryApply();
    },
    hidden() {
      hiddenAt ??= deps.now();
    },
    visible() {
      const away = hiddenAt === null ? 0 : deps.now() - hiddenAt;
      hiddenAt = null;
      if (away >= AWAY_THRESHOLD_MS) quietUntil = deps.now() + RESUME_WINDOW_MS;
      tryApply();
    },
    tick() {
      tryApply();
    },
  };
}
