// What the moment after Gedaan shows: the facts of what you just logged, and what it means for your goal, your week
// and your legs tomorrow. A line that cannot be said honestly is left out.

import { runClimb } from '../running/runClimb';
import { isWorkSet } from '../forge/session/workSets';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { GoalMilestone, GoalMilestoneProgress, TrainingGoal } from '../../models/goals';
import { computeDemand } from '../goals/demand';
import { computeGoalProgress } from '../forge/program/progression';
import { resolveSessionContributions } from '../planning/sessionContribution';
import { deriveSessionStatus } from './sessionStatus';
import { fatigueWord, FATIGUE_THRESHOLDS, legFatigueOn, type LegFatigueInputs } from '../body/legFatigue';
import { isPlainWalk, customName, logSport } from './sports';
import { sportOfLog } from './sportOfLog';
import { anySportDefinition } from '../../data/sports';
import { addDays, daysBetween, formatDateNL, formatHoursMinutesNL, mondayOfWeek, weekdayLongNL } from '../../utils/dates';
import { weeksUntil } from '../goals/goalRoute';
import { formatNumberNL } from '../../utils/number';
import { mainGoal } from '../goals/mainGoal';
import { kgLabel } from '../../utils/kg';
import { joinNL } from '../../utils/joinNL';
import { leftOutText } from '../../text/leftOut';
import { weekText } from '../../text/week';
import { plannedWeekCount, type WeekCountContext } from '../week/plannedWeek';

export interface CompletionLine {
  id: 'goal' | 'week' | 'legs';
  text: string;
  note?: string;
}

export interface CompletionFacts {
  // Time, distance and pace, or sets for strength.
  main: string[];
  // Climb, backpack and heart rate.
  extra: string[];
  fromWatch: boolean;
}

export interface CompletionSummary {
  title: string;
  facts: CompletionFacts;
  lines: CompletionLine[];
  // More than one with "Alles opslaan".
  count: number;
  // With more than one training: a line per training, oldest first. The screen folds them away.
  items?: string[];
}

// How many kinds the short overview names; the rest is counted.
const NAMED_KINDS = 3;

// "Benen A 5 keer, Bovenlichaam B 4 keer en nog 2 andere soorten".
function kindsSummary(names: string[]): string {
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  const ranked = [...counts].sort((a, b) => b[1] - a[1]);
  const label = ([name, n]: [string, number]) => (n > 1 ? `${name} ${n} keer` : name);
  const named = ranked.slice(0, NAMED_KINDS).map(label);
  const rest = ranked.length - named.length;
  if (rest > 0) return `${named.join(', ')} en nog ${rest} ${rest === 1 ? 'andere soort' : 'andere soorten'}`;
  return joinNL(named);
}

export interface CompletionInputs {
  // All logs, the new ones included.
  logs: SessionLog[];
  // Empty for a milestone you marked as reached yourself.
  logIds: string[];
  templates: SessionTemplate[];
  plannedSessions: PlannedSession[];
  goals: TrainingGoal[];
  goalMilestones: GoalMilestone[];
  goalMilestoneProgress: GoalMilestoneProgress[];
  legs: LegFatigueInputs;
  today: string;
  counting: WeekCountContext;
  // The milestone this moment reached, if any.
  milestoneTitle?: string;
}

export function paceText(secondsPerKm: number): string {
  const total = Math.round(secondsPerKm);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

// Not MacroFactor and not a backup.
export const isWatchLog = (log: SessionLog) => log.source === 'garmin' || log.source === 'health-connect';

/** The numbers of a log as every line about it shows them. A field is absent when there is nothing to show. */
export interface LogNumbers {
  minutes: number;
  /** Exercises with at least one work set, and those sets. */
  exercises?: number;
  sets?: number;
  leftOut: number;
  km?: number;
  /** Seconds per km, only for a run of a kilometre or more. */
  paceSecKm?: number;
  gainM?: number;
  gainEstimated: boolean;
  lossM?: number;
  packKg?: number;
  avgHr?: number;
  maxHr?: number;
}

export function logNumbers(log: SessionLog): LogNumbers {
  const data = log.cardioData ?? log.outdoorData;
  // One number for the climb, the same as the log sheet and the run detail show.
  const climb = runClimb(log);
  const out: LogNumbers = { minutes: Math.max(0, log.durationMinutes), leftOut: log.leftOut?.length ?? 0, gainEstimated: climb?.from === 'log' && !!data?.estimatedElevation };
  if (log.strengthData && log.strengthData.length > 0) {
    const worked = log.strengthData.filter((e) => e.sets.some((s) => isWorkSet(s) && s.reps > 0));
    out.exercises = worked.length;
    out.sets = worked.reduce((n, e) => n + e.sets.filter((s) => isWorkSet(s) && s.reps > 0).length, 0);
  }
  const km = data?.distanceKm;
  if (km !== undefined && km > 0) out.km = km;
  if (logSport(log) === 'running' && km !== undefined && km >= 1 && log.durationMinutes > 0) out.paceSecKm = (log.durationMinutes * 60) / km;
  if (climb?.gainM !== undefined && climb.gainM >= 1) out.gainM = climb.gainM;
  const loss = log.outdoorData?.elevationLossM ?? log.cardioData?.elevationLossM;
  if (loss !== undefined && loss >= 1) out.lossM = loss;
  const pack = log.outdoorData?.backpackWeightKg;
  if (pack !== undefined && pack > 0) out.packKg = pack;
  out.avgHr = data?.avgHeartRate;
  out.maxHr = data?.maxHeartRate;
  return out;
}

export function logFacts(log: SessionLog): CompletionFacts {
  const n = logNumbers(log);
  const main: string[] = [];
  const extra: string[] = [];
  if (n.minutes > 0) main.push(formatHoursMinutesNL(n.minutes));
  if (n.exercises && n.leftOut > 0) main.push(leftOutText.doneOf(n.exercises, n.exercises + n.leftOut));
  else if (n.exercises) main.push(`${n.exercises} ${n.exercises === 1 ? 'oefening' : 'oefeningen'}`);
  if (n.sets) main.push(`${n.sets} ${n.sets === 1 ? 'set' : 'sets'}`);
  if (n.km !== undefined) main.push(`${formatNumberNL(n.km, 1)} km`);
  if (n.paceSecKm !== undefined) main.push(`gemiddeld ${paceText(n.paceSecKm)} per km`);
  if (n.gainM !== undefined) (logSport(log) === 'running' ? extra : main).push(`${formatNumberNL(n.gainM, 0)} m omhoog${n.gainEstimated ? ' (geschat)' : ''}`);
  if (n.lossM !== undefined) extra.push(`${formatNumberNL(n.lossM, 0)} m omlaag`);
  if (n.packKg !== undefined) extra.push(`rugzak ${kgLabel(n.packKg)}`);
  if (n.avgHr !== undefined) extra.push(`hartslag ${n.avgHr} gemiddeld${n.maxHr !== undefined ? `, ${n.maxHr} hoogst` : ''}`);
  return { main, extra, fromWatch: isWatchLog(log) };
}

function weeksTo(today: string, date: string): number {
  return weeksUntil(today, date);
}

function weeksText(today: string, goal: TrainingGoal): string | undefined {
  if (goal.status !== 'active' || !goal.targetDate || goal.targetDate < today) return undefined;
  const w = weeksTo(today, goal.targetDate);
  return w === 0 ? `${goal.name} is deze week.` : `Nog ${w} ${w === 1 ? 'week' : 'weken'} tot ${goal.name}.`;
}

type GoalInputs = Pick<CompletionInputs, 'goals' | 'goalMilestones' | 'goalMilestoneProgress' | 'logs' | 'templates'>;

/** The goal whose demands this training works on: the main goal when it is one of them. */
export function servedGoal({ goals, goalMilestones, templates }: GoalInputs, log: SessionLog | undefined): TrainingGoal | undefined {
  if (!log) return undefined;
  const withLadder = mainGoal(goals, goalMilestones, 'live');
  const template = templates.find((t) => t.id === log.templateId);
  if (!template || template.type === 'recovery') return undefined;
  const active = goals.filter((g) => g.status === 'active');
  const synthetic: PlannedSession = { id: 'completion', templateId: template.id, scheduledDate: log.completedDate, weekStartDate: mondayOfWeek(log.completedDate), status: 'planned', order: 0 };
  const served = new Set(resolveSessionContributions([synthetic], templates, active.map((g) => ({ goalId: g.id, demands: computeDemand(g.requirements) }))).map((c) => c.goalId));
  return active.find((g) => g.id === withLadder?.id && served.has(g.id)) ?? active.find((g) => served.has(g.id));
}

/** The title of the milestone that comes next on the ladder of this goal. */
export function nextCamp({ goalMilestones, goalMilestoneProgress, logs }: GoalInputs, goal: TrainingGoal): string | undefined {
  const ladder = goalMilestones.filter((m) => m.goalId === goal.id);
  if (ladder.length === 0) return undefined;
  return computeGoalProgress(goal.id, goal.name, ladder, goalMilestoneProgress, logs).currentMilestone?.definition.title;
}

// A reached milestone is named; otherwise the goal whose demands this training works on. No line when it serves no
// goal.
function goalLine(inputs: CompletionInputs, latest: SessionLog | undefined): CompletionLine | undefined {
  const { goals, goalMilestones, today } = inputs;

  if (inputs.milestoneTitle) {
    const milestone = goalMilestones.find((m) => m.title === inputs.milestoneTitle);
    const goal = goals.find((g) => g.id === milestone?.goalId) ?? mainGoal(goals, goalMilestones, 'live');
    if (!milestone) return { id: 'goal', text: `Kamp behaald: ${inputs.milestoneTitle}.`, note: goal ? weeksText(today, goal) : undefined };
    return { id: 'goal', text: `Kamp ${milestone.order} behaald: ${milestone.title}.`, note: goal ? weeksText(today, goal) : undefined };
  }
  const goal = servedGoal(inputs, latest);
  if (!goal) return undefined;

  const notes: string[] = [];
  const camp = nextCamp(inputs, goal);
  if (camp) notes.push(`Volgend kamp: ${camp}.`);
  const weeks = weeksText(today, goal);
  if (weeks) notes.push(weeks);
  return { id: 'goal', text: `Dit bouwt aan ${goal.name}.`, note: notes.join(' ') || undefined };
}

function dayWord(date: string, today: string): string {
  const d = daysBetween(today, date);
  if (d === 0) return 'vandaag';
  if (d === 1) return 'morgen';
  return weekdayLongNL(date);
}

// The name of a loose sport, or undefined for a regular training.
export function looseSportName(log: SessionLog): string | undefined {
  const { countedSport, customSport } = sportOfLog(log);
  if (customSport) return customName(customSport);
  return countedSport ? anySportDefinition(countedSport).label : undefined;
}

/** The planned trainings of the week of `date` that count, and how many of them are done: the count of the weekly review. */
export function weekCount({ plannedSessions, templates, logs, today, counting }: Pick<CompletionInputs, 'plannedSessions' | 'templates' | 'logs' | 'today' | 'counting'>, date: string): { week: PlannedSession[]; done: number } {
  return plannedWeekCount({ plannedSessions, templates, logs, asOf: today, ...counting }, mondayOfWeek(date));
}

const NOT_IN_PLAN = 'Deze training stond niet in je planning.';

/** Whether anything but rest stood in the week of `date`, also what does not count, such as a day you were ill. */
export function anythingPlanned({ plannedSessions, templates }: Pick<CompletionInputs, 'plannedSessions' | 'templates'>, date: string): boolean {
  const rest = new Set(templates.filter((t) => t.type === 'recovery').map((t) => t.id));
  return plannedSessions.some((s) => mondayOfWeek(s.scheduledDate) === mondayOfWeek(date) && !rest.has(s.templateId));
}

function weekLine(inputs: CompletionInputs, newLogs: SessionLog[]): CompletionLine | undefined {
  const { templates, logs, today } = inputs;
  const ref = newLogs.reduce((d, l) => (l.completedDate > d ? l.completedDate : d), newLogs[0].completedDate);
  const monday = mondayOfWeek(ref);
  const { week, done } = weekCount(inputs, ref);
  const whose = monday === mondayOfWeek(today) ? 'deze week' : 'die week';
  const unlinked = newLogs.every((l) => !l.plannedSessionId);

  // A loose sport outside your plan does not count in "x van y": that would say 0 of 4 after a good training.
  const sportNames = newLogs.map((l) => (l.plannedSessionId ? undefined : looseSportName(l)));
  if (sportNames.every((n): n is string => !!n)) {
    const distinct = [...new Set(sportNames)];
    const who = distinct.length === 1 ? distinct[0] : 'Deze sporten';
    return { id: 'week', text: `${who} ${distinct.length === 1 ? 'telt' : 'tellen'} niet mee in je geplande trainingen.` };
  }

  if (week.length === 0 && !unlinked) return undefined;
  if (week.length === 0 && anythingPlanned(inputs, ref)) return { id: 'week', text: NOT_IN_PLAN };
  if (week.length === 0) return { id: 'week', text: `Er stond ${whose} niets gepland, dit is een extra training.` };
  if (done >= week.length) return { id: 'week', text: weekText.allDone(week.length) };

  const next = week
    .filter((s) => deriveSessionStatus(s, logs).status !== 'completed' && s.status !== 'skipped' && s.scheduledDate >= today)
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order)[0];
  const nextName = next ? templates.find((t) => t.id === next.templateId)?.name : undefined;
  const note = unlinked ? NOT_IN_PLAN : next && nextName ? `Daarna ${nextName}, ${dayWord(next.scheduledDate, today)}.` : undefined;
  return { id: 'week', text: `${done} van ${week.length} ${week.length === 1 ? 'training' : 'trainingen'} ${whose} gedaan.`, note };
}

function legsLine(inputs: CompletionInputs): CompletionLine {
  const { plannedSessions, templates, today, legs } = inputs;
  const tomorrow = addDays(today, 1);
  const result = legFatigueOn(tomorrow, legs);
  const { word } = fatigueWord(result.index);
  const sessions = plannedSessions
    .filter((s) => s.scheduledDate === tomorrow && s.status !== 'skipped')
    .map((s) => templates.find((t) => t.id === s.templateId))
    .filter((t): t is SessionTemplate => !!t);
  const training = sessions.filter((t) => t.type !== 'recovery' || isPlainWalk(t));
  const lead = training.length > 0 ? `Morgen ${joinNL(training.map((t) => t.name))}.` : sessions.length > 0 ? 'Morgen is een rustdag.' : 'Morgen staat er niets gepland.';
  const fresh = FATIGUE_THRESHOLDS.test.fresh;
  const tired = FATIGUE_THRESHOLDS.hard.fresh;
  return {
    id: 'legs',
    text: `${lead} Je benen zijn dan ${word.toLowerCase()}.`,
    note: `Beenindex ${formatNumberNL(result.index, 1)}: tot ${fresh} is fris, boven ${tired} vermoeid.`,
  };
}

export function completionSummary(inputs: CompletionInputs): CompletionSummary {
  const newLogs = inputs.logIds.map((id) => inputs.logs.find((l) => l.id === id)).filter((l): l is SessionLog => !!l);
  const latest = [...newLogs].sort((a, b) => a.completedAt.localeCompare(b.completedAt)).at(-1);
  const nameOf = (l: SessionLog) => inputs.templates.find((t) => t.id === l.templateId)?.name ?? looseSportName(l) ?? 'Training';
  const lines: CompletionLine[] = [];
  const goal = goalLine(inputs, latest);
  if (goal) lines.push(goal);

  // Only a milestone, without a training: no facts, week or legs.
  if (newLogs.length === 0) {
    return { title: inputs.milestoneTitle ?? 'Gedaan', facts: { main: [], extra: [], fromWatch: false }, lines, count: 0 };
  }
  lines.push(...[weekLine(inputs, newLogs), legsLine(inputs)].filter((l): l is CompletionLine => !!l));

  if (newLogs.length === 1) {
    const only = newLogs[0];
    const facts = logFacts(only);
    return { title: nameOf(only), facts, lines, count: 1 };
  }

  const allStrength = newLogs.every((l) => l.type === 'strength');
  const minutes = newLogs.reduce((n, l) => n + l.durationMinutes, 0);
  const title = `${newLogs.length} ${allStrength ? 'krachttrainingen' : 'trainingen'} opgeslagen`;
  const byDate = [...newLogs].sort((a, b) => a.completedDate.localeCompare(b.completedDate) || a.completedAt.localeCompare(b.completedAt));
  const first = byDate[0].completedDate;
  const last = byDate[byDate.length - 1].completedDate;
  const extra: string[] = [];
  if (minutes > 0) extra.push(`samen ${formatHoursMinutesNL(minutes)}`);
  if (first !== last) extra.push(`van ${formatDateNL(first)} tot ${formatDateNL(last)}`);
  const facts: CompletionFacts = { main: [kindsSummary(newLogs.map(nameOf))], extra, fromWatch: newLogs.some(isWatchLog) };
  const items = byDate.map((l) => `${formatDateNL(l.completedDate)}, ${nameOf(l)}${l.durationMinutes > 0 ? `, ${l.durationMinutes} min` : ''}`);
  return { title, facts, lines, count: newLogs.length, items };
}
