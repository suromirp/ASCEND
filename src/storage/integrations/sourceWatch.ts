// Reads what the watch over the sources needs. Which silence was dismissed with "Begrepen" is a reminder on this device
// and does not go into the backup.

import { MetaRepo, RecoveryMetricsRepo } from '../core/database';
import { getConnection, getWatchState } from './externalActivities';
import { getHealthConnectState } from './healthConnect';
import { INTERVALS_ADAPTER_ID } from '../../integrations/intervals/connection';
import { healthLink, silenceKey, sourceSilence, type SourceSilence, type SourceWatchInput, type WatchLink } from '../../engine/integrations/sourceWatch';
import { fromIntervals } from '../../engine/history/logSource';
import type { AppSettings } from '../core/database';
import type { SessionLog } from '../../models/training';

const SEEN_KEY = 'sourceSilenceSeen';

// The watch over intervals.icu alone, for the warning on Vandaag.
async function readIntervals(logs: readonly SessionLog[], today: string): Promise<{ link: WatchLink; source: SourceWatchInput }> {
  const [connection, state, metrics] = await Promise.all([getConnection(), getWatchState(), RecoveryMetricsRepo.getAll()]);
  const activityDays = [
    ...state.activities.map((a) => a.start.slice(0, 10)),
    ...state.history.map((a) => a.start.slice(0, 10)),
    ...logs.filter(fromIntervals).map((l) => l.completedDate.slice(0, 10)),
  ];
  const morningDays = metrics.filter((m) => m.id.startsWith(`${INTERVALS_ADAPTER_ID}:`)).map((m) => m.date);
  return {
    link: { linked: !!connection, autoTick: state.autoTick, activities: state.use.activities },
    source: {
      today,
      linked: !!connection,
      fetchedAt: state.fetchedAt,
      activitiesOn: state.use.activities,
      morningsOn: state.use.sleep || state.use.restingHeartRate || state.use.hrv,
      activityDays,
      morningDays,
      logs,
    },
  };
}

/**
 * What can tick a training off: intervals.icu, and Health Connect in `link.health`. "Vanzelf afvinken" and the switch
 * for trainings hold for both (components/integrations/WatchActivityCard.tsx). Throws when storage cannot be read; the
 * caller then picks the safe side.
 */
export async function readWatchLink(logs: readonly SessionLog[], today: string): Promise<{ link: WatchLink; source: SourceWatchInput }> {
  const [{ link, source }, state] = await Promise.all([readIntervals(logs, today), getHealthConnectState()]);
  const health = healthLink(state, logs, today);
  return { link: health ? { ...link, health } : link, source };
}

/** Never an error: in doubt the line says nothing. */
export async function readSourceSilence(logs: readonly SessionLog[], settings: Pick<AppSettings, 'watchSilence'>, today: string): Promise<SourceSilence | undefined> {
  if (settings.watchSilence === false) return undefined;
  try {
    const [{ source }, seen] = await Promise.all([readIntervals(logs, today), MetaRepo.get<string>(SEEN_KEY)]);
    const silence = sourceSilence(source);
    return silence && silenceKey(silence) !== seen ? silence : undefined;
  } catch {
    return undefined;
  }
}

export async function dismissSourceSilence(silence: SourceSilence): Promise<void> {
  await MetaRepo.set(SEEN_KEY, silenceKey(silence));
}
