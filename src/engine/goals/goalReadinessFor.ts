// Which calculation belongs to which goal, in one place, so that two screens never show two numbers for the same
// goal. The change over four weeks (`since`) exists only for a race, "Sterker worden", a day hike and a trail run,
// and only once the goal itself is four weeks old.

import { readSaidRaceTime } from '../running/saidRaceTime';
import type { GoalKindId, TrainingGoal } from '../../models/goals';
import type { SessionLog } from '../../models/training';
import type { TestJudgment } from '../../models/testJudgment';
import { resolveGrowthChoice, resolveLimitMargin } from '../../data/goalGrowth';
import { computeGoalReadiness, readinessInputOf } from './goalReadiness';
import { goalKindOf } from './goalLabels';
import { computeMainGoalReadiness } from './gr5Readiness';
import { computeLimitReadiness } from './limitReadiness';
import { computeRaceReadiness, resolveReadinessWeighting, type RaceReadiness } from './raceReadiness';
import { computeStrengthReadiness } from '../forge/program/strengthReadiness';
import type { SkillGoal, SkillStepProgress } from '../../models/skillGoals';
import { skillLadderById, type SkillLadder, type SkillTest } from '../../data/skillLadders';
import { formatDayMonthNL } from '../../utils/dates';
import { formatNumberNL } from '../../utils/number';
import type { RoleCarrier } from '../planning/templateRoles';
import type { RunHabit } from '../running/raceForecast';
import { ladderState, type LadderProposal } from './skillLadder';
import { clearedSkillSteps, generalBaseline, isGeneralGoal, skillStepMilestones, skillStepName } from './skillGoal';

// How a goal is called in the sentences, such as "die je tocht vraagt".
const GOAL_NAMING: Record<GoalKindId, string> = {
  trek_hut: 'je tocht', trek_tent: 'je tocht', day_hike: 'je bergtocht', mountaineering: 'je bergtocht', run_race: 'je wedstrijd',
  trail: 'je trailrun', bike: 'je fietsdoel', triathlon: 'je triathlon', stronger: 'je krachtdoel', fit: 'je beweegdoel',
};

/** The settings that touch the numbers of a goal. */
export interface ReadinessSettings {
  testJudgments?: TestJudgment[];
  saidRaceTime?: unknown;
  askDoubtTest?: boolean;
  readinessWeighting?: unknown;
  goalGrowth?: unknown;
  limitMargin?: unknown;
}

export interface ReadinessForOptions {
  /**
   * The goal with the milestones. A trek, or a goal without a kind, then counts as on "Je stand"; another kind of
   * main goal gets the calculation of its own kind.
   */
  isMain?: boolean;
  /** Your own templates, so that the check "Klopt dit?" knows them. */
  templates?: Iterable<RoleCarrier>;
  /** For a race: how often you run beside the plan. */
  habit?: RunHabit;
}

/** The milestone calculation is only for a trek in huts or with a tent, and for a goal without a kind. */
export function usesMilestoneReadiness(goal: TrainingGoal): boolean {
  const kind = goalKindOf(goal);
  return kind === undefined || kind === 'trek_hut' || kind === 'trek_tent';
}

export function goalReadinessFor(goal: TrainingGoal, logs: SessionLog[], today: string, settings: ReadinessSettings, options: ReadinessForOptions = {}): RaceReadiness | undefined {
  if (options.isMain && usesMilestoneReadiness(goal)) {
    const readiness = computeMainGoalReadiness(goal.requirements, logs, today);
    return readiness.percent === undefined ? undefined : readiness;
  }
  const input = readinessInputOf(goal);
  if (!input) return undefined;
  const naming = { the: GOAL_NAMING[input.kind], your: GOAL_NAMING[input.kind] };
  const growth = resolveGrowthChoice(settings.goalGrowth);
  const weighting = resolveReadinessWeighting(settings.readinessWeighting);
  if (input.kind === 'run_race') {
    const race = computeRaceReadiness(goal, logs, today, { naming, judgments: settings.testJudgments, ask: settings.askDoubtTest !== false, said: readSaidRaceTime(settings.saidRaceTime), weighting, growth, templates: options.templates, habit: options.habit });
    if (race) return race;
  }
  if (input.kind === 'stronger') {
    const strength = computeStrengthReadiness(goal, logs, today, { naming, weighting, growth });
    if (strength) return strength;
  }
  if (input.kind === 'trail' || input.kind === 'day_hike') {
    const limit = computeLimitReadiness(goal, logs, today, { naming, growth, margin: resolveLimitMargin(settings.limitMargin) });
    if (limit) return limit;
  }
  return computeGoalReadiness(input, logs, today, { naming });
}

// A skill is not a TrainingGoal and gets no percentage: the card shows the ladder as a staircase, the work on your
// current step and one dry line. A step is cleared when a row is stored for it (never rewritten) or when the logs
// show it now.

export interface SkillStepView {
  step: number;
  name: string;
  /** Cleared, the step you work on, or not your turn yet. */
  status: 'cleared' | 'current' | 'ahead';
  clearedDate?: string;
  target: boolean;
}

export interface SkillReadiness {
  goalId: string;
  ladderId: string;
  ladderName: string;
  targetStep: number;
  targetName: string;
  /** From step 1 up to and including the target step. */
  steps: SkillStepView[];
  /** The step from ladderState, or null without a training on this ladder. */
  current: number | null;
  reached: boolean;
  /** What you train now, and the test. */
  work: string;
  /** One dry line, never a judgement on the goal. */
  line: string;
  /**
   * For under the dots: the step of the step proposal, otherwise the one after your current step. Left out when you
   * work on the target step or have cleared it, because `line` says so then.
   */
  nextName?: string;
}

function testText(test: SkillTest): string {
  if (test.kind === 'hold') return `${test.sets} keer ${test.seconds} seconden`;
  return `${test.sets} keer ${test.reps}${test.addedKg !== undefined ? ` met ${formatNumberNL(test.addedKg)} kg erbij` : ''}`;
}

export function skillReadinessFor(goal: SkillGoal, logs: readonly SessionLog[], today: string, progress: readonly SkillStepProgress[]): SkillReadiness | undefined {
  // A general goal has its own calculation (generalReadinessFor).
  if (goal.general) return undefined;
  const ladder = skillLadderById(goal.ladderId);
  const milestones = skillStepMilestones(goal);
  if (!ladder || milestones.length === 0) return undefined;
  const state = ladderState(ladder, logs, today);
  const derived = clearedSkillSteps(ladder, logs, today);
  const stored = new Map<number, string>();
  for (const p of progress) if (p.goalId === goal.id && !stored.has(p.step)) stored.set(p.step, p.clearedDate);
  const targetStep = milestones.length;
  const firstOpen = milestones.find((m) => !stored.has(m.step) && !derived.has(m.step))?.step;
  const steps: SkillStepView[] = milestones.map((m) => {
    const date = stored.get(m.step) ?? derived.get(m.step);
    const status = date ? 'cleared' : m.step === firstOpen ? 'current' : 'ahead';
    return { step: m.step, name: skillStepName(ladder, m.step), status, ...(date ? { clearedDate: date } : {}), target: m.step === targetStep };
  });
  const targetName = skillStepName(ladder, targetStep);
  const reached = firstOpen === undefined;
  const open = steps.filter((s) => s.status !== 'cleared').length;

  // Without a training in the logs but with stored steps (from a backup, for example) it starts at the first open
  // step, so that the staircase and the work say the same.
  const start = firstOpen ?? 1;
  const anyCleared = steps.some((s) => s.status === 'cleared');
  const work = state.current === null
    ? `Begin bij ${skillStepName(ladder, start)}. Toets: ${testText(ladder.steps[start - 1].test)}.`
    : `Nu: ${skillStepName(ladder, state.current)}. Toets: ${testText(ladder.steps[state.current - 1].test)}.`;
  let line: string;
  if (reached) line = `Doelstap gehaald op ${formatDayMonthNL(steps[targetStep - 1].clearedDate!)}.`;
  else if (state.current === null && !anyCleared) line = 'Nog geen training op deze ladder.';
  else if (state.proposal) line = proposalLine(ladder, state.proposal);
  else line = open === 1 ? 'Je werkt aan je doelstap.' : `Nog ${open} stappen tot ${targetName}.`;

  // A lighter proposal, or not started yet: no next step, because `line` says it below the row.
  const nextStep = firstOpen === undefined || state.proposal?.kind === 'lighter' || (state.current === null && !anyCleared) ? undefined
    : state.proposal?.kind === 'harder' ? state.proposal.step : firstOpen < targetStep ? firstOpen + 1 : undefined;
  const nextName = nextStep === undefined ? undefined : skillStepName(ladder, nextStep);
  return { goalId: goal.id, ladderId: ladder.id, ladderName: ladder.name, targetStep, targetName, steps, current: state.current, reached, work, line, ...(nextName ? { nextName } : {}) };
}

// The same sentence for a skill and for a ladder of the general goal.
function proposalLine(ladder: SkillLadder, proposal: LadderProposal): string {
  return proposal.kind === 'harder'
    ? `Toets gehaald. Volgende stap: ${skillStepName(ladder, proposal.step)}.`
    : `Drie trainingen onder de onderkant. Lichtere stap: ${skillStepName(ladder, proposal.step)}.`;
}

// The general goal follows five basic ladders: the work and one line per ladder, and one sentence on how many stand a
// step higher than at the start (generalBaseline). No percentage and no "x van y". A ladder that later drops below
// its baseline just no longer counts as higher.

interface GeneralLadderRow {
  ladderId: string;
  ladderName: string;
  /** ladderState.current */
  current: number | null;
  /** The ladder is in one of your strength trainings (planStartSteps). */
  inPlan: boolean;
  /** `current` is above generalBaseline. */
  higher: boolean;
  work: string;
  line: string;
  /**
   * The whole ladder. `cleared` here means below your current step, not a passed test: it is derived for the screen
   * and stored nowhere. A general goal has no target step, so `target` is always false.
   */
  steps: SkillStepView[];
  /**
   * The step of the step proposal, otherwise the one above your current step. Left out without a training or on the
   * highest step.
   */
  nextName?: string;
}

export interface GeneralReadiness {
  goalId: string;
  startDate: string;
  rows: GeneralLadderRow[];
  higher: number;
  line: string;
}

/**
 * `starts` is the result of planStartSteps. A ladder that this version does not know is skipped and stays in the
 * goal.
 */
export function generalReadinessFor(goal: SkillGoal, logs: readonly SessionLog[], today: string, starts?: ReadonlyMap<string, number>): GeneralReadiness | undefined {
  if (!isGeneralGoal(goal) || !goal.general) return undefined;
  const { ladderIds, startDate } = goal.general;
  const rows: GeneralLadderRow[] = [];
  for (const id of new Set(ladderIds)) {
    const ladder = typeof id === 'string' ? skillLadderById(id) : undefined;
    if (!ladder) continue;
    const state = ladderState(ladder, logs, today);
    const inPlan = starts?.has(ladder.id) ?? false;
    const base = generalBaseline(goal, ladder, logs, today);
    const higher = state.current !== null && base !== undefined && state.current > base;
    let work: string;
    let line: string;
    if (state.current === null) {
      const start = Math.min(Math.max(1, starts?.get(ladder.id) ?? 1), ladder.steps.length);
      work = `Begin bij ${skillStepName(ladder, start)}.`;
      line = inPlan ? 'Nog geen training gelogd.' : 'Staat nog niet in je trainingen.';
    } else {
      work = `Stap ${state.current}: ${skillStepName(ladder, state.current)}.`;
      if (state.proposal) line = proposalLine(ladder, state.proposal);
      else if (state.passed && state.current === ladder.steps.length) line = 'Toets gehaald op de hoogste stap.';
      else line = `Toets: ${testText(ladder.steps[state.current - 1].test)}.`;
    }
    const cur = state.current;
    const steps: SkillStepView[] = ladder.steps.map((_, i) => ({
      step: i + 1,
      name: skillStepName(ladder, i + 1),
      status: cur === null || i + 1 > cur ? 'ahead' : i + 1 === cur ? 'current' : 'cleared',
      target: false,
    }));
    // A lighter proposal stands as `line` below the row, never as the next step.
    const nextStep = cur === null || state.proposal?.kind === 'lighter' ? undefined : state.proposal ? state.proposal.step : cur < ladder.steps.length ? cur + 1 : undefined;
    const nextName = nextStep === undefined ? undefined : skillStepName(ladder, nextStep);
    rows.push({ ladderId: ladder.id, ladderName: ladder.name, current: cur, inPlan, higher, work, line, steps, ...(nextName ? { nextName } : {}) });
  }
  if (rows.length === 0) return undefined;
  const higher = rows.filter((r) => r.higher).length;
  const day = formatDayMonthNL(startDate);
  const line = rows.every((r) => r.current === null) ? 'Nog geen training op deze ladders.'
    : higher === 0 ? `Nog geen ladder een stap hoger dan op ${day}.`
      : higher === 1 ? `Eén ladder een stap hoger dan op ${day}.`
        : `${higher} ladders een stap hoger dan op ${day}.`;
  return { goalId: goal.id, startDate, rows, higher, line };
}
