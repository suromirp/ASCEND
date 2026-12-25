// Two goals too close together cannot both be a peak. This says so in plain words, with the sum, and what ASCEND
// would propose. It changes nothing: the findings go into the proposal with Akkoord. No study covers two peaks, so
// the sums are derived and the floors are expert opinion (Pyne 2009). The limits between heavy leg days hold whatever
// you accept here.

import type { GoalDetails, GoalKindId, GoalPriority, TrainingGoal } from '../../models/goals';
import { hasNoBuildUp, recoveryDaysFor, taperDaysFor } from '../../data/goalKinds';
import { daysBetween, formatDateNL } from '../../utils/dates';
import { effectivePriority, goalDetailsOf, goalKindOf, PRIORITY_NAME, sortedForList } from './goalLabels';
import { mainGoal } from './mainGoal';

const TOP_TOP_MIN_DAYS = 42;
const TOP_REBUILD_DAYS = 21;
const LEAD_UP_REBUILD_DAYS = 7;
const LEAD_UP_BEFORE_TOP_MIN_DAYS = 10;
// How short a taper can become, in days per label.
const MIN_TAPER_DAYS: Record<GoalPriority, number> = { top: 7, voortop: 3, verkenning: 0 };

const RANK: Record<GoalPriority, number> = { top: 0, voortop: 1, verkenning: 2 };
const LOWER: Record<GoalPriority, GoalPriority | undefined> = { top: 'voortop', voortop: 'verkenning', verkenning: undefined };

/** `order`: the place in the list, lower is higher up. `taperDays`: a shorter taper of its own. */
export interface ConflictGoal {
  id: string;
  name: string;
  date: string;
  kind: GoalKindId;
  priority: GoalPriority;
  details: GoalDetails;
  order: number;
  taperDays?: number;
  accepted: string[];
}

type ConflictRule = 'TOP-TOP' | 'VOORTOP-VOOR-TOP' | 'NA-HERSTEL' | 'IN-AFBOUW';

export type ConflictResolution =
  // The taper of `goalId` becomes `taperDays` days.
  | { kind: 'shorten_taper'; taperDays: number }
  // `goalId` goes one label down, possibly with a shorter taper.
  | { kind: 'lower_label'; to: GoalPriority; taperDays?: number }
  // It does not fit: both stay, and the days around them stay light.
  | { kind: 'tell' };

export interface GoalConflict {
  rule: ConflictRule;
  // The goal that gives way: the lowest label, and with equal labels the one lower in the list.
  goalId: string;
  otherGoalId: string;
  // In order of date.
  firstId: string;
  secondId: string;
  gapDays: number;
  neededDays: number;
  resolution: ConflictResolution;
  // The finding in plain words, with the sum.
  message: string;
  // What ASCEND proposes, in plain words.
  suggestion: string;
}

/** In the order of the list. Only active goals with a date and a known kind take part. */
export function conflictGoalsFrom(goals: TrainingGoal[], mainGoalId: string | undefined): ConflictGoal[] {
  const out: ConflictGoal[] = [];
  // The same sort key as the list on Ascend, because the place in that list decides which goal gives way.
  sortedForList(goals.map((goal, index) => ({ goal, index })), mainGoalId).forEach(({ goal: g }, order) => {
    const kind = goalKindOf(g);
    if (g.status !== 'active' || !g.targetDate || !kind) return;
    out.push({
      id: g.id, name: g.name || 'Je doel', date: g.targetDate, kind, priority: effectivePriority(g, mainGoalId),
      details: goalDetailsOf(g), order, taperDays: g.taperDays, accepted: g.conflictAccepted ?? [],
    });
  });
  return out;
}

export function conflictsForGoals(goals: TrainingGoal[], milestoneGoalIds: ReadonlySet<string>, today: string): GoalConflict[] {
  return goalConflicts(conflictGoalsFrom(goals, mainGoal(goals, milestoneGoalIds)?.id), today);
}

/** Whether a goal stands far enough from the others. */
export const hasRoom = (goal: TrainingGoal, others: readonly TrainingGoal[], mainGoalId: string | undefined, today: string): boolean =>
  !goalConflicts(conflictGoalsFrom([...others, goal], mainGoalId), today).some((c) => c.firstId === goal.id || c.secondId === goal.id);

/**
 * "Toch allebei" stores the pair of both dates. When one of the goals moves it is another pair, and the message comes
 * back.
 */
export const conflictPairKey = (dateA: string, dateB: string) => (dateA <= dateB ? `${dateA}|${dateB}` : `${dateB}|${dateA}`);
const isAccepted = (a: ConflictGoal, b: ConflictGoal) => {
  const pair = conflictPairKey(a.date, b.date);
  return a.accepted.includes(pair) || b.accepted.includes(pair) || a.accepted.includes(b.date) || b.accepted.includes(a.date);
};

const recovery = (g: ConflictGoal) => recoveryDaysFor(g.kind, g.details).value;
const taperOf = (g: ConflictGoal, priority: GoalPriority) => {
  if (hasNoBuildUp(g.kind)) return 0;
  const advice = taperDaysFor(g.kind, priority, g.details).value;
  return g.taperDays !== undefined ? Math.min(advice, g.taperDays) : advice;
};

interface Need {
  rule: ConflictRule;
  days: number;
  // The parts of the sum and their total, which is lower than `days` when a floor applies.
  parts: string[];
  sum: number;
}

// The days needed between `a` (earlier) and `b` (later) with these labels. Recovery follows the kind and distance of
// `a`, not its label; only a Verkenning, which you do at an easy pace, recovers in half the days.
function needBetween(a: ConflictGoal, aPriority: GoalPriority, bPriority: GoalPriority, taperB: number): Need | undefined {
  const full = recovery(a);
  const rec = aPriority === 'verkenning' ? Math.ceil(full / 2) : full;
  const make = (rule: ConflictRule, floor: number, parts: [string, number][]): Need | undefined => {
    const live = parts.filter(([, n]) => n > 0);
    const sum = live.reduce((t, [, n]) => t + n, 0);
    const days = Math.max(floor, sum);
    return days > 0 ? { rule, days, sum, parts: live.map(([text, n]) => `${daysText(n)} ${text}`) } : undefined;
  };
  if (bPriority === 'top') {
    if (aPriority === 'top') return make('TOP-TOP', TOP_TOP_MIN_DAYS, [['herstel', rec], ['opbouw', TOP_REBUILD_DAYS], ['afbouw', taperB]]);
    if (aPriority === 'voortop') return make('VOORTOP-VOOR-TOP', LEAD_UP_BEFORE_TOP_MIN_DAYS, [['herstel', rec], ['gewoon trainen', LEAD_UP_REBUILD_DAYS], ['afbouw', taperB]]);
    // A Verkenning just before a Top only has to stay out of its taper.
    return make('IN-AFBOUW', 0, [['afbouw', taperB]]);
  }
  if (bPriority === 'voortop') return make('NA-HERSTEL', 0, [['herstel', rec], ['afbouw', taperB]]);
  return make('NA-HERSTEL', 0, [['herstel', rec]]);
}

const daysText = (n: number) => `${n} ${n === 1 ? 'dag' : 'dagen'}`;
const label = (p: GoalPriority) => PRIORITY_NAME[p];

function sentence(first: ConflictGoal, second: ConflictGoal, gap: number, need: Need, firstP: GoalPriority, secondP: GoalPriority): string {
  const head = `Je ${label(firstP)}-doel ${first.name} staat op ${formatDateNL(first.date)} en je ${label(secondP)}-doel ${second.name} op ${formatDateNL(second.date)}: ${daysText(gap)} ertussen.`;
  const owner = need.rule === 'IN-AFBOUW' ? second.name : first.name;
  const verb = need.rule === 'IN-AFBOUW' ? 'heeft' : 'vraagt';
  const sum = need.parts.length > 1 ? `${need.parts.join(' en ')}, samen ${daysText(need.sum)}` : need.parts[0];
  const floor = need.rule === 'TOP-TOP' && need.days > need.sum ? ` Tussen twee Top-doelen zit sowieso minstens ${daysText(TOP_TOP_MIN_DAYS)}.` : '';
  return `${head} ${owner} ${verb} ${sum}.${floor} Dat past niet.`;
}

function suggestion(c: { resolution: ConflictResolution; goal: ConflictGoal; priority: GoalPriority }): string {
  const { resolution, goal, priority } = c;
  if (resolution.kind === 'shorten_taper') {
    return `Voorstel: ${goal.name} krijgt ${daysText(resolution.taperDays)} afbouw in plaats van ${daysText(taperOf(goal, priority))}. Dan past het.`;
  }
  if (resolution.kind === 'lower_label') {
    const short = resolution.taperDays !== undefined ? ` met een afbouw van ${daysText(resolution.taperDays)}` : '';
    return `Voorstel: ${goal.name} wordt ${label(resolution.to)}${short}. Dan past het.`;
  }
  if (priority === 'verkenning') {
    return `${goal.name} doe je als training mee. De dagen eromheen blijven licht.`;
  }
  return 'Een kortere afbouw of een lager label lost dit niet op. Kies je toch allebei, dan staan ze zoals jij wilt in je planning en blijven de dagen eromheen licht. Voor allebei pieken lukt niet. De grenzen tussen zware beendagen blijven gelden.';
}

/** All conflicts between goals from today on, except the pairs you accepted with "Toch allebei". */
export function goalConflicts(goals: ConflictGoal[], today: string): GoalConflict[] {
  const ahead = goals.filter((g) => g.date >= today).sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
  const out: GoalConflict[] = [];
  for (let i = 0; i < ahead.length; i++) {
    for (let j = i + 1; j < ahead.length; j++) {
      const a = ahead[i];
      const b = ahead[j];
      if (isAccepted(a, b)) continue;
      const gap = daysBetween(a.date, b.date);
      const need = needBetween(a, a.priority, b.priority, taperOf(b, b.priority));
      if (!need || gap >= need.days) continue;
      // The lowest label gives way, and with equal labels the goal lower in the list.
      const loser = RANK[a.priority] !== RANK[b.priority] ? (RANK[a.priority] > RANK[b.priority] ? a : b) : a.order > b.order ? a : b;
      const resolution = resolve(a, b, loser, gap);
      const goal = loser;
      const other = loser === a ? b : a;
      out.push({
        rule: need.rule, goalId: goal.id, otherGoalId: other.id, firstId: a.id, secondId: b.id, gapDays: gap, neededDays: need.days, resolution,
        message: sentence(a, b, gap, need, a.priority, b.priority),
        suggestion: suggestion({ resolution, goal, priority: goal.priority }),
      });
    }
  }
  return out;
}

// A fixed order for the goal that gives way: first a shorter taper, then one label down (and again first the taper),
// and otherwise say honestly that it does not fit.
function resolve(a: ConflictGoal, b: ConflictGoal, loser: ConflictGoal, gap: number): ConflictResolution {
  const isSecond = loser === b;
  let priority: GoalPriority | undefined = loser.priority;
  let lowered = false;
  while (priority) {
    const asA = !isSecond ? { aP: priority, bP: b.priority, taper: taperOf(b, b.priority) } : { aP: a.priority, bP: priority, taper: taperOf(b, priority) };
    const need = needBetween(a, asA.aP, asA.bP, asA.taper);
    if (!need || gap >= need.days) return lowered ? { kind: 'lower_label', to: priority } : { kind: 'tell' };
    // Only the taper of the later goal is in the sum, so only that one can become shorter.
    if (isSecond) {
      const min = MIN_TAPER_DAYS[priority];
      for (let t = asA.taper - 1; t >= min; t--) {
        const shorter = needBetween(a, asA.aP, asA.bP, t);
        if (shorter && gap >= shorter.days) return lowered ? { kind: 'lower_label', to: priority, taperDays: t } : { kind: 'shorten_taper', taperDays: t };
        if (!shorter) break;
      }
    }
    priority = LOWER[priority];
    lowered = true;
  }
  return { kind: 'tell' };
}

const keyOf = (c: GoalConflict) => `${c.rule}|${c.firstId}|${c.secondId}|${c.gapDays}`;

/** The conflicts that a change adds, without the ones that were already there. */
export function newConflicts(before: GoalConflict[], after: GoalConflict[]): GoalConflict[] {
  const known = new Set(before.map(keyOf));
  return after.filter((c) => !known.has(keyOf(c)));
}

/** "Toch allebei": the goal that had to give way remembers the pair of dates. Returns only the goals that change. */
export function acceptConflicts(goals: TrainingGoal[], conflicts: GoalConflict[]): TrainingGoal[] {
  const byId = new Map(goals.map((g) => [g.id, g]));
  const patched = new Map<string, TrainingGoal>();
  for (const c of conflicts) {
    const goal = patched.get(c.goalId) ?? byId.get(c.goalId);
    const other = byId.get(c.otherGoalId);
    if (!goal || !other?.targetDate) continue;
    const dates = new Set(goal.conflictAccepted ?? []);
    if (!goal.targetDate) continue;
    dates.add(conflictPairKey(goal.targetDate, other.targetDate));
    patched.set(goal.id, { ...goal, conflictAccepted: [...dates].sort() });
  }
  return [...patched.values()];
}

/**
 * Applies the proposal to the goal that gives way. `planRole` follows the label: voortop is 'secondary', verkenning
 * is 'track'.
 */
export function applyResolution(goal: TrainingGoal, resolution: ConflictResolution): TrainingGoal {
  if (resolution.kind === 'tell') return goal;
  const next: TrainingGoal = { ...goal };
  if (resolution.kind === 'lower_label') {
    next.priority = resolution.to;
    if (resolution.to === 'voortop') next.planRole = 'secondary';
    // The label counts as chosen, because this runs after your Akkoord.
    if (resolution.to === 'verkenning') { next.planRole = 'track'; next.priorityChosen = true; }
    if (resolution.taperDays !== undefined) next.taperDays = resolution.taperDays;
    else delete next.taperDays;
  } else {
    next.taperDays = resolution.taperDays;
  }
  return next;
}
