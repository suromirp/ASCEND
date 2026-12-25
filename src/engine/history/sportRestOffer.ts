// Keeps the trace of a proposal after a heavy sport, so it never disappears without a choice.
// `AppSettings.sportRestOffers` is append-only: a line with the fixed id `sportrest:<logId>:<sessionId>` when you saw
// the proposal, and later a second one with the outcome. The last line per id counts and no line is ever rewritten.
// Whether you chose is read from that last line, never from a flag.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { PlanChangeProposal } from '../../models/planChange';
import { addDays, daysBetween, weekdayLongNL } from '../../utils/dates';
import { anySportDefinition } from '../../data/sports';
import { sportOfLog } from './sportOfLog';
import { isSportLogSession, sportLogIdOf } from './sportDays';
import type { Advice } from '../today/adviceEngine';
import type { WeekConcern } from '../week/weekConcerns';

type SportRestState = 'shown' | 'accepted' | 'declined' | 'lapsed';
const STATES: readonly SportRestState[] = ['shown', 'accepted', 'declined', 'lapsed'];

export interface SportRestOffer {
  id: string;
  state: SportRestState;
  // For 'shown' the day you first saw the proposal.
  date: string;
  // The moment of writing.
  at: string;
  // Only on the first line: what the sentence needs once the finding is gone.
  sport?: string;
  sessionDate?: string;
}

const SPORT_REST_MAX_AGE_DAYS = 30;
const PREFIX = 'sportrest:';
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export const sportRestOfferId = (logId: string, sessionId: string): string => `${PREFIX}${logId}:${sessionId}`;
// A session id has no colon; a log id may have one.
function partsOf(id: string): { logId: string; sessionId: string } {
  const rest = id.slice(PREFIX.length);
  const cut = rest.lastIndexOf(':');
  return cut <= 0 ? { logId: '', sessionId: '' } : { logId: rest.slice(0, cut), sessionId: rest.slice(cut + 1) };
}

// "Blijft tot je kiest", as advised, or "Vervalt vanzelf".
export type SportRestKeep = 'blijft' | 'vanzelf';
const SPORT_REST_KEEP_ADVICE: SportRestKeep = 'blijft';
export function resolveSportRestKeep(raw: unknown): SportRestKeep {
  return raw === 'vanzelf' ? 'vanzelf' : SPORT_REST_KEEP_ADVICE;
}

// Also for an import: a broken line is dropped and counted in `skipped`. With `today`, lines older than 30 days go
// too. The order stays, because the last line per id counts.
export function parseSportRestOffers(raw: unknown, today?: string): { list: SportRestOffer[] | undefined; skipped: number } {
  if (raw === undefined || raw === null) return { list: undefined, skipped: 0 };
  if (!Array.isArray(raw)) return { list: undefined, skipped: 1 };
  const list: SportRestOffer[] = [];
  let skipped = 0;
  for (const item of raw) {
    const r = typeof item === 'object' && item !== null && !Array.isArray(item) ? (item as Record<string, unknown>) : undefined;
    if (
      !r ||
      typeof r.id !== 'string' || !r.id.startsWith(PREFIX) || r.id.length > 200 ||
      !STATES.includes(r.state as SportRestState) ||
      typeof r.date !== 'string' || !ISO_DAY.test(r.date) ||
      typeof r.at !== 'string' || r.at.length === 0
    ) {
      skipped++;
      continue;
    }
    if (today && daysBetween(r.date, today) > SPORT_REST_MAX_AGE_DAYS) continue;
    const row: SportRestOffer = { id: r.id, state: r.state as SportRestState, date: r.date, at: r.at };
    if (typeof r.sport === 'string' && r.sport.length > 0 && r.sport.length <= 40) row.sport = r.sport;
    if (typeof r.sessionDate === 'string' && ISO_DAY.test(r.sessionDate)) row.sessionDate = r.sessionDate;
    list.push(row);
  }
  return { list, skipped };
}

// A line with the same id and state is not added again, so two tabs that see the same write one line.
export function appendRows(list: readonly SportRestOffer[] | undefined, rows: readonly SportRestOffer[]): SportRestOffer[] {
  const out = [...(list ?? [])];
  for (const row of rows) if (!out.some((r) => r.id === row.id && r.state === row.state)) out.push(row);
  return out;
}

// The first line per id holds the sport and the leg day.
export function lastRows(list: readonly SportRestOffer[]): Map<string, SportRestOffer> {
  const out = new Map<string, SportRestOffer>();
  for (const r of list) out.set(r.id, r);
  return out;
}
function firstRows(list: readonly SportRestOffer[]): Map<string, SportRestOffer> {
  const out = new Map<string, SportRestOffer>();
  for (const r of list) if (!out.has(r.id)) out.set(r.id, r);
  return out;
}

// A finding of Week about a sport you did and a heavy leg day after it.
export interface LiveSportRest {
  id: string;
  logId: string;
  sessionId: string;
  sport: string;
  sessionDate: string;
  concern: WeekConcern;
}

export function liveSportRests(concerns: readonly WeekConcern[], sessions: readonly PlannedSession[], logs: readonly SessionLog[]): LiveSportRest[] {
  const out: LiveSportRest[] = [];
  for (const c of concerns) {
    if (c.plain || c.rule !== 'LEG-SPACING' || !c.finding.fromSport) continue;
    const ids = c.finding.sessionIds;
    const sportId = ids.find(isSportLogSession);
    const sessionId = ids.find((id) => !isSportLogSession(id));
    const logId = sportId && sportLogIdOf(sportId);
    const log = logId ? logs.find((l) => l.id === logId) : undefined;
    const session = sessionId ? sessions.find((s) => s.id === sessionId) : undefined;
    const sport = log ? sportOfLog(log).countedSport : undefined;
    if (!logId || !session || !sport) continue;
    out.push({ id: sportRestOfferId(logId, session.id), logId, sessionId: session.id, sport: anySportDefinition(sport).label.toLowerCase(), sessionDate: session.scheduledDate, concern: c });
  }
  return out;
}

// Only for a cause that has no line yet.
export function shownRows(list: readonly SportRestOffer[], live: readonly LiveSportRest[], today: string, now: string): SportRestOffer[] {
  const known = new Set(list.map((r) => r.id));
  return live.filter((l) => !known.has(l.id)).map((l) => ({ id: l.id, state: 'shown' as const, date: today, at: now, sport: l.sport, sessionDate: l.sessionDate }));
}

// An answer in Week counts here too. The id of a week proposal names the trainings of the finding:
// `weekfix:LEG-SPACING:<ids>:<days>`.
export type AnswerMap = Readonly<Record<string, { response: string; at: string }>>;
export function weekAnswerOf(offerId: string, answers: AnswerMap): { response: 'accepted' | 'declined'; at: string } | undefined {
  const { logId, sessionId } = partsOf(offerId);
  if (!logId || !sessionId) return undefined;
  let found: { response: 'accepted' | 'declined'; at: string } | undefined;
  for (const [key, answer] of Object.entries(answers)) {
    if (!key.startsWith('weekfix:LEG-SPACING:')) continue;
    const rest = key.slice('weekfix:LEG-SPACING:'.length);
    const ids = rest.slice(0, rest.lastIndexOf(':')).split(',');
    if (!ids.includes(`sportlog:${logId}`) || !ids.includes(sessionId)) continue;
    if (answer.response !== 'accepted' && answer.response !== 'declined') continue;
    if (!found || answer.at > found.at) found = { response: answer.response, at: answer.at };
  }
  return found;
}

function open(list: readonly SportRestOffer[]): SportRestOffer[] {
  const first = firstRows(list);
  return [...lastRows(list).values()].filter((r) => r.state === 'shown').map((r) => first.get(r.id) ?? r);
}

// Records what you already chose in Week, so the trace is complete. `at` is the moment of writing, not that of your
// answer: otherwise a choice from before the first line would sort ahead of it after a restore, and open the proposal
// again.
export function weekAnswerRows(list: readonly SportRestOffer[], answers: AnswerMap, today: string, now: string): SportRestOffer[] {
  const out: SportRestOffer[] = [];
  for (const r of open(list)) {
    const answer = weekAnswerOf(r.id, answers);
    if (answer) out.push({ id: r.id, state: answer.response, date: today, at: now > r.at ? now : r.at });
  }
  return out;
}

// A choice is a new line; an old one is never rewritten.
export function answerRow(id: string, state: 'accepted' | 'declined' | 'lapsed', today: string, now: string): SportRestOffer {
  return { id, state, date: today, at: now };
}

export interface LapsedSportRest {
  id: string;
  line: string;
}

const dayWord = (date: string, today: string): string => {
  const ago = daysBetween(date, today);
  return ago === 1 ? 'gisteren' : ago === 2 ? 'eergisteren' : `op ${weekdayLongNL(date)}`;
};

// "Je voorstel na padel is vervallen. Benen B was gisteren."
export function lapsedLine(sport: string, name: string, sessionDate: string, today: string): string {
  return `Je voorstel na ${sport} is vervallen. ${name} was ${dayWord(sessionDate, today)}.`;
}

// A proposal that was open while the leg day passed without a choice. Moving or skipping the training yourself is a
// choice, and so is an answer in Week or that morning.
export function lapsedSportRests(input: {
  list: readonly SportRestOffer[];
  sessions: readonly PlannedSession[];
  // Done is no flag: a finished training still stands on its day with status planned, and only a log tells.
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
  today: string;
  answers?: AnswerMap;
  // You already chose that morning, when your legs were tired.
  choseOn?: (date: string, sessionId: string) => boolean;
}): LapsedSportRest[] {
  const out: LapsedSportRest[] = [];
  const logged = new Set(input.logs.map((l) => l.plannedSessionId).filter(Boolean));
  for (const r of open(input.list)) {
    const { sessionId } = partsOf(r.id);
    const session = input.sessions.find((s) => s.id === sessionId);
    if (!session || !r.sessionDate || !r.sport) continue;
    if (logged.has(session.id)) continue;
    if (session.scheduledDate !== r.sessionDate || session.status === 'skipped') continue;
    if (r.sessionDate >= input.today) continue;
    if (input.answers && weekAnswerOf(r.id, input.answers)) continue;
    if (input.choseOn?.(r.sessionDate, session.id)) continue;
    const name = input.templates.find((t) => t.id === session.templateId)?.name ?? 'De training';
    out.push({ id: r.id, line: lapsedLine(r.sport, name, r.sessionDate, input.today) });
  }
  return out;
}

// The proposal on Vandaag, on the leg day itself.
export interface TodaySportRest {
  id: string;
  line: string;
  advice: Advice;
  proposal: PlanChangeProposal;
}

const gapWords = (gap: number): string => (gap === 1 ? 'een dag na' : gap === 2 ? 'twee dagen na' : gap === 3 ? 'drie dagen na' : 'vlak na');

// "Benen B vandaag, een dag na je voetbal. Een dag later?" When it goes to another day than tomorrow the question
// names that day, so the line never promises anything else than Akkoord does.
export function todayOfferLine(name: string, sport: string, gap: number, today: string, to: string): string {
  const ask = to === addDays(today, 1) ? 'Een dag later?' : `Naar ${weekdayLongNL(to)}?`;
  return `${name} vandaag, ${gapWords(gap)} je ${sport}. ${ask}`;
}

// Only when the training is today and not done, and the proposal of Week moves it to a later day. Once answered or
// lapsed it does not come back.
export function todaySportRest(input: {
  live: readonly LiveSportRest[];
  list: readonly SportRestOffer[];
  sessions: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
  today: string;
  fixFor: (live: LiveSportRest) => Advice | null;
  answers?: AnswerMap;
  choseOn?: (date: string, sessionId: string) => boolean;
  // Trainings that another proposal on Vandaag already touches; this one then waits.
  taken?: ReadonlySet<string>;
}): TodaySportRest | undefined {
  const last = lastRows(input.list);
  const logged = new Set(input.logs.map((l) => l.plannedSessionId).filter(Boolean));
  for (const l of input.live) {
    if (l.sessionDate !== input.today || logged.has(l.sessionId)) continue;
    const row = last.get(l.id);
    if (row && row.state !== 'shown') continue;
    if (input.answers && weekAnswerOf(l.id, input.answers)) continue;
    if (input.choseOn?.(input.today, l.sessionId) || input.taken?.has(l.sessionId)) continue;
    const fix = input.fixFor(l);
    const options = fix ? [...(fix.options ?? []), ...(fix.proposal ? [{ proposal: fix.proposal, effect: fix.effect }] : [])] : [];
    const pick = options
      .map((o) => ({ o, move: o.proposal.changes.find((c) => c.action === 'move' && c.plannedSessionId === l.sessionId && !!c.toDate && c.toDate > input.today) }))
      .filter((x) => x.move && x.o.proposal.changes.every((c) => c.action !== 'remove'))
      .sort((a, b) => a.move!.toDate!.localeCompare(b.move!.toDate!))[0];
    if (!fix || !pick) continue;
    const session = input.sessions.find((s) => s.id === l.sessionId);
    const log = input.logs.find((x) => x.id === l.logId);
    const name = input.templates.find((t) => t.id === session?.templateId)?.name ?? 'Je training';
    const gap = log ? daysBetween(log.completedDate, input.today) : 0;
    const { options: _o, ...rest } = fix;
    void _o;
    return {
      id: l.id,
      line: todayOfferLine(name, l.sport, gap, input.today, pick.move!.toDate!),
      advice: { ...rest, proposal: pick.o.proposal, effect: pick.o.effect },
      proposal: pick.o.proposal,
    };
  }
  return undefined;
}

export function pruneOld(list: readonly SportRestOffer[], today: string): SportRestOffer[] {
  return list.filter((r) => daysBetween(r.date, today) <= SPORT_REST_MAX_AGE_DAYS);
}

// For restoring a backup: only new lines are added and what is on the device stays. Sorted by moment, so the last line
// per id is the newest.
export function mergeSportRestOffers(current: readonly SportRestOffer[] | undefined, incoming: readonly SportRestOffer[] | undefined): SportRestOffer[] {
  // At the same moment 'shown' goes before a choice, so a choice never opens the proposal again.
  const first = (r: SportRestOffer) => (r.state === 'shown' ? 0 : 1);
  return appendRows(current, incoming ?? []).map((r, i) => ({ r, i })).sort((a, b) => a.r.at.localeCompare(b.r.at) || first(a.r) - first(b.r) || a.i - b.i).map((x) => x.r);
}
