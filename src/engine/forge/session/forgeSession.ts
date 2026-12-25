// The clock of a training, not a timer: the active time is now minus the start minus the pauses. Everything it needs
// is in the draft, so closing, reloading or coming back a day later changes nothing. An older draft has no `pauses`.

import { endOfDay, trainingDay } from '../../history/trainingDay';
import { addDays, formatWeekdayDayMonthNL, toISODate, todayISO } from '../../../utils/dates';

export interface Pause {
  from: number;
  // An open pause has no end.
  to?: number;
}

export interface SessionClock {
  startedAt: number;
  pauses?: Pause[];
  // The last moment you did something: ticked a set, typed, or went on after a pause.
  lastActionAt?: number;
}

/** For pauses from a draft: keeps sound numbers only, sorted by start. */
export function cleanPauses(raw: unknown): Pause[] {
  if (!Array.isArray(raw)) return [];
  const out: Pause[] = [];
  for (const p of raw) {
    if (!p || typeof p !== 'object') continue;
    const from = (p as { from?: unknown }).from;
    const to = (p as { to?: unknown }).to;
    if (typeof from !== 'number' || !Number.isFinite(from)) continue;
    if (to === undefined || to === null) out.push({ from });
    else if (typeof to === 'number' && Number.isFinite(to) && to >= from) out.push({ from, to });
  }
  out.sort((a, b) => a.from - b.from);
  // Only the last one may be open.
  return out.filter((p, i) => p.to !== undefined || i === out.length - 1);
}

export function isPaused(s: SessionClock): boolean {
  const list = cleanPauses(s.pauses);
  return list.length > 0 && list[list.length - 1].to === undefined;
}

// Counts overlapping pauses once and stays between the start and now.
export function pausedMs(s: SessionClock, now: number): number {
  let total = 0;
  let upTo = s.startedAt;
  for (const p of cleanPauses(s.pauses)) {
    const from = Math.max(p.from, s.startedAt, upTo);
    const to = Math.min(p.to ?? now, now);
    if (to > from) {
      total += to - from;
      upTo = to;
    }
  }
  return total;
}

export function activeSeconds(s: SessionClock, now: number): number {
  return Math.max(0, Math.floor((now - s.startedAt - pausedMs(s, now)) / 1000));
}

export function activeMinutes(s: SessionClock, now: number): number {
  return Math.floor(activeSeconds(s, now) / 60);
}

export function pause(s: SessionClock, now: number): SessionClock {
  if (isPaused(s)) return s;
  return { ...s, pauses: [...cleanPauses(s.pauses), { from: Math.max(now, s.startedAt) }] };
}

/** Counts as an action, so that a long break is measured from here. */
export function resume(s: SessionClock, now: number): SessionClock {
  if (!isPaused(s)) return s;
  const list = cleanPauses(s.pauses);
  const last = list[list.length - 1];
  return { ...s, pauses: [...list.slice(0, -1), { from: last.from, to: Math.max(now, last.from) }], lastActionAt: now };
}

function noteAction(s: SessionClock, now: number): SessionClock {
  return { ...s, lastActionAt: now };
}

/** The setting "Lange onderbreking vragen na", in minutes; 0 is off. */
export const BREAK_ASK_OPTIONS = [0, 30, 45, 60, 90] as const;
export type BreakAsk = (typeof BREAK_ASK_OPTIONS)[number];
const DEFAULT_BREAK_ASK: BreakAsk = 45;

export function resolveBreakAsk(raw: { forgeLongBreak?: unknown } | undefined | null): BreakAsk {
  return BREAK_ASK_OPTIONS.find((m) => m === raw?.forgeLongBreak) ?? DEFAULT_BREAK_ASK;
}

function lastActionOf(s: SessionClock): number {
  return typeof s.lastActionAt === 'number' && Number.isFinite(s.lastActionAt) ? Math.max(s.lastActionAt, s.startedAt) : s.startedAt;
}

/** Undefined below the threshold and while paused, because a pause asks nothing. */
export function longBreakMs(s: SessionClock, now: number, thresholdMin: BreakAsk): number | undefined {
  if (thresholdMin === 0 || isPaused(s)) return undefined;
  const away = now - lastActionOf(s);
  return away > thresholdMin * 60_000 ? away : undefined;
}

/** "Nee, als pauze": the time since the last action becomes a pause and the clock runs on. */
export function breakAsPause(s: SessionClock, now: number): SessionClock {
  const from = lastActionOf(s);
  return { ...s, pauses: [...cleanPauses(s.pauses), { from, to: Math.max(now, from) }], lastActionAt: now };
}

/** "Ja, telt mee": the time stays and the question does not come back. */
export const breakCounts = noteAction;

/** Short and rounded, for the sentence "Je was ... weg." */
export function formatAway(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 90) return minutes === 1 ? '1 minuut' : `${minutes} minuten`;
  return `${Math.round(minutes / 60)} uur`;
}

// A training you forgot does not run on for days: it becomes a draft. Nothing is lost and the plan does not change.
// The clock stands still at your last action, and only a choice of yours ends it.

/** The setting "Training bewaren als concept na", in hours without an action; 0 means only after midnight. */
export const LEFT_AFTER_OPTIONS = [0, 4, 8, 12] as const;
export type LeftAfter = (typeof LEFT_AFTER_OPTIONS)[number];
const DEFAULT_LEFT_AFTER: LeftAfter = 12;

export function resolveLeftAfter(raw: { forgeLeftAfter?: unknown } | undefined | null): LeftAfter {
  return LEFT_AFTER_OPTIONS.find((h) => h === raw?.forgeLeftAfter) ?? DEFAULT_LEFT_AFTER;
}

// A late training that goes on past midnight keeps running.
const NIGHT_QUIET_MIN = 60;

// For a session that is skipped in your plan: short enough to notice soon, long enough for "Verder".
const SKIPPED_QUIET_MIN = 10;

export type LeftReason = 'nacht' | 'grens' | 'overgeslagen';

export interface LeftSession {
  reason: LeftReason;
  // The clock of the draft stands still here.
  lastActionAt: number;
}

/**
 * `dayOf` gives the day of a moment in your own time zone, so that midnight and summer time are right. The silence
 * itself is plain elapsed time.
 */
export function leftSession(
  s: SessionClock,
  now: number,
  o: { afterHours: LeftAfter; dayOf: (ms: number) => string; skipped?: boolean },
): LeftSession | undefined {
  const last = lastActionOf(s);
  const quiet = now - last;
  // Only after some silence, because "Verder" parks the silence and must then really go on.
  if (o.skipped && quiet >= SKIPPED_QUIET_MIN * 60_000) return { reason: 'overgeslagen', lastActionAt: last };
  if (o.afterHours > 0 && quiet >= o.afterHours * 3_600_000) return { reason: 'grens', lastActionAt: last };
  if (quiet >= NIGHT_QUIET_MIN * 60_000 && o.dayOf(now) > o.dayOf(last)) return { reason: 'nacht', lastActionAt: last };
  return undefined;
}

/** The active time of a draft: up to your last action, never the hours after it. */
export function leftActiveSeconds(s: SessionClock): number {
  return activeSeconds(s, lastActionOf(s));
}

/**
 * For "Verder" or "Afronden" on a draft: the silence since your last action becomes a pause, so that the clock and
 * the log only count the time you trained.
 */
export const parkLeft = breakAsPause;

export function setsPhrase(n: number): string {
  if (n <= 0) return 'geen sets';
  return n === 1 ? '1 set' : `${n} sets`;
}

export function minutesPhrase(seconds: number): string {
  const total = Math.max(0, Math.round(seconds / 60));
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m === 0 ? `${h} uur` : `${h} uur ${m} min`;
}

/**
 * `when` is a phrase such as "gisteren om 22:41" that the caller makes in your own time zone. `discard` says what
 * goes when you remove the training.
 */
export function leftSessionLines(o: { name: string; doneSets: number; activeSec: number; when: string; reason?: LeftReason }): { fact: string; note: string; discard: string } {
  const sets = setsPhrase(o.doneSets);
  const fact = `${o.name}: ${sets} afgevinkt, ${minutesPhrase(o.activeSec)} getraind. Je laatste handeling was ${o.when}.`;
  const note =
    o.reason === 'overgeslagen'
      ? 'In je planning staat hij als overgeslagen. Je sets staan als concept klaar. Er gaat niets weg tot je kiest.'
      : o.reason
        ? 'Hij staat als concept klaar. Er gaat niets weg tot je kiest.'
        : 'Er loopt één training tegelijk.';
  const discard = `${o.doneSets > 0 ? `${sets[0].toUpperCase()}${sets.slice(1)} en ${minutesPhrase(o.activeSec)}` : 'Deze training'} van ${o.when.replace(/ om .*/, '')} ${o.doneSets > 0 ? 'gaan' : 'gaat'} weg. Je logboek en je planning veranderen niet.`;
  return { fact, note, discard };
}

/** In your own time zone. */
export function whenPhrase(ms: number, today = todayISO()): string {
  const d = new Date(ms);
  const day = toISODate(d);
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const label = day === today ? 'vandaag' : day === addDays(today, -1) ? 'gisteren' : formatWeekdayDayMonthNL(day);
  return `${label} om ${time}`;
}

/** For a sheet that is still open while the training was finished or removed elsewhere. */
export const SESSION_GONE_TEXT = 'Deze training is er niet meer. Hij is elders afgerond of verwijderd. Wat bewaard is, staat in je logboek.';
/** Added when you were about to start another training, which "Begrepen" then starts. */
export const GONE_NEXT_TEXT = 'Na Begrepen start je nieuwe training.';

/**
 * Removing takes two taps: the first shows the confirmation, only the second removes. Both buttons call this one
 * step.
 */
export type DiscardStep = 'kiezen' | 'bevestigen';
export function discardTap(step: DiscardStep): { step: DiscardStep; discard: boolean } {
  return step === 'bevestigen' ? { step, discard: true } : { step: 'bevestigen', discard: false };
}

interface FinishMoments {
  today: string;
  scheduledDate?: string;
  // The start of the sitting your last set belongs to; without it that last set.
  beganAt?: number;
  lastTickAt?: number;
  dayOf: (ms: number) => string;
  hourOf?: (ms: number) => number;
}

/**
 * The day that "Afronden" proposes: the day you began, also when you ended past midnight, and the planned day when
 * the training touched it (`trainingDay`). The planned session stays linked, only the new log follows the work. That
 * matters for the rule of 48 hours between leg days, which reads that day.
 */
export function finishDayDefault(o: FinishMoments & { plannedSessionId?: string }): string {
  const worked = workedDay(o);
  if (worked !== undefined) return worked;
  if (o.plannedSessionId) return o.scheduledDate && o.scheduledDate < o.today ? o.scheduledDate : o.today;
  return o.today;
}

// Undefined outside the range of the field: after today or more than 60 days back.
const inField = (day: string, today: string): string | undefined => (day <= today && day >= addDays(today, -60) ? day : undefined);

function tickDay(o: Pick<FinishMoments, 'today' | 'lastTickAt' | 'dayOf'>): string | undefined {
  return o.lastTickAt === undefined || !Number.isFinite(o.lastTickAt) ? undefined : inField(o.dayOf(o.lastTickAt), o.today);
}

function workedDay(o: FinishMoments): string | undefined {
  if (o.lastTickAt === undefined || !Number.isFinite(o.lastTickAt)) return undefined;
  const { scheduledDate, hourOf, dayOf } = o;
  return inField(trainingDay({ start: o.beganAt ?? o.lastTickAt, end: o.lastTickAt, dayOf, ...(scheduledDate ? { scheduledDate } : {}), ...(hourOf ? { hourOf } : {}) }), o.today);
}

/**
 * The `completedAt` of a new log. Today it is now; for an earlier day it is your last work on that day, the end of
 * that day for a training of the night after it (`firstWorkAt`), or noon when there is none. Never later than now and never on another day than `completedDate`, because the two must not differ.
 */
export function finishCompletedAt(o: { doneOn: string; today: string; now: number; lastWorkAt?: number; firstWorkAt?: number; dayOf: (ms: number) => string }): string {
  if (o.doneOn >= o.today) return new Date(o.now).toISOString();
  const work = o.lastWorkAt;
  if (work !== undefined && Number.isFinite(work) && work <= o.now && o.dayOf(work) === o.doneOn) return new Date(work).toISOString();
  if (o.firstWorkAt !== undefined && Number.isFinite(o.firstWorkAt) && o.dayOf(o.firstWorkAt) === addDays(o.doneOn, 1)) return new Date(Math.min(endOfDay(o.doneOn), o.now)).toISOString();
  const noon = new Date(`${o.doneOn}T12:00:00`).getTime();
  return new Date(Number.isFinite(noon) ? Math.min(noon, o.now) : o.now).toISOString();
}

/** Oldest first and without doubles. A single day is no choice, so then the list is empty. */
export function finishDayChoices(o: FinishMoments): string[] {
  const days = [o.scheduledDate && o.scheduledDate <= o.today ? o.scheduledDate : undefined, workedDay(o), tickDay(o), o.today].filter((d): d is string => !!d);
  const unique = [...new Set(days)].sort();
  return unique.length > 1 ? unique : [];
}

/**
 * The sheet of a long break closed without an answer: remembers for which silence (by its last action), so that the
 * check every minute does not bring it back.
 */
export function rememberDismiss(o: { asking: boolean; lastActionAt: number; dismissedFor?: number }): number | undefined {
  return o.asking ? o.lastActionAt : o.dismissedFor;
}

/**
 * What follows when the choice sheet closes. A new training that waits goes first once this one is gone; otherwise
 * Forge only opens after a choice.
 */
export function afterChoiceClose(o: { discarded: boolean; gone: boolean; hasNext: boolean; choice: 'finish' | 'resume' | null }): 'next' | 'close' | 'open' {
  if ((o.discarded || o.gone) && o.hasNext) return 'next';
  if (o.discarded || o.gone || !o.choice) return 'close';
  return 'open';
}

/**
 * Whether an open choice sheet must say that the training is gone (finished or removed in another tab). Not when this
 * sheet removed it or is already closing after a choice.
 */
export function choiceSheetSeesGone(o: { stillThere: boolean; discarded: boolean; picked: boolean }): boolean {
  return !o.stillThere && !o.discarded && !o.picked;
}

/** The training together with its start, because the same training can be started again. */
export function sessionIdentity(s: { pointer: { key: string }; startedAt: number }): string {
  return `${s.pointer.key}\u0001${s.startedAt}`;
}

/**
 * The last state the pill remembers. While the sheet is open for one training and another one runs, the old state
 * stays, and `pillSlot` then says it is gone.
 */
export function nextPillLast<S>(o: { live: S | undefined; last: S | undefined; sheetOpen: boolean; keyOf: (s: S) => string }): S | undefined {
  if (o.live === undefined || o.live === o.last) return o.last;
  if (!o.sheetOpen || o.last === undefined || o.keyOf(o.live) === o.keyOf(o.last)) return o.live;
  return o.last;
}

/**
 * When the training disappears while its sheet is open, the sheet stays with the last state. When another training
 * started meanwhile in another tab, the first one counts as gone too: the new one never appears in a sheet that was
 * opened for the old one.
 */
export function pillSlot<S>(o: { live: S | undefined; last: S | undefined; sheetOpen: boolean; keyOf: (s: S) => string }): { session: S; gone: boolean } | undefined {
  const other = o.live !== undefined && o.last !== undefined && o.keyOf(o.live) !== o.keyOf(o.last);
  if (o.sheetOpen && o.last !== undefined && (o.live === undefined || other)) return { session: o.last, gone: true };
  if (o.live !== undefined) return { session: o.live, gone: false };
  return undefined;
}

/**
 * On a real return (`terug`) always; on the check every minute (`tik`) only when you did not already close the sheet
 * for this same silence.
 */
export function askBreakNow(o: { gapMs: number | undefined; source: 'tik' | 'terug'; lastActionAt: number; dismissedFor?: number }): boolean {
  if (o.gapMs === undefined) return false;
  return o.source === 'terug' || o.dismissedFor !== o.lastActionAt;
}

// Above this many minutes the clock ran improbably long (a forgotten session), so the proposal falls back to the
// expected duration. You can always change the number.
const MAX_CLOCK_MINUTES = 240;

export interface FinishDuration {
  minutes: number;
  // The clock went over the limit, so the proposal is the expected duration.
  clamped: boolean;
  // Only when `clamped`.
  clockSaid?: string;
}

export function finishDuration(activeSec: number, expectedMin: number): FinishDuration {
  const minutes = Math.max(1, Math.round(activeSec / 60));
  if (minutes <= MAX_CLOCK_MINUTES) return { minutes, clamped: false };
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return { minutes: Math.max(1, Math.round(expectedMin)), clamped: true, clockSaid: m === 0 ? `${h} uur` : `${h} uur ${m} min` };
}

/** What exists now, for cleaning up sessions that no longer belong to anything. */
export interface SessionWorld {
  plannedIds: ReadonlySet<string>;
  // The planned sessions that already have a log.
  loggedIds: ReadonlySet<string>;
  templateIds: ReadonlySet<string>;
}

/**
 * Dead when its template is gone or its planned session already has a log. A dead session shows no pill that blocks
 * other trainings. A planned session that only disappeared does not count: finishing then makes a loose training and
 * your sets stay. An empty world (the app is still loading) is never a reason to remove anything.
 */
export function sessionIsDead(s: { templateId: string; plannedSessionId?: string }, w: SessionWorld): boolean {
  if (w.templateIds.size === 0) return false;
  if (!w.templateIds.has(s.templateId)) return true;
  if (s.plannedSessionId && w.loggedIds.has(s.plannedSessionId)) return true;
  return false;
}

const DRAFT_PREFIX = 'ascend.afvinkconcept.';
const LOOSE_KEEP_DAYS = 3;
const shiftDay = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const UNPLANNED = /:(\d{4}-\d{2}-\d{2}|los)$/;

/**
 * Drafts that may go at the start of the app: of a planned session that is logged or gone, and of an old loose
 * training. The draft of the running session (`keepKey`) stays.
 */
export function draftsToPrune(keys: string[], w: SessionWorld, today: string, keepKey?: string): string[] {
  if (w.templateIds.size === 0) return [];
  // A loose training may lie around for a few days.
  const looseBefore = shiftDay(today, -LOOSE_KEEP_DAYS);
  return keys.filter((key) => {
    if (key === keepKey || !key.startsWith(DRAFT_PREFIX) || !key.endsWith(':forge')) return false;
    const subject = key.slice(DRAFT_PREFIX.length, -':forge'.length);
    const loose = UNPLANNED.exec(subject);
    if (loose) return loose[1] !== 'los' && loose[1] < looseBefore;
    return !w.plannedIds.has(subject) || w.loggedIds.has(subject);
  });
}

export function formatSessionClock(seconds: number, withHours = true): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (withHours || h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${m}:${String(sec).padStart(2, '0')}`;
}
