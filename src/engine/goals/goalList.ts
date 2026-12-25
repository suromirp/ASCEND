// The goal list of the Ascend tab. The label groups and the order decides within a label. Whoever drags a goal over
// the border of a label takes over the label of that place, and that is always a proposal with Akkoord. Nothing here
// stores anything.

import type { GoalPriority, TrainingGoal } from '../../models/goals';
import { addDays, daysBetween } from '../../utils/dates';
import { effectivePriority, goalKindOf, goalRecoveryDays, goalTaperDays, PRIORITY_NAME, sortedForList } from './goalLabels';
import { conflictsForGoals } from './goalConflicts';
import { isMarathonGoal, mainGoal } from './mainGoal';
import { RACE_KM } from '../../data/goalKinds';
import { goalTiming } from './goalRoute';
import { awaitsClosing } from './goalClosingState';
import { capitalize } from '../../utils/capitalize';

export interface ListedGoal {
  goal: TrainingGoal;
  priority: GoalPriority;
  /** The goal with the milestones: it always stays Top. */
  isMain: boolean;
}

// With `withOpenClosing` a goal that waits for closing stays in the list, as on the Ascend tab and in settingUse.ts; the
// planner reads the plain list.
function isEarlier(goal: TrainingGoal, today: string, withOpenClosing = false): boolean {
  if (goal.status === 'archived' || goal.status === 'completed') return true;
  if (withOpenClosing && awaitsClosing(goal, today)) return false;
  return goalTiming(goal, today).state === 'past';
}

/** In the order of the tab. `earlier: true` gives the goals of "Eerdere doelen" instead. */
export function listedGoals(goals: readonly TrainingGoal[], ladderGoalIds: ReadonlySet<string>, today: string, opts: { earlier?: boolean; withOpenClosing?: boolean } = {}): ListedGoal[] {
  const mainId = mainGoal(goals, ladderGoalIds, 'live')?.id;
  const rows = sortedForList(
    goals
      .map((goal, index) => ({ goal, index }))
      .filter(({ goal }) => (opts.earlier ? isEarlier(goal, today, opts.withOpenClosing) : !isEarlier(goal, today, opts.withOpenClosing))),
    mainId,
  );
  return rows.map(({ goal }) => ({ goal, priority: effectivePriority(goal, mainId), isMain: goal.id === mainId }));
}

export function weeksWord(weeks: number): string {
  return `${weeks} ${weeks === 1 ? 'week' : 'weken'}`;
}

interface SeasonFlag {
  id: string;
  name: string;
  date: string;
  priority: GoalPriority;
  /** The place of the flag on the strip, from 0 (now) to 1. */
  fraction: number;
  /** Where the taper starts, when the goal has one. */
  taperFraction?: number;
}

interface SeasonGap {
  from: number;
  to: number;
  weeks: number;
}

interface SeasonMonth {
  letter: string;
  fraction: number;
}

export interface SeasonStrip {
  start: string;
  end: string;
  flags: SeasonFlag[];
  gaps: SeasonGap[];
  months: SeasonMonth[];
}

const MONTH_LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

/**
 * From now to the last goal, with a flag per goal and the weeks between them. Without a goal with a date there is no
 * strip.
 */
export function seasonStrip(listed: readonly ListedGoal[], today: string): SeasonStrip | undefined {
  const dated = listed
    .filter((l) => l.goal.targetDate && l.goal.targetDate >= today)
    .sort((a, b) => (a.goal.targetDate ?? '').localeCompare(b.goal.targetDate ?? ''));
  if (dated.length === 0) return undefined;
  const last = dated[dated.length - 1].goal.targetDate as string;
  const span = Math.max(daysBetween(today, last), 28);
  // A margin of an eighth, at most three months, so that the last flag does not stand on the edge.
  const margin = Math.min(Math.round(span / 8), 92);
  const end = addDays(today, span + margin);
  const total = daysBetween(today, end);
  const at = (date: string) => Math.max(0, Math.min(1, daysBetween(today, date) / total));
  const flags: SeasonFlag[] = dated.map((l) => {
    const date = l.goal.targetDate as string;
    const taper = goalTaperDays(l.goal, l.priority);
    return { id: l.goal.id, name: l.goal.name, date, priority: l.priority, fraction: at(date), ...(taper > 0 ? { taperFraction: at(addDays(date, -taper)) } : {}) };
  });
  const gaps: SeasonGap[] = [];
  for (let i = 1; i < dated.length; i++) {
    // The distance between two goals is not "nog N weken", so it is simply rounded: 24 days is 3 weeks.
    const weeks = Math.max(0, Math.round(daysBetween(dated[i - 1].goal.targetDate as string, dated[i].goal.targetDate as string) / 7));
    gaps.push({ from: flags[i - 1].fraction, to: flags[i].fraction, weeks });
  }
  const months: SeasonMonth[] = [];
  const startDate = new Date(`${today}T12:00:00`);
  const cursor = new Date(startDate.getFullYear(), startDate.getMonth() + 1, 1, 12);
  for (; ; cursor.setMonth(cursor.getMonth() + 1)) {
    const iso = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-01`;
    if (iso > end) break;
    months.push({ letter: MONTH_LETTERS[cursor.getMonth()], fraction: at(iso) });
  }
  // The first letter is the current month, at the place of "nu".
  months.unshift({ letter: MONTH_LETTERS[startDate.getMonth()], fraction: 0 });
  return { start: today, end, flags, gaps, months };
}

export const PRIORITY_RULE: Record<GoalPriority, string> = {
  top: 'Hier doe je het voor.',
  voortop: 'Een goede dag, geen alles of niets.',
  verkenning: 'Gewoon meedoen als training.',
};

const WORDS = ['nul', 'een', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht', 'negen', 'tien'];

// "Vier dagen", "twee weken": words up to ten, digits above that.
function spanWords(days: number): string {
  if (days >= 14 && days % 7 === 0) {
    const w = days / 7;
    return `${w <= 10 ? WORDS[w] : w} weken`;
  }
  return `${days <= 10 ? WORDS[days] : days} ${days === 1 ? 'dag' : 'dagen'}`;
}

/** The line under the label: what it says, and how much rest before the goal belongs to it. */
export function labelLine(goal: TrainingGoal, priority: GoalPriority): string {
  if (priority === 'verkenning') return `${PRIORITY_RULE.verkenning} Geen rust ervoor.`;
  const taper = goalTaperDays(goal, priority);
  return taper > 0 ? `${PRIORITY_RULE[priority]} ${capitalize(spanWords(taper))} rustiger ervoor.` : PRIORITY_RULE[priority];
}

/**
 * What this label does for this goal, in days. `now` is the label it has now, so that the first line can say what
 * changes.
 */
export function labelEffectLines(goal: TrainingGoal, priority: GoalPriority, now: GoalPriority): string[] {
  const kind = goalKindOf(goal);
  const lines: string[] = [];
  const taper = goalTaperDays(goal, priority);
  const taperNow = goalTaperDays(goal, now);
  if (priority === 'verkenning') {
    lines.push(taperNow > 0 && now !== priority ? `Geen afbouw meer, in plaats van ${taperNow} dagen` : 'Geen afbouw: je doet gewoon mee');
  } else if (priority !== now && taper !== taperNow) {
    lines.push(`${taper} ${taper === 1 ? 'dag' : 'dagen'} rustiger, in plaats van ${taperNow}`);
  } else if (taper > 0) {
    lines.push(`${taper} ${taper === 1 ? 'dag' : 'dagen'} rustiger ervoor`);
  }
  const recovery = goalRecoveryDays(goal);
  if (recovery > 0) lines.push(`${recovery} ${recovery === 1 ? 'dag' : 'dagen'} rustig herstel erna`);
  if (kind === 'run_race') {
    lines.push(priority === 'verkenning'
      ? 'Geen eigen blok, de wedstrijd staat wel op zijn dag'
      : 'Een eigen opbouw naar je wedstrijd, met een tempoloop en testlopen');
  } else if (priority === 'verkenning') {
    lines.push('Geen eigen opbouw, het telt mee als training');
  }
  return lines;
}

export interface MoveResult {
  /** The new order of every goal in the list. */
  ids: string[];
  /** The label that belongs to the new place. */
  priority: GoalPriority;
  changesLabel: boolean;
  /** True when the place differs from before. */
  changed: boolean;
}

/**
 * To a place (0 is the top) or one step up or down. Going up takes the label of the goal that is now below it, going
 * down that of the goal that is now above it, so that a label never contradicts the list. The main goal stays Top,
 * within the group of the Tops.
 */
export function moveGoal(listed: readonly ListedGoal[], id: string, to: number | 'up' | 'down'): MoveResult {
  const from = listed.findIndex((l) => l.goal.id === id);
  const original = listed.map((l) => l.goal.id);
  if (from < 0) return { ids: original, priority: 'verkenning', changesLabel: false, changed: false };
  const moving = listed[from];
  const rest = listed.filter((_, i) => i !== from);
  let target = to === 'up' ? from - 1 : to === 'down' ? from + 1 : to;
  target = Math.max(0, Math.min(rest.length, target));
  if (moving.isMain) {
    const tops = rest.filter((l) => l.priority === 'top').length;
    target = Math.min(target, tops);
  }
  const next = [...rest.slice(0, target), moving, ...rest.slice(target)];
  const ids = next.map((l) => l.goal.id);
  let priority = moving.priority;
  if (!moving.isMain && target !== from) {
    const neighbour = target < from ? next[target + 1] : next[target - 1];
    if (neighbour) priority = neighbour.priority;
  }
  return { ids, priority, changesLabel: priority !== moving.priority, changed: ids.some((x, i) => x !== original[i]) };
}

/** The same calculation as the move itself, so that the button never promises what does not happen. */
export function stepAvailability(listed: readonly ListedGoal[], id: string, dir: 'up' | 'down'): { can: true } | { can: false; reason: string } {
  const from = listed.findIndex((l) => l.goal.id === id);
  if (from < 0) return { can: false, reason: 'Dit doel staat niet in je lijst.' };
  if (moveGoal(listed, id, dir).changed) return { can: true };
  if (dir === 'up' && from === 0) return { can: false, reason: 'Dit doel staat al bovenaan.' };
  if (dir === 'down' && from === listed.length - 1) return { can: false, reason: 'Dit doel staat al onderaan.' };
  if (listed[from].isMain && dir === 'down') return { can: false, reason: 'Lager kan niet: je hoofddoel blijft bij de Top-doelen.' };
  return { can: false, reason: 'Hier kan dit doel niet naartoe.' };
}

/**
 * Where a goal really lands when you drag it to `to`: the main goal cannot go below a goal that is not Top. The
 * keyboard announcement and the line while dragging both read this.
 */
export function landingIndex(listed: readonly ListedGoal[], id: string, to: number): number {
  const r = moveGoal(listed, id, to);
  const at = r.ids.indexOf(id);
  return at < 0 ? to : at;
}

/** The end of the list that you see now. */
export function orderForRestored(goals: readonly TrainingGoal[], ladderGoalIds: ReadonlySet<string>, today: string): number {
  const visible = listedGoals(goals, ladderGoalIds, today);
  return visible.reduce((m, l) => Math.max(m, (l.goal.order ?? goals.indexOf(l.goal)) + 1), 0);
}

/**
 * Every goal in the list gets its place as a number, so that the order no longer depends on the place in storage.
 * Returns only the numbers that change.
 */
export function orderPatch(listed: readonly ListedGoal[], ids: readonly string[]): { id: string; order: number }[] {
  const current = new Map(listed.map((l) => [l.goal.id, l.goal.order]));
  return ids.flatMap((id, order) => (current.get(id) === order ? [] : [{ id, order }]));
}

export type MoveOutcome =
  | { kind: 'label' }
  | { kind: 'nothing' }
  | { kind: 'save'; patch: { id: string; order: number }[] }
  /** An order that shifts a conflict between goals is a proposal, with the changed goals. */
  | { kind: 'proposal'; patch: { id: string; order: number }[]; goals: TrainingGoal[] };

const conflictKey = (goals: TrainingGoal[], ladder: ReadonlySet<string>, today: string) =>
  conflictsForGoals(goals, ladder, today).map((c) => `${c.rule}:${c.goalId}:${c.otherGoalId}`).sort().join('|');

/** Another label is a proposal, and so is an order that changes the conflicts. Otherwise only the order is stored. */
export function moveOutcome(goals: TrainingGoal[], listed: readonly ListedGoal[], result: MoveResult, ladder: ReadonlySet<string>, today: string): MoveOutcome {
  if (result.changesLabel) return { kind: 'label' };
  const patch = orderPatch(listed, result.ids);
  if (patch.length === 0) return { kind: 'nothing' };
  const byId = new Map(patch.map((p) => [p.id, p.order]));
  const after = goals.map((g) => (byId.has(g.id) ? { ...g, order: byId.get(g.id) } : g));
  if (conflictKey(after, ladder, today) !== conflictKey(goals, ladder, today)) {
    return { kind: 'proposal', patch, goals: after.filter((g) => byId.has(g.id)) };
  }
  return { kind: 'save', patch };
}

/**
 * The old marathon goal also reads its kind, date and time from the settings. Returns those settings for the changed
 * goal, or nothing when it is no marathon goal.
 */
export function marathonSettingsFor(was: TrainingGoal, next: TrainingGoal):
  { marathonRaceType: 'full' | 'half' | undefined; marathonTargetDate: string | undefined; marathonTargetTimeMinutes: number | undefined } | undefined {
  if (!isMarathonGoal(was)) return undefined;
  const km = next.details?.distanceKm;
  const marathonRaceType = km !== undefined && Math.abs(km - RACE_KM.marathon) < 0.5 ? 'full' : km !== undefined && Math.abs(km - RACE_KM.half) < 0.5 ? 'half' : undefined;
  return { marathonRaceType, marathonTargetDate: next.targetDate, marathonTargetTimeMinutes: next.details?.targetMinutes };
}

export { PRIORITY_NAME };
