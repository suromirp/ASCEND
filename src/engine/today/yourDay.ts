import type { Program } from '../../models/program';
import { weekText } from '../../text/week';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { plannedRowMinutes } from '../week/weekRow';
import { joinNL } from '../../utils/joinNL';
import { eveningText } from '../../text/evening';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { weekPlan, type PlanDay } from '../week/dayPlan';
import { isPlainWalk } from '../history/sports';

export interface TomorrowEntry {
  kind: 'training' | 'walk' | 'rest' | 'none';
  // Every training of that day in day order, with the minutes of all of them.
  names?: string[];
  minutes?: number;
}

// A skipped training does not count, the same as on the card of Vandaag.
export function tomorrowEntry(
  today: string,
  planned: PlannedSession[],
  templateById: Map<string, SessionTemplate>,
  program: Program | null | undefined,
  logs: readonly SessionLog[] = [],
): TomorrowEntry {
  const date = addDays(today, 1);
  return tomorrowEntryOf(weekPlan({ weekStart: mondayOfWeek(date), sessions: planned, logs, templateById, today }).day(date), program);
}

// Reads the day view, so a training of tomorrow that was already done today is gone, also across the week boundary.
export function tomorrowEntryOf(day: Pick<PlanDay, 'date' | 'strip' | 'stripRest' | 'walk'>, program: Program | null | undefined): TomorrowEntry {
  const open = day.strip.filter((e) => !e.done);
  if (open.length > 0) {
    return { kind: 'training', names: open.map((e) => e.template.name), minutes: open.reduce((sum, e) => sum + plannedRowMinutes(e.session, e.template, program), 0) };
  }
  if (day.strip.length === 0 && day.walk && !day.walk.done) return { kind: 'walk' };
  if (day.strip.length === 0 && day.stripRest) return { kind: 'rest' };
  return { kind: 'none' };
}

/**
 * What a tap on a day on Vandaag opens: the one training or walk of that day, or else Week. Two trainings on one day
 * leave the choice to Week, which shows them below each other.
 */
export function dayOpens(day: Pick<PlanDay, 'strip' | 'walk'>): { session: PlannedSession; name: string; done: boolean } | 'week' {
  const only = day.strip.length === 1 ? day.strip[0] : day.strip.length === 0 ? day.walk : undefined;
  return only ? { session: only.session, name: only.template.name, done: only.done } : 'week';
}

export function tomorrowText(entry: TomorrowEntry): string {
  if (entry.kind === 'training') {
    const names = entry.names ?? [];
    return names.length > 1 ? eveningText.both(joinNL(names), entry.minutes ?? 0) : `${names[0]}, ${entry.minutes} min`;
  }
  if (entry.kind === 'rest') return 'Rustdag, wandelen mag';
  if (entry.kind === 'walk') return weekText.walkName;
  return 'Niets gepland';
}

// A training of today that hangs on nothing in the plan, such as one you logged by hand or a run from your watch. On a
// day whose own training was dropped it is still what you did. A walk is no training.
export function looseTrainingDone(doneToday: readonly SessionLog[], templateById: ReadonlyMap<string, SessionTemplate>): boolean {
  return doneToday.some((l) => {
    const template = templateById.get(l.templateId);
    return l.plannedSessionId === undefined && !!template && template.type !== 'recovery' && !isPlainWalk(template);
  });
}

// 'skipped' shows dimmed, so that it does not look like something still to do.
export type TrainingRowState = 'done' | 'skipped' | 'now' | 'todo';

export function trainingRowState(status: string, isPrimary: boolean): TrainingRowState {
  if (status === 'completed') return 'done';
  if (status === 'skipped') return 'skipped';
  return isPrimary ? 'now' : 'todo';
}

// `word` names the row in the line under "Nog 2" ("Gewicht, reis"). 'watch' asks how a training went that the watch
// ticked off.
type YourDayKind = 'watch' | 'checkin' | 'training' | 'stretch' | 'weight' | 'journey' | 'creatine' | 'block';
export interface YourDayItem {
  key: string;
  kind: YourDayKind;
  done: boolean;
  // The question about a painful spot is safety, so it never hides behind "Nog".
  pain?: boolean;
  word: string;
}

const YOUR_DAY_MAX = 4;
const KIND_ORDER: Record<YourDayKind, number> = { watch: -1, checkin: 0, training: 1, block: 2, stretch: 3, weight: 4, journey: 5, creatine: 6 };

// Open rows first, done rows below. With more rows than `max` the last place goes to "Nog", so done rows hide first.
// The pain question and the watch row never hide: the app ticked something off by itself, and that must stay visible
// and reversible.
export function arrangeYourDay<T extends YourDayItem>(items: T[], max = YOUR_DAY_MAX): { shown: T[]; more: T[] } {
  const sorted = items
    .map((item, i) => ({ item, i }))
    .sort((a, b) => Number(a.item.done) - Number(b.item.done) || KIND_ORDER[a.item.kind] - KIND_ORDER[b.item.kind] || a.i - b.i)
    .map(({ item }) => item);
  if (sorted.length <= max) return { shown: sorted, more: [] };
  const pinned = (i: T) => !!i.pain || i.kind === 'watch';
  const keep = new Set(sorted.slice(0, max - 1));
  for (const pain of sorted.filter((i) => pinned(i) && !keep.has(i))) {
    const last = [...keep].reverse().find((i) => !pinned(i));
    if (!last) break;
    keep.delete(last);
    keep.add(pain);
  }
  return { shown: sorted.filter((i) => keep.has(i)), more: sorted.filter((i) => !keep.has(i)) };
}

export function moreRowText(more: YourDayItem[]): { title: string; line: string } {
  const line = more.map((i) => i.word).join(', ');
  return { title: `Nog ${more.length}`, line: line.charAt(0).toUpperCase() + line.slice(1) };
}

// Only next to the card of a training: a rest day, a quiet day and a finished day already say what comes tomorrow.
export function standingTomorrow<T>(tomorrow: T, trainingMission: boolean): T | undefined {
  return trainingMission ? tomorrow : undefined;
}

// The training on the big card (`primaryId`) gets no row while it is open. A done or skipped one does, because that
// row leads to its action sheet. A training that illness holds back (`illHeld`) gets none: the card already says
// "Vandaag geen training".
export function trainingRowsForYourDay<T extends { id: string }>(sessions: T[], primaryId: string | undefined, statusOf: (s: T) => string, illHeld: readonly { id: string }[] = []): T[] {
  const held = new Set(illHeld.map((s) => s.id));
  return sessions.filter((s) => {
    if (held.has(s.id)) return false;
    if (s.id !== primaryId) return true;
    const status = statusOf(s);
    return status === 'completed' || status === 'skipped';
  });
}

export type JourneyOnToday = 'last-week' | 'every-week' | 'never';
const JOURNEY_ON_TODAY_DEFAULT: JourneyOnToday = 'last-week';

export function resolveJourneyOnToday(raw: unknown): JourneyOnToday {
  return raw === 'every-week' || raw === 'never' || raw === 'last-week' ? raw : JOURNEY_ON_TODAY_DEFAULT;
}

// Both values are weeks before the goal: the second number of the window is its end.
export function isLastJourneyWeek(window: [number, number], weeksLeft: number): boolean {
  return weeksLeft === window[1];
}

// A postponed task stays away. In 'last-week' mode a task whose window has passed stays on the Reisplanner only.
export function journeyRowOnToday(
  pick: { task: { window: [number, number] }; state: 'todo' | 'done' | 'postponed' } | undefined,
  weeksLeft: number,
  mode: JourneyOnToday,
): boolean {
  if (!pick || pick.state === 'postponed' || mode === 'never') return false;
  if (mode === 'every-week') return true;
  return isLastJourneyWeek(pick.task.window, weeksLeft);
}

// A task whose window has passed gets no text: the app never says "te laat".
export function journeyWhenText(window: [number, number], weeksLeft: number, closesOn: string, weekday: (iso: string) => string, date: (iso: string) => string): string | undefined {
  if (weeksLeft < window[1]) return undefined;
  if (isLastJourneyWeek(window, weeksLeft)) return `kan nog tot ${weekday(closesOn)}`;
  return `kan tot ${date(closesOn)}`;
}

export interface StandingLine {
  key: 'legs' | 'week' | 'tomorrow';
  label: string;
  value: string;
  // An amber dot before the fixed word, never a coloured word.
  warn: boolean;
  to: '/stand/benen' | '/stand/belasting' | '/week';
}

// The week only shows when the load is already clearly above the weeks before it, so that a warning is never hidden.
export function standingLines(input: {
  legsWord: string;
  legsLevel: number;
  load?: { doneRatio: number };
  loadJump: number;
  tomorrow?: TomorrowEntry;
  // The legs already stand elsewhere on the screen: the morning question, or your answer to it.
  legsElsewhere?: boolean;
  // A training after that answer can make the legs heavy: then the warning comes back.
  trainedSinceAnswer?: boolean;
}): StandingLine[] {
  const lines: StandingLine[] = input.legsElsewhere && !(input.trainedSinceAnswer && input.legsLevel >= 2) ? [] : [{ key: 'legs', label: 'Benen', value: input.legsWord, warn: input.legsLevel >= 2, to: '/stand/benen' }];
  if (input.load && input.load.doneRatio > input.loadJump) {
    lines.push({ key: 'week', label: 'Week', value: `${Math.round((input.load.doneRatio - 1) * 100)}% zwaarder dan de 4 weken ervoor`, warn: true, to: '/stand/belasting' });
  }
  if (input.tomorrow) lines.push({ key: 'tomorrow', label: 'Morgen', value: tomorrowText(input.tomorrow), warn: false, to: '/week' });
  return lines;
}

export function journeyNowLine(
  pick: { task: { title: string; window: [number, number] }; state: 'todo' | 'done' | 'postponed' } | undefined,
  weeksLeft: number,
  closesOn: string | undefined,
  progress: { done: number; total: number },
  weekday: (iso: string) => string,
  date: (iso: string) => string,
): string {
  if (!pick || pick.state === 'done') return `${progress.done} van ${progress.total} taken gedaan`;
  const when = closesOn ? journeyWhenText(pick.task.window, weeksLeft, closesOn, weekday, date) : undefined;
  return when ? `Nu: ${pick.task.title} · ${when}` : `Nu: ${pick.task.title}`;
}
