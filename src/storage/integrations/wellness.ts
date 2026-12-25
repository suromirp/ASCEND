// Sleep, resting heart rate and HRV from intervals.icu, kept as RecoveryMetric. The id "intervals.icu:<date>" is how
// unlinking finds exactly these. With "Ochtendgetallen in back-up" on a morning is an archive and not only a cache:
// unlinking and the keep limit drop the rest of the record but keep the backup fields (`retire`), so that a later
// backup still has them. Only switching that setting off without a link clears them (storage/body/morningArchive.ts).

import { getDB, MetaRepo, RecoveryMetricsRepo, SettingsRepo } from '../core/database';
import { KEEP_DAYS, wellnessPlan, type DateSpan } from '../../engine/integrations/wellnessRange';
import { morningOf } from '../../engine/planning/influenceEffects';
import { planRetire, resolveMorningBackup } from '../../engine/integrations/morningBackup';
import { fetchIntervalsWellness } from '../../integrations/intervals/wellness';
import { INTERVALS_ADAPTER_ID, intervalsErrorMessage, type IntervalsConnection } from '../../integrations/intervals/connection';
import type { FetchOptions } from '../../integrations/intervals/request';
import { DEFAULT_WATCH_USE, filterRecovery, wellnessWanted, type WatchUse } from '../../engine/integrations/watchUse';
import type { RecoveryMetric } from '../../models/metrics';
import { addDays, todayISO } from '../../utils/dates';
import { orderBySource } from '../../engine/integrations/sourcePrecedence';
import { doubleMornings } from '../../engine/body/morningDouble';

// Only what was fetched here belongs to the link. A morning without a source (`import:<date>`) is the user's and goes
// only when it is covered.
const FETCHED = `${INTERVALS_ADAPTER_ID}:`;
const ofLink = (m: RecoveryMetric): boolean => m.id.startsWith(FETCHED);
/**
 * What pruneWellness and a backup import filter in the same way. Mornings from elsewhere (manual:, garmin:,
 * macrofactor:) are left whole.
 */
export const isPrunedMorning = (m: RecoveryMetric): boolean => ofLink(m) || m.id.startsWith('health-connect:');

// "Wat speelde er" compares a noted morning with the 28 days before it, which can lie months back. The earliest day the
// fetches covered is remembered, so that the long stretch is fetched once and not at every sync.
const COVERED_KEY = 'wellnessCoveredFrom';
const TRIED_KEY = 'wellnessLongTriedOn';

export type WellnessSyncResult =
  | { status: 'ok'; days: number; today: boolean }
  | { status: 'error'; message: string };

/**
 * In the order in which they count: Health Connect only fills in where another source has nothing
 * (engine/integrations/sourcePrecedence.ts).
 */
export async function getRecoveryMetrics(): Promise<RecoveryMetric[]> {
  return orderBySource(await RecoveryMetricsRepo.getAll());
}

// A fetched morning that leaves the cache: with "Ochtendgetallen in back-up" on only the backup fields stay. One that
// has only those is skipped, so that nothing is written twice.
async function retire(records: readonly RecoveryMetric[], keepMornings: boolean): Promise<void> {
  if (records.length === 0) return;
  const plan = planRetire(records, keepMornings);
  for (const id of plan.remove) await RecoveryMetricsRepo.delete(id);
  if (plan.put.length > 0) await RecoveryMetricsRepo.putAll(plan.put);
}

/**
 * One morning per day: a morning without a source goes when it adds nothing to one with a source on the same day.
 * Reads, decides and removes in one transaction, so that no round can come in between. Reads storage only and never a
 * source, so a link that does not answer never removes anything. Returns how many went.
 */
export async function tidyDoubleMornings(): Promise<number> {
  const db = await getDB();
  const tx = db.transaction('recoveryMetrics', 'readwrite');
  const done = tx.done;
  done.catch(() => undefined);
  try {
    const gone = doubleMornings((await tx.store.getAll()) as RecoveryMetric[]);
    const requests = gone.map((m) => {
      const request = tx.store.delete(m.id);
      request.catch(() => undefined);
      return request;
    });
    await Promise.all(requests);
    await done;
    return gone.length;
  } catch (err) {
    // An error halfway: the whole transaction goes back, also what was deleted.
    try {
      tx.abort();
    } catch {
      // Aborted already.
    }
    throw err;
  }
}

/** Tidying is a side issue: when it fails, the round still succeeded. */
export async function tidyDoubleMorningsQuietly(): Promise<void> {
  try {
    await tidyDoubleMornings();
  } catch {
    // The next round or the next start tries again.
  }
}

/**
 * Never throws: a hiccup here must not make the activity fetch look failed. What `use` switches off is left out of what
 * is stored, and nothing is asked for when all three are off.
 */
export async function syncWellness(connection: IntervalsConnection, options: FetchOptions & { today?: string; use?: WatchUse } = {}): Promise<WellnessSyncResult> {
  try {
    const today = options.today ?? todayISO();
    const use = options.use ?? DEFAULT_WATCH_USE;
    if (!wellnessWanted(use)) return { status: 'ok', days: 0, today: false };
    const settings = await SettingsRepo.get();
    const plan = wellnessPlan({
      today,
      mornings: (settings.influences ?? []).filter((e) => e.reasons.length > 0).map(morningOf),
      coveredFrom: await MetaRepo.get<string>(COVERED_KEY),
    });
    // The usual four weeks come first and are stored at once: they decide whether the sync worked.
    const metrics = filterRecovery(await fetchIntervalsWellness(connection, plan.normal, { fetchImpl: options.fetchImpl }), use);
    const cutoff = addDays(today, -KEEP_DAYS);
    const existing = await RecoveryMetricsRepo.getAll();
    await retire(existing.filter((old) => ofLink(old) && old.date < cutoff), resolveMorningBackup(settings));
    if (metrics.length > 0) await RecoveryMetricsRepo.putAll(metrics);
    await tidyDoubleMorningsQuietly();
    const covered = await MetaRepo.get<string>(COVERED_KEY);
    if (covered === undefined || covered > plan.normal.from) await MetaRepo.set(COVERED_KEY, plan.normal.from);
    await fetchLongStretch(connection, plan.long, use, today, options.fetchImpl);
    return { status: 'ok', days: metrics.length, today: metrics.some((m) => m.date === today) };
  } catch (err) {
    return { status: 'error', message: intervalsErrorMessage(err) };
  }
}

// The older stretch for "Wat speelde er": best effort, newest part first, tried at most once a day. A part that fails
// changes nothing about the sync, and what was fetched stays and is remembered.
async function fetchLongStretch(connection: IntervalsConnection, parts: DateSpan[], use: WatchUse, today: string, fetchImpl: FetchOptions['fetchImpl']): Promise<void> {
  if (parts.length === 0) return;
  try {
    if ((await MetaRepo.get<string>(TRIED_KEY)) === today) return;
    await MetaRepo.set(TRIED_KEY, today);
    for (const part of parts) {
      const records = filterRecovery(await fetchIntervalsWellness(connection, part, { fetchImpl }), use);
      if (records.length > 0) await RecoveryMetricsRepo.putAll(records);
      await MetaRepo.set(COVERED_KEY, part.from);
    }
    await tidyDoubleMorningsQuietly();
  } catch {
    // The next day tries again from where this stopped.
  }
}

/**
 * What came from intervals.icu goes, except the backup fields with "Ochtendgetallen in back-up" on. A morning without a
 * source goes only when it is covered. Tidying is quiet: the key is already gone, so a hiccup must not fail the
 * unlinking.
 */
export async function clearWellness(): Promise<void> {
  await MetaRepo.set(COVERED_KEY, undefined);
  await MetaRepo.set(TRIED_KEY, undefined);
  const ours = (await RecoveryMetricsRepo.getAll()).filter(ofLink);
  await retire(ours, resolveMorningBackup(await SettingsRepo.get()));
  await tidyDoubleMorningsQuietly();
}

/**
 * A kind that was switched off leaves what is stored; switching it on fetches it again. A morning without a source
 * cannot be fetched again, so it is left alone and every reader filters it
 * (engine/integrations/watchUse.ts#filterRecovery).
 */
export async function pruneWellness(use: WatchUse): Promise<void> {
  await MetaRepo.set(COVERED_KEY, undefined);
  await MetaRepo.set(TRIED_KEY, undefined);
  // The same choices hold for the mornings from Health Connect.
  const ours = (await RecoveryMetricsRepo.getAll()).filter(isPrunedMorning);
  const kept = filterRecovery(ours, use);
  const keptIds = new Set(kept.map((m) => m.id));
  for (const m of ours) if (!keptIds.has(m.id)) await RecoveryMetricsRepo.delete(m.id);
  if (kept.length > 0 && kept !== ours) await RecoveryMetricsRepo.putAll(kept);
}
