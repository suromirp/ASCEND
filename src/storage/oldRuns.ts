// ASCEND: Oudere lopen ophalen (I-327, docs/beslissingen/2026-12-07-oudere-lopen-ophalen.md).
//
// Vier stappen, elk door jou gestart in het blad Oudere lopen ophalen:
// 1. lookForOldRuns: de lopen van de gekozen periode ophalen via de adapter en uitrekenen wat er nog bij kan, en
//    welke lopen al een log hebben maar nog geen details (engine/oldRunsImport.ts#planOldRuns). Er wordt niets bewaard.
// 2. addOldRuns: na Toevoegen de nieuwe logs schrijven, in één readwrite-transactie. In die transactie wordt
//    opnieuw gekeken tegen de logs van dat moment (een ander tabblad of de gewone ronde kan intussen iets hebben
//    geschreven), met dezelfde koppeling met handlogs en dezelfde Niet opslaan: wat er dan al staat, komt er niet
//    bij. Een bestaand log wordt nooit aangeraakt.
// 3. fetchOldRunDetails: per loop de details (storage/activityDetail.ts#attachActivityDetail), één voor één, met
//    een tijdsgrens per loop. Hervatbaar: wat niet aan de beurt kwam, biedt de volgende Zoeken opnieuw aan. Bij de
//    eerste 'wacht even' van de bron stopt de lus. Of de borstband er was, staat daarna op het log
//    (detail.quality.chestStrapSeen).
// 4. undoOldRuns: Ongedaan maken haalt precies de logs van de laatste keer weer weg, zolang ze los en onbewerkt zijn.
// Geen mijlpalen, geen vraag Hoe ging het en geen geplande training: het zijn lopen van lang geleden.

import { getDB, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo } from './database';
import { getConnection, getWatchState, recordOldRuns, type OldRunsNote } from './externalActivities';
import { attachActivityDetail, wantsDetail, type AttachOptions } from './activityDetail';
import { createIntervalsIcuAdapter, IntervalsError, intervalsErrorMessage, INTERVALS_TOTAL_MS, type FetchOptions } from '../integrations/intervalsIcu';
import { pairWithManualLogs, type ExternalActivity, type ImportFit } from '../engine/activityImport';
import { detailsWanted, filterActivityDetails } from '../engine/watchUse';
import { isSameRun, mayUndoOldRun, oldRunDraft, oldRunEditPrint, oldRunsRange, planOldRuns, resolveOldRunsMonths, type OldRunDetailTally, type OldRunsPlan } from '../engine/oldRunsImport';
import { judgmentOptions, pacesFromLogs } from '../engine/testJudgment';
import { resolveWatchKindCheck } from '../engine/activityFit';
import type { SessionLog } from '../models/training';
import { addDays, todayISO } from '../utils/dates';
import { makeId } from '../utils/id';
import { withTimeout } from '../utils/withTimeout';

// De grens van het blad voor Zoeken: ruim boven wat de adapter zelf toestaat, zodat zijn eigen zin eerst komt.
export const LOOK_TIMEOUT_MS = INTERVALS_TOTAL_MS + 15_000;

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
    const range = { from, to: addDays(to, 1) };
    // Zonder telling van de adapter blijft de zin met redenen zonder het getal van de bron.
    const counted = adapter.fetchExternalActivitiesCounted
      ? await adapter.fetchExternalActivitiesCounted(range)
      : { activities: await adapter.fetchExternalActivities!(range), dropped: undefined };
    const activities = filterActivityDetails(counted.activities, state.use);
    const [logs, templates] = await Promise.all([SessionLogsRepo.getAll(), SessionTemplatesRepo.getAll()]);
    // Dezelfde toets als de kaart Van je horloge (components/WatchActivityCard.tsx): wandeltempo valt weg, een
    // harde losse loop wordt een tempoloop.
    const fit: ImportFit = {
      hr: settings.heartRate,
      easyPace: pacesFromLogs(logs, judgmentOptions(settings, templates)).paces?.easy,
      kindCheck: resolveWatchKindCheck(settings.watchKindCheck),
    };
    return { status: 'ok', plan: planOldRuns({ activities, logs, templates, dismissed: state.dismissed, fit, from, to, wantsDetail, sourceDropped: counted.dropped }) };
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
  // Niet opslaan staat in de horlogestand, buiten deze transactie: vlak ervoor gelezen.
  const dismissed = new Set((await getWatchState()).dismissed);
  const db = await getDB();
  const tx = db.transaction('sessionLogs', 'readwrite');
  const done = tx.done;
  done.catch(() => undefined);
  const logs: SessionLog[] = await tx.store.getAll();
  const paired = new Set(pairWithManualLogs(plan.add.map((x) => x.activity), logs).map((p) => p.activity.externalId));
  const added: ExternalActivity[] = [];
  const made: OldRunsNote['logs'] = [];
  let skipped = 0;
  for (const item of plan.add) {
    const id = item.activity.externalId;
    if (dismissed.has(id) || paired.has(id) || logs.some((l) => isSameRun(item.activity, l))) {
      skipped++;
      continue;
    }
    const log: SessionLog = { id: makeId('log'), ...oldRunDraft(item) };
    await tx.store.put(log);
    logs.push(log);
    added.push(item.activity);
    made.push({ id: log.id, print: oldRunEditPrint(log) });
  }
  await done;
  if (added.length > 0) {
    // Alleen een notitie voor het blad en Ongedaan maken; lukt die niet, dan staan de logs er toch.
    await recordOldRuns({ at: now.toISOString(), from: plan.from, added: added.length, logs: made }).catch(() => undefined);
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

// Stap 3. Gooit nooit. De logs worden één keer gelezen, aan het eind, om te tellen.
export async function fetchOldRunDetails(activities: readonly ExternalActivity[], options: DetailOptions = {}): Promise<OldRunDetailTally> {
  const { perLogMs = DETAIL_TIMEOUT_MS, onStep, stopped, ...attach } = options;
  const tally: OldRunDetailTally = { done: 0, total: activities.length, withSeries: 0, withStrap: 0, failed: 0 };
  try {
    if (!detailsWanted((await getWatchState()).use)) return { ...tally, off: true };
  } catch {
    // Niet te lezen: attachActivityDetail kijkt zelf ook nog.
  }
  let rate = false;
  const onError = (err: unknown) => {
    if (err instanceof IntervalsError && err.kind === 'rate') rate = true;
  };
  for (const activity of activities) {
    if (stopped?.()) {
      tally.stopped = 'closed';
      break;
    }
    let result: string;
    try {
      result = await withTimeout(attachActivityDetail(activity, { ...attach, onError }), perLogMs);
    } catch {
      result = 'failed';
    }
    if (rate) {
      // De bron vraagt te wachten: deze loop en de rest komen bij de volgende Zoeken weer aan de beurt.
      tally.stopped = 'rate';
      break;
    }
    if (result === 'failed') tally.failed++;
    tally.done++;
    onStep?.({ ...tally });
  }
  try {
    const ids = new Set(activities.map((a) => a.externalId));
    for (const log of await SessionLogsRepo.getAll()) {
      if (!log.externalId || !ids.has(log.externalId) || !log.detail) continue;
      tally.withSeries++;
      if (log.detail.quality?.chestStrapSeen === true) tally.withStrap++;
    }
  } catch {
    // Niet te lezen: de lopen staan er, alleen de telling mist.
  }
  return tally;
}

export interface OldRunsUndo {
  removed: number;
  // Gekoppeld aan een training of door jou veranderd: die blijven.
  kept: number;
}

// Stap 4. Haalt alleen de logs van de laatste keer weg die nog los en onbewerkt zijn, met hun reeksen, in één
// transactie. Daarna kan het niet nog eens: wat bleef, blijft gewoon in je logboek.
export async function undoOldRuns(): Promise<OldRunsUndo> {
  const note = (await getWatchState()).oldRuns;
  if (!note || note.logs.length === 0) return { removed: 0, kept: 0 };
  const db = await getDB();
  const tx = db.transaction(['sessionLogs', 'activityStreams'], 'readwrite');
  const done = tx.done;
  done.catch(() => undefined);
  const logs = tx.objectStore('sessionLogs');
  let kept = 0;
  let removed = 0;
  for (const entry of note.logs) {
    const log = (await logs.get(entry.id)) as SessionLog | undefined;
    if (!log) continue;
    if (!mayUndoOldRun(log, entry.print)) {
      kept++;
      continue;
    }
    await logs.delete(entry.id);
    await tx.objectStore('activityStreams').delete(entry.id);
    removed++;
  }
  await done;
  await recordOldRuns({ ...note, added: note.added - removed, logs: [] }).catch(() => undefined);
  return { removed, kept };
}
