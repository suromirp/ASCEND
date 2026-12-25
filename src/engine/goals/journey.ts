// Which task of the journey is up this week. A task opens and closes in weeks before the main goal, and of those that
// fit, the one that closes first goes first. A task that is not done in time stays open and comes after them: nothing
// is ever "overdue". Once you act on a task it stays for the week, so that ticking it off does not make the card jump
// to the next one.

import type { JourneyTask } from '../../data/journeyTasks';
import { OWN_ROUTE_TASKS } from '../../data/journeyTasksOwn';
import type { SweatEntry } from '../../models/sweat';
import { weighedCount, weighedDate } from '../body/sweat';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';
import { normalizeBoots, type BootBreakInStatus, type BootsState } from '../body/bootBreakIn';
import { isRecord } from '../../utils/guards';
import type { TrekShelter } from '../../models/goals';
import type { StageRoute } from '../../models/routePlan';

/**
 * Stored in AppSettings.journey. `v` is a version of its own, so that a later change can migrate it without touching
 * the backup schema.
 */
export interface JourneyState {
  v: 1;
  /** Task id to the date on which it was ticked off. */
  done: Record<string, string>;
  /** The task that is kept for one week, once you acted on it on Vandaag. */
  week?: { weekStart: string; taskId: string; postponed?: boolean };
  /** Since when you wear the new mountain boots. */
  boots?: BootsState;
}

export const EMPTY_JOURNEY: JourneyState = { v: 1, done: {} };

export type JourneyTaskStatus = 'done' | 'open' | 'later' | 'lapsed';

/** Counted from the Monday of this week, so that the number stays the same all week. */
export function journeyWeeksLeft(today: string, goalDate: string): number {
  return Math.max(0, Math.ceil(daysBetween(mondayOfWeek(today), goalDate) / 7));
}

/** The first Monday of the weeks that count `weeksLeft` before the goal. */
export function weekStartForWeeksLeft(goalDate: string, weeksLeft: number): string {
  const d = addDays(goalDate, -7 * weeksLeft);
  const monday = mondayOfWeek(d);
  return monday === d ? d : addDays(monday, 7);
}

export function taskStatus(task: JourneyTask, state: JourneyState | undefined, weeksLeft: number): JourneyTaskStatus {
  if (state?.done[task.id]) return 'done';
  if (weeksLeft > task.window[0]) return 'later';
  if (weeksLeft < task.window[1]) return 'lapsed';
  return 'open';
}

export interface JourneyPick {
  task: JourneyTask;
  /**
   * 'todo': still to do. 'done': ticked off, but kept for the rest of the week. 'postponed': moved to next week, so
   * Vandaag stays quiet.
   */
  state: 'todo' | 'done' | 'postponed';
}

/** Undefined when no goal date lies ahead or nothing is left. */
export function pickJourneyTask(tasks: JourneyTask[], state: JourneyState | undefined, today: string, goalDate: string | undefined): JourneyPick | undefined {
  if (!goalDate || goalDate <= today) return undefined;
  const weekStart = mondayOfWeek(today);
  const weeksLeft = journeyWeeksLeft(today, goalDate);
  const kept = state?.week;
  if (kept && kept.weekStart === weekStart) {
    const task = tasks.find((t) => t.id === kept.taskId);
    if (task) return { task, state: kept.postponed ? 'postponed' : state?.done[task.id] ? 'done' : 'todo' };
  }
  const open = tasks.filter((t) => taskStatus(t, state, weeksLeft) === 'open')
    // The larger the closing number, the sooner the task runs out.
    .sort((a, b) => b.window[1] - a.window[1] || b.window[0] - a.window[0] || a.id.localeCompare(b.id));
  const lapsed = tasks.filter((t) => taskStatus(t, state, weeksLeft) === 'lapsed')
    // The one that closed most recently goes first.
    .sort((a, b) => a.window[1] - b.window[1] || a.id.localeCompare(b.id));
  const first = open[0] ?? lapsed[0];
  const task = first ? firstUndoneBefore(first, tasks, state) : undefined;
  return task ? { task, state: 'todo' } : undefined;
}

// A task that builds on another (`after`) waits for it. Follows the chain back to the first task that is still open.
function firstUndoneBefore(task: JourneyTask, tasks: JourneyTask[], state: JourneyState | undefined): JourneyTask {
  let current = task;
  const seen = new Set<string>([task.id]);
  while (current.after && !state?.done[current.after]) {
    const before = tasks.find((t) => t.id === current.after);
    if (!before || seen.has(before.id)) break;
    seen.add(before.id);
    current = before;
  }
  return current;
}

/** The tasks that belong to where you sleep: in huts, in a tent or both. */
export function tasksForShelter(tasks: JourneyTask[], shelter: TrekShelter): JourneyTask[] {
  return tasks.filter((t) => !t.shelters || t.shelters.includes(shelter));
}

/** The same tasks with the same ids: on another route than the GR5 those that name its places say something else. */
export function tasksForRoute(tasks: JourneyTask[], route: StageRoute): JourneyTask[] {
  return route === 'gr5' ? tasks : tasks.map((t) => ({ ...t, ...OWN_ROUTE_TASKS[t.id] }));
}

export function markDone(state: JourneyState | undefined, taskId: string, today: string, keepForWeek = false): JourneyState {
  const base = state ?? EMPTY_JOURNEY;
  return {
    ...base,
    done: { ...base.done, [taskId]: today },
    ...(keepForWeek ? { week: { weekStart: mondayOfWeek(today), taskId } } : {}),
  };
}

export function unmarkDone(state: JourneyState | undefined, taskId: string): JourneyState {
  const base = state ?? EMPTY_JOURNEY;
  const done = { ...base.done };
  delete done[taskId];
  return { ...base, done };
}

/** "Volgende week": the task stays open, and Vandaag says nothing more about it this week. */
export function postponeTask(state: JourneyState | undefined, taskId: string, today: string): JourneyState {
  const base = state ?? EMPTY_JOURNEY;
  return { ...base, week: { weekStart: mondayOfWeek(today), taskId, postponed: true } };
}

// Done by your own weighings. Derived from the list and never stored as a flag, so removing a weighing opens the task
// again.
const SWEAT_TASK_ID = 'meet-zweetverlies';
const SWEAT_TASK_MEASUREMENTS = 2;

const BOOTS_TASK_ID = 'schoenen';

/**
 * The tasks that the data says are done, with the line that tells why. They have no "Haal vinkje weg", because the
 * data would only tick them again. `sweat` is the list of sweat.ts#usableSweatEntries: only logs that still exist.
 */
export function derivedDoneLines(sweat: SweatEntry[] | undefined, boots: Pick<BootBreakInStatus, 'kind' | 'km' | 'goalKm'>): Record<string, string> {
  const lines: Record<string, string> = {};
  if (weighedCount(sweat) >= SWEAT_TASK_MEASUREMENTS) lines[SWEAT_TASK_ID] = 'Af door je metingen';
  if (boots.kind === 'done') lines[BOOTS_TASK_ID] = `Af: ${Math.round(boots.km)} van ${Math.round(boots.goalKm)} km ingelopen`;
  return lines;
}

/** What you ticked off, plus what the weighings say is done. */
export function withDerivedDone(state: JourneyState | undefined, sweat: SweatEntry[] | undefined): JourneyState | undefined {
  if (weighedCount(sweat) < SWEAT_TASK_MEASUREMENTS) return state;
  const date = weighedDate(sweat, SWEAT_TASK_MEASUREMENTS);
  const base = state ?? EMPTY_JOURNEY;
  if (base.done[SWEAT_TASK_ID] || !date) return state;
  return { ...base, done: { ...base.done, [SWEAT_TASK_ID]: date } };
}

/** Done once the boots reached their goal. The same rule for the Reisplanner and for the overview in the settings. */
export function withBootsDone(state: JourneyState | undefined, boots: Pick<BootBreakInStatus, 'kind' | 'reachedOn'>, today: string): JourneyState | undefined {
  if (boots.kind !== 'done' || state?.done[BOOTS_TASK_ID]) return state;
  const base = state ?? EMPTY_JOURNEY;
  return { ...base, done: { ...base.done, [BOOTS_TASK_ID]: boots.reachedOn ?? today } };
}

export interface TimelineTask {
  task: JourneyTask;
  status: JourneyTaskStatus;
  isThisWeek: boolean;
  /** The first and the last day of the window. */
  opensOn: string;
  closesOn: string;
  doneOn?: string;
  /** Set when the data makes the task done: the line that says why. You cannot untick such a task. */
  derived?: string;
}

export interface TimelineGroup {
  /** The first day of the month in which the tasks close. Empty for the group "Nu regelen". */
  month: string;
  /**
   * Tasks whose window is over but that are still open: one group at the top instead of under months that lie behind
   * you.
   */
  catchUp?: boolean;
  tasks: TimelineTask[];
}

/** The last day is the Sunday of the closing week, but always before the goal date. */
export function taskDates(task: JourneyTask, goalDate: string): { opensOn: string; closesOn: string } {
  const opensOn = weekStartForWeeksLeft(goalDate, task.window[0]);
  const closesOn = addDays(weekStartForWeeksLeft(goalDate, task.window[1]), 6);
  const lastDay = addDays(goalDate, -1);
  return { opensOn, closesOn: closesOn > lastDay ? lastDay : closesOn };
}

/** All tasks in the order in which they close, grouped by month. */
export function journeyTimeline(tasks: JourneyTask[], state: JourneyState | undefined, today: string, goalDate: string, thisWeekTaskId?: string, derived?: Record<string, string>): TimelineGroup[] {
  const weeksLeft = journeyWeeksLeft(today, goalDate);
  const rows: TimelineTask[] = tasks.map((task) => ({
    task,
    status: taskStatus(task, state, weeksLeft),
    isThisWeek: task.id === thisWeekTaskId,
    ...taskDates(task, goalDate),
    doneOn: state?.done[task.id],
    ...(derived?.[task.id] && state?.done[task.id] ? { derived: derived[task.id] } : {}),
  }));
  rows.sort((a, b) => a.closesOn.localeCompare(b.closesOn) || a.opensOn.localeCompare(b.opensOn) || a.task.id.localeCompare(b.task.id));
  const catchUp = rows.filter((r) => r.status === 'lapsed');
  const groups: TimelineGroup[] = catchUp.length > 0 ? [{ month: '', catchUp: true, tasks: catchUp }] : [];
  for (const row of rows) {
    if (row.status === 'lapsed') continue;
    const month = `${row.closesOn.slice(0, 7)}-01`;
    const last = groups[groups.length - 1];
    if (last && !last.catchUp && last.month === month) last.tasks.push(row);
    else groups.push({ month, tasks: [row] });
  }
  return groups;
}

export function journeyProgress(tasks: JourneyTask[], state: JourneyState | undefined): { done: number; total: number } {
  return { done: tasks.filter((t) => !!state?.done[t.id]).length, total: tasks.length };
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A backup can be old, edited by hand or cut off. Keeps what can be read and counts what cannot. An unknown task id
 * stays, because a later version of the app may know it.
 */
export function normalizeJourneyState(raw: unknown): { state?: JourneyState; skipped: number } {
  if (!isRecord(raw)) return { state: undefined, skipped: raw === undefined ? 0 : 1 };
  let skipped = 0;
  const done: Record<string, string> = {};
  if (isRecord(raw.done)) {
    for (const [id, date] of Object.entries(raw.done)) {
      if (id && typeof date === 'string' && ISO_DATE.test(date.slice(0, 10))) done[id] = date.slice(0, 10);
      else skipped++;
    }
  } else if (raw.done !== undefined) {
    skipped++;
  }
  const state: JourneyState = { v: 1, done };
  const w = raw.week;
  if (isRecord(w) && typeof w.weekStart === 'string' && ISO_DATE.test(w.weekStart) && typeof w.taskId === 'string' && w.taskId) {
    state.week = { weekStart: w.weekStart, taskId: w.taskId, ...(w.postponed === true ? { postponed: true } : {}) };
  } else if (w !== undefined) {
    skipped++;
  }
  if (raw.boots !== undefined) {
    const boots = normalizeBoots(raw.boots);
    if (boots) state.boots = boots;
    else skipped++;
  }
  return { state, skipped };
}

/** Restoring a backup never unticks what this device has ticked: it takes both, and the date of this device wins. */
export function mergeJourneyState(current: JourneyState | undefined, incoming: JourneyState | undefined): JourneyState | undefined {
  if (!current) return incoming;
  if (!incoming) return current;
  const boots = current.boots ?? incoming.boots;
  return { v: 1, done: { ...incoming.done, ...current.done }, week: current.week ?? incoming.week, ...(boots ? { boots } : {}) };
}
