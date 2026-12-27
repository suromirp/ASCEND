// Works out which older runs can still become a log: only runs from before the days that the card on Vandaag handles,
// and only what no log holds yet. In doubt nothing is added, because a missed run can be typed in but a double counts
// twice everywhere. A new log is tied to no planned session and touches no other log.

import type { SessionLog, SessionTemplate } from '../../models/training';
import { activityDate, type ExternalActivity } from './activityImport/externalActivity';
import { activityToDraft, pairWithManualLogs, type SessionLogDraft } from './activityImport/activityDraft';
import { durationIsClose } from './activityImport/plannedMatch';
import { proposeImport, type ImportFit } from './activityImport/proposeImport';
import { isOnDay } from '../history/dayCorrection';
import { isSameMoment, momentOfActivity, momentOfLog, sourcePrefix } from './sourcePrecedence';
import { logSport } from '../history/sports';
import { monthsBefore } from '../planning/proposalTidy';
import { addDays, formatDateNL } from '../../utils/dates';

/** A year gives enough runs for the trends; older ones say little about the legs of now. */
export const OLD_RUNS_MONTHS_OPTIONS = [3, 6, 12, 24] as const;
export type OldRunsMonths = (typeof OLD_RUNS_MONTHS_OPTIONS)[number];
export const DEFAULT_OLD_RUNS_MONTHS: OldRunsMonths = 12;

export function resolveOldRunsMonths(value: unknown): OldRunsMonths {
  return (OLD_RUNS_MONTHS_OPTIONS as readonly unknown[]).includes(value) ? (value as OldRunsMonths) : DEFAULT_OLD_RUNS_MONTHS;
}

// The days of the ordinary round (storage/integrations/externalActivities.ts): the card on Vandaag offers those.
const RECENT_DAYS = 7;

/** Up to and including the day before the ordinary round begins. */
export function oldRunsRange(today: string, months: number): { from: string; to: string } {
  return { from: monthsBefore(today, months), to: addDays(today, -(RECENT_DAYS + 1)) };
}

// About the same distance: within the metres or the share, whichever is more.
const SAME_DISTANCE_KM = 0.2;
const SAME_DISTANCE_RATIO = 0.03;
// A log from the same source knows when it began; further off is another run on the same day.
const OTHER_RUN_MINUTES = 60;

const logKm = (log: SessionLog): number | undefined => {
  const km = (log.cardioData ?? log.outdoorData)?.distanceKm;
  return typeof km === 'number' && Number.isFinite(km) && km > 0 ? km : undefined;
};

function sameDistance(aKm: number, bKm: number): boolean {
  return Math.abs(aKm - bKm) <= Math.max(SAME_DISTANCE_KM, Math.max(aKm, bKm) * SAME_DISTANCE_RATIO);
}

export function isSameRun(activity: ExternalActivity, log: SessionLog): boolean {
  if (log.externalId === activity.externalId || log.sourceSync?.externalId === activity.externalId) return true;
  const logMoment = momentOfLog(log);
  if (logMoment && isSameMoment(momentOfActivity(activity), logMoment)) return true;
  if (!isOnDay(log, activityDate(activity)) || logSport(log) !== 'running') return false;
  // The hour counts only for a log from the same source. `start` is the local time of the watch without a time zone,
  // while a log from Health Connect has a real moment that can be hours off in another time zone. A log made by hand
  // has no reliable start, because completedAt is often the moment of filling in. Those are compared by day and
  // distance.
  if (logMoment && log.externalId && sourcePrefix(log.externalId) === sourcePrefix(activity.externalId)) {
    const start = new Date(activity.start).getTime();
    if (Number.isFinite(start) && Math.abs(start - logMoment.startMs) > OTHER_RUN_MINUTES * 60_000) return false;
  }
  const km = activity.distanceM !== undefined && activity.distanceM > 0 ? activity.distanceM / 1000 : undefined;
  const otherKm = logKm(log);
  if (km !== undefined && otherKm !== undefined) return sameDistance(km, otherKm);
  return durationIsClose(activity.durationSec / 60, log.durationMinutes);
}

export interface OldRunToAdd {
  activity: ExternalActivity;
  template: SessionTemplate;
}

export interface OldRunsPlan {
  from: string;
  to: string;
  /** Oldest first. */
  add: OldRunToAdd[];
  /** Runs in the period that were in the log already, or that were declined with "Niet opslaan". */
  already: number;
  /** Runs with a log from this source but still without details, because the fetch stopped or failed. */
  missingDetails: ExternalActivity[];
  reasons: OldRunsReasons;
}

// How many activities of the source do not count, per reason. The parts add up to `gave`: what the adapter dropped
// (noStart, unusable, sourceDuplicate), notRun, outOfPeriod, duplicate, hike, noTemplate, and what became a run (`add`
// and `already`).
export interface OldRunsReasons {
  // Only when the adapter counts it.
  gave?: number;
  // A stub without a start time; without an id or duration, or deleted; the same one twice.
  noStart: number;
  unusable: number;
  sourceDuplicate: number;
  notRun: number;
  outOfPeriod: number;
  // A run at walking pace that the check turned into a walk.
  hike: number;
  noTemplate: number;
  // Together these are `already`.
  logged: number;
  dismissed: number;
  twice: number;
}

// A run at walking pace that the check turns into a walk falls out later, in proposeImport.
const isRun = (a: ExternalActivity) => a.kind === 'run' && !a.countedSport && !a.otherType && a.durationSec > 0;

export function planOldRuns(input: {
  activities: readonly ExternalActivity[];
  logs: readonly SessionLog[];
  templates: SessionTemplate[];
  // Declined with "Niet opslaan" earlier, so they do not come now either.
  dismissed?: readonly string[];
  fit?: ImportFit;
  from: string;
  to: string;
  // The same rule as the fetch itself (storage/history/activityDetail.ts#wantsDetail).
  wantsDetail: (activity: ExternalActivity) => boolean;
  // What the source dropped itself and how many it gave, for the line with the reasons.
  sourceDropped?: { gave: number; noStart: number; unusable: number; duplicate: number };
}): OldRunsPlan {
  const logs = [...input.logs];
  const dismissed = new Set(input.dismissed ?? []);
  const seen = new Set<string>();
  const reasons: OldRunsReasons = {
    gave: input.sourceDropped?.gave,
    noStart: input.sourceDropped?.noStart ?? 0,
    unusable: input.sourceDropped?.unusable ?? 0,
    sourceDuplicate: input.sourceDropped?.duplicate ?? 0,
    notRun: 0, outOfPeriod: 0, hike: 0, noTemplate: 0, logged: 0, dismissed: 0, twice: 0,
  };
  const runs = input.activities
    .filter((a) => {
      if (!isRun(a)) {
        reasons.notRun++;
        return false;
      }
      if (activityDate(a) < input.from || activityDate(a) > input.to) {
        reasons.outOfPeriod++;
        return false;
      }
      return true;
    })
    .filter((a) => {
      if (!seen.has(a.externalId)) return (seen.add(a.externalId), true);
      reasons.sourceDuplicate++;
      return false;
    })
    .sort((a, b) => a.start.localeCompare(b.start) || a.externalId.localeCompare(b.externalId));
  const paired = new Set(pairWithManualLogs(runs, logs).map((p) => p.activity.externalId));
  const add: OldRunToAdd[] = [];
  let already = 0;
  for (const activity of runs) {
    // The same run uploaded twice at the source is added once.
    const twice = add.some((x) => isSameMoment(momentOfActivity(x.activity), momentOfActivity(activity)));
    const isDismissed = dismissed.has(activity.externalId);
    if (twice || isDismissed || paired.has(activity.externalId) || logs.some((l) => isSameRun(activity, l))) {
      already++;
      if (twice) reasons.twice++;
      else if (isDismissed) reasons.dismissed++;
      else reasons.logged++;
      continue;
    }
    // Without a planned session: the template as for a loose activity.
    const proposal = proposeImport(activity, [], input.templates, logs, paired, undefined, input.fit);
    if (!proposal?.template) {
      reasons.noTemplate++;
      continue;
    }
    if (proposal.activity.kind !== 'run') {
      reasons.hike++;
      continue;
    }
    add.push({ activity: proposal.activity, template: proposal.template });
  }
  return { from: input.from, to: input.to, add, already, reasons, missingDetails: missingDetails(runs, logs, input.wantsDetail) };
}

/**
 * Runs with a log of the same id, without details and without an earlier attempt that gave nothing (`runDetailTried`).
 * A shortened log is left out, because it has the profile of what remained. Only with a series that the app asks for,
 * or a run with unusable series would come back for ever.
 */
export function missingDetails(activities: readonly ExternalActivity[], logs: readonly SessionLog[], wantsDetail: (activity: ExternalActivity) => boolean): ExternalActivity[] {
  const byId = new Map(logs.filter((l) => l.externalId).map((l) => [l.externalId!, l]));
  return activities.filter((a) => {
    const log = byId.get(a.externalId);
    return !!log && !log.detail && !log.runDetailTried && !log.trim && a.kind === 'run' && wantsDetail(a);
  });
}

/**
 * What a user can change on a log. The same print as at the moment of adding means not edited; the details that the app
 * adds later (detail, runDetail, zone2Pieces, hrTime) do not count.
 */
export function oldRunEditPrint(log: SessionLog): string {
  return JSON.stringify([
    log.templateId, log.type, log.sport, log.completedDate, log.completedAt, log.variant, log.durationMinutes, log.rpe ?? null,
    log.notes ?? null, log.subjectiveFeel ?? null, log.painAreas ?? null, log.painReports ?? null, log.cardioData ?? null,
    log.outdoorData ?? null, log.manualMeasured ?? null, log.trim ?? null, log.exerciseCorrections ?? null, ...(log.groundAnswer ? [log.groundAnswer] : []),
  ]);
}

/** Only when the log is still loose and not edited. */
export function mayUndoOldRun(log: SessionLog, print: string | undefined): boolean {
  return !log.plannedSessionId && !log.linkedLater && print !== undefined && oldRunEditPrint(log) === print;
}

export function oldRunDraft(item: OldRunToAdd): SessionLogDraft {
  return activityToDraft(item.activity, item.template);
}

const runs = (n: number) => `${n} ${n === 1 ? 'loop' : 'lopen'}`;

/** What is in the log already, or was declined, stands in the line about `already` and is not repeated here. */
export function oldRunsReasonsLine(reasons: OldRunsReasons): string {
  const parts: [number, string][] = [
    [reasons.notRun, 'van een andere sport'],
    [reasons.outOfPeriod, 'buiten de periode'],
    [reasons.hike, 'als wandeling herkend'],
    [reasons.noTemplate, 'zonder passende training'],
    [reasons.noStart, 'zonder starttijd bij de bron'],
    [reasons.unusable, 'onbruikbaar bij de bron'],
    [reasons.sourceDuplicate, 'dubbel bij de bron'],
  ];
  const shown = parts.filter(([n]) => n > 0).map(([n, why]) => `${n} ${why}`);
  if (shown.length === 0) return reasons.gave !== undefined && reasons.gave > 0 ? ` De bron gaf ${reasons.gave} ${reasons.gave === 1 ? 'activiteit' : 'activiteiten'}.` : '';
  const gave = reasons.gave !== undefined ? `De bron gaf ${reasons.gave} ${reasons.gave === 1 ? 'activiteit' : 'activiteiten'}. ` : '';
  return ` ${gave}Niet meegeteld: ${shown.join(', ')}.`;
}

/** From a year on it also says that the series take space. */
export function oldRunsPreviewLine(plan: OldRunsPlan, months?: number): string {
  const period = `tussen ${formatDateNL(plan.from)} en ${formatDateNL(plan.to)}`;
  const why = oldRunsReasonsLine(plan.reasons);
  const missing = plan.missingDetails.length > 0 ? ` Van ${runs(plan.missingDetails.length)} ontbreken nog de details.` : '';
  if (plan.add.length === 0) {
    return plan.already > 0
      ? `Geen nieuwe lopen ${period}. De ${runs(plan.already)} die er waren, staan al in je logboek.${missing}${why}`
      : `Geen lopen gevonden ${period}.${why}`;
  }
  const first = plan.add[0].activity;
  const last = plan.add[plan.add.length - 1].activity;
  const span = plan.add.length === 1 ? `op ${formatDateNL(activityDate(first))}` : `van ${formatDateNL(activityDate(first))} tot ${formatDateNL(activityDate(last))}`;
  const known = plan.already > 0 ? ` ${plan.already} ${plan.already === 1 ? 'stond' : 'stonden'} er al in en ${plan.already === 1 ? 'blijft' : 'blijven'} zoals ${plan.already === 1 ? 'hij is' : 'ze zijn'}.` : '';
  const back = ' Een loop die je eerder uit je logboek haalde, komt ook terug.';
  const space = months !== undefined && months >= 12 ? ' De reeksen van zoveel lopen kosten ruimte op je toestel; je ziet het bij Ruimte van reeksen.' : '';
  return `${runs(plan.add.length)} die nog niet in je logboek ${plan.add.length === 1 ? 'staat' : 'staan'}, ${span}.${known}${missing}${why}${back}${space}`;
}

export function oldRunsAddedLine(added: number, skipped: number): string {
  if (added === 0) return 'Er is niets toegevoegd. Alles stond al in je logboek.';
  const extra = skipped > 0 ? ` ${skipped} ${skipped === 1 ? 'stond' : 'stonden'} er inmiddels al in.` : '';
  return `${runs(added)} toegevoegd aan je logboek.${extra}`;
}

export interface OldRunDetailTally {
  done: number;
  total: number;
  /** With a series, and of those with the chest strap seen. Counted only at the end. */
  withSeries: number;
  withStrap: number;
  failed: number;
  /** The details of runs are switched off (engine/integrations/watchUse.ts#detailsWanted), so nothing was fetched. */
  off?: boolean;
  /** Stopped before the end: the source asked to wait, or the sheet was closed. */
  stopped?: 'rate' | 'closed';
}

export function oldRunDetailLine(t: OldRunDetailTally, finished: boolean): string {
  if (t.off) return 'Details van lopen staat uit. De lopen staan erin met hun cijfers, maar zonder details ziet de app je borstband niet.';
  if (!finished) return `Details ophalen: ${t.done} van ${t.total}.`;
  const left = t.total - t.done;
  const rest = left > 0
    ? ` ${runs(left)} ${left === 1 ? 'kwam' : 'kwamen'} niet aan de beurt${t.stopped === 'rate' ? ', want intervals.icu vroeg even te wachten' : ''}. Zoek over een paar minuten opnieuw, dan haalt de app ze alsnog op.`
    : '';
  const failed = t.failed > 0 ? ` Bij ${t.failed} lukte het niet; zoek later opnieuw, dan probeert de app het nog eens.` : '';
  if (t.withSeries === 0) {
    const none = t.done === 0 ? 'Er zijn nog geen details opgehaald.' : t.failed > 0 && t.failed === t.done ? 'De details lukten niet.' : 'intervals.icu had van deze lopen geen reeks per moment.';
    return `${none}${t.failed > 0 && t.failed === t.done ? '' : failed}${rest}`;
  }
  const strap = t.withStrap === 0 ? 'Bij geen ervan zag de app je borstband.' : `Bij ${t.withStrap} zag de app je borstband.`;
  return `Details van ${runs(t.withSeries)} binnen. ${strap}${failed}${rest}`;
}

export function oldRunsLastLine(note: { at: string; added: number } | undefined): string | undefined {
  if (!note) return undefined;
  return `Op ${formatDateNL(note.at.slice(0, 10))} ${note.added === 1 ? 'kwam er 1 loop' : `kwamen er ${note.added} lopen`} bij.`;
}

export function oldRunsUndoLine(removed: number, kept: number): string {
  const gone = removed === 0 ? 'Er is niets weggehaald.' : `${runs(removed)} weer uit je logboek gehaald.`;
  const stay = kept > 0 ? ` ${kept} ${kept === 1 ? 'blijft' : 'blijven'} staan, want ${kept === 1 ? 'hij is' : 'ze zijn'} intussen gekoppeld of veranderd.` : '';
  return `${gone}${stay}`;
}
