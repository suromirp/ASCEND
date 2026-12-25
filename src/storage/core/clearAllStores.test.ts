// Wiping is one transaction over every store there is, so that `wipeAllData` and `resetToDemoData` never leave half
// of it.

import { describe, it, expect, beforeEach } from 'vitest';
import { clearAllStores, wipeAllData, resetToDemoData, MetaRepo, SessionLogsRepo, SessionTemplatesRepo, ProgramsRepo } from './database';
import { getDB } from './databaseSchema';

async function fillEveryStore(): Promise<string[]> {
  const db = await getDB();
  const names = [...db.objectStoreNames];
  for (const name of names) {
    const store = db.transaction(name, 'readwrite').objectStore(name);
    if (store.keyPath === null) await store.put('x', 'probe');
    else await store.put({ id: 'probe', logId: 'probe' });
  }
  return names;
}

async function countEveryStore(): Promise<Record<string, number>> {
  const db = await getDB();
  const counts: Record<string, number> = {};
  for (const name of [...db.objectStoreNames]) counts[name] = await db.count(name as never);
  return counts;
}

describe('wiping everything', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('wipeAllData empties every store, also the copies from before an import', async () => {
    const names = await fillEveryStore();
    expect(names).toContain('backupSnapshots');
    await wipeAllData();
    expect(Object.values(await countEveryStore()).every((n) => n === 0)).toBe(true);
  });

  it('clearAllStores writes the flags in the same transaction after wiping', async () => {
    await fillEveryStore();
    await clearAllStores({ seeded: false });
    expect(await MetaRepo.get('probe')).toBeUndefined();
    expect(await MetaRepo.get('seeded')).toBe(false);
  });

  it('resetToDemoData wipes everything and restores only the start, without programme or planning', async () => {
    await fillEveryStore();
    await MetaRepo.set('settings', { marathonRaceType: 'full', marathonTargetDate: '2027-04-01' });
    await resetToDemoData();
    const counts = await countEveryStore();
    expect(await SessionLogsRepo.getAll()).toEqual([]);
    expect(await ProgramsRepo.getAll()).toEqual([]);
    expect(counts.backupSnapshots).toBe(0);
    expect(counts.activityStreams).toBe(0);
    expect(counts.plannedSessions).toBe(0);
    expect((await SessionTemplatesRepo.getAll()).length).toBeGreaterThan(0);
    expect((await SessionTemplatesRepo.getAll()).some((t) => t.id === 'probe')).toBe(false);
    const settings = await MetaRepo.get<Record<string, unknown>>('settings');
    expect(settings?.marathonRaceType).toBeUndefined();
    expect(await MetaRepo.get('goalEngineMigrated')).not.toBe(true);
  });

  it('wipes nothing when a flag cannot be saved', async () => {
    await fillEveryStore();
    await expect(clearAllStores({ kapot: () => 'geen kloon' })).rejects.toThrow();
    expect(Object.values(await countEveryStore()).every((n) => n === 1)).toBe(true);
  });
});
