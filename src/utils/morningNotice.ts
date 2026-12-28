// The morning notice in the browser; engine/body/morningNotice.ts decides, public/morning-notice-sw.js shows it.
// Periodic Background Sync exists only in Chromium and only for an installed app. Chrome decides when it runs, so
// there is no exact time.

import { isHomeScreenApp } from './applePhone';
import { noticeSupport, type NoticeEnvironment, type NoticeSupport } from '../engine/body/morningNotice';

const SYNC_TAG = 'ascend-ochtend';
// Twice a day is enough to hit the morning; Chrome may wake the app less often.
const MIN_INTERVAL_MS = 12 * 60 * 60 * 1000;

interface PeriodicSyncManager {
  register(tag: string, options?: { minInterval?: number }): Promise<void>;
  unregister(tag: string): Promise<void>;
}
type Registration = ServiceWorkerRegistration & { periodicSync?: PeriodicSyncManager };

async function registration(): Promise<Registration | undefined> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return undefined;
  try {
    // Without a service worker, as in dev, `ready` never resolves.
    const found = await Promise.race([navigator.serviceWorker.ready, new Promise<undefined>((r) => setTimeout(() => r(undefined), 3000))]);
    return found as Registration | undefined;
  } catch {
    return undefined;
  }
}

function permission(): NoticeEnvironment['permission'] {
  return typeof Notification === 'undefined' ? 'default' : Notification.permission;
}

export async function readNoticeEnvironment(): Promise<NoticeEnvironment> {
  const reg = await registration();
  return {
    notification: typeof Notification !== 'undefined',
    serviceWorker: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
    periodicSync: !!reg && 'periodicSync' in reg && !!reg.periodicSync,
    installed: isHomeScreenApp(),
    permission: permission(),
  };
}

export async function readNoticeSupport(): Promise<NoticeSupport> {
  return noticeSupport(await readNoticeEnvironment());
}

async function registerSync(reg: Registration): Promise<boolean> {
  try {
    await reg.periodicSync?.register(SYNC_TAG, { minInterval: MIN_INTERVAL_MS });
    return !!reg.periodicSync;
  } catch {
    // Chrome refuses when the app is not installed or the permission is missing.
    return false;
  }
}

// Without a server the browser can only show a notice by waking the app itself (Periodic Background Sync). A browser
// without that, as on an iPhone, never shows one, so there is no permission to ask for either.
export function canWakeInBackground(): boolean {
  return typeof ServiceWorkerRegistration !== 'undefined' && 'periodicSync' in ServiceWorkerRegistration.prototype;
}

/** Call this from a tap: permission first, then the sync. The answer says why it failed, so the row can tell. */
export async function enableMorningNotice(): Promise<'ok' | 'denied' | 'no_background' | 'sync_refused'> {
  if (typeof Notification === 'undefined' || !canWakeInBackground()) return 'no_background';
  const asked = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  if (asked !== 'granted') return 'denied';
  const reg = await registration();
  if (!reg?.periodicSync) return 'no_background';
  if (await registerSync(reg)) return 'ok';
  // Notices are allowed but the registration failed: Chrome refuses the background for now.
  return (await syncPermission()) === 'denied' ? 'sync_refused' : 'no_background';
}

// The permission to wake up in the background, when the browser knows it.
async function syncPermission(): Promise<PermissionState | undefined> {
  try {
    const status = await navigator.permissions?.query({ name: 'periodic-background-sync' as PermissionName });
    return status?.state;
  } catch {
    return undefined;
  }
}

export async function disableMorningNotice(): Promise<void> {
  const reg = await registration();
  try {
    await reg?.periodicSync?.unregister(SYNC_TAG);
  } catch {
    // Nothing to turn off.
  }
}

/** Safe at every start: registering the same name again replaces the old one. */
export async function syncMorningNotice(enabled: boolean): Promise<void> {
  if (!enabled) return disableMorningNotice();
  if (permission() !== 'granted') return;
  const reg = await registration();
  if (reg?.periodicSync) await registerSync(reg);
}
