// What the Android app does differently from the browser, in one place: vibrating, keeping the screen on, the back
// button, the status bar and the splash screen. In the browser each has a web way or does nothing. The rest of the app
// asks only this layer, never the platform.

import { Capacitor, registerPlugin } from '@capacitor/core';
import { routeFromNativeShortcut } from '../engine/core/shortcutAction';
import { DUCK_MAX_MS } from '../engine/settings/restSounds';
import { barLook } from '../utils/statusBarTone';
import { JUST_UPDATED } from '../utils/updateFlag';

export interface DeviceShell {
  // In milliseconds: one duration, or a pattern of vibrate, pause and so on.
  vibrate(pattern: number | number[]): void;
  // Keeps the screen on until the returned function is called.
  holdScreen(): () => void;
  // Undefined when the browser handles the back button itself.
  onBackButton?(handler: (canGoBack: boolean) => void): () => void;
  exitApp?(): void;
  // The status bar in the colour of the sky at the top, and the splash screen away.
  start?(): void;
  // Turns other audio down while the rest bell sounds (audio focus with ducking). A browser cannot do this, so it is
  // absent there.
  duckAudio?(ms: number): void;
  // Whether a sound nobody asked for is welcome: the phone rings aloud, is not on do not disturb and plays nothing
  // else. Absent in a browser; false in an older app that cannot tell.
  roomForSound?(): Promise<boolean>;
  // Lets the enlarged map turn with the phone until the returned function is called; after that the app is upright
  // again. Where a browser may not lock the orientation, nothing happens.
  freeRotation?(): () => void;
}

/**
 * Counts how many screens allow turning: only when the last one closes is the app upright again. Letting go twice
 * counts once.
 */
export function rotationCounter(free: () => void, portrait: () => void): () => () => void {
  let open = 0;
  return () => {
    open++;
    if (open === 1) free();
    let done = false;
    return () => {
      if (done) return;
      done = true;
      open--;
      if (open === 0) portrait();
    };
  };
}

interface OrientationLike {
  lock?: (o: string) => Promise<void>;
  unlock?: () => void;
}
const screenOrientation = (): OrientationLike | undefined => (typeof screen !== 'undefined' ? (screen as Screen & { orientation?: OrientationLike }).orientation : undefined);

// An installed web app stands upright through the manifest; `lock('any')` lets it turn and `lock('portrait')` puts it
// back. An ordinary tab refuses that and turns anyway, so the refusal is ignored.
const browserRotation = rotationCounter(
  () => void screenOrientation()?.lock?.('any').catch(() => undefined),
  () => void screenOrientation()?.lock?.('portrait').catch(() => {
    try {
      screenOrientation()?.unlock?.();
    } catch {
      // Nothing to do.
    }
  }),
);

interface WakeLockLike {
  release: () => Promise<void>;
  released?: boolean;
}

// The browser lets the Screen Wake Lock go when the app goes to the background, so it is asked for again on return.
// Without the API or after a refusal nothing happens.
function browserHoldScreen(): () => void {
  if (typeof navigator === 'undefined' || typeof document === 'undefined') return () => undefined;
  const api = (navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<WakeLockLike> } }).wakeLock;
  if (!api) return () => undefined;
  let lock: WakeLockLike | undefined;
  let stopped = false;
  let pending = false;
  const request = () => {
    // Never two at the same time: a running request or a lock that still holds is enough.
    if (document.visibilityState !== 'visible' || pending || (lock && !lock.released)) return;
    pending = true;
    api.request('screen').then(
      (l) => {
        pending = false;
        if (stopped) void l.release().catch(() => undefined);
        else lock = l;
      },
      () => {
        pending = false;
      },
    );
  };
  request();
  document.addEventListener('visibilitychange', request);
  return () => {
    stopped = true;
    document.removeEventListener('visibilitychange', request);
    void lock?.release().catch(() => undefined);
  };
}

function browserVibrate(pattern: number | number[]): void {
  // An iPhone does not have it: then silent, never an error.
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(pattern);
}

const browserShell: DeviceShell = {
  vibrate: browserVibrate,
  holdScreen: browserHoldScreen,
  freeRotation: browserRotation,
};

// The app's own native part AudioFocusPlugin.java, registered in MainActivity. It gives the focus back after `ms`. An
// older app without it does nothing.
interface AudioFocusPlugin {
  duck(options: { ms: number }): Promise<void>;
  room(): Promise<{ free: boolean }>;
}
let audioFocus: AudioFocusPlugin | undefined;

// The app's own native part OrientationPlugin.java: `free` lets the app turn with the phone, `portrait` puts it upright
// as the manifest says. An older app without it stays upright.
interface OrientationPlugin {
  free(): Promise<void>;
  portrait(): Promise<void>;
}
let orientation: OrientationPlugin | undefined;
const nativeOrientation = (): OrientationPlugin | undefined => {
  if (!Capacitor.isPluginAvailable('Orientation')) return undefined;
  orientation ??= registerPlugin<OrientationPlugin>('Orientation');
  return orientation;
};
const androidRotation = rotationCounter(
  () => void nativeOrientation()?.free().catch(() => undefined),
  () => void nativeOrientation()?.portrait().catch(() => undefined),
);

function androidShell(): DeviceShell {
  // Modules in a promise, never the plugin itself: a plugin is a Proxy with a method `then`, and a promise fulfilled
  // with it hangs.
  const haptics = import('@capacitor/haptics');
  const keepAwake = import('@capacitor-community/keep-awake');
  const app = import('@capacitor/app');
  let holds = 0;

  return {
    // A pattern becomes separate buzzes one after another.
    vibrate(pattern) {
      const list = typeof pattern === 'number' ? [pattern] : pattern;
      void haptics.then((m) => {
        const h = m.Haptics;
        let at = 0;
        list.forEach((ms, i) => {
          if (i % 2 === 0 && ms > 0) window.setTimeout(() => void h.vibrate({ duration: ms }).catch(() => undefined), at);
          at += ms;
        });
      }).catch(() => browserVibrate(pattern));
    },
    holdScreen() {
      holds++;
      void keepAwake.then((m) => m.KeepAwake.keepAwake()).catch(() => undefined);
      let released = false;
      return () => {
        if (released) return;
        released = true;
        holds--;
        if (holds === 0) void keepAwake.then((m) => m.KeepAwake.allowSleep()).catch(() => undefined);
      };
    },
    onBackButton(handler) {
      let remove: (() => void) | undefined;
      let gone = false;
      void app.then((m) =>
        m.App.addListener('backButton', (e) => handler(e.canGoBack)).then((h) => {
          if (gone) void h.remove();
          else remove = () => void h.remove();
        }),
      );
      return () => {
        gone = true;
        remove?.();
      };
    },
    freeRotation: androidRotation,
    duckAudio(ms) {
      if (!Capacitor.isPluginAvailable('AudioFocus')) return;
      audioFocus ??= registerPlugin<AudioFocusPlugin>('AudioFocus');
      void audioFocus.duck({ ms: Math.max(200, Math.min(DUCK_MAX_MS, Math.round(ms))) }).catch(() => undefined);
    },
    async roomForSound() {
      if (!Capacitor.isPluginAvailable('AudioFocus')) return false;
      audioFocus ??= registerPlugin<AudioFocusPlugin>('AudioFocus');
      return audioFocus.room().then((r) => r.free === true, () => false);
    },
    exitApp() {
      void app.then((m) => m.App.exitApp()).catch(() => undefined);
    },
    start() {
      // Shortcuts under the app icon and the tap on the widget: an address such as app.ascend.training://open/week
      // becomes the same hash route as in the PWA. The origin of the webview (https://localhost) stays; only the hash
      // changes.
      const open = (url: string | undefined) => {
        const route = url ? routeFromNativeShortcut(url) : null;
        if (route) window.location.hash = `#${route}`;
      };
      void app.then(async (m) => {
        const a = m.App;
        void a.addListener('appUrlOpen', (e) => open(e.url));
        // The address the app was once started with stays the same all along, so after an update it is an old tap.
        if (!JUST_UPDATED) open((await a.getLaunchUrl())?.url);
      }).catch(() => undefined);
      void import('@capacitor/splash-screen').then((m) => m.SplashScreen.hide()).catch(() => undefined);
      void import('@capacitor/status-bar').then(({ StatusBar, Style }) => {
        // From the token --color-sky-top, also when it turns dark in the evening. White icons as soon as the page or a
        // dimmed sheet lies behind the bar (`data-bar`, components/core/useStatusBarTone.ts).
        const paint = () => {
          const root = document.documentElement;
          const { token, whiteIcons } = barLook(root.dataset);
          const color = getComputedStyle(root).getPropertyValue(token).trim();
          if (/^#[0-9a-f]{6}$/i.test(color)) void StatusBar.setBackgroundColor({ color }).catch(() => undefined);
          void StatusBar.setStyle({ style: whiteIcons ? Style.Dark : Style.Light }).catch(() => undefined);
        };
        paint();
        new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-sky', 'data-bar'] });
      }).catch(() => undefined);
    },
  };
}

let current: DeviceShell | undefined;

export function deviceShell(): DeviceShell {
  current ??= Capacitor.getPlatform() === 'android' ? androidShell() : browserShell;
  return current;
}

/** Routes and maps are kept in the Android app only: a browser clears its storage by itself. */
export const hasOfflineKeeping = (): boolean => Capacitor.getPlatform() === 'android';

/** What this phone can do at all, so that a setting does not offer what stays silent. The Android app can both. */
export function deviceCan(): { vibrate: boolean; holdScreen: boolean } {
  if (Capacitor.getPlatform() === 'android') return { vibrate: true, holdScreen: true };
  const nav = typeof navigator === 'undefined' ? undefined : navigator;
  return { vibrate: !!nav && 'vibrate' in nav, holdScreen: !!nav && 'wakeLock' in nav };
}

/** For tests: a made-up shell, or undefined for the real one. */
export function setDeviceShell(shell: DeviceShell | undefined): void {
  current = shell;
}
