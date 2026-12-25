// Without persistent storage the browser may clear all data when space runs short, and Safari clears the storage of a
// site that was not opened for seven days unless it is on the home screen. There is no server, so that would be the
// whole training history. Most browsers grant it to an installed app without asking.

export type PersistenceStatus = 'protected' | 'not_protected' | 'unsupported';

export async function requestPersistentStorage(): Promise<PersistenceStatus> {
  const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  if (!storage?.persist || !storage.persisted) return 'unsupported';
  try {
    if (await storage.persisted()) return 'protected';
    return (await storage.persist()) ? 'protected' : 'not_protected';
  } catch {
    return 'not_protected';
  }
}

export async function getPersistenceStatus(): Promise<PersistenceStatus> {
  const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  if (!storage?.persisted) return 'unsupported';
  try {
    return (await storage.persisted()) ? 'protected' : 'not_protected';
  } catch {
    return 'not_protected';
  }
}
