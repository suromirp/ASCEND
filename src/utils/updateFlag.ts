// A mark that survives the one reload of an update. It is read once at the next load: the app then skips the splash,
// shows "Bijgewerkt" and stays on the page you were on. Without sessionStorage it is a normal load.

const KEY = 'ascend.justUpdated';

/** With the build time of the new version the mark only counts when that version really loads. */
export function markJustUpdated(builtAt = '1'): void {
  try {
    sessionStorage.setItem(KEY, builtAt);
  } catch {
    // No storage: a normal load with the splash.
  }
}

export function clearJustUpdated(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // No storage: there was no mark.
  }
}

function readAndClear(): boolean {
  try {
    const value = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return value === '1' || (value !== null && value === __BUILD_TIME__);
  } catch {
    return false;
  }
}

/** Evaluated once per page load and shared by everything that asks. */
export const JUST_UPDATED = typeof window !== 'undefined' && readAndClear();

// The full splash plays once a day, on the first open, and never with reduced motion: otherwise today's mission must
// be on screen within two seconds.
const SPLASH_KEY = 'ascend.splashShownOn';

function shouldShowSplash(): boolean {
  if (JUST_UPDATED) return false;
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    const now = new Date();
    const today = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
    if (localStorage.getItem(SPLASH_KEY) === today) return false;
    localStorage.setItem(SPLASH_KEY, today);
    return true;
  } catch {
    return true;
  }
}

export const SHOW_SPLASH = typeof window !== 'undefined' && shouldShowSplash();

/**
 * The motion setting of the last time, because the settings are not loaded yet on the opening screen.
 * components/core/motion.ts writes it.
 */
export const MOTION_KEY = 'ascend.motionMode';

if (typeof window !== 'undefined') {
  try {
    const stored = localStorage.getItem(MOTION_KEY);
    if (stored === 'calm' || stored === 'off') document.documentElement.dataset.motion = stored;
  } catch {
    // No storage: the logo simply plays.
  }
}
