// Minutes in a plan without a goal: every training keeps its normal length times one factor per week of the wave,
// which is the budget of that week divided by what the week pattern normally counts. Strength and recovery keep their
// length. The 110% cap, your time per day and illness still apply on top; when the budget does not fit, the card "Je
// week" says so.

import type { DirectionId } from '../../data/directions';
import type { ProgramDirection } from '../../models/program';
import type { SessionLog, SessionTemplate } from '../../models/training';
import { mondayOfWeek } from '../../utils/dates';
import { r2 } from '../../utils/round';
import { budgetFor, recentAverage, resolveWeekBudget, HARD_RPE, type CountOptions } from '../week/weekBudget';
import { waveShapeFor, waveWeek as waveOfDate } from '../planning/waves';
import { plannedEffort } from './standing';

// The build week of the schema counts as the normal length.
const BASE_STEP_WEEK = 2;
// A safety margin of our own: a training becomes at most 1.6 times and at least half its normal length.
const FACTOR_MIN = 0.5;
export const FACTOR_MAX = 1.6;

function countsInMinutes(template: Pick<SessionTemplate, 'type'>): boolean {
  return template.type !== 'strength' && template.type !== 'recovery';
}

export function baseMinutes(template: SessionTemplate): number | undefined {
  const step = template.weeklyProgression?.find((s) => !s.phaseId && s.weekInPhase === BASE_STEP_WEEK);
  return step && step.targetMinutes > 0 ? step.targetMinutes : undefined;
}

/** What a week of the pattern normally counts, in counted minutes: hard minutes double when that setting is on. */
export function patternCounted(pattern: readonly SessionTemplate[], doubleHard = true): number {
  let total = 0;
  for (const t of pattern) {
    if (!countsInMinutes(t)) continue;
    const m = baseMinutes(t);
    if (!m) continue;
    total += m * (doubleHard && plannedEffort(t) >= HARD_RPE ? 2 : 1);
  }
  return total;
}

export interface DirectionPlanInput {
  id: DirectionId;
  settings: { weekBudget?: unknown; directionStart?: unknown; waves?: unknown };
  /** The trainings of a normal week in a wave, after the swaps of the direction. */
  pattern: readonly SessionTemplate[];
  logs: readonly SessionLog[];
  today: string;
  countOptions: CountOptions;
}

/**
 * The budget of every week of the current wave. "Fitter worden" starts at the average of the four weeks before the
 * wave, the same as the card "Je week".
 */
export function waveBudgets(input: Omit<DirectionPlanInput, 'pattern'>): number[] {
  const choice = resolveWeekBudget(input.settings.weekBudget);
  const shape = waveShapeFor(input.id, input.settings.waves);
  const start = typeof input.settings.directionStart === 'string' ? input.settings.directionStart : undefined;
  const wave = shape ? waveOfDate(start, input.today, shape.weeks) : undefined;
  const history = input.id === 'improve' ? recentAverage(input.logs, wave?.startsOn ?? mondayOfWeek(input.today), input.countOptions) : undefined;
  if (!shape) return [budgetFor(input.id, { choice, history, shape }).minutes];
  return Array.from({ length: shape.weeks }, (_, i) => budgetFor(input.id, { choice, history, shape, wave: { week: i + 1, light: i + 1 === shape.weeks } }).minutes);
}


/** One factor per week of the wave, or nothing when no training in the pattern counts. */
export function directionFactors(budgets: readonly number[], counted: number): number[] | undefined {
  if (!(counted > 0) || budgets.length === 0) return undefined;
  return budgets.map((b) => r2(Math.min(FACTOR_MAX, Math.max(FACTOR_MIN, b / counted))));
}

export function programDirection(input: DirectionPlanInput): ProgramDirection {
  const factors = directionFactors(waveBudgets(input), patternCounted(input.pattern, input.countOptions.doubleHard));
  return { id: input.id, ...(factors ? { factors } : {}) };
}
