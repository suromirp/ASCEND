// What of Forge stands on a locked phone: its own screen with the notification, only the notification, or nothing.

const LOCK_SHOWS = ['screen', 'notice', 'off'] as const;
export type LockShows = (typeof LOCK_SHOWS)[number];

/** As it is stored. It began as a switch, so on and off are still true and false. */
export type StoredLockShows = boolean | 'notice';

export const lockShows = (stored: StoredLockShows | undefined): LockShows => (stored === false ? 'off' : stored === 'notice' ? 'notice' : 'screen');
export const storedLockShows = (shows: LockShows): StoredLockShows => (shows === 'notice' ? 'notice' : shows === 'screen');
export const cleanLockShows = (raw: unknown): StoredLockShows | undefined => (raw === 'notice' || typeof raw === 'boolean' ? raw : undefined);
