// ASCEND: Oudere lopen ophalen (I-327, docs/beslissingen/2026-12-07-oudere-lopen-ophalen.md).
//
// Drie stappen, elk door jou gestart in het blad Oudere lopen ophalen:
// 1. lookForOldRuns: de lopen van de gekozen periode ophalen via de adapter en uitrekenen wat er nog bij kan
//    (engine/oldRunsImport.ts#planOldRuns). Er wordt niets bewaard.
// 2. addOldRuns: na Toevoegen de nieuwe logs schrijven, in één readwrite-transactie. In die transactie wordt
//    opnieuw gekeken tegen de logs van dat moment (een ander tabblad of de gewone ronde kan intussen iets hebben
//    geschreven): wat er dan al staat, komt er niet bij. Een bestaand log wordt nooit aangeraakt.
// 3. fetchOldRunDetails: per nieuw log de details (storage/activityDetail.ts#attachActivityDetail), één voor één,
//    met een tijdsgrens per log. Of de borstband er was, staat daarna op het log (detail.quality.chestStrapSeen);
//    daarmee beslist de drempel zelf of een loop meetelt.
// Geen mijlpalen, geen vraag Hoe ging het en geen geplande training: het zijn lopen van lang geleden.

import { getDB, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo } from './database';
import { getConnection, getWatchState, recordOldRuns } from './externalActivities';
import { attachActivityDetail, type AttachOptions } from './activityDetail';
import { createIntervalsIcuAdapter, intervalsErrorMessage, type FetchOptions } from '../integrations/intervalsIcu';
import type { ExternalActivity, ImportFit } from '../engine/activityImport';
import { detailsWanted, filterActivityDetails } from '../engine/watchUse';
import { isSameRun, oldRunDraft, oldRunsRange, planOldRuns, resolveOldRunsMonths, type OldRunDetailTally, type OldRunsPlan } from '../engine/oldRunsImport';
import { judgmentOptions, pacesFromLogs } from '../engine/testJudgment';
import { resolveWatchKindCheck } from '../engine/activityFit';
import type { SessionLog } from '../models/training';
import { addDays, todayISO } from '../utils/dates';
import { makeId } from '../utils/id';
import { withTimeout } from '../utils/withTimeout';

export type OldRunsLook =
  | { status: 'not-connected' | 'off' }
  | { status: 'ok'; plan: OldRunsPlan }
  | { status: 'error'; message: string };

export interface LookOptions extends FetchOptions {
  months?: number;
  today?: string;
}

// Stap 1. Gooit nooit: een fout wordt een zin.
export async function lookForOldRuns(options: LookOptions = {}): Promise<OldRunsLook> {
  try {
    const connection = await getConnection();
    if (!connection) return { status: 'not-connected' };
    const state = await getWatchState();
    if (!state.use.activities) return { status: 'off' };
    const settings = await SettingsRepo.get();
    const today = options.today ?? todayISO();
    const { from, to } = oldRunsRange(today, resolveOldRunsMonths(options.months ?? settings.oldRunsMonths));
    const adapter = createIntervalsIcuAdapter(connection, { fetchImpl: options.fetchImpl });
    const activities = filterActivityDetails(await adapter.fetchExternalActivities!({ from, to: addDays(to, 1) }), state.use);
    const [logs, templates] = await Promise.all([SessionLogsRepo.getAll(), SessionTemplatesRepo.getAll()]);
    // Dezelfde toets als de kaart Van je horloge (components/WatchActivityCard.tsx): wandeltempo valt weg, een
    // harde losse loop wordt een tempoloop.
    const fit: ImportFit = {
      hr: settings.heartRate,
      easyPace: pacesFromLogs(logs, judgmentOptions(settings, templates)).paces?.easy,
      kindCheck: resolveWatchKindCheck(settings.watchKindCheck),
    };
    return { status: 'ok', plan: planOldRuns({ activities, logs, templates, dismissed: state.dismissed, fit, from, to }) };
  } catch (err) {
    return { status: 'error', message: intervalsErrorMessage(err) };
  }
}

export interface OldRunsAdded {
  // De activiteiten waarvan nu een log staat, voor de details.
  added: ExternalActivity[];
  // Wat er bij het schrijven inmiddels al stond.
  skipped: number;
}

// Stap 2. Alles of niets: faalt het schrijven, dan breekt de transactie af en staat er niets half.
export async function addOldRuns(plan: Pick<OldRunsPlan, 'add' | 'from'>, now: Date = new Date()): Promise<OldRunsAdded> {
  const db = await getDB();
  const tx = db.transaction('sessionLogs', 'readwrite');
  const done = tx.done;
  done.catch(() => undefined);
  const logs: SessionLog[] = await tx.store.getAll();
  const added: ExternalActivity[] = [];
  let skipped = 0;
  for (const item of plan.add) {
    if (logs.some((l) => isSameRun(item.activity, l))) {
      skipped++;
      continue;
    }
    const log: SessionLog = { id: makeId('log'), ...oldRunDraft(item) };
    await tx.store.put(log);
    logs.push(log);
    added.push(item.activity);
  }
  await done;
  if (added.length > 0) {
    // Alleen een notitie voor het blad; lukt die niet, dan staan de logs er toch.
    await recordOldRuns({ at: now.toISOString(), from: plan.from, added: added.length }).catch(() => undefined);
  }
  return { added, skipped };
}

// Hoe lang één loop mag duren voor de teller doorgaat (de reeks, de ronden, het weer en de hoogte).
export const DETAIL_TIMEOUT_MS = 45_000;

export interface DetailOptions extends AttachOptions {
  perLogMs?: number;
  // Na elke loop: hoe ver het is. Het blad toont het.
  onStep?: (tally: OldRunDetailTally) => void;
  // Het blad is dicht: niet verder.
  stopped?: () => boolean;
}

// Stap 3. Gooit nooit.
export async function fetchOldRunDetails(activities: readonly ExternalActivity[], options: DetailOptions = {}): Promise<OldRunDetailTally> {
  const { perLogMs = DETAIL_TIMEOUT_MS, onStep, stopped, ...attach } = options;
  const tally: OldRunDetailTally = { done: 0, total: activities.length, withSeries: 0, withStrap: 0, failed: 0 };
  try {
    if (!detailsWanted((await getWatchState()).use)) return { ...tally, off: true };
  } catch {
    // Niet te lezen: attachActivityDetail kijkt zelf ook nog.
  }
  for (const activity of activities) {
    if (stopped?.()) break;
    let result: string;
    try {
      result = await withTimeout(attachActivityDetail(activity, attach), perLogMs);
    } catch {
      result = 'failed';
    }
    if (result === 'failed') tally.failed++;
    else {
      try {
        const log = (await SessionLogsRepo.getAll()).find((l) => l.externalId === activity.externalId);
        if (log?.detail) {
          tally.withSeries++;
          if (log.detail.quality?.chestStrapSeen === true) tally.withStrap++;
        }
      } catch {
        // Niet te lezen: de loop staat er, alleen de teller mist hem.
      }
    }
    tally.done++;
    onStep?.({ ...tally });
  }
  return tally;
}
