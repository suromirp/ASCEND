// Registers the service worker and lets the app update itself. It runs from the load of the page and not after the
// start of the app, so a new version is also found on the splash and on the error screen. utils/updatePolicy.ts
// decides when a waiting version is activated.

import { registerSW } from 'virtual:pwa-register';
import { markJustUpdated } from './updateFlag';
import { setSwRegistration } from './appUpdate';
import { isAppBusy, trackUserInput } from './appBusy';
import { createUpdateController } from './updatePolicy';

const UPDATE_CHECK_MS = 60 * 60 * 1000;
const RETRY_TICK_MS = 5 * 1000;

let updateServiceWorker: ((reloadPage?: boolean) => Promise<void>) | undefined;
let needRefresh = false;
let updating = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

/** For useSyncExternalStore. */
export function subscribeToUpdate(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function updateIsWaiting(): boolean {
  return needRefresh;
}

/** Activates the waiting version; the page reloads as soon as it takes over. */
export function applyUpdateNow(): void {
  if (updating || !updateServiceWorker) return;
  updating = true;
  markJustUpdated();
  void updateServiceWorker(true);
}

let started = false;

export function startServiceWorkerUpdates(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  trackUserInput();

  const controller = createUpdateController({ now: () => Date.now(), isBusy: () => isAppBusy(), isVisible: () => document.visibilityState === 'visible', applyUpdate: applyUpdateNow });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') controller.hidden();
    else controller.visible();
  });
  setInterval(() => controller.tick(), RETRY_TICK_MS);

  updateServiceWorker = registerSW({
    immediate: true,
    onNeedRefresh() {
      needRefresh = true;
      emit();
      controller.updateWaiting();
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      setSwRegistration(registration);
      setInterval(() => void registration.update(), UPDATE_CHECK_MS);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void registration.update();
      });
    },
  });
}
