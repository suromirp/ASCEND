// A planned training that is a few days past and has no log. A log of the watch or MacroFactor that may belong to it
// gives a proposal to link the two. Otherwise ASCEND asks "Niet gedaan?", or skips it by itself when you chose that.
// This never invents a log: skipping is a status of the planned session, and linking only adds a reference to a log
// that had none, so "Ongedaan maken" can take exactly that away again.

import { mergedGuestIds } from '../history/sessionMerge';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { IllnessEpisode } from '../../models/illness';
import { activeIllness } from '../body/illness';
import { hasRole, idHasRole, isTestOrRace } from '../planning/templateRoles';
import { awayPeriods } from './leave';
import type { LeavePeriod } from '../../models/leave';
import { lockLevel } from './weekValidator';
import { isHandLog } from '../integrations/activityImport/activityDraft';
import { fitsChosenWayLog, isLooseSourceLog, sameLinkKind, templateKind } from '../history/looseLog';
import type { PaceRange } from '../running/racePaces';
import { daysBetween, formatDateNL, weekdayLongNL } from '../../utils/dates';
import { isBeforeStart, isDraftOpen, isPausedFor, pauseRules } from '../history/sessionStatus';
import { isTaperDay, raceDatesOf } from '../goals/raceWindow';

type MissedChoice = 'ask' | 'auto' | 'off';
type MissedDays = 1 | 2 | 3;

export interface MissedSettings {
  choice: MissedChoice;
  // Counted from the planned day.
  days: MissedDays;
  // The setting "Log op een andere dag koppelen".
  link: boolean;
}

export const MISSED_ADVICE: MissedSettings = { choice: 'ask', days: 2, link: true };
const MISSED_CHOICES: readonly MissedChoice[] = ['ask', 'auto', 'off'];
const MISSED_DAYS: readonly MissedDays[] = [1, 2, 3];
// After a week you no longer remember it exactly, so ASCEND stops asking and the training simply stays missed. This
// also ends the proposal to link a log.
const MISSED_MAX_AGE_DAYS = 7;
// How many days the question "Niet gedaan?" stays at most. It also goes when the same training comes round again. A
// proposal to link a log keeps the window of a week.
const MISSED_ASK_DAYS = 2;
// In days before or after the planned day.
const LINK_WINDOW_DAYS = 2;

export function resolveMissedSettings(raw: { missedTraining?: unknown; missedTrainingDays?: unknown; missedLink?: unknown } | undefined): MissedSettings {
  const choice = MISSED_CHOICES.includes(raw?.missedTraining as MissedChoice) ? (raw!.missedTraining as MissedChoice) : MISSED_ADVICE.choice;
  const days = MISSED_DAYS.includes(raw?.missedTrainingDays as MissedDays) ? (raw!.missedTrainingDays as MissedDays) : MISSED_ADVICE.days;
  const link = typeof raw?.missedLink === 'boolean' ? raw.missedLink : MISSED_ADVICE.link;
  return { choice, days, link };
}

/**
 * What this device remembers of your answers. It is no fact about your planning: without it, at most a question
 * comes back.
 */
export interface MissedMemory {
  // Trainings with the answer "Niet nu", so that question does not come back.
  notNow?: string[];
  // The day of the last "Niet nu": no other question comes on that day.
  notNowOn?: string;
  // Trainings that ASCEND skipped by itself before. After "Ongedaan maken" it does not do so again and does not ask
  // either.
  auto?: string[];
  // Pairs `<logId>|<sessionId>` with the answer "Liever niet".
  declined?: string[];
  // The day of the answer "Liever niet", per pair. The advice to catch up counts its window of three days from there, so
  // a proposal to link does not use that window up. An older backup lacks this, and then the window counts from the
  // training.
  declinedOn?: Record<string, string>;
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

export type ResolvedMissedMemory = MissedMemory & { notNow: string[]; auto: string[]; declined: string[] };

export function resolveMissedMemory(raw: unknown): ResolvedMissedMemory {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const notNowOn = typeof r.notNowOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.notNowOn) ? r.notNowOn : undefined;
  const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const on = typeof r.declinedOn === 'object' && r.declinedOn !== null && !Array.isArray(r.declinedOn)
    ? Object.fromEntries(Object.entries(r.declinedOn as Record<string, unknown>).filter((e): e is [string, string] => isDay(e[1])))
    : {};
  return { notNow: strings(r.notNow), ...(notNowOn ? { notNowOn } : {}), auto: strings(r.auto), declined: strings(r.declined), ...(Object.keys(on).length > 0 ? { declinedOn: on } : {}) };
}

/** The key in the meta store. It is part of the backup, like the answers to advice. */
export const MISSED_MEMORY_KEY = 'missedTraining';

export const declinedKey = (logId: string, sessionId: string) => `${logId}|${sessionId}`;

/** The last day on which you answered "Liever niet" to a link with this training. */
export function lastDeclinedOn(sessionId: string, declinedOn: Readonly<Record<string, string>> | undefined): string | undefined {
  return Object.entries(declinedOn ?? {}).filter(([key]) => key.endsWith(`|${sessionId}`)).map(([, day]) => day).sort().at(-1);
}

export interface MissedInput {
  plannedSessions: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
  today: string;
  settings: MissedSettings;
  memory: MissedMemory;
  // Trainings that already stand in another proposal on Vandaag get no second card.
  busy?: ReadonlySet<string>;
  // What was planned while you were ill never counts as missed.
  illnessEpisodes?: IllnessEpisode[];
  // The answer to "Waar train je?" per planned training.
  places?: Readonly<Record<string, string>>;
  // From your test, so that a slow run is not taken for a walk.
  easyPace?: PaceRange;
  // What stood in a reported period is never missed and lapses with one line. What was still open before it stays
  // missed, but is no longer asked about.
  leavePeriods?: LeavePeriod[];
  // The planned session with a draft open in Forge still runs: no question, no automatic skip, no link and no line
  // about lapsing.
  openDraftId?: string;
  // A row before the start of the program gets no question.
  programStart?: string;
}

/**
 * A pause you reported (ill or away) that began after this day and no later than today. What was still open on that
 * day gets no question and no advice to catch up. It stays missed everywhere; nothing is skipped or rewritten.
 */
export interface PauseSince {
  kind: 'ill' | 'away';
  start: string;
  // The pause still runs today.
  running: boolean;
}

/** A period without a gym is no pause: you keep running, so what was open before it does not lapse. */
export function pauseSince(date: string, today: string, illnessEpisodes: IllnessEpisode[] | undefined, leavePeriods: LeavePeriod[] | undefined): PauseSince | undefined {
  const pauses: PauseSince[] = [
    ...(illnessEpisodes ?? []).map((e) => ({ kind: 'ill' as const, start: e.startDate, running: !e.endDate || e.endDate >= today })),
    ...awayPeriods(leavePeriods).filter((p) => p.kind !== 'no_gym').map((p) => ({ kind: 'away' as const, start: p.startDate, running: p.endDate >= today })),
  ];
  return pauses.filter((p) => p.start > date && p.start <= today).sort((a, b) => b.start.localeCompare(a.start))[0];
}

// The pause this training falls in. `isPausedFor` decides whether there is one; this only looks up its start and kind.
function pauseOn(m: MissedSession, today: string, illnessEpisodes: IllnessEpisode[] | undefined, leavePeriods: LeavePeriod[] | undefined): PauseSince | undefined {
  const date = m.session.scheduledDate;
  if (!isPausedFor(m.session, { leave: leavePeriods, templates: [m.template], illness: illnessEpisodes }, today)) return undefined;
  const pauses: PauseSince[] = [
    ...(illnessEpisodes ?? []).filter((e) => !pauseRules({ illness: [e] }, today).ok({ date, step: 'count', template: m.template })).map((e) => ({ kind: 'ill' as const, start: e.startDate, running: !e.endDate || e.endDate >= today })),
    ...awayPeriods(leavePeriods).filter((p) => !pauseRules({ leave: [p] }, today).ok({ date, step: 'count', template: m.template })).map((p) => ({ kind: 'away' as const, start: p.startDate, running: p.endDate >= today })),
  ];
  return pauses.sort((a, b) => b.start.localeCompare(a.start))[0];
}

export interface MissedSession {
  session: PlannedSession;
  template: SessionTemplate;
}

type MissedItem = (MissedSession & { kind: 'ask' }) | (MissedSession & { kind: 'link'; log: SessionLog });

export interface MissedPlan {
  // The one card on Vandaag.
  item?: MissedItem;
  // What ASCEND skips by itself now, with a notice and "Ongedaan maken".
  autoSkip: MissedSession[];
  // What stood inside an illness or holiday and was not done. Only while that pause runs, and only on its first three
  // days.
  lapsed?: { kind: 'ill' | 'away'; sessions: MissedSession[] };
}

// A log of the watch or MacroFactor that is not linked to anything yet.
const looseSourceLog = (l: SessionLog) => isLooseSourceLog(l);

// Skipping by itself is allowed only for what the planning may touch by itself: no test or race, nothing that you or a
// proposal locked, and nothing of a period. The lock is read as on the day itself.
function freeToSkip(m: MissedSession): boolean {
  return lockLevel(m.session, new Set(), m.session.scheduledDate) === 3 && !isTestOrRace(m.template) && !m.session.leave;
}

export interface LinkInput {
  plannedSessions: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
  today: string;
  // Pairs `<logId>|<sessionId>` with the answer "Liever niet".
  declined?: readonly string[];
  // The answer to "Waar train je?" per planned training: a walking log can fit a run on the StairMaster.
  places?: Readonly<Record<string, string>>;
  // From your test, so that a slow run is not taken for a walk.
  easyPace?: PaceRange;
}

/**
 * Which log of the watch or MacroFactor may belong to which past training without a log, keyed by the id of the
 * training. Each log goes to the nearest training of the same kind, and to the earlier one at equal distance. The
 * card on Vandaag and the advice to catch up both read this, so linking always comes before catching up.
 */
export function linkCandidates(input: LinkInput): Map<string, SessionLog> {
  const { today } = input;
  const declined = input.declined ?? [];
  const templateById = new Map(input.templates.map((t) => [t.id, t]));
  const logged = new Set(input.logs.map((l) => l.plannedSessionId).filter((id): id is string => !!id));
  const age = (s: PlannedSession) => daysBetween(s.scheduledDate, today);
  // A merged guest went into its host and is not missed, so no log is linked to it.
  const merged = mergedGuestIds(input.plannedSessions, logged, today);
  const unlogged = input.plannedSessions
    .filter((s) => s.status !== 'skipped' && !logged.has(s.id) && !merged.has(s.id))
    .map((s) => ({ session: s, template: templateById.get(s.templateId) }))
    .filter((m): m is MissedSession => !!m.template && templateKind(m.template) !== undefined);
  const links = new Map<string, SessionLog>();
  const loose = input.logs.filter((l) => looseSourceLog(l) && l.completedDate <= today && daysBetween(l.completedDate, today) <= MISSED_MAX_AGE_DAYS + LINK_WINDOW_DAYS);
  for (const log of [...loose].sort((a, b) => a.completedAt.localeCompare(b.completedAt))) {
    const logTemplate = templateById.get(log.templateId);
    const near = unlogged
      .filter((m) => sameLinkKind(log, logTemplate, m.template, undefined, input.easyPace) || fitsChosenWayLog(log, m.session, m.template, input.places))
      .map((m) => ({ m, d: Math.abs(daysBetween(log.completedDate, m.session.scheduledDate)) }))
      // A calibration trek only takes a walk of its own day: a walk of another day must never become the measurement.
      .filter((x) => x.d <= (hasRole(x.m.template, 'calibration') ? 0 : LINK_WINDOW_DAYS) && !links.has(x.m.session.id))
      .sort((a, b) => a.d - b.d || a.m.session.scheduledDate.localeCompare(b.m.session.scheduledDate));
    const best = near[0]?.m;
    // When the log lies nearest to a training of today or later, there is nothing to ask.
    if (!best || age(best.session) < 1) continue;
    if (declined.includes(declinedKey(log.id, best.session.id))) continue;
    links.set(best.session.id, log);
  }
  return links;
}

export function planMissed(input: MissedInput): MissedPlan {
  const { today, settings, illnessEpisodes, leavePeriods } = input;
  const memory = resolveMissedMemory(input.memory);
  const templateById = new Map(input.templates.map((t) => [t.id, t]));
  const logged = new Set(input.logs.map((l) => l.plannedSessionId).filter((id): id is string => !!id));
  const age = (s: PlannedSession) => daysBetween(s.scheduledDate, today);
  // The taper is handled apart below, because a log of the watch may still be linked there.
  const pausedNoRace = pauseRules({ leave: leavePeriods, illness: illnessEpisodes }, today);

  // Everything without a log that could still be linked. A training that still runs and a merged guest take no part.
  const merged = mergedGuestIds(input.plannedSessions, logged, today, input.openDraftId);
  const unlogged = input.plannedSessions
    .filter((s) => s.status !== 'skipped' && !logged.has(s.id) && !isDraftOpen(s, input.openDraftId, today) && !isBeforeStart(s, input.programStart) && !merged.has(s.id))
    .map((s) => ({ session: s, template: templateById.get(s.templateId) }))
    .filter((m): m is MissedSession => !!m.template && templateKind(m.template) !== undefined);

  // Past, no older than a week, and not on a day you were ill or away. Today does not count yet, because that training
  // can still come.
  const recent = unlogged
    .filter((m) => age(m.session) >= 1 && age(m.session) <= MISSED_MAX_AGE_DAYS)
    .filter((m) => pausedNoRace.ok({ date: m.session.scheduledDate, step: 'count', template: m.template }))
    .sort((a, b) => a.session.scheduledDate.localeCompare(b.session.scheduledDate) || a.session.order - b.session.order || a.session.id.localeCompare(b.session.id));
  // A training from the taper of a race that has been lapses: no question and no automatic skip. A log of the watch may
  // still be linked to it.
  const races = raceDatesOf(input.plannedSessions, templateById);
  const taperIds = new Set(recent.filter((m) => isTaperDay(m.session.scheduledDate, races, today)).map((m) => m.session.id));
  // What was still open before an illness or holiday gets no question any more and stays missed.
  const beforePauseIds = new Set(recent.filter((m) => !!pauseSince(m.session.scheduledDate, today, illnessEpisodes, leavePeriods)).map((m) => m.session.id));
  // The card about lapsing names only what Week calls Vervallen, for as long as the pause runs and only on its first
  // three days.
  const running = unlogged
    .filter((m) => age(m.session) >= 1)
    .map((m) => ({ m, pause: pauseOn(m, today, illnessEpisodes, leavePeriods) }))
    .filter((x) => !!x.pause && x.pause.running && daysBetween(x.pause.start, today) <= 2)
    .sort((a, b) => a.m.session.scheduledDate.localeCompare(b.m.session.scheduledDate) || a.m.session.order - b.m.session.order || a.m.session.id.localeCompare(b.m.session.id));
  // With Niets doen, ASCEND says nothing about lapsing either.
  const lapsed = running.length > 0 && settings.choice !== 'off' ? { kind: running.at(-1)!.pause!.kind, sessions: running.map((x) => x.m) } : undefined;
  // While you are ill there are no questions.
  if (activeIllness(illnessEpisodes)) return { autoSkip: [], ...(lapsed ? { lapsed } : {}) };
  // A race day is about today, so there is no question about what is past.
  if (input.plannedSessions.some((s) => s.scheduledDate === today && s.status !== 'skipped' && idHasRole(s.templateId, 'race', templateById))) return { autoSkip: [], ...(lapsed ? { lapsed } : {}) };

  // Not when it already stands in another proposal.
  const open = recent.filter((m) => !input.busy?.has(m.session.id));

  // The order is fixed: link first, then ask, and only then catch up.
  const links = settings.link ? linkCandidates({ plannedSessions: input.plannedSessions, logs: input.logs, templates: input.templates, today, declined: memory.declined, places: input.places, easyPace: input.easyPace }) : new Map<string, SessionLog>();

  // A log that may belong to the training holds back the question and the automatic skip. What a holiday or trek
  // placed, moved or let go (`leave`) goes its own way.
  const due = open.filter((m) => !links.has(m.session.id) && !beforePauseIds.has(m.session.id) && !taperIds.has(m.session.id) && age(m.session) >= settings.days && !memory.auto.includes(m.session.id) && !m.session.leave);
  const autoSkip = settings.choice === 'auto' ? due.filter(freeToSkip) : [];
  const autoIds = new Set(autoSkip.map((m) => m.session.id));
  // The question is short-lived, and it goes when the same training has come round again.
  const nextCame = (m: MissedSession) => input.plannedSessions.some((s) => s.id !== m.session.id && s.status !== 'skipped' && s.templateId === m.session.templateId && s.scheduledDate > m.session.scheduledDate && s.scheduledDate <= today);
  const askable = (m: MissedSession) => age(m.session) < settings.days + MISSED_ASK_DAYS && !nextCame(m);
  const asks = settings.choice === 'off' ? [] : due.filter((m) => !autoIds.has(m.session.id) && !memory.notNow.includes(m.session.id) && askable(m));

  // One card at a time, the oldest training first. After "Niet nu", nothing more today.
  let item: MissedItem | undefined;
  if (memory.notNowOn !== today) {
    for (const m of open) {
      const log = links.get(m.session.id);
      if (log) { item = { kind: 'link', ...m, log }; break; }
      if (asks.includes(m)) { item = { kind: 'ask', ...m }; break; }
    }
  }
  return { item, autoSkip, ...(lapsed && !item ? { lapsed } : {}) };
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const fullDay = (iso: string) => `${weekdayLongNL(iso)} ${formatDateNL(iso)}`;
/** Within the last week only the day ("dinsdag"), further back with the date. */
export const nearDay = (iso: string, today: string) => (daysBetween(iso, today) < 7 ? weekdayLongNL(iso) : fullDay(iso));

/** For example "Rustige duurloop van maandag 26 oktober". */
export function askLine(session: PlannedSession, template: SessionTemplate): string {
  return `${template.name} van ${fullDay(session.scheduledDate)}`;
}

const fromMacroFactor = (log: SessionLog) => log.source === 'macrofactor' || !!log.externalId?.startsWith('macrofactor:');
const sourcePlace = (log: SessionLog) => (fromMacroFactor(log) ? 'in MacroFactor' : 'in je horloge');

/** The eyebrow of the link card: where the log comes from. */
export function linkEyebrow(log: SessionLog): string {
  return fromMacroFactor(log) ? 'Van MacroFactor' : 'Van je horloge';
}

/** For example "Je rustige duurloop van dinsdag staat op woensdag in je horloge. Hoort die bij elkaar?" */
export function linkLine(session: PlannedSession, template: SessionTemplate, log: SessionLog, today: string): string {
  const where = log.completedDate === session.scheduledDate ? 'staat ook' : `staat op ${nearDay(log.completedDate, today)}`;
  return `Je ${lowerFirst(template.name)} van ${nearDay(session.scheduledDate, today)} ${where} ${sourcePlace(log)}. Hoort die bij elkaar?`;
}

/** For example "Benen A van woensdag 25 november vervalt: je meldde een vakantie. Inhalen hoeft niet." */
export function lapsedLine(kind: 'ill' | 'away', sessions: readonly MissedSession[]): string {
  const names = sessions.map((m) => askLine(m.session, m.template));
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} en ${names.at(-1)}`;
  const why = kind === 'ill' ? 'je meldde ziekte' : 'je meldde een vakantie';
  return `${list} ${names.length === 1 ? 'vervalt' : 'vervallen'}: ${why}. Inhalen hoeft niet.`;
}

/** The notice after an automatic skip. */
export function autoSkipNotice(skipped: readonly MissedSession[], days: number): { title: string; lines: string[]; why: string } {
  const title = skipped.length === 1 ? `${skipped[0].template.name} overgeslagen` : `${skipped.length} trainingen overgeslagen`;
  const lines = skipped.map((m) => `${askLine(m.session, m.template)} overgeslagen`);
  const why = `Je koos bij Training die niet doorging voor Zelf overslaan. Na ${days === 1 ? '1 dag' : `${days} dagen`} was er nog niets gelogd, dus ${skipped.length === 1 ? 'staat hij' : 'staan ze'} op overgeslagen. Er is geen training verzonnen en je historie blijft zoals hij was. Met Ongedaan maken ${skipped.length === 1 ? 'staat hij' : 'staan ze'} weer open.`;
  return { title, lines, why };
}

export interface LinkedLater {
  // The moment of your Akkoord.
  at: string;
}

export function validLinkedLater(v: unknown): v is LinkedLater {
  return typeof v === 'object' && v !== null && typeof (v as Record<string, unknown>).at === 'string' && (v as { at: string }).at.length > 0;
}

/**
 * Only a log of the watch or MacroFactor that was not linked yet gets the reference, and nothing else in it
 * changes. You link a log that you filled in by hand yourself, so never here.
 */
export function linkLog(log: SessionLog, sessionId: string, at: string): SessionLog | undefined {
  if (log.plannedSessionId || isHandLog(log)) return undefined;
  return { ...log, plannedSessionId: sessionId, linkedLater: { at } };
}

/** Takes away only what linking added. A log that was linked from the start stays as it is. */
export function unlinkLog(log: SessionLog): SessionLog {
  if (!log.linkedLater) return log;
  const { plannedSessionId: _id, linkedLater: _at, ...rest } = log;
  void _id;
  void _at;
  return rest as SessionLog;
}
