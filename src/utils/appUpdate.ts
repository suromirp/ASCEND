// Holds the service worker registration for "Zoeken naar update" in the settings.

import { TimeoutError, withTimeout } from './withTimeout';

let registration: ServiceWorkerRegistration | undefined;

export function setSwRegistration(r: ServiceWorkerRegistration): void {
  registration = r;
}

export type UpdateCheck = 'update' | 'latest' | 'unavailable' | 'offline' | 'slow';

/** A stalled connection must not keep the button waiting. */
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
