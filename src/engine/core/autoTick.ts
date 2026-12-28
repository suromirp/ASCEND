// Ticking off by itself is narrow on purpose: it acts only when nothing is left to choose, and in any doubt the
// ordinary proposal stays. History stays append-only: the log is a new one, and it goes away again only when the user
// refuses it at once ("Klopt niet"), because the app made it itself a moment ago.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { activityDate, isImportable, type ExternalActivity } from '../integrations/activityImport/externalActivity';
import { candidatePlanned, durationIsClose, eveningBefore, plannedMinutes, type PlannedMatch } from '../integrations/activityImport/plannedMatch';
import { findSimilarLog, hardOnEasyMatch, measuredOf, type ImportFit } from '../integrations/activityImport/proposeImport';
import { pairWithManualLogs } from '../integrations/activityImport/activityDraft';
import { isWalkPaced } from '../integrations/activityFit';
import { RACE_TEMPLATE_ID, TEST_TEMPLATE_ID } from '../running/raceBlock';
import { todayISO } from '../../utils/dates';


// How long after the tick-off "Hoe ging het?" stays open and "Klopt niet" works.
export const QUESTION_HOURS = 72;
const KEEP_ENTRIES = 60;

export type AutoLoggedStatus = 'asking' | 'done' | 'rejected';

// The note the app keeps of a log it made by itself. It outlives the log: after deleting or refusing that log, the
// same activity is not ticked off a second time.
export interface AutoLogged {
  externalId: string;
  logId: string;
  // ISO date-time of the tick-off.
  at: string;
  status: AutoLoggedStatus;
  // The screen after the training was on show; it does not open by itself again.
  shown?: boolean;
  // You said on that screen how it felt, so the card on Vandaag does not ask.
  felt?: boolean;
}

export interface AutoTick {
  activity: ExternalActivity;
  match: PlannedMatch;
}

const NOT_AUTOMATIC = new Set([TEST_TEMPLATE_ID, RACE_TEMPLATE_ID]);

// A test run and a race are always ticked off by hand: their log feeds the pace calculation. The Briefing uses this
// rule too.
export function mayAutoTick(templateId: string): boolean {
  return !NOT_AUTOMATIC.has(templateId);
}

// The one planned training this activity belongs to without doubt, otherwise undefined.
export function autoTickMatch(
  activity: ExternalActivity,
  planned: PlannedSession[],
  templates: SessionTemplate[],
  logs: SessionLog[],
  today: string = todayISO(),
  places?: Readonly<Record<string, string>>,
  fit?: ImportFit,
): PlannedMatch | undefined {
  if (!isImportable(activity)) return undefined;
  // A run at walking pace is for the user to judge, also when the setting that checks the kind of a run is off.
  if (activity.kind === 'run' && isWalkPaced(measuredOf(activity), fit?.easyPace)) return undefined;
  if (activityDate(activity) > today) return undefined;
  if (logs.some((l) => l.externalId === activity.externalId)) return undefined;
  const candidates = candidatePlanned(activity, planned, templates, logs, { sameDayOnly: true, places });
  if (candidates.length !== 1) return undefined;
  const [match] = candidates;
  // Just after midnight it may be the training of the evening before: then the card asks.
  if (eveningBefore(activity, candidatePlanned(activity, planned, templates, logs, { places }))) return undefined;
  if (!mayAutoTick(match.template.id) || !mayAutoTick(match.session.templateId)) return undefined;
  if (!durationIsClose(activity.durationSec / 60, plannedMinutes(match))) return undefined;
  if (hardOnEasyMatch(activity, match, fit)) return undefined;
  if (findSimilarLog(activity, logs)) return undefined;
  // The same training typed in by hand, even when its length is further off.
  if (pairWithManualLogs([activity], logs).length > 0) return undefined;
  return match;
}

// Leaves alone what the user said no to and what was ticked off before, also when that log was refused or deleted.
export function planAutoTicks(
  activities: ExternalActivity[],
  dismissedIds: string[],
  autoLogged: AutoLogged[],
  planned: PlannedSession[],
  templates: SessionTemplate[],
  logs: SessionLog[],
  today: string = todayISO(),
  places?: Readonly<Record<string, string>>,
  fit?: ImportFit,
): AutoTick[] {
  const dismissed = new Set(dismissedIds);
  const known = new Set(autoLogged.map((a) => a.externalId));
  const found: AutoTick[] = [];
  for (const activity of [...activities].sort((a, b) => a.start.localeCompare(b.start))) {
    if (dismissed.has(activity.externalId) || known.has(activity.externalId)) continue;
    const match = autoTickMatch(activity, planned, templates, logs, today, places, fit);
    if (match) found.push({ activity, match });
  }
  // Two activities for one training (a warm-up walk and the run): which one is the training is the doubt this rule
  // stays out of.
  const perSession = new Map<string, number>();
  for (const t of found) perSession.set(t.match.session.id, (perSession.get(t.match.session.id) ?? 0) + 1);
  return found.filter((t) => perSession.get(t.match.session.id) === 1);
}

export interface AutoQuestion {
  entry: AutoLogged;
  log: SessionLog;
}

function ageHours(entry: AutoLogged, now: Date): number {
  const at = Date.parse(entry.at);
  return Number.isFinite(at) ? (now.getTime() - at) / 3_600_000 : Infinity;
}

// Newest first, only while the log exists and the question is not older than `QUESTION_HOURS`.
export function pendingQuestions(autoLogged: AutoLogged[], logs: SessionLog[], now: Date = new Date()): AutoQuestion[] {
  const byId = new Map(logs.map((l) => [l.id, l]));
  return autoLogged
    .filter((a) => a.status === 'asking' && ageHours(a, now) <= QUESTION_HOURS)
    .map((entry) => ({ entry, log: byId.get(entry.logId) }))
    .filter((q): q is AutoQuestion => !!q.log && q.log.externalId === q.entry.externalId)
    .sort((a, b) => b.entry.at.localeCompare(a.entry.at));
}

// The only case in which the app takes a log away: it made the log itself, the question is not answered yet, and it
// is recent. Every other log goes away only through deleting it in the logbook.
export function canRejectAutoLog(entry: AutoLogged | undefined, log: SessionLog | undefined, now: Date = new Date()): boolean {
  if (!entry || !log) return false;
  if (entry.status !== 'asking') return false;
  if (entry.logId !== log.id || !log.externalId || log.externalId !== entry.externalId) return false;
  if (log.source === 'manual') return false;
  return ageHours(entry, now) <= QUESTION_HOURS;
}

export function upsertAutoLogged(list: AutoLogged[], entry: AutoLogged): AutoLogged[] {
  const next = [...list.filter((a) => a.externalId !== entry.externalId), entry];
  return next.slice(-KEEP_ENTRIES);
}

export function withAutoStatus(list: AutoLogged[], externalId: string, status: AutoLoggedStatus): AutoLogged[] {
  return list.map((a) => (a.externalId === externalId ? { ...a, status } : a));
}

export function withAutoFlags(list: AutoLogged[], externalId: string, flags: { shown?: true; felt?: true }): AutoLogged[] {
  return list.map((a) => (a.externalId === externalId ? { ...a, ...flags } : a));
}

// Only what was asked; nothing else of the log changes. Empty values stay as the watch gave them.
export interface FeedbackPatch {
  rpe?: number;
  subjectiveFeel?: SessionLog['subjectiveFeel'];
  painReports?: SessionLog['painReports'];
  // Only when the log has no answer of the user yet (no RPE, or an assumed one). A given RPE is never overwritten.
  onlyIfOpen?: true;
}

export function applyFeedback(log: SessionLog, patch: FeedbackPatch): SessionLog {
  const next: SessionLog = { ...log };
  if (patch.rpe !== undefined && !(patch.onlyIfOpen && log.rpe !== undefined && log.rpeAssumed !== true)) {
    next.rpe = Math.min(10, Math.max(1, Math.round(patch.rpe)));
    // An own answer replaces an assumed value.
    delete next.rpeAssumed;
  }
  if (patch.subjectiveFeel !== undefined) next.subjectiveFeel = patch.subjectiveFeel;
  if (patch.painReports && patch.painReports.length > 0) next.painReports = patch.painReports;
  return next;
}
