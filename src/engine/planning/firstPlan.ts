// Turns the answers of the first questions into what the planning already reads: a goal or a direction, the shape
// of the week, the available days and a strength block. It is no second planner: the ordinary planning run
// calculates the plan, and it comes as a proposal with "Akkoord". Without answers nothing is planned.

import { isTemplatePlannable, templateSport, type EnabledSports, type WeekShape } from '../history/sports';
import { REST_DAY_COPY, type RestDayMode } from '../../data/restDayCopy';
import type { Program } from '../../models/program';
import type { GoalMilestone, TrainingGoal } from '../../models/goals';
import type { SessionLog, SessionTemplate } from '../../models/training';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import type { Weekday } from '../../models/goalEngineConfig';
import { buildObjective, buildProgram } from '../../data/defaultProgram';
import { WEEKS_BEFORE_HIKES } from '../../data/trekLadder';
import { addDays, formatDateNL, longDayNL, mondayOfWeek } from '../../utils/dates';
import { joinNL } from '../../utils/joinNL';
import { makeId } from '../../utils/id';
import { goalDateProblem } from '../goals/goalDate';
import { buildDefaultStrengthProgramStrategy, buildMarathonGoal, migrateGr5ObjectiveData } from '../goals/goalMigration';
import { isRaceGoal } from '../running/raceBlock';
import { directionSwaps, layoutPhases, patternForWeek, PHASE_WAVE } from './programLayout';
import { beginnerHikeWeeks, progressionTarget } from './programProgression';
import type { RestWeekday } from '../week/restDay';
import { mainGoal } from '../goals/mainGoal';
import { adviceDays, chooseWeekShape, isStrengthTemplateId, type StartGoalKind } from '../week/weekShape';
import { DIRECTIONS, type DirectionId } from '../../data/directions';
import { directionChangeLines } from '../goals/directionChange';
import { programDirection } from '../goals/directionPlan';
import { budgetFor } from '../week/weekBudget';
import { countOptions, type YourWeekInputs } from '../week/yourWeek';
import { raceEarlyLines, raceLadderLines, trekEarlyLines, trekLadderLines, type CalmLadder } from '../today/calmStart';
import { ladderRaceOf } from '../running/ladderRaces';
import { programRunBuild } from '../running/runGrowth';
import { asksThirdRun } from '../running/thirdRun';
import { LONG_RUN_WAVE, ownRunFor, ownRunUnknown, RUN_NOW_MINUTES, type RunNow } from '../running/ownRunStart';
import { goalRunway, goalRunwayLine, longestFor } from '../goals/goalRunway';
import { weekendStepFor } from './weekendHikes';
import { longestBeforeRace } from './longestBeforeRace';
import { parseStrengthStart, programFills, strengthStartFor, withStrengthStart, type StrengthStart } from './strengthStart';
import { inDutch } from '../../text/language';
import { strengthStartText } from '../../text/strengthStart';
import { weekText } from '../../text/week';
import { ladderText } from '../../text/ladder';
import { startText } from '../../text/start';
import { parseSessionCap, SESSION_CAP_OPTIONS, type SessionCap } from './sessionCap';
import { beginnerStartLine, beginnerWeekOneLine, isBeginnerStart, LADDER_CONSENT, walkJogLineFor } from './beginnerStart';
import { kindForShelter, SHELTER_ADVICE, type TrekShelter } from '../route/trekShelter';
import { hikeCounts, hikeMinutes, homeLines, homeStrength, painLine, runLines, runMinutes, startComplaint, withTrekDay, type NowAnswers, type StartComplaint } from './startNow';
import type { SaidRaceTime } from '../running/saidRaceTime';
import type { LeavePeriod } from '../../models/leave';
import type { StrengthLevel } from '../../data/goalGrowth';
import type { LevelEntry } from '../forge/program/strengthSettings/levelHistory';

export type StartRace = '5k' | '10k' | 'half' | 'full';

export const RACE_OPTIONS: { id: StartRace; label: string; km: number }[] = [
  { id: '5k', label: '5 kilometer', km: 5 },
  { id: '10k', label: '10 kilometer', km: 10 },
  { id: 'half', label: 'Halve marathon', km: 21.1 },
  { id: 'full', label: 'Hele marathon', km: 42.2 },
];
const raceKmOf = (race: StartRace | undefined): number => RACE_OPTIONS.find((o) => o.id === race)?.km ?? 0;

/** What you train for, in the order of the first question. The words are in text/start. */
export const START_GOALS: readonly StartGoalKind[] = ['race', 'trek', 'stronger', 'improve', 'fit', 'easy'];

export const isDirectionKind = (goal: StartGoalKind): boolean => goal !== 'trek' && goal !== 'race';
// The answer 'fit' is the direction 'maintain'.
function directionOfStart(goal: StartGoalKind): DirectionId | undefined {
  if (!isDirectionKind(goal)) return undefined;
  return goal === 'fit' ? 'maintain' : (goal as DirectionId);
}

export type StartStep = 'goal' | 'race' | 'shelter' | 'trekDay' | 'date' | 'begin' | 'days' | 'time' | 'strength' | 'strengthPlace' | 'strengthExperience' | 'beginner' | 'hikeNow' | 'raceTime' | 'pain';

/** The questions that come from other answers. */
export interface StartAsks {
  /** With strength: where you do it and how long you have done it. The second only for a gym, where it sets the weights. */
  strength?: boolean;
  place?: StartAnswers['strengthPlace'];
  /** Who starts with walking and jogging has no time to give, and gets the small hikes of a beginner. */
  walks?: boolean;
  /** The trek is so near that what you hike now still counts. */
  hikes?: boolean;
}

/** The questions for this answer, in order. The beginner question is left out when your history already answers it. */
export function startSteps(goal: StartGoalKind, hasGoal = false, hasHistory = false, asks: StartAsks = {}): StartStep[] {
  const strength: StartStep[] = ['strength', ...(asks.strength ? ['strengthPlace' as const, ...(asks.place === 'home' ? [] : ['strengthExperience' as const])] : [])];
  // A goal that already exists stays as it is: only the week is asked.
  if (hasGoal) return ['begin', 'days', 'time', ...strength, 'pain'];
  return [
    'goal',
    ...(goal === 'race' ? (['race', 'date'] as StartStep[]) : []),
    ...(goal === 'trek' ? (['shelter', 'trekDay', 'date'] as StartStep[]) : []),
    'begin', 'days', 'time', ...strength,
    ...(!hasHistory ? (['beginner'] as StartStep[]) : []),
    ...(goal === 'trek' && !asks.walks && asks.hikes ? (['hikeNow'] as StartStep[]) : []),
    ...(goal === 'race' && !asks.walks ? (['raceTime'] as StartStep[]) : []),
    'pain',
  ];
}

/**
 * No total: how many questions come depends on the answers, so a total would change on the way.
 */
export function stepCounter(index: number): string {
  return `Vraag ${index + 1}`;
}

/** A tap this soon after a new question does not count, or a double tap on "Volgende" skips the next question. */
export const STEP_TAP_GUARD_MS = 400;

export function tapTooSoon(stepShownAt: number, now: number): boolean {
  return now - stepShownAt < STEP_TAP_GUARD_MS;
}

export interface StartAnswers extends NowAnswers {
  goal: StartGoalKind;
  race: StartRace;
  // Only for a trek. Empty is the advice.
  shelter?: TrekShelter;
  // May be empty.
  goalDate?: string;
  // The Monday you begin on, when that is next week. Empty is this week.
  startOn?: string;
  daysPerWeek: number;
  // 1 is Monday, 7 is Sunday. Empty is no preference: then every day may be used.
  allowedDays: number[];
  strength: boolean;
  // Only for "Sterker worden".
  strengthSessions?: number;
  // Undefined when it was not asked, and then the logs decide.
  beginner?: boolean;
  // Which of the answers you tapped, for the mark on that question. The plan reads only `beginner`.
  regular?: 'regular' | 'fresh' | 'back';
  // Only toward a race, and only when you train: what you run now. It stands on the same question as `beginner`.
  running?: RunNow;
  // The questions with a tap of yours. Before it nothing is marked, because a mark looks like advice.
  tapped?: Partial<Record<'goal' | 'race' | 'begin' | 'days' | 'notRunning', true>>;
  // Minutes per training; empty or 0 is no fixed limit, the advice.
  sessionCap?: number;
  // Empty is "Niet nu", and then no level is stored. Apart from `beginner`: neither answer fills in the other.
  strengthExperience?: StrengthLevel;
}

export const STRENGTH_EXPERIENCE_CHOICES: { level: StrengthLevel; label: string; note: string }[] = [
  { level: 'beginner', label: 'Nog weinig', note: 'Minder dan een halfjaar regelmatig.' },
  { level: 'gevorderd', label: 'Een tijd', note: 'Een halfjaar tot twee jaar.' },
  { level: 'ervaren', label: 'Jaren', note: 'Langer dan twee jaar, zonder lange pauzes.' },
];

/** Toward a race walking and jogging come first for who does not run yet, also for who does another sport. */
export const startsWalking = ({ beginner, running }: Pick<StartAnswers, 'beginner' | 'running'>): boolean => beginner === true || running === 'none';

// 0 is "Geen vaste grens", the advice.
export const SESSION_CAP_CHOICES: { minutes: number; label: string; note?: string }[] = [
  { minutes: 0, label: 'Geen vaste grens', note: 'De training is zo lang als je doel vraagt.' },
  ...SESSION_CAP_OPTIONS.map((m) => ({ minutes: m, label: `Hoogstens ${m} minuten` })),
];

export const STRONGER_SESSIONS = [2, 3, 4];
export const STRONGER_ADVICE = 3;
// The highest number of training days in the first weeks of a beginner.
const BEGINNER_MAX_DAYS = 4;

/** The advice as the starting point: the week that fits the goal, no preference for days, with strength. */
export function defaultAnswers(goal: StartGoalKind = 'trek'): StartAnswers {
  return { goal, race: 'half', daysPerWeek: adviceDays(goal).days, allowedDays: [], strength: true, ...(goal === 'stronger' ? { strengthSessions: STRONGER_ADVICE } : {}) };
}

export function startDateProblem(answers: Pick<StartAnswers, 'goal' | 'goalDate'>, today: string): string | undefined {
  if (isDirectionKind(answers.goal)) return undefined;
  return goalDateProblem(answers.goalDate, today);
}

const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];

const nextMonday = (today: string): string => addDays(mondayOfWeek(today), 7);

/** Whether a plan toward these days can still begin next week: that week has to be over before the first of them. */
export const canStartNextWeek = (goalDays: readonly (string | undefined)[], today: string): boolean =>
  goalDays.every((d) => !d || d < today || d >= addDays(nextMonday(today), 7));

/** The Monday of the first week. An answer of an earlier week, or one that a new goal date overtook, is this week. */
export const startMonday = (answers: Pick<StartAnswers, 'startOn' | 'goalDate'>, today: string): string =>
  (answers.startOn === nextMonday(today) && canStartNextWeek([answers.goalDate], today) ? answers.startOn : mondayOfWeek(today));

const WEEKDAY_KEYS: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const WEEKDAY_NAMES = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'];
export const WEEKDAY_SHORT = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'];

export interface FirstPlanSetup {
  title: string;
  program: Program;
  goals: TrainingGoal[];
  milestones: GoalMilestone[];
  settings: {
    weekShape: WeekShape; restDay: RestWeekday; marathonRaceType?: 'half' | 'full'; marathonTargetDate?: string; marathonTargetTimeMinutes?: number;
    // Without a goal: the direction, the Monday it starts and the answer to the beginner question.
    direction?: DirectionId; directionStart?: string; beginnerStart?: 'ja' | 'nee'; beginnerBuild?: 'licht'; beginnerLadder?: 'agreed';
    // The answers that set a setting which also has an advice.
    startChoices: { beginnerStart?: 'ja' | 'nee' };
    // The key is always there, also undefined: a new start without that answer clears an old calm start.
    calmStart: string | undefined;
    // Toward a race or a trek. Always there too.
    calmLadder: CalmLadder | undefined;
    // Always there too: a new start replaces what an older one said about strength.
    calmStrength: 'full' | undefined;
    // Always there too: a new start without a limit clears an old one.
    sessionCap: SessionCap | undefined;
    strengthStart: StrengthStart | undefined;
    // Only when you gave a time.
    saidRaceTime?: SaidRaceTime;
    // Only for strength at home: your periods, with the one without a gym.
    leavePeriods?: LeavePeriod[];
  };
  // Only with strength and an answer to the experience question. The caller adds it to the level history after
  // "Akkoord".
  levelEntry?: LevelEntry;
  allowedDays: Weekday[];
  strategy: StrengthProgramStrategy | null;
  // Calculated from the shape of the week. The proposal makes them again with `text`, from the week of the plan
  // itself.
  lines: string[];
  // What those sentences need besides the week of the plan.
  text: FirstPlanText;
  // The number of trainings per week as it became, which can differ from what you asked.
  count: number;
}

function raceGoal(answers: StartAnswers, now: string): { goal: TrainingGoal; marathon?: 'half' | 'full' } {
  if (answers.race === 'half' || answers.race === 'full') {
    const goal = buildMarathonGoal(answers.race, answers.goalDate, answers.goalMinutes)!;
    return { goal, marathon: answers.race };
  }
  const option = RACE_OPTIONS.find((o) => o.id === answers.race)!;
  const base = {
    id: makeId('goal'),
    name: option.label,
    requirements: [{ id: makeId('req'), kind: 'distance' as const, scope: 'SINGLE_EVENT' as const, target: { amount: option.km, unit: 'km' as const }, discipline: 'running' },
      ...(answers.goalMinutes ? [{ id: makeId('req'), kind: 'targetTime' as const, scope: 'SINGLE_EVENT' as const, target: { amount: answers.goalMinutes, unit: 'min' as const }, discipline: 'running' }] : [])],
    createdAt: now,
    updatedAt: now,
  };
  const goal: TrainingGoal = answers.goalDate ? { ...base, status: 'active', targetDate: answers.goalDate } : { ...base, status: 'paused' };
  return { goal };
}

const LAST_STEP_ID = 'ms_gr5_klaar';

function trekGoal(answers: StartAnswers, now: string): { goal: TrainingGoal; milestones: GoalMilestone[] } {
  // The same goal and ladder as the default program; only the date is yours. The kind and the shelter follow your
  // answer, so that the header of the goal, the packing list and the trip planner tell the same story.
  const objective = { ...buildObjective(), ...(answers.goalDate ? { targetDate: answers.goalDate } : {}) };
  const { goal, milestones } = migrateGr5ObjectiveData(objective, []);
  const shelter = answers.shelter ?? SHELTER_ADVICE;
  // With a day you chose it is a trek of your own, and not the GR5 of the default program.
  const own = answers.trekDay ? inDutch(() => startText.trekDay) : undefined;
  return { goal: withTrekDay({ ...goal, ...(own ? { name: own.name } : {}), kind: kindForShelter(shelter), details: { ...(goal.details ?? {}), shelter, shelterChosen: true }, createdAt: now, updatedAt: now }, answers, shelter), milestones: own ? milestones.map((m) => (m.id === LAST_STEP_ID ? { ...m, title: own.ready } : m)) : milestones };
}

const SHELTER_LINE: Record<TrekShelter, string> = { tent: 'met tent', hut: 'in hutten', both: 'in hutten en met tent' };

function goalLine(answers: StartAnswers): string {
  const when = answers.goalDate ? ` op ${formatDateNL(answers.goalDate)}` : ' (nog zonder datum)';
  if (answers.goal === 'trek') return `Doel: een meerdaagse tocht met rugzak${when}, ${SHELTER_LINE[answers.shelter ?? SHELTER_ADVICE]}.`;
  if (answers.goal === 'race') return `Doel: ${RACE_OPTIONS.find((o) => o.id === answers.race)!.label.toLowerCase()}${when}.`;
  return 'Geen doel met een datum, wel een richting.';
}

// The weekly prescription adjusts the later weeks to your goal at every opening, so the proposal says that
// beforehand.
export const FOLLOW_WEEKS_LINE = 'Na volgende week past je weekplan zich elke week aan je doel aan. Je krijgt een melding als er iets verandert.';

export function kindOfExistingGoals(goals: TrainingGoal[], milestones: GoalMilestone[]): StartGoalKind {
  if (mainGoal(goals, milestones, 'live')) return 'trek';
  if (goals.filter((g) => g.status !== 'archived').some(isRaceGoal)) return 'race';
  return 'fit';
}

const holdsRun = (ids: readonly string[], byId: ReadonlyMap<string, SessionTemplate>): boolean =>
  ids.some((id) => { const t = byId.get(id); return !!t && templateSport(t) === 'running'; });

// What the week of a direction holds, read from its rows.
function weekHolds(ids: readonly string[], byId: ReadonlyMap<string, SessionTemplate>): string {
  const strength = ids.some((id) => byId.get(id)?.type === 'strength');
  const run = holdsRun(ids, byId);
  const key = strength ? (run ? 'both' as const : 'strength' as const) : run ? 'run' as const : undefined;
  return key ? `${inDutch(() => ladderText.weekHolds[key])} ` : '';
}

/**
 * `existing`: goals are there already, so none is made and the week follows their kind. `known`: your logs and your
 * stored choice, so that the proposal names the beginner start exactly when the planning will choose it. Without an
 * answer the stored choice stays.
 */
export function buildFirstPlan(answers: StartAnswers, ordinary: SessionTemplate[], today: string, nowIso: string = new Date().toISOString(), existing?: { kind: StartGoalKind }, known: { logs?: readonly SessionLog[]; beginnerStart?: unknown; strengthStart?: unknown; strengthModel?: unknown; ownAmounts?: boolean; leavePeriods?: readonly LeavePeriod[]; budget?: BudgetSettings; from?: string } = {}): FirstPlanSetup {
  // The proposal already names the trainings of the light start.
  const logs = known.logs ?? [];
  const storedStart = parseStrengthStart(known.strengthStart);
  const strengthStart = strengthStartFor(answers, storedStart, logs, today);
  const templates = withStrengthStart(ordinary, strengthStart, logs, programFills(known.strengthModel));
  const light = answers.strength && templates.some((t) => t.startStage);
  answers = { ...answers, ...(existing ? { goal: existing.kind } : {}), allowedDays: answers.allowedDays.length > 0 ? answers.allowedDays : ALL_DAYS };
  const direction = existing ? undefined : directionOfStart(answers.goal);
  const beginnerCap = direction && answers.beginner === true && answers.daysPerWeek > BEGINNER_MAX_DAYS;
  const running = answers.goal === 'race' ? answers.running : undefined;
  // Who starts with walking and jogging gets the hikes of a beginner, whatever an earlier answer said.
  const hiked = startsWalking(answers) || !hikeCounts(answers.goalDate, today) ? 0 : hikeMinutes(answers.hikeNow);
  // Your own kilometres say more than the answer they stand for.
  const ownMinutes = running && running !== 'none' ? runMinutes(answers.longestKm) : undefined;
  // Three days of running before a second strength training, for who runs a lot already and for a longer race. Not on
  // the ladder of walking and jogging, where a third day would only be a walk, and not when we do not know what you run.
  const longerRace = !existing && running !== undefined && !startsWalking(answers) && asksThirdRun(raceKmOf(answers.race));
  const strengthSessions = answers.goal === 'stronger' ? (answers.strengthSessions ?? STRONGER_ADVICE) : answers.goal === 'easy' ? DIRECTIONS.easy.strength.value : running === 'long' || longerRace ? 1 : undefined;
  const week = chooseWeekShape(templates, {
    goal: answers.goal, daysPerWeek: beginnerCap ? BEGINNER_MAX_DAYS : answers.daysPerWeek, allowedDays: answers.allowedDays, strength: answers.strength,
    ...(strengthSessions !== undefined ? { strengthSessions } : {}), wholeBody: running === 'long' || longerRace,
  });

  let goals: TrainingGoal[] = [];
  let milestones: GoalMilestone[] = [];
  let marathon: 'half' | 'full' | undefined;
  if (existing) {
    // Nothing to make: the plan is laid out toward the goals that exist.
  } else if (answers.goal === 'trek') {
    const t = trekGoal(answers, nowIso);
    goals = [t.goal];
    milestones = t.milestones;
  } else if (answers.goal === 'race') {
    // No time for who starts with walking and jogging.
    const r = raceGoal(startsWalking(answers) ? { ...answers, goalMinutes: undefined } : answers, nowIso);
    goals = [r.goal];
    marathon = r.marathon;
  }

  // The program starts this week, or next Monday when you chose that. Without a goal date come the ordinary phases and then maintenance.
  const base = buildProgram();
  const startDate = startMonday(answers, today);
  const begins = startDate > today ? startDate : undefined;
  const anchor = !existing && answers.goal === 'trek' && answers.goalDate && answers.goalDate > today ? answers.goalDate : undefined;
  // With a direction the neutral waves, as the planning run does afterwards.
  // Your answer decides, and without one your logs.
  const beginnerAnswer = direction && answers.beginner !== undefined ? (answers.beginner ? 'ja' as const : 'nee' as const) : undefined;
  const beginner = !!direction && isBeginnerStart(beginnerAnswer ?? known.beginnerStart, logs, startDate);
  // "Rustig aan" already stays short.
  const unknownRun = direction && direction !== 'easy' && !beginner ? ownRunUnknown(logs, today, startDate) : undefined;
  const ownRun = ownRunFor(running, startDate, ownMinutes) ?? unknownRun;
  const program: Program = { ...base, startDate, ...(ownRun ? { ownRun } : {}), ...(running && !startsWalking(answers) && !ownRun ? { hourRunFrom: startDate } : {}), ...(answers.goal === 'trek' ? { weekendStep: weekendStepFor(logs, today, startDate, hiked) } : {}), phases: layoutPhases(startDate, anchor, today, undefined, { free: !!direction, ...(direction ? { waveStart: startDate } : {}) }) };
  // With a goal and "Ja" on the beginner question, the first weeks are calm.
  const calm = !direction && !existing && startsWalking({ beginner: answers.beginner, running });
  // With a goal the calm start is the whole ladder of walking and jogging, and toward a trek the hikes after it.
  const ladder = calm && (answers.goal === 'race' || answers.goal === 'trek');
  // Who does not run yet but has lifted for a while keeps the strength training they are used to.
  const calmStrength = running === 'none' && (answers.strengthExperience === 'gevorderd' || answers.strengthExperience === 'ervaren') ? 'full' as const : undefined;
  const strengthIds = week.kept.filter(isStrengthTemplateId);
  const asksHome = answers.strengthPlace === 'home' && strengthIds.length > 0;
  const home = asksHome ? homeStrength(startDate, known.leavePeriods ?? [], makeId('leave')) : undefined;
  // At home every strength training is the same short one, so what a start in the gym means goes unsaid.
  const gentleStrength = answers.strength && !light && !calmStrength && !home;
  const sessionCap = parseSessionCap(answers.sessionCap);
  const hikes = ladder && answers.goal === 'trek' && week.kept.includes('tpl_long_run')
    ? beginnerHikeWeeks(program, { start: startDate, races: [], hikes: { trekDays: [], planned: true, periods: [{ from: addDays(startDate, 7 * WEEKS_BEFORE_HIKES.value) }] } }, sessionCap ?? 0).flatMap((h) => h ?? [])
    : [];
  const race = ladder ? goals.map((g) => ladderRaceOf(g)).find((r) => r) : undefined;
  const longest = race
    ? longestBeforeRace({ ladder: { start: startDate, races: [race], steady: true, gentle: true }, program: { ...program, phases: layoutPhases(startDate, anchor, race.date), runBuild: programRunBuild(goals, undefined, today, undefined, true, true) }, templates, days: new Map(week.kept.map((id) => [id, week.shape.days[id] ?? 1])), race, goals, today })
    : 0;
  // The lines of the ladder. What a race or a trek too early for it means is a warning, and goes to the top.
  const [ladderLines, warnings] = !ladder ? [[], []]
    : answers.goal === 'race' ? [raceLadderLines(startDate, race, longest, gentleStrength), raceEarlyLines(startDate, race, longest)]
    : [trekLadderLines(startDate, { date: anchor }, hikes, sessionCap, gentleStrength), trekEarlyLines(startDate, { date: anchor }, hikes, sessionCap)];
  const calmLines = ladderLines.filter((l) => !warnings.includes(l));
  // Who does not get the ladder can still have too little time.
  const goal = goals.at(0);
  const kind = goal && !ladder ? (answers.goal === 'trek' ? kindForShelter(answers.shelter ?? SHELTER_ADVICE) : 'run_race' as const) : undefined;
  const logged = kind && longestFor(kind, logs, today);
  const said = ownMinutes ?? (running && RUN_NOW_MINUTES[running]) ?? (answers.goal === 'trek' ? hiked : undefined);
  const longestNow = said ? { ...logged, minutes: Math.max(said, logged?.minutes ?? 0) } : logged;
  const tooSoon = kind ? goalRunwayLine(goalRunway({ kind, details: kind === 'run_race' ? { distanceKm: RACE_OPTIONS.find((o) => o.id === answers.race)?.km } : answers.trekDay ? goal?.details : {}, date: answers.goalDate, today, longest: longestNow })) : [];

  const strategy: StrengthProgramStrategy | null = answers.strength && strengthIds.length > 0
    ? { ...buildDefaultStrengthProgramStrategy(today), startDate: begins ?? today, sessionsPerWeek: strengthIds.length, sessionTemplateIds: strengthIds, splitType: strengthIds.length === 1 ? 'full_body' : 'upper_lower' }
    : null;

  // With how many days the strength of the direction does fit: the same choice of week with one day more, until it
  // fits or the days run out.
  const budgetStrength = direction ? budgetFor(direction).strength : 0;
  const daysCap = Math.min(direction && answers.beginner === true ? BEGINNER_MAX_DAYS : 6, answers.allowedDays.length);
  let fitsWith: number | undefined;
  // When you chose less strength than the direction asks for, an extra day does not help, so no number is named.
  if (direction && answers.strength && !(strengthSessions !== undefined && strengthSessions < budgetStrength)) {
    for (let d = week.count + 1; d <= daysCap && fitsWith === undefined; d++) {
      const more = chooseWeekShape(templates, { goal: answers.goal, daysPerWeek: d, allowedDays: answers.allowedDays, strength: true, ...(strengthSessions !== undefined ? { strengthSessions } : {}) });
      if (more.count === d && more.kept.filter(isStrengthTemplateId).length >= budgetStrength) fitsWith = d;
    }
  }
  const byId = new Map(templates.map((t) => [t.id, t]));
  const complaint = startComplaint(answers.pain, today);
  const text: FirstPlanText = {
    head: [existing ? 'Je doel blijft zoals het is.' : goalLine(answers), ...(begins ? [inDutch(() => startText.begin.chosen(longDayNL(begins)))] : []), ...warnings, ...tooSoon],
    ...(warnings.length + tooSoon.length > 0 ? { saysTooSoon: true as const } : {}),
    ...(direction ? { direction, strengthOn: answers.strength, days: week.count, runs: holdsRun(week.kept, byId), ...(fitsWith !== undefined ? { fitsWith } : {}) } : {}),
    restDay: week.restDay,
    ...(complaint ? { pain: complaint, starts: startDate } : {}),
    tail: [
      // Each fact once: a note about the week can already say that it is without strength.
      strategy ? 'Met krachttraining.' : week.notes.some((n) => n.startsWith('Zonder krachttraining')) ? '' : 'Zonder krachttraining.',
      ...(strategy && light && !home ? [inDutch(() => (strengthStart !== storedStart ? strengthStartText.proposal : strengthStart?.heavier ? strengthStartText.goesOnLast : strengthStartText.goesOn))] : []),
      ...(strategy && !strengthStart && !home && ordinary.some((t) => t.startStage) ? [inDutch(() => strengthStartText.ends)] : []),
      ...(beginnerCap ? [`Je begint met hoogstens ${BEGINNER_MAX_DAYS} dagen per week.`] : []),
      ...(beginner && direction !== 'easy' ? [beginnerStartLine(startDate, startDate) ?? ''] : []),
      // The very light start belongs to this "Akkoord", so the proposal has to say it.
      ...(beginner ? [walkJogLineFor(week.kept) ?? '', beginnerWeekOneLine(home ? week.kept.filter((id) => !isStrengthTemplateId(id)) : week.kept) ?? ''] : []),
      ...calmLines,
      ...(answers.goal === 'race' && !existing && !startsWalking(answers) ? runLines(answers, raceKmOf(answers.race), answers.goalDate, today) : []),
      ...((running === 'long' || longerRace) && strengthIds.length === 1 && week.count === 4 ? inDutch(() => [running === 'long' ? ladderText.running.oneStrength : ladderText.running.thirdRun]) : []),
      // With an amount of your own the minutes differ from the bare step, so the line would name other ones than Week.
      ...(known.ownAmounts ? [] : ownRunLines(direction && unknownRun ? withDirection(program, direction, week, templates, logs, today, known.budget) : program, templates, week.shape.days, { cap: sessionCap, race: answers.goalDate, from: begins ?? known.from ?? today, sports: known.budget?.enabledSports, unknown: !!unknownRun })),
      ...homeLines({ asked: asksHome, home, sessions: strengthIds.length, today }),
      ...(sessionCap ? [`Elke training hoogstens ${sessionCap} minuten; een wedstrijd of test blijft zoals hij is.`] : []),
      ...(direction ? [`${weekHolds(week.kept, byId)}Andere sporten die je doet tellen straks gewoon mee.`] : []),
      ...week.notes,
      // The preview shows only the first two weeks, so the proposal says what happens after them.
      ...(answers.goal === 'race' || answers.goal === 'trek' ? [FOLLOW_WEEKS_LINE] : []),
    ].filter(Boolean),
  };
  // Before a preview exists: the week as its shape places it, one row per template on its day.
  const restRow = week.shape.days['tpl_herstel'];
  const shapeRows: FirstWeekRow[] = [
    ...week.kept.map((id) => ({ weekday: week.shape.days[id] ?? 1, name: byId.get(id)?.name ?? id, strength: isStrengthTemplateId(id), rest: byId.get(id)?.type === 'recovery' })),
    ...(restRow ? [{ weekday: restRow, name: byId.get('tpl_herstel')?.name ?? 'tpl_herstel', strength: false, rest: true }] : []),
  ];
  // Without a preview nobody knows which trainings load the spot.
  const lines = [...firstPlanLines(text, shapeRows), ...painLine(complaint, today, startDate, () => false)];
  // "Niet nu" stores nothing.
  const level = answers.strength ? STRENGTH_EXPERIENCE_CHOICES.find((c) => c.level === answers.strengthExperience)?.level : undefined;
  const levelEntry: LevelEntry | undefined = level ? { level, from: today, source: 'profiel' } : undefined;

  return {
    title: 'Zo ziet je eerste week eruit',
    program,
    goals,
    milestones,
    settings: {
      weekShape: week.kept.includes('tpl_full_body') && goals[0] ? { ...week.shape, thirdRunFor: goals[0].id } : week.shape, restDay: week.restDay, ...(marathon ? { marathonRaceType: marathon, marathonTargetDate: answers.goalDate, ...(answers.goalMinutes && !startsWalking(answers) ? { marathonTargetTimeMinutes: answers.goalMinutes } : {}) } : {}),
      ...(direction ? { direction, directionStart: startDate, ...LADDER_CONSENT, ...(beginnerAnswer ? { beginnerStart: beginnerAnswer } : {}) } : {}),
      // A choice you make here is yours and not a deviation from the advice. Always there, also empty: a new start
      // replaces what an earlier start chose.
      startChoices: beginnerAnswer ? { beginnerStart: beginnerAnswer } : {},
      calmStart: calm ? startDate : undefined,
      calmLadder: ladder ? 'gentle' : undefined,
      calmStrength,
      sessionCap,
      strengthStart: strategy ? strengthStart : storedStart,
      ...(answers.goal === 'race' && !existing && answers.recent && !calm ? { saidRaceTime: { ...answers.recent, date: today } } : {}),
      ...(home ? { leavePeriods: home } : {}),
    },
    ...(levelEntry ? { levelEntry } : {}),
    allowedDays: answers.allowedDays.filter((d) => d >= 1 && d <= 7).map((d) => WEEKDAY_KEYS[d - 1]),
    strategy,
    lines,
    text,
    count: week.count,
  };
}

// With a race sooner than this the first three weeks can already be part of its last weeks.
const OWN_RUN_LINE_WEEKS = 6;

/** What of your settings decides the minutes of a week without a goal. */
export type BudgetSettings = Pick<YourWeekInputs['settings'], 'weekBudget' | 'heartRate' | 'heartRateHistory' | 'zoneAnswers'> & { waves?: unknown; enabledSports?: Partial<EnabledSports> };

/** The program with the minutes of its direction, which the planning run puts on it after "Akkoord" (storage/core/databaseHorizon.ts). */
function withDirection(program: Program, id: DirectionId, week: { kept: readonly string[]; shape: WeekShape }, templates: SessionTemplate[], logs: readonly SessionLog[], today: string, budget: BudgetSettings = {}): Program {
  const pattern = templates.filter((t) => week.kept.includes(t.id)).map((t) => ({ ...t, defaultDayOfWeek: week.shape.days[t.id] ?? 1 }));
  return {
    ...program,
    direction: programDirection({
      id, logs, today, settings: { ...budget, directionStart: program.startDate },
      pattern: patternForWeek(pattern, templates, directionSwaps({ id }), PHASE_WAVE).map((s) => s.template),
      countOptions: countOptions(budget, templates, undefined),
    }),
  };
}

/** What your longest run does to the long run of the plan, in the minutes Week shows. Empty without that answer. */
function ownRunLines(program: Program, templates: readonly SessionTemplate[], days: Record<string, number>, { cap, race, from, sports, unknown }: { cap?: number; race?: string; from: string; sports?: Partial<EnabledSports>; unknown: boolean }): string[] {
  const own = program.ownRun;
  const long = templates.find((t) => t.id === 'tpl_long_run' && isTemplatePlannable(t, sports));
  const weekday = days['tpl_long_run'];
  // The weeks before a race are shorter, and the program knows its race only after "Akkoord".
  if (!own || !long || !weekday || (race && race < addDays(own.from, 7 * OWN_RUN_LINE_WEEKS))) return [];
  const minutesIn = (week: number, plan: Program) => Math.min(cap || Infinity, progressionTarget(long, plan, addDays(own.from, 7 * week + weekday - 1))?.minutes ?? 0);
  // Who starts after that day has the first long run in the second week.
  const firstWeek = addDays(own.from, weekday - 1) >= from ? 0 : 1;
  const minutes = [minutesIn(firstWeek, program), minutesIn(2, program)];
  // The minutes of the week, spread over many runs, can already be as short without the mark.
  if (unknown) return minutes[0] && minutes[0] < minutesIn(firstWeek, { ...program, ownRun: undefined }) ? inDutch(() => [ladderText.running.unknown(minutes[0])]) : [];
  if (!minutes[0] || minutes[1] <= minutes[0]) return [];
  return inDutch(() => [own.longest > LONG_RUN_WAVE.heaviest ? ladderText.running.long(minutes[0], minutes[1]) : ladderText.running.short(minutes[0])]);
}

/** Plain data, because the proposal carries it along. */
export interface FirstPlanText {
  // The goal or the direction.
  head: string[];
  /** The head says that the time is short. */
  saysTooSoon?: true;
  // Only without a goal: the direction, whether strength is on, the days you chose and with how many days the
  // budget fits.
  direction?: DirectionId;
  strengthOn?: boolean;
  // False for a week without a run: it then has no minutes to name.
  runs?: boolean;
  days?: number;
  fitsWith?: number;
  // The fixed rest day: Week calls it "Rustdag" when it holds nothing and no other day has a recovery row.
  restDay?: number;
  /** What hurts now, and the Monday you begin: the preview says what it does to the first week. */
  pain?: StartComplaint;
  starts?: string;
  // Strength, the beginner start, and what turned out differently from what you asked.
  tail: string[];
}

/** A row of the week as Week shows it. `rest` is a recovery row, which Week calls "Rustdag"; `walk` a plain walk. */
export interface FirstWeekRow {
  weekday: number;
  name: string;
  strength: boolean;
  rest: boolean;
  walk?: boolean;
}

/**
 * The sentences of the first proposal, from the week of the plan: the days with the names Week shows, and the
 * number of strength trainings Week has. `firstWeekOnly`: not every week is like this one, because the app already
 * had rows of its own, so it is called the first full week.
 */
export function firstPlanLines(text: FirstPlanText, rows: FirstWeekRow[], firstWeekOnly = false, restMode: RestDayMode = 'rest'): string[] {
  const trainings = rows.filter((r) => !r.rest).sort((a, b) => a.weekday - b.weekday);
  const daysOf = (of: FirstWeekRow[]) => [...new Set(of.map((r) => r.weekday))].sort((a, b) => a - b).map((d) => WEEKDAY_NAMES[d - 1]);
  // A plain walk has the type of a recovery row, but Week shows it as a walk and not as the rest day.
  const walkDays = daysOf(rows.filter((r) => r.walk));
  const recovery = daysOf(rows.filter((r) => r.rest && !r.walk));
  const fixedRest = text.restDay !== undefined && !rows.some((r) => r.weekday === text.restDay) ? [WEEKDAY_NAMES[text.restDay - 1]] : [];
  const restDays = recovery.length > 0 ? recovery : fixedRest;
  // An empty fixed rest day is "Rustdag" in Week, whatever you do on a recovery row.
  const restTitle = recovery.length > 0 ? REST_DAY_COPY[restMode].title : REST_DAY_COPY.rest.title;
  const strength = trainings.filter((r) => r.strength).length;
  const dayLine = trainings.map((r) => `${WEEKDAY_NAMES[r.weekday - 1]}: ${r.name}`).join(', ');
  const count = trainings.length;
  const direction = text.direction
    ? directionChangeLines(text.direction, text.strengthOn === false ? { strengthTraining: false } : {}, { strength, ...(text.runs === false ? { runs: false } : {}), ...(text.days !== undefined ? { days: text.days } : {}), ...(text.fitsWith !== undefined ? { fitsWith: text.fitsWith } : {}) }).slice(0, 2)
    : [];
  return [
    ...text.head,
    // The same sentences as the proposal of a direction.
    ...direction,
    firstWeekOnly
      ? `Je eerste volle week: ${count} ${count === 1 ? 'training' : 'trainingen'}${count > 0 ? ` (${dayLine})` : ''}.`
      : `${count} ${count === 1 ? 'training' : 'trainingen'} per week${count > 0 ? ` (${dayLine})` : ''}.`,
    walkDays.length > 0 ? inDutch(() => weekText.alsoWalk(joinNL(walkDays))) : '',
    // The recovery rows, or else the fixed rest day that Week shows on an empty day.
    restDays.length === 0 ? ''
      : restDays.length === 1 ? `${restTitle}: ${restDays[0]}.`
      : `${restTitle}en: ${restDays.slice(0, -1).join(', ')} en ${restDays[restDays.length - 1]}.`,
    ...text.tail,
  ].filter(Boolean);
}
