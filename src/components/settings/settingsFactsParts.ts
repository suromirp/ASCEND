import { ActivityStreamsRepo } from '../../storage/core/database';
import { beatsSummary } from '../../engine/integrations/watchBeats';
import { todayISO } from '../../utils/dates';
import type { IntervalsHrBasis, ThresholdKeeping } from '../../engine/integrations/watchHeartRate';
import type { HealthConnectFacts, SettingsFacts } from '../../engine/settings/summary/summaryTypes';
import type { SettingsSource } from '../../engine/settings/settingsPending';
import { getHealthConnectState } from '../../storage/integrations/healthConnect';
import { healthRoundLines } from '../../engine/integrations/healthConnectRound';
import { healthConnectPort } from '../../integrations/healthConnect';
import { getConnection, getWatchState, type WatchActivityState } from '../../storage/integrations/externalActivities';
import { getWatchWorkoutState } from '../../storage/integrations/watchWorkouts';
import { getPersistenceStatus, type PersistenceStatus } from '../../storage/core/persistence';
import { estimateStorage } from '../../storage/core/storageEstimate';
import type { StorageEstimate } from '../../engine/core/storageUse';
import { listSnapshots } from '../../storage/integrations/backupApply';
import { webBackupFileAdapter, webFolderTarget } from '../../storage/integrations/backupFileAdapter';
import { autoBackupTarget, readAutoBackupState } from '../../storage/integrations/autoBackup';
import { noticeSupport } from '../../engine/body/morningNotice';
import { readNoticeEnvironment } from '../../utils/morningNotice';
import { nativeNoticeSupport, type DevicePermissions } from '../../engine/core/deviceNotices';
import { notificationPort } from '../../integrations/notifications';
import { withTimeout } from '../../utils/withTimeout';
import type { Part } from '../../utils/loadParts';

// Reads the facts engine/settings/settingsSummary.ts needs that are not in the app state (watch, MacroFactor, backup)
// and follows their changes. Until they are in, nothing says it is connected.
export interface Loaded {
  linked: boolean;
  watch: WatchActivityState | null;
  sendEnabled: boolean;
  hrBasis?: IntervalsHrBasis;
  threshold?: ThresholdKeeping;
  beats?: 'ok' | 'off';
  storage: PersistenceStatus | undefined;
  snapshots: number;
  folderChosen: boolean;
  streamsBytes?: number;
  storageUse?: StorageEstimate;
  notice: SettingsFacts['notice'];
  device?: DevicePermissions | 'unknown';
  // Reading the state of the link failed.
  watchUnreadable?: boolean;
  autoBackup?: SettingsFacts['autoBackup'];
  healthConnect?: HealthConnectFacts;
}

async function readHealthConnectFacts(): Promise<HealthConnectFacts> {
  const inApp = healthConnectPort().inApp;
  const state = await getHealthConnectState();
  return {
    inApp,
    enabled: inApp && state.enabled,
    ...(state.fetchedAt ? { fetchedAt: state.fetchedAt } : {}),
    ...(state.lastError ? { errorKind: state.lastError.kind } : {}),
    weightGranted: state.granted.includes('weight'),
    ...(state.lastRound ? { roundLines: healthRoundLines(state.lastRound) } : {}),
  };
}

// In the app always the folder of the app, in the browser only the fixed folder.
async function readAutoBackupFacts(folderChosen: boolean): Promise<SettingsFacts['autoBackup']> {
  const target = autoBackupTarget();
  const state = await readAutoBackupState();
  const folderWhere = target.platform === 'app' ? await target.where() : folderChosen ? await webFolderTarget.where() : undefined;
  return {
    platform: target.platform,
    ...(state.where ? { where: state.where } : {}),
    ...(folderWhere?.kind === 'folder' ? { folder: folderWhere.label } : {}),
    ...(state.failure ? { failure: state.failure.reason } : {}),
    ...(target.platform === 'app' ? { access: await target.access().catch(() => 'denied' as const) } : {}),
    ...(state.autoAt ? { lastAutoAt: state.autoAt } : {}),
  };
}

export const EMPTY: Loaded = { linked: false, watch: null, sendEnabled: false, storage: undefined, snapshots: 0, folderChosen: false, notice: undefined };

// Every source loads on its own with its own limit (utils/loadParts.ts), so a slow or hanging one never holds up the
// other rows. One that reaches the limit gets a fallback with a visible value.
export const ALL_SOURCES: readonly SettingsSource[] = ['watch', 'storage', 'snapshots', 'autoBackup', 'streams', 'storageUse', 'device', 'healthConnect'];

export function settingsParts(): Part<SettingsSource, Loaded>[] {
  return [
    {
      key: 'watch',
      ms: 3000,
      load: async () => {
        let unreadable = false;
        const unread = () => {
          unreadable = true;
          return null;
        };
        const [connection, watch, workouts] = await Promise.all([getConnection().catch(unread), getWatchState().catch(unread), getWatchWorkoutState().catch(() => null)]);
        return { linked: !!connection, watch, sendEnabled: !!workouts?.enabled, hrBasis: workouts?.hrBasis, threshold: workouts?.threshold, beats: beatsSummary(Object.values(workouts?.items ?? {}).filter((t) => t.date >= todayISO())), watchUnreadable: unreadable };
      },
    },
    { key: 'storage', ms: 3000, load: async () => ({ storage: await getPersistenceStatus() }) },
    { key: 'snapshots', ms: 4000, load: async () => ({ snapshots: (await listSnapshots()).length }) },
    {
      key: 'autoBackup',
      ms: 3000,
      load: async () => {
        const folder = webBackupFileAdapter.supportsPreferredDirectory() ? await (webBackupFileAdapter.hasPreferredDirectory?.() ?? Promise.resolve(false)) : false;
        return { folderChosen: !!folder, autoBackup: await readAutoBackupFacts(!!folder) };
      },
    },
    // Counts every set of series one by one, which can take long on a phone with many runs and treks.
    { key: 'streams', ms: 4000, load: async () => ({ streamsBytes: (await ActivityStreamsRepo.totalBytes()).bytes }) },
    // Has a time limit of its own (storage/core/storageEstimate.ts).
    { key: 'storageUse', ms: 4000, load: async () => ({ storageUse: await estimateStorage() }) },
    {
      key: 'device',
      ms: 3000,
      load: async () => {
        // What the phone allows: two seconds at most, then "Onbekend".
        const [noticeEnv, device] = await Promise.all([withTimeout(readNoticeEnvironment(), 2000).catch(() => undefined), withTimeout(notificationPort().permissions(), 2000).catch(() => 'unknown' as const)]);
        return {
          device,
          // In the app the morning question comes as a notification on time, so only the permission for notifications
          // counts.
          notice: device !== 'unknown' && device.timed
            ? { support: nativeNoticeSupport(device.notifications), granted: device.notifications === 'granted' }
            : noticeEnv ? { support: noticeSupport(noticeEnv), granted: noticeEnv.permission === 'granted' } : undefined,
        };
      },
    },
    { key: 'healthConnect', ms: 3000, load: async () => ({ healthConnect: await readHealthConnectFacts() }) },
  ];
}

