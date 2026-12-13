// ASCEND — the service worker registration, kept where Settings can reach
// it for "Zoeken naar update". utils/swUpdate.ts stores it when the worker
// registers; the prompt itself still appears through vite-plugin-pwa's
// needRefresh once a new version has been downloaded.

import { TimeoutError, withTimeout } from './withTimeout';

let registration: ServiceWorkerRegistration | undefined;

export function setSwRegistration(r: ServiceWorkerRegistration): void {
  registration = r;
}

export type UpdateCheck = 'update' | 'latest' | 'unavailable' | 'offline' | 'slow';

// Zoeken naar een update mag nooit langer duren dan dit; een stokkende verbinding laat de knop niet hangen.
export const UPDATE_CHECK_LIMIT_MS = 15000;

export async function checkForUpdate(): Promise<UpdateCheck> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 'offline';
  if (!registration) return 'unavailable';
  try {
    await withTimeout(registration.update(), UPDATE_CHECK_LIMIT_MS);
  } catch (err) {
    return err instanceof TimeoutError ? 'slow' : 'unavailable';
  }
  return registration.installing || registration.waiting ? 'update' : 'latest';
}

export const BUILD_TIME = __BUILD_TIME__;
