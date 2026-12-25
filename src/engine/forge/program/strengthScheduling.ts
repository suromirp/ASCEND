// Decides when a strength session is planned, never what is in it: it only adds and removes sessions. It runs after
// an explicit change of the strategy and not in the background, and by default only from two weeks ahead, because
// confirmed weeks never change in silence. The mechanics are in weekReconciliation.ts; this builds the target and the
// words of the proposal.

import type { LeavePeriod } from '../../../models/leave';
import { gymOffOn, noStrengthDayLeft } from '../../week/strengthFreeWeek';
import type { PlannedSession, SessionTemplate, SessionLog } from '../../../models/training';
import type { Program } from '../../../models/program';
import type { TrainingAvailability, TrainingStrategyProfile } from '../../../models/goalEngineConfig';
import type { PlanChangeProposal } from '../../../models/planChange';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import type { LoadLevel } from '../../../models/prescription';
import { resolveEffectiveStressProfile } from '../../body/stressProfile';
import type { GoalOverview } from '../../goals/goalOverview';
import { resolveHorizonZone, committedWeekStartDates, committedWeeksOf } from '../../planning/planningHorizon';
import { reconcileWeeksComposition, type ReconciliationTarget } from '../../week/weekReconciliation';
import { isGymStrengthTemplate } from '../../planning/templateRoles';
import { formatDateNL } from '../../../utils/dates';
import { makeId } from '../../../utils/id';
import { layoutWords, strengthBlockLabel } from '../../../utils/splitLabel';
import { ISSUE_NOT_ALL_PLACED } from '../../planning/proposalIssues';
import { strengthBlockText } from '../../../text/strengthBlock';
import { PROPOSAL_LINE } from '../../../data/proposalLine';

// Only the first N ids of the strategy (N is sessionsPerWeek), never a rotation over weeks. When there are fewer ids
// than sessions per week, no session is planned twice.
function targetTemplateIdsForWeek(strategy: StrengthProgramStrategy): string[] {
  return strategy.sessionTemplateIds.slice(0, Math.min(strategy.sessionsPerWeek, strategy.sessionTemplateIds.length));
}

/**
 * How little an existing session may matter for your goal before a strength session may take its place. The demand
 * pipeline gives strength no number on purpose, so the missing strength session cannot be scored itself; the limit
 * goes up when a goal is urgent. weeklyPrescriptionEngine.ts uses the same numbers.
 */
export const URGENT_GOAL_SWAP_THRESHOLD_PCT = 20;
export const CALM_GOAL_SWAP_THRESHOLD_PCT = 0;

// Never given up for a strength session: recovery days, whose value goal relevance cannot see, and the long run or
// hike of the week (role `long`), the anchor of the week.
const SWAP_PROTECTED_TYPES = new Set(['recovery'] as const);

const LOAD_STEPS: readonly LoadLevel[] = ['none', 'light', 'moderate', 'heavy'];
const legWork = (t: SessionTemplate) => LOAD_STEPS.indexOf(resolveEffectiveStressProfile(t).lowerBodyLoad);
const upperWork = (t: SessionTemplate) => LOAD_STEPS.indexOf(resolveEffectiveStressProfile(t).upperBodyLoad ?? 'none');

/**
 * A week without room for the whole block first gets the training that adds most to what it already trains, so the legs
 * never fall out while there is a day for them. When equal, the legs go first and then the order of the block.
 */
export function mostTrainedFirst(missing: readonly SessionTemplate[], present: readonly SessionTemplate[]): SessionTemplate[] {
  const best = (of: (t: SessionTemplate) => number, list: readonly SessionTemplate[]) => Math.max(0, ...list.map(of));
  const left = [...missing];
  const out: SessionTemplate[] = [];
  while (left.length > 0) {
    const have = [...present, ...out];
    const [legs, upper] = [best(legWork, have), best(upperWork, have)];
    const adds = (t: SessionTemplate): [number, number] => [Math.max(0, legWork(t) - legs), Math.max(0, upperWork(t) - upper)];
    const next = left.reduce((a, b) => {
      const [aLegs, aUpper] = adds(a);
      const [bLegs, bUpper] = adds(b);
      return bLegs + bUpper > aLegs + aUpper || (bLegs + bUpper === aLegs + aUpper && bLegs > aLegs) ? b : a;
    });
    out.push(next);
    left.splice(left.indexOf(next), 1);
  }
  return out;
}

function buildReconciliationTarget(strategy: StrengthProgramStrategy, source: string): ReconciliationTarget {
  return {
    // Strength at home belongs to a period without a gym and never to the block.
    isInFamily: (_session, template) => isGymStrengthTemplate(template),
    targetTemplateIds: targetTemplateIdsForWeek(strategy),
    removeReason: (template) => `${template.name} hoort niet meer bij je krachtblok (${layoutWords(strategy.sessionsPerWeek, strategy.splitType)}).`,
    addReason: (template) => `${template.name} toegevoegd volgens je krachtblok (${strengthBlockLabel(strategy.sessionsPerWeek, strategy.splitType)}).`,
    protectedTypes: SWAP_PROTECTED_TYPES,
    urgentSwapThresholdPct: URGENT_GOAL_SWAP_THRESHOLD_PCT,
    calmSwapThresholdPct: CALM_GOAL_SWAP_THRESHOLD_PCT,
    source,
    // A Krachtblok is one interchangeable set: when it changes, all its sessions get a joint chance at a better week,
    // and not only the new one. Only where they stand changes, never what is in the block.
    reflowOnChange: true,
    // Bovenlichaam A comes before Bovenlichaam B within a week.
    keepRotationOrder: true,
    firstWhenShort: mostTrainedFirst,
    onePerDay: true,
    // The weekdays from the wizard: at equal cost the day that the example showed.
    ...preferredWeekdays(strategy),
  };
}

function preferredWeekdays(strategy: StrengthProgramStrategy): Pick<ReconciliationTarget, 'preferredWeekdayOf'> {
  const days = strategy.preferredWeekdays;
  if (!Array.isArray(days) || days.length !== strategy.sessionTemplateIds.length) return {};
  // All or nothing: with one invalid day the list does not count, or the order A before B would move the rest anyway.
  if (!days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) return {};
  const byId = new Map<string, number>();
  strategy.sessionTemplateIds.forEach((id, i) => {
    if (!byId.has(id)) byId.set(id, days[i]);
  });
  return byId.size > 0 ? { preferredWeekdayOf: (id) => byId.get(id) } : {};
}

function buildPlan(
  weekStarts: string[],
  strategy: StrengthProgramStrategy,
  plannedSessions: PlannedSession[],
  templates: SessionTemplate[],
  availability: TrainingAvailability,
  protectedSessionIds: Set<string>,
  goalOverviews: GoalOverview[],
  sessionLogs: SessionLog[],
  source: string,
  zoneLabel: 'forecast' | 'committed',
  program: Program | null | undefined,
  sameDayPairingPreference: TrainingStrategyProfile['sameDayPairingPreference'] | undefined,
  asOf?: string,
  leave?: readonly LeavePeriod[],
): PlanChangeProposal {
  const templateById = new Map(templates.map((t) => [t.id, t]));
  const target = { ...buildReconciliationTarget(strategy, source), shutOn: gymOffOn(leave) };
  // A block plans only its own weeks: a week that starts on or after the end date belongs to the next block, also
  // when it already has a training.
  const end = strategy.plannedEndDate;
  // A day without a gym gets no gym strength, and a week without any other day left stays as it is.
  weekStarts = weekStarts.filter((w) => (!end || w < end) && !noStrengthDayLeft(leave, w, asOf ?? w, gymOffOn));

  const { items, alternatives, noFreeDayWeeks } = reconcileWeeksComposition(
    weekStarts, target, plannedSessions, templateById, availability, protectedSessionIds, goalOverviews, sessionLogs, program, sameDayPairingPreference, asOf,
  );

  // Training load is only a soft cost: it can make a place a compromise ("Let op: ..."), but it never makes a week
  // full. So only a lack of days gives this note.
  const unplaceableCount = noFreeDayWeeks.length;
  const { noRoom } = strengthBlockText;
  // A week counts too when a day is free that is not allowed: no training day of yours, or too close to a heavy day.
  // One or two weeks are named by their date, which stays true in the plan log and on a Sunday evening.
  // A day and its month stay on one line.
  const [firstWeek, secondWeek] = noFreeDayWeeks.map((w) => formatDateNL(w).replaceAll(' ', '\u00a0'));
  const unplaceableNote = unplaceableCount > 0
    ? ` ${noRoom.start} ${unplaceableCount === 1 ? noRoom.weekOf(firstWeek) : unplaceableCount === 2 ? noRoom.weeksOf(firstWeek, secondWeek) : noRoom.weeks(unplaceableCount)}${noRoom.why}`
    : '';

  const zoneNote = zoneLabel === 'forecast'
    ? `Deze en volgende week blijven zoals ze zijn. Daarna volgt je planning het blok. ${PROPOSAL_LINE}`
    : `${strengthBlockText.startNow.changes[asOf ? committedWeeksOf(weekStarts, asOf) : 'both']} Een krachttraining die niet bij het nieuwe blok hoort, schuift of vervalt. Wat je al deed, blijft staan. ${PROPOSAL_LINE}`;

  return {
    id: makeId('planchange'),
    trigger: 'strength_program_changed',
    issue: items.length > 0 ? 'Krachtblok inplannen' : unplaceableCount > 0 ? ISSUE_NOT_ALL_PLACED : 'Geen aanpassingen nodig',
    changes: items,
    alternatives,
    consequences: items.length > 0
      ? `${zoneNote}${unplaceableNote}`
      : unplaceableCount > 0
        ? unplaceableNote.trim()
        : 'Die weken kloppen al met je krachtblok.',
    explanation: `Volgt je krachtblok: ${strengthBlockLabel(strategy.sessionsPerWeek, strategy.splitType)}. ${exercisesSource(strategy)}`,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Where the exercises come from: from the rule for a block of the wizard (`generated`), else from MacroFactor
 * Workouts.
 */
export const EXERCISES_FROM_RULE = 'De oefeningen per training komen uit je doel en je nadruk.';
export const EXERCISES_FROM_MACROFACTOR = 'De oefeningen per training komen uit MacroFactor Workouts.';
function exercisesSource(strategy: Pick<StrengthProgramStrategy, 'generated'>): string {
  return strategy.generated ? EXERCISES_FROM_RULE : EXERCISES_FROM_MACROFACTOR;
}

const forecastWeeks = (planned: readonly PlannedSession[], asOf: string): string[] =>
  [...new Set(planned.filter((s) => resolveHorizonZone(s.weekStartDate, asOf) === 'forecast').map((s) => s.weekStartDate))].sort();

/** The weeks a block plans, at most `most` of them spread over its length: enough to see what fits, and much faster. */
export function weeksToLookAt(planned: readonly PlannedSession[], asOf: string, end: string | undefined, most: number): string[] {
  const weeks = forecastWeeks(planned, asOf).filter((w) => !end || w < end);
  const step = Math.max(1, weeks.length / most);
  return weeks.filter((_, i) => Math.floor(i / step) !== Math.floor((i - 1) / step));
}

/**
 * The proposal for the weeks from two weeks ahead. It only changes which session stands on which day in weeks that
 * already exist. A week that matches the strategy gives no items, so running it again changes nothing.
 */
export function computeStrengthPlacementPlan(
  strategy: StrengthProgramStrategy,
  plannedSessions: PlannedSession[],
  templates: SessionTemplate[],
  availability: TrainingAvailability,
  asOf: string,
  goalOverviews: GoalOverview[],
  program?: Program | null,
  sameDayPairingPreference?: TrainingStrategyProfile['sameDayPairingPreference'],
  leave?: readonly LeavePeriod[],
  /** Only to look: these weeks instead of all (`weeksToLookAt`). Never for a plan that is stored. */
  onlyWeeks?: readonly string[],
): PlanChangeProposal {
  const forecastWeekStarts = onlyWeeks ? [...onlyWeeks] : forecastWeeks(plannedSessions, asOf);

  return buildPlan(
    forecastWeekStarts,
    strategy,
    plannedSessions,
    templates,
    availability,
    new Set(),
    goalOverviews,
    // These weeks lie in the future, so nothing is logged in them.
    [],
    'engine/strengthScheduling.ts#computeStrengthPlacementPlan',
    'forecast',
    program,
    sameDayPairingPreference,
    undefined,
    leave,
  );
}

/**
 * The same for this week and the next, only when you ask for it and with a confirmation of its own. A logged session
 * is never removed, also not here.
 */
export function computeStrengthPlacementPlanForCommittedRange(
  strategy: StrengthProgramStrategy,
  plannedSessions: PlannedSession[],
  templates: SessionTemplate[],
  availability: TrainingAvailability,
  sessionLogs: SessionLog[],
  asOf: string,
  goalOverviews: GoalOverview[],
  program?: Program | null,
  sameDayPairingPreference?: TrainingStrategyProfile['sameDayPairingPreference'],
  leave?: readonly LeavePeriod[],
  /** Mondays of weeks that hold only what matters most (week/floorWeeks.ts): nothing comes back there. */
  floors?: ReadonlySet<string>,
): PlanChangeProposal {
  // Logged sessions and anything on a day that has already passed stay put.
  const protectedSessionIds = new Set([
    ...sessionLogs.map((l) => l.plannedSessionId).filter((id): id is string => !!id),
    ...plannedSessions.filter((s) => s.scheduledDate < asOf).map((s) => s.id),
  ]);

  return buildPlan(
    committedWeekStartDates(asOf).filter((w) => !floors?.has(w)),
    strategy,
    plannedSessions,
    templates,
    availability,
    protectedSessionIds,
    goalOverviews,
    sessionLogs,
    'engine/strengthScheduling.ts#computeStrengthPlacementPlanForCommittedRange',
    'committed',
    program,
    sameDayPairingPreference,
    asOf,
    leave,
  );
}
