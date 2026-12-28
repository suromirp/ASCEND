// When the app must ask whether you are a beginner. A plan with a race or a trek is much too heavy for somebody who never
// trained, so no way into such a plan goes around the question: not the shortcut of the start, and not a goal you
// add later.

import { strengthTrainingOn } from '../forge/program/strengthTraining';
import type { SessionLog, SessionTemplate } from '../../models/training';
import type { GoalKindId, GoalMilestone, TrainingGoal } from '../../models/goals';
import type { Program } from '../../models/program';
import { RACE_LADDER } from '../../data/raceLadder';
import { WEEKS_BEFORE_HIKES } from '../../data/trekLadder';
import { MOUNTAIN_KINDS } from '../forge/muscles/mountainMuscles';
import { DEFAULT_ENABLED_SPORTS, weeklyPatternTemplates, type PatternSettings } from '../history/sports';
import { goalDetailsOf, goalKindOf, isPlanned } from '../goals/goalLabels';
import { isWish, pinGoalWithoutDate, resolveGoalWithoutDate } from '../goals/wishGoal';
import { calmStartOpen, hikesJoinLine, isSteadyLadder, parseCalmLadder, parseCalmStart, raceEarlyLines, raceLadderLines, trekLadderLines, type RaceLadder } from '../today/calmStart';
import { isMountainGoal, isOtherRace, ladderRaceOf, raceLadderOf, type LadderSettings } from '../running/ladderRaces';
import { ladderText } from '../../text/ladder';
import { inDutch } from '../../text/language';
import { addDays, firstMondayFor } from '../../utils/dates';
import { isBeginnerStart } from './beginnerStart';
import { defaultAnswers, type FirstPlanSetup, type StartAnswers, type StartStep } from './firstPlan';
import { layoutPhases, programEndDate, type PhaseLengthOverrides } from './programLayout';
import { beginnerHikeWeeks, isHikeDay } from './programProgression';
import { parseSessionCap } from './sessionCap';
import { longestBeforeRace } from './longestBeforeRace';
import { patternDays } from './planPass';
import { programRunBuild } from '../running/runGrowth';
import { phaseDay, trekPhasesAgreed } from './trekPhases';
import { bringsRoute, routeOfPlan, routeTrek, trekRouteConsent, type RouteAsk } from './trekRoute';
import { trekDemandOf } from '../goals/trekDay';

/** The answers to the question. The plan only knows whether it starts calmly; which of the two you chose is not stored. */
export const START_ANSWERS = ['regular', 'fresh', 'back'] as const;
export type StartAnswer = (typeof START_ANSWERS)[number];
export const startsCalm = (answer: StartAnswer): boolean => answer !== 'regular';

const LONG_RUN = 'tpl_long_run';

/** One training in the log says nothing yet; regular training in the last eight weeks does. */
export const trainsRegularly = (logs: readonly SessionLog[], today: string): boolean => !isBeginnerStart('auto', logs, today);

// The goals that get a build-up toward one day, running or in the mountains.
const RACE_KINDS: ReadonlySet<GoalKindId> = new Set<GoalKindId>(['run_race', 'trail', 'triathlon']);
const asksForKind = (kind: GoalKindId | undefined): boolean => kind !== undefined && (RACE_KINDS.has(kind) || MOUNTAIN_KINDS.has(kind));
// A day in the mountains, without a pack for days.
const ONE_DAY_KINDS: ReadonlySet<GoalKindId | undefined> = new Set<GoalKindId>(['day_hike', 'mountaineering']);
const isRace = (g: TrainingGoal): boolean => {
  const kind = goalKindOf(g);
  return kind !== undefined && RACE_KINDS.has(kind);
};
/** A goal that is still open and whose plan is too heavy for somebody who never trained. */
export const asksForGoal = (g: TrainingGoal): boolean => g.status !== 'archived' && g.status !== 'completed' && (isRace(g) || isMountainGoal(g));

/** The questions after "De rest overslaan": the ones you had up to the time of a training, and the two no advice can answer for you: whether you are a beginner, and what hurts. */
export function shortcutSteps(steps: readonly StartStep[]): StartStep[] {
  return [...steps.slice(0, steps.indexOf('time') + 1), ...steps.filter((s) => s === 'beginner' || s === 'pain')];
}

/**
 * The advice for every question after the days; what you answered up to there stays, the days you tapped when there are
 * enough of them, and what you do and feel now.
 */
export function shortcutAnswers(answers: StartAnswers): StartAnswers {
  const { goal, race, goalDate, startOn, daysPerWeek, allowedDays, shelter, trekDay, trekDays, weekKm, longestKm, beginner, regular, running, tapped, strengthPlace, hikeNow, recentKm, recent, goalMinutes, pain } = answers;
  return { ...defaultAnswers(goal), race, goalDate, daysPerWeek, ...(startOn ? { startOn } : {}), ...(allowedDays.length >= daysPerWeek ? { allowedDays } : {}), ...(shelter ? { shelter } : {}), ...(trekDay ? { trekDay, trekDays } : {}), ...(longestKm !== undefined ? { weekKm, longestKm } : {}), ...(beginner !== undefined ? { beginner } : {}), ...(regular ? { regular } : {}), ...(running ? { running } : {}), ...(tapped ? { tapped } : {}),
    ...(strengthPlace ? { strengthPlace } : {}), ...(hikeNow ? { hikeNow } : {}), ...(recent ? { recentKm, recent } : {}), ...(goalMinutes !== undefined ? { goalMinutes } : {}), ...(pain ? { pain } : {}) };
}

export interface PlanSettings extends LadderSettings, Pick<PatternSettings, 'weekShape' | 'strengthTraining'> {
  sessionCap?: unknown;
  afterMainGoal?: 'stop' | 'maintain';
  programPhaseOverrides?: PhaseLengthOverrides;
  restDay?: number;
  longRunGrowth?: unknown;
  trekPhases?: unknown;
  trekPhasesFrom?: unknown;
  trekRoute?: unknown;
}
interface PlanFacts {
  settings: PlanSettings;
  goals: readonly TrainingGoal[];
  logs: readonly SessionLog[];
  today: string;
}

const undatedSteers = (settings: PlanSettings): boolean => resolveGoalWithoutDate(settings.goalWithoutDate) === 'steer';

const ladderRuns = ({ settings, goals, logs, today }: PlanFacts): boolean =>
  !!parseCalmLadder(settings.calmLadder) && calmStartOpen(settings.calmStart, today, raceLadderOf(settings, goals, logs, today));

// The plan goes toward this goal. One that is behind you does not count: a new date starts a new build-up. A trek puts
// hikes in the plan with every label, a race only when it is planned.
export const isUnderWay = (g: TrainingGoal, today: string): boolean =>
  asksForGoal(g) && g.status === 'active' && !!g.targetDate && g.targetDate >= today && (isMountainGoal(g) || isPlanned(g, undefined));

/**
 * Whether a goal of this kind that comes into the plan waits for the beginner question. `was` is the goal before the
 * change; it only answers for the same build-up, so a race that becomes a trek asks again. A goal without a date
 * (`dated` false) changes no training, unless your setting lets it steer.
 */
export function goalNeedsAnswer(facts: PlanFacts & { kind: GoalKindId; dated: boolean; was?: TrainingGoal }): boolean {
  const { settings, kind, dated, was, logs, today } = facts;
  if (!dated && !undatedSteers(settings)) return false;
  // One that already steered without a date had its question then.
  const steered = !!was && (isUnderWay(was, today) || (isWish(was) && asksForGoal(was) && undatedSteers(settings)));
  if (!asksForKind(kind) || (steered && isMountainGoal(was) === MOUNTAIN_KINDS.has(kind))) return false;
  // A ladder that you agreed to and that still runs takes every goal along.
  return !ladderRuns(facts) && !trainsRegularly(logs, today);
}

/** The question before a goal without a date starts to steer: the first of those goals that brings a race or a trek. */
export function wishesNeedAnswer(facts: PlanFacts): boolean {
  const settings = { ...facts.settings, goalWithoutDate: 'steer' };
  return facts.goals.some((g) => isWish(g) && asksForGoal(g) && goalNeedsAnswer({ ...facts, settings, kind: goalKindOf(g) ?? 'trek_hut', dated: false }));
}

export interface GentleStart {
  settings: { calmStart?: string; calmLadder: 'steady' | 'gentle'; calmStrength?: undefined };
  lines: string[];
}
// `goals` are those of the changed plan. The program is only read for the length of the hikes.
type StartFacts = PlanFacts & { templates: SessionTemplate[]; milestones: readonly GoalMilestone[]; program: Program | null | undefined;
  /** A proposal about a goal: it may bring the consent for the route of a trek. Absent: the proposal does not store it. */
  route?: RouteAsk };

/** The trainings of an ordinary week in this plan. */
export const weekTrainings = ({ settings, templates }: { settings: PlanSettings; templates: SessionTemplate[] }): SessionTemplate[] =>
  weeklyPatternTemplates(templates, { ...settings, enabledSports: { ...DEFAULT_ENABLED_SPORTS, ...settings.enabledSports } });
// A week full of strength has no long training, and then no hike comes in its place either.
const hasLongTraining = (facts: Pick<StartFacts, 'settings' | 'templates'>): boolean => weekTrainings(facts).some((t) => t.id === LONG_RUN);

interface Trek {
  date?: string;
  oneDay: boolean;
  hike?: number;
}

// The plan once these goals are stored, as it is laid out on `day`: without an end it grows along with the days. The
// proposal of a goal carries the consent for a trek (storage/planning/horizonPlan.ts).
function planOnceStored({ settings, goals, today, milestones, program, route }: StartFacts, day: string): Program | undefined {
  if (!program) return undefined;
  const phases = { ...settings, ...trekPhasesAgreed(settings, today) };
  const agreed = route && bringsRoute(routeTrek(goals, milestones, phases), goals, route) ? { ...phases, ...trekRouteConsent } : phases;
  const layout = phaseDay([...goals], [...milestones], today, agreed);
  const { trekDay } = routeOfPlan(goals, milestones, agreed);
  return {
    ...program, trekDay, phases: layoutPhases(program.startDate, layout?.day, day, settings.programPhaseOverrides, { runsOn: layout?.runsOn }),
    runBuild: programRunBuild([...goals], undefined, today, settings.longRunGrowth, true, true),
  };
}

/**
 * The hikes the plan gets once these goals are stored. Outside the phases that build up there are none. `other` are the
 * long walks of the ladder in a week without a hike. `whole`: every week until departure is known, so the longest is too.
 */
function hikesAhead(facts: StartFacts, ladder: RaceLadder, trekDay: string | undefined): { hikes: { minutes: number }[]; other: { minutes: number }[]; whole: boolean } {
  const { settings, today } = facts;
  const next = planOnceStored(facts, today);
  if (!next) return { hikes: [], other: [], whole: false };
  const end = programEndDate(next);
  const hikes: { minutes: number }[] = [];
  const other: { minutes: number }[] = [];
  let whole = !!trekDay && trekDay <= end;
  beginnerHikeWeeks(next, ladder, parseSessionCap(settings.sessionCap) ?? 0).forEach((hike, week) => {
    const sunday = addDays(ladder.start, 7 * week + 6);
    if (sunday < today || week < WEEKS_BEFORE_HIKES.value || sunday >= (trekDay ?? end)) return;
    if (hike && isHikeDay(next, sunday, ladder)) hikes.push(hike);
    else if (week < RACE_LADDER.length) other.push(RACE_LADDER[week].long.value);
    else whole = false;
  });
  return { hikes, other, whole };
}

// One or two hikes and then none is no build-up to promise.
const buildsUp = ({ hikes, other, whole }: ReturnType<typeof hikesAhead>): boolean => hikes.length >= 3 || (whole && other.length === 0 && hikes.length > 0);

/** What a yes adds to the proposal: the ladder of walking and jogging from this week on or from the first week of a plan that is still to begin, and the lines that say so. */
export function beginnerStart(facts: StartFacts & { withStrength?: boolean }): GentleStart {
  const { settings, goals, logs, today, templates } = facts;
  // The lines name strength only when the plan has it.
  const withStrength = facts.withStrength ?? strengthTrainingOn(settings);
  const start = firstMondayFor(facts.program, today);
  // Strength is short as well, also when an older start kept it as it was.
  const consent = { calmStart: start, calmLadder: 'gentle' as const, calmStrength: undefined };
  const race = goals.filter((g) => isRace(g) && g.status === 'active' && isPlanned(g, undefined))
    .flatMap((g) => ladderRaceOf(g, true) ?? []).filter((r) => r.date >= start)
    .sort((a, b) => a.date.localeCompare(b.date)).at(0);
  const ladder = raceLadderOf({ ...settings, ...consent }, goals, logs, today);
  const trek = goals.flatMap((g): Trek[] => (isMountainGoal(g) && isUnderWay(g, today) ? [{ date: g.targetDate, oneDay: ONE_DAY_KINDS.has(goalKindOf(g)) && (goalDetailsOf(g).days ?? 1) <= 1, hike: trekDemandOf(g)?.hike.minutes }] : []))
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '')).at(0);
  const toRace = race && planOnceStored(facts, race.date);
  const longest = race && ladder && toRace ? longestBeforeRace({ ladder, program: toRace, templates, days: patternDays(templates, settings, settings.restDay ?? 1), race, goals, today }) : Infinity;
  // A trek that is over leaves only the race, and one without a date counts while it steers the plan.
  if (!ladder || (!trek && !(ladder.hikes?.planned && !ladder.hikes.last))) return { settings: consent, lines: raceLadderLines(start, race, longest, withStrength) };
  const ahead = hikesAhead(facts, ladder, trek?.date);
  const hikes = buildsUp(ahead) ? ahead.hikes : [];
  const trekLines = trekLadderLines(start, ahead.whole ? trek : undefined, hasLongTraining(facts) ? hikes : undefined, parseSessionCap(settings.sessionCap), withStrength, [...ahead.hikes, ...ahead.other]);
  return { settings: consent, lines: [...trekLines, ...raceEarlyLines(start, race, longest)] };
}

/** What a goal brings that joins a ladder that runs: the hikes, or the day of a trail run or triathlon. The ladder you agreed to before it had them comes along, and the proposal says so. */
export function hikesJoin(facts: StartFacts & { goal: TrainingGoal; was?: TrainingGoal }): GentleStart | undefined {
  const { settings, goals, logs, today, goal, was } = facts;
  const others = goals.filter((g) => g.id !== goal.id);
  const trekAhead = (g: TrainingGoal) => isMountainGoal(g) && (isUnderWay(g, today) || (asksForGoal(g) && !g.targetDate && undatedSteers(settings)));
  if (!ladderRuns(facts)) return undefined;
  // What you agreed to later stays.
  const consent = { calmLadder: parseCalmLadder(settings.calmLadder) === 'gentle' ? 'gentle' as const : 'steady' as const };
  const steadyLines = isSteadyLadder(settings.calmLadder) ? [] : inDutch(() => [ladderText.steady]);
  const now = raceLadderOf(settings, goals, logs, today)?.hikes;
  // Only the first trek ahead brings hikes that the plan did not have, and not the date of one that steered without it.
  if (!trekAhead(goal) || (was && trekAhead(was)) || others.some(trekAhead) || (now?.planned && !now.last)) {
    return isOtherRace(goal) && isUnderWay(goal, today) && steadyLines.length > 0 ? { settings: consent, lines: steadyLines } : undefined;
  }
  const start = parseCalmStart(settings.calmStart);
  const ladder = raceLadderOf({ ...settings, ...consent }, [...others, goal], logs, today);
  const comes = !!ladder && hasLongTraining(facts) && buildsUp(hikesAhead({ ...facts, goals: [...others, goal] }, ladder, goal.targetDate));
  return { settings: consent, lines: [...(comes && start ? [hikesJoinLine(start, today)] : []), ...steadyLines] };
}

/** The same yes on a first plan toward a goal that was already there. */
export function withBeginnerStart(setup: FirstPlanSetup, facts: Omit<StartFacts, 'program'>): FirstPlanSetup {
  const stored = { ...facts.settings, ...setup.settings };
  // The first plan also fixes whether a goal without a date steers (storage/planning/horizonPlan.ts).
  const goalWithoutDate = pinGoalWithoutDate(facts.goals, stored, true) ?? stored.goalWithoutDate;
  // The start only brings periods for strength at home, and there every training is the same short one.
  const { calmStrength } = setup.settings;
  const { settings, lines } = beginnerStart({ ...facts, settings: { ...stored, goalWithoutDate }, program: setup.program, withStrength: setup.strategy !== null && !calmStrength && !setup.settings.leavePeriods });
  return { ...setup, settings: { ...setup.settings, ...settings, calmStrength }, lines: [...setup.lines, ...lines], text: { ...setup.text, tail: [...setup.text.tail, ...lines] } };
}
