// Decides whether and why a review of the strength block is due and what it suggests. A review is never applied by
// itself: that is always a separate action of the user. It takes signals that are already calculated as input, and
// never derives a gap, a feasibility or a goal focus itself.

import type { StrengthProgramStrategy, StrengthProgramRecommendation, StrengthReviewTrigger } from '../../../models/strengthProgram';
import type { PlannedSession, SessionLog } from '../../../models/training';
import type { GoalOverview } from '../../goals/goalOverview';
import { addDays, daysBetween, mondayOfWeek } from '../../../utils/dates';
import { committedWeekStartDates, resolveHorizonZone } from '../../planning/planningHorizon';
import { makeId } from '../../../utils/id';

export function activeStrengthStrategy(strategies: StrengthProgramStrategy[]): StrengthProgramStrategy | undefined {
  return strategies.find((s) => s.status === 'active' || s.status === 'ending');
}

// A second save shortly after the first belongs to the same block (a double tap, or a second call before the first
// block was in the state). Within this window the new proposal updates the running block.
const SAME_BLOCK_WINDOW_MS = 10 * 60 * 1000;

export interface StrengthBlockWrite {
  /** The earlier block to close, only with a really new block. */
  retire?: StrengthProgramStrategy;
  put: StrengthProgramStrategy;
}

/**
 * Merges only when the previous block was created within the window and no log points at its trainings yet. Never on
 * `updatedAt`, because an edit does not make an old block new.
 */
export function strengthBlockWrite(
  strategies: StrengthProgramStrategy[],
  strategy: StrengthProgramStrategy,
  nowMs: number,
  nowIso: string,
  logs: readonly Pick<SessionLog, 'templateId' | 'completedAt'>[] = [],
): StrengthBlockWrite {
  const previous = activeStrengthStrategy(strategies);
  if (!previous || previous.id === strategy.id) return { put: strategy };
  const created = Date.parse(previous.createdAt);
  const age = nowMs - created;
  const untouched = !logs.some((l) => previous.sessionTemplateIds.includes(l.templateId) && !(Date.parse(l.completedAt) < created));
  if (Number.isFinite(age) && age >= 0 && age < SAME_BLOCK_WINDOW_MS && untouched) {
    // Updated under the id that is already stored; the start comes from the new proposal.
    return { put: { ...strategy, id: previous.id, createdAt: previous.createdAt, updatedAt: nowIso } };
  }
  return { retire: { ...previous, status: 'completed', updatedAt: nowIso }, put: strategy };
}

/**
 * Sets and reps are always logged in ASCEND. A stored 'macrofactor_workouts' source on a block, or the old settings
 * switch, stays in storage but is read as the default.
 */
export function strengthTrackedExternally(): boolean {
  return false;
}

export function daysUntilBlockEnd(strategy: StrengthProgramStrategy, asOf: string): number | undefined {
  return strategy.plannedEndDate ? daysBetween(asOf, strategy.plannedEndDate) : undefined;
}

// How many days before the end date a review is suggested. It is not the length of the block, which the user sets.
const REVIEW_WINDOW_DAYS = 14;

// One conflict around heavy leg days is what the scheduler resolves by itself; only repeated ones are a reason to
// look at the strategy.
const REPEATED_LEG_CONFLICT_THRESHOLD = 2;

export interface StrengthReviewSignals {
  daysUntilBlockEnd?: number;
  userReportedSchemaEnded: boolean;
  activeGoalChangedSinceBlockStart: boolean;
  goalEnteredNewPhaseSinceBlockStart: boolean;
  availabilityOrPriorityChangedSinceBlockStart: boolean;
  recentLegConflictCount: number;
  injuryChangedSinceBlockStart: boolean;
}

export function computeStrengthReviewTriggers(signals: StrengthReviewSignals): StrengthReviewTrigger[] {
  const triggers: StrengthReviewTrigger[] = [];
  if (signals.daysUntilBlockEnd !== undefined && signals.daysUntilBlockEnd <= REVIEW_WINDOW_DAYS) triggers.push('block_ending_soon');
  if (signals.userReportedSchemaEnded) triggers.push('user_reported_schema_ended');
  if (signals.activeGoalChangedSinceBlockStart) triggers.push('goal_added_or_changed');
  if (signals.goalEnteredNewPhaseSinceBlockStart) triggers.push('goal_phase_changed');
  if (signals.availabilityOrPriorityChangedSinceBlockStart) {
    triggers.push('availability_changed', 'priority_changed');
  }
  if (signals.recentLegConflictCount >= REPEATED_LEG_CONFLICT_THRESHOLD) triggers.push('repeated_leg_conflicts');
  if (signals.injuryChangedSinceBlockStart) triggers.push('injury_changed');
  return triggers;
}

export interface StrengthRecommendationInputs {
  currentStrategy?: StrengthProgramStrategy;
  triggers: StrengthReviewTrigger[];
  /** Only `focus.reasons` and the feasibility are read, never calculated again here. */
  goalOverviews: GoalOverview[];
  asOf: string;
}

const DEFAULT_SESSIONS_PER_WEEK = 3;
const DEFAULT_SPLIT_TYPE = 'upper_lower';
// A rule of thumb for the length, not a universal rule.
const DEFAULT_BLOCK_WEEKS = 8;

/**
 * Every suggested number is carried over from the current block or changed by one named trigger, never an "optimal"
 * number without evidence.
 */
export function buildStrengthProgramRecommendation(inputs: StrengthRecommendationInputs): StrengthProgramRecommendation {
  const { currentStrategy, triggers, goalOverviews, asOf } = inputs;

  let suggestedSessionsPerWeek = currentStrategy?.sessionsPerWeek ?? DEFAULT_SESSIONS_PER_WEEK;
  const suggestedSplitType = currentStrategy?.splitType ?? DEFAULT_SPLIT_TYPE;
  const suggestedBlockWeeks = currentStrategy?.plannedBlockWeeks ?? DEFAULT_BLOCK_WEEKS;
  const rationaleParts: string[] = [];

  // The taper comes from the 'phase' reason of Goal Focus and is not derived again here.
  const taperingGoal = goalOverviews.find((o) => o.focus.reasons.some((r) => r.component === 'phase'));
  if (taperingGoal && triggers.includes('goal_phase_changed')) {
    rationaleParts.push(
      `${taperingGoal.goal.name} treedt de taper-fase in, lower-body volume/intensiteit kan gematigd worden zolang dat duurt.`,
    );
  }

  if (triggers.includes('repeated_leg_conflicts')) {
    rationaleParts.push(
      'Er waren de laatste tijd herhaaldelijk conflicten tussen zware beensessies en andere training, een lagere frequentie kan dit verminderen.',
    );
    // A lower frequency, never a higher one: a block of once a week stays at 1.
    if (suggestedSessionsPerWeek > 1) suggestedSessionsPerWeek = Math.max(2, suggestedSessionsPerWeek - 1);
  }

  if (triggers.includes('block_ending_soon')) {
    rationaleParts.push('Je huidige krachtblok loopt bijna af.');
  }
  if (triggers.includes('user_reported_schema_ended')) {
    rationaleParts.push('Je gaf zelf aan dat je huidige schema is afgelopen.');
  }
  if (triggers.includes('goal_added_or_changed')) {
    rationaleParts.push('Er is een actief doel toegevoegd of gewijzigd sinds dit blok begon.');
  }
  if (triggers.includes('availability_changed')) {
    rationaleParts.push('Je trainingsbeschikbaarheid of -voorkeuren zijn gewijzigd sinds dit blok begon.');
  }
  if (triggers.includes('injury_changed')) {
    rationaleParts.push('Er is een blessure bijgewerkt sinds dit blok begon.');
  }
  if (rationaleParts.length === 0) {
    rationaleParts.push('Periodieke check-in, geen specifiek knelpunt gevonden, dit is het huidige blok herhalen.');
  }

  return {
    id: makeId('strengthrec'),
    strategyId: currentStrategy?.id,
    triggeredBy: triggers,
    suggestedSessionsPerWeek,
    suggestedSplitType,
    suggestedBlockWeeks,
    rationale: rationaleParts.join(' '),
    createdAt: asOf,
  };
}

/** The length of a block in whole weeks; undefined when it has neither a length nor an end. After Liever niet the end is not start plus whole weeks. */
export function blockWeeks(strategy: Pick<StrengthProgramStrategy, 'startDate' | 'plannedBlockWeeks' | 'plannedEndDate'>): number | undefined {
  const planned = strategy.plannedBlockWeeks;
  if (typeof planned === 'number' && Number.isFinite(planned) && planned > 0) return Math.round(planned);
  if (strategy.plannedEndDate) {
    const weeks = Math.round(daysBetween(strategy.startDate, strategy.plannedEndDate) / 7);
    return weeks > 0 ? weeks : undefined;
  }
  return undefined;
}

/**
 * The day from which the length of a new block counts. New trainings come from two weeks ahead (strengthScheduling.ts),
 * so counting from today would take those weeks off the block. Trainings that already stand in this week or the next
 * go on, and then it starts today.
 */
export function newBlockStart(args: { templateIds: readonly string[]; planned: readonly Pick<PlannedSession, 'templateId' | 'scheduledDate' | 'weekStartDate' | 'status'>[]; today: string }): string {
  const { templateIds, planned, today } = args;
  const goesOn = planned.some((s) => templateIds.includes(s.templateId) && s.status !== 'skipped' && s.scheduledDate >= today && resolveHorizonZone(s.weekStartDate, today) !== 'forecast');
  return goesOn ? today : addDays(committedWeekStartDates(today)[1], 7);
}

/** The first day "Nu al laten ingaan" can change: a week that holds only what matters most stays as it is. */
export function firstOpenDay(today: string, floors: ReadonlySet<string>): string {
  const monday = mondayOfWeek(today);
  return floors.has(monday) ? addDays(monday, 7) : today;
}

/** "Nu al laten ingaan": the block starts on that day and keeps its length. Undefined when it already runs. */
export function startedNow(strategy: StrengthProgramStrategy, from: string, now: string): StrengthProgramStrategy | undefined {
  if (strategy.startDate <= from) return undefined;
  const earlier = daysBetween(strategy.startDate, from);
  return { ...strategy, startDate: from, ...(strategy.plannedEndDate ? { plannedEndDate: addDays(strategy.plannedEndDate, earlier) } : {}), updatedAt: now };
}
