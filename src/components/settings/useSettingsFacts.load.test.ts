import { afterEach, describe, expect, it, vi } from 'vitest';

// One slow source must not hold up another row. The sources are imitated here; streams, snapshots, storageUse and
// device hang.

vi.mock('../../storage/core/database', async (orig) => ({ ...(await orig<object>()), ActivityStreamsRepo: { totalBytes: () => new Promise<never>(() => undefined) } }));
vi.mock('../../storage/integrations/externalActivities', () => ({
  getConnection: async () => ({}),
  getWatchState: async () => ({ use: {}, fetchedAt: '2026-11-01T08:00:00Z' }),
  onWatchChange: () => () => undefined,
}));
vi.mock('../../storage/integrations/watchWorkouts', () => ({ getWatchWorkoutState: async () => ({ enabled: true }) }));
vi.mock('../../storage/integrations/macrofactor', () => ({ getMacroFactorState: async () => ({ leads: true }), onMacroFactorChange: () => () => undefined }));
vi.mock('../../storage/core/persistence', () => ({ getPersistenceStatus: async () => 'protected' }));
vi.mock('../../storage/core/storageEstimate', () => ({ estimateStorage: () => new Promise<never>(() => undefined) }));
vi.mock('../../storage/integrations/backupApply', () => ({ listSnapshots: () => new Promise<never>(() => undefined) }));
vi.mock('../../storage/integrations/backupFileAdapter', () => ({
  webBackupFileAdapter: { supportsPreferredDirectory: () => false },
  webFolderTarget: { where: async () => ({ kind: 'folder', label: 'x' }) },
}));
vi.mock('../../storage/integrations/autoBackup', () => ({
  autoBackupTarget: () => ({ platform: 'browser' }),
  readAutoBackupState: async () => ({ files: [] }),
  subscribeAutoBackup: () => () => undefined,
}));
vi.mock('../../storage/integrations/healthConnect', () => ({
  getHealthConnectState: async () => ({ enabled: false }),
  onHealthConnectChange: () => () => undefined,
}));
vi.mock('../../integrations/healthConnect', () => ({ healthConnectPort: () => ({ inApp: false }) }));
vi.mock('../../integrations/notifications', () => ({ notificationPort: () => ({ permissions: () => new Promise<never>(() => undefined) }) }));
vi.mock('../../utils/morningNotice', () => ({ readNoticeEnvironment: () => new Promise<never>(() => undefined) }));

import { settingsParts } from './settingsFactsParts';
import { loadParts } from '../../utils/loadParts';

afterEach(() => vi.useRealTimers());

describe('loading settings per row', () => {
  it('slow or hanging does not hold up the other rows and every source ends within its limit', async () => {
    vi.useFakeTimers();
    const arrivedAt: Record<string, number> = {};
    const t0 = Date.now();
    const done = loadParts(settingsParts(), (key) => (arrivedAt[key] = Date.now() - t0));
    await vi.advanceTimersByTimeAsync(50);
    // The fast sources are there at once, while the hanging ones still wait.
    expect(Object.keys(arrivedAt).sort()).toEqual(['autoBackup', 'healthConnect', 'storage', 'watch']);
    await vi.advanceTimersByTimeAsync(10_000);
    await done;
    expect(Object.keys(arrivedAt)).toHaveLength(8);
    // Nothing waits longer than a few seconds.
    expect(Math.max(...Object.values(arrivedAt))).toBeLessThanOrEqual(4000);
  });
});
