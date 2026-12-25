// Works out what a week should hold; placing it on days comes later. Three rules hold here:
// 1. Growth in the forecast always starts from the last real week and never from an earlier forecast week, so it
// cannot compound.
// 2. One template that serves several needs is asked for once per week.
// 3. Which goal wins a shared need is settled once, before any line exists.

import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { CapabilityKey, Criticality, GapStatus } from '../../models/capability';
import type { ProgressionDecision } from '../../models/progression';
import type { MeasuredValue } from '../../models/units';
import type { WeeklyPrescription, WeeklyPrescriptionLine, WeeklyPrescriptionDecision, SpecificityRampBand } from '../../models/weeklyPrescription';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import type { GoalOverview } from '../goals/goalOverview';
import { keyId } from '../goals/capability';
import { inferCapabilityKeysForTemplate } from './sessionContribution';
import { hasRole } from './templateRoles';
import { computeSpecificityRampBand, computeSpecificityWeight } from './specificityRamp';
import { daysBetween } from '../../utils/dates';
import { makeId } from '../../utils/id';
import { r1 } from '../../utils/round';

export interface CoverageEntry {
  count: number;
  sessionIds: string[];
}

/**
 * What really stands in this week; every change is a limited step from here and never a made-up target. Skipped
 * sessions were given up, so they do not count.
 */
export function computeBaselineCoverage(weekStart: string, plannedSessions: PlannedSession[], templates: SessionTemplate[]): Map<string, CoverageEntry> {
  const templateById = new Map(templates.map((t) => [t.id, t]));
  const coverage = new Map<string, CoverageEntry>();

  const weekSessions = plannedSessions.filter((s) => s.weekStartDate === weekStart && s.status !== 'skipped');

  for (const session of weekSessions) {
    const template = templateById.get(session.templateId);
    if (!template) continue;
    for (const key of inferCapabilityKeysForTemplate(template)) {
      const kId = keyId(key);
      const existing = coverage.get(kId);
      if (existing) {
        existing.count += 1;
        existing.sessionIds.push(session.id);
      } else {
        coverage.set(kId, { count: 1, sessionIds: [session.id] });
      }
    }
  }

  return coverage;
}

/**
 * Must be the same every time, so never a random id: comparing week by week depends on it. The goals are sorted, so
 * the order of the call does not matter.
 */
export function slotIdFor(key: CapabilityKey, goalIds: string[]): string {
  return `${keyId(key)}::${[...goalIds].sort().join(',')}`;
}

export interface DesiredSlot {
  templateId: string;
  count: number;
  satisfiesSlotIds: string[];
}

/**
 * Lines that share their first template ask for it once, with the highest count and not the sum. `count` is the
 * total for the week and not an addition: `reconcileWeekComposition` works out what is missing. A 'keep' line asks
 * nothing.
 */
export function dedupeDesiredSlots(lines: WeeklyPrescriptionLine[], templates: SessionTemplate[]): DesiredSlot[] {
  const templateById = new Map(templates.map((t) => [t.id, t]));
  const groups = new Map<string, DesiredSlot>();

  for (const line of lines) {
    if (line.decision === 'keep') continue;
    const dominantTemplateId = line.candidateTemplateIds[0];
    if (!dominantTemplateId || !templateById.has(dominantTemplateId) || line.targetSessionCount <= 0) continue;

    const existing = groups.get(dominantTemplateId);
    if (!existing) {
      groups.set(dominantTemplateId, { templateId: dominantTemplateId, count: line.targetSessionCount, satisfiesSlotIds: [line.slotId] });
    } else {
      existing.count = Math.max(existing.count, line.targetSessionCount);
      existing.satisfiesSlotIds.push(line.slotId);
    }
  }

  return [...groups.values()];
}

export interface ResolvedCapabilityDemand {
  decision: ProgressionDecision;
  // The winning goal first. Only for the audit trail and never a rule by itself.
  goalIds: string[];
}

/**
 * Settles per capability which goals ask for it and in which order, by goal focus. The decision itself is taken
 * over and not computed again. A key that no active goal asks for any more is left out.
 */
export function resolveWeeklyCapabilityDemand(goalOverviews: GoalOverview[], decisionsByKey: Map<string, ProgressionDecision>): Map<string, ResolvedCapabilityDemand> {
  const goalIdsByKeyId = new Map<string, Set<string>>();
  for (const overview of goalOverviews) {
    for (const gap of overview.gaps) {
      const kId = keyId(gap.key);
      if (!goalIdsByKeyId.has(kId)) goalIdsByKeyId.set(kId, new Set());
      goalIdsByKeyId.get(kId)!.add(overview.goal.id);
    }
  }

  const focusById = new Map(goalOverviews.map((o) => [o.goal.id, o.focus]));
  const resolved = new Map<string, ResolvedCapabilityDemand>();

  for (const [kId, goalIdSet] of goalIdsByKeyId) {
    const decision = decisionsByKey.get(kId);
    // Nothing is tracked for this key, so no state is guessed.
    if (!decision) continue;

    const goalIds = [...goalIdSet].sort((a, b) => {
      const diff = (focusById.get(b)?.normalizedPct ?? 0) - (focusById.get(a)?.normalizedPct ?? 0);
      return diff !== 0 ? diff : a.localeCompare(b);
    });

    resolved.set(kId, { decision, goalIds });
  }

  return resolved;
}

// ASCEND_HEURISTIC(PLANNED-TRAJECTORY-CAP): always applied to the same fixed baseline and never to an earlier
// forecast week, so it cannot compound.
const PLANNED_GROWTH_STEP_PER_WEEK = 0.12;
const MAX_PLANNED_GROWTH_FACTOR = 1.3;

export function computePlannedTrajectoryMultiplier(weeksIntoForecast: number): number {
  return Math.min(1 + PLANNED_GROWTH_STEP_PER_WEEK * weeksIntoForecast, MAX_PLANNED_GROWTH_FACTOR);
}

// ASCEND_HEURISTIC(WEEKLY-PRESCRIPTION-STATE-DELTA): a first estimate, not validated.
const REDUCE_VOLUME_MULTIPLIER = 0.8;
// 'progress' adds one session, and only while the week has fewer than this many for the need. A limit, not a target.
const PROGRESS_SESSION_COUNT_CAP = 2;
// ASCEND_HEURISTIC(SKELETON-STALENESS-REVIEW-4-WEEKS): only marks a plan that has not changed for this long as
// worth a look. It forces nothing.
const REVIEW_DUE_AFTER_CONSECUTIVE_KEEP_WEEKS = 4;

// ASCEND_HEURISTIC(WEEKLY-PRESCRIPTION-RANGE-SPREAD): a target for a week is a range. This spread is a first
// estimate and was not measured.
const RANGE_SPREAD = 0.1;

function rangeAround(amount: number, unit: MeasuredValue['unit']): { min: MeasuredValue; max: MeasuredValue } {
  return {
    min: { amount: r1(amount * (1 - RANGE_SPREAD)), unit },
    max: { amount: r1(amount * (1 + RANGE_SPREAD)), unit },
  };
}

// Reads only real fields of the template. A template has no descent, so that stays undefined instead of guessed.
function numericBaselineRanges(
  template: SessionTemplate | undefined,
  multiplier: number,
): Pick<WeeklyPrescriptionLine, 'targetDuration' | 'targetDistance' | 'elevationGain' | 'packWeight'> {
  if (!template) return {};
  const result: Pick<WeeklyPrescriptionLine, 'targetDuration' | 'targetDistance' | 'elevationGain' | 'packWeight'> = {};

  if (template.durationVariants.full > 0) {
    result.targetDuration = rangeAround(template.durationVariants.full * multiplier, 'min');
  }
  const distanceKm = template.outdoorTarget?.targetDistanceKm ?? template.cardioTarget?.targetDistanceKm;
  if (distanceKm !== undefined && distanceKm > 0) {
    result.targetDistance = rangeAround(distanceKm * multiplier, 'km');
  }
  const elevationM = template.outdoorTarget?.targetElevationM;
  if (elevationM !== undefined && elevationM > 0) {
    result.elevationGain = rangeAround(elevationM * multiplier, 'm_elevation_gain');
  }
  // The pack belongs to the event, so it is one number and not a range.
  const packKg = template.outdoorTarget?.backpackWeightKg;
  if (packKg !== undefined && packKg > 0) {
    result.packWeight = { amount: r1(packKg * multiplier), unit: 'kg' };
  }

  return result;
}

/**
 * Templates that serve the most needs of this week come first, so lines that share a rich template end up on the
 * same one and `dedupeDesiredSlots` can merge them.
 */
export function rankCandidateTemplates(key: CapabilityKey, templates: SessionTemplate[], relevantKeyIds: Set<string>): string[] {
  const kId = keyId(key);
  return templates
    // A descent training without a fixed day or progression is not part of the program: only a proposal with
    // "Akkoord" places it.
    .filter((t) => !(hasRole(t, 'descent') && !t.defaultDayOfWeek && !t.weeklyProgression?.length))
    // Walking and jogging belongs to the beginner's start alone.
    .filter((t) => !hasRole(t, 'start_only'))
    // The calibration hike is a measurement every six to eight weeks, and only a proposal places it.
    .filter((t) => !hasRole(t, 'calibration'))
    .map((t) => ({ id: t.id, keys: inferCapabilityKeysForTemplate(t) }))
    .filter((t) => t.keys.some((k) => keyId(k) === kId))
    .sort((a, b) => {
      const scoreA = a.keys.filter((k) => relevantKeyIds.has(keyId(k))).length;
      const scoreB = b.keys.filter((k) => relevantKeyIds.has(keyId(k))).length;
      return scoreB - scoreA || a.id.localeCompare(b.id);
    })
    .map((t) => t.id);
}

function gapAndCriticalityFor(kId: string, winningGoalId: string | undefined, goalOverviews: GoalOverview[]): { criticality: Criticality | undefined; gapStatus: GapStatus | undefined } {
  const overview = goalOverviews.find((o) => o.goal.id === winningGoalId);
  const gap = overview?.gaps.find((g) => keyId(g.key) === kId);
  return { criticality: gap?.criticality, gapStatus: gap?.status };
}

function activeGoalTargetDate(goal: GoalOverview['goal']): string | undefined {
  return goal.status === 'active' ? goal.targetDate : undefined;
}

function rangeCloseEnough(a?: { min: MeasuredValue; max: MeasuredValue }, b?: { min: MeasuredValue; max: MeasuredValue }): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  // A small margin for rounding.
  const CLOSE = 0.5;
  return Math.abs(a.min.amount - b.min.amount) <= CLOSE && Math.abs(a.max.amount - b.max.amount) <= CLOSE;
}

function linesMateriallyEqual(a: WeeklyPrescriptionLine, b: WeeklyPrescriptionLine): boolean {
  if (a.targetSessionCount !== b.targetSessionCount) return false;
  if (a.candidateTemplateIds.join('|') !== b.candidateTemplateIds.join('|')) return false;
  if (!rangeCloseEnough(a.targetDuration, b.targetDuration)) return false;
  if (!rangeCloseEnough(a.targetDistance, b.targetDistance)) return false;
  if (!rangeCloseEnough(a.elevationGain, b.elevationGain)) return false;
  if (!rangeCloseEnough(a.elevationLoss, b.elevationLoss)) return false;
  return true;
}

export interface WeeklyPrescriptionBuildInputs {
  // The caller must make sure this week lies in the forecast range.
  weekStartDate: string;
  // From 1. Drives only the growth curve and never the number of sessions.
  weeksIntoForecast: number;
  goalOverviews: GoalOverview[];
  // Must come from `resolveWeeklyCapabilityDemand`.
  resolvedDemand: Map<string, ResolvedCapabilityDemand>;
  // The same for every week of the forecast.
  anchorBaselineCoverage: Map<string, CoverageEntry>;
  // Those of this week.
  plannedSessions: PlannedSession[];
  templates: SessionTemplate[];
  // Null the first time. Only used to see what stayed the same.
  previousWeekPrescription: WeeklyPrescription | null;
  // Only stored as a snapshot; strength is not planned here.
  strengthStrategy: StrengthProgramStrategy | null;
  asOf: string;
}

function deriveLine(
  kId: string,
  key: CapabilityKey,
  entry: ResolvedCapabilityDemand,
  inputs: WeeklyPrescriptionBuildInputs,
  band: SpecificityRampBand,
  allRelevantKeyIds: Set<string>,
): WeeklyPrescriptionLine {
  const { anchorBaselineCoverage, templates, goalOverviews, weeksIntoForecast, previousWeekPrescription } = inputs;
  const baseline = anchorBaselineCoverage.get(kId)?.count ?? 0;
  const state = entry.decision.state;

  const { criticality, gapStatus } = gapAndCriticalityFor(kId, entry.goalIds[0], goalOverviews);
  const specificityWeight = computeSpecificityWeight({ criticality, gapStatus, band });

  const slotId = slotIdFor(key, entry.goalIds);
  const previousLine = previousWeekPrescription?.lines.find((l) => l.slotId === slotId);

  let sessionCountDelta = 0;
  let volumeMultiplier = 1.0;
  let preKeepDecision: WeeklyPrescriptionDecision = 'consolidate';

  switch (state) {
    case 'progress': {
      const growthAllowed = (band === 'build' || band === 'specific') && baseline < PROGRESS_SESSION_COUNT_CAP;
      sessionCountDelta = growthAllowed ? 1 : 0;
      volumeMultiplier = computePlannedTrajectoryMultiplier(weeksIntoForecast);
      preKeepDecision = 'progress';
      break;
    }
    case 'consolidate':
      sessionCountDelta = 0;
      volumeMultiplier = 1.0;
      preKeepDecision = 'consolidate';
      break;
    case 'assess':
      // Too little data never makes anything grow or shrink.
      sessionCountDelta = 0;
      volumeMultiplier = 1.0;
      preKeepDecision = 'consolidate';
      break;
    case 'reduce':
    case 'recover':
      // 'recover' is treated the same as 'reduce'.
      sessionCountDelta = -1;
      volumeMultiplier = REDUCE_VOLUME_MULTIPLIER;
      preKeepDecision = 'reduce';
      break;
    case 'taper':
      // `taperReductionFactor` is already on the decision, so it is not computed again.
      volumeMultiplier = 1 - (entry.decision.taperReductionFactor ?? 0);
      preKeepDecision = 'taper';
      break;
  }

  // A taper freezes the number of sessions where it already stood. Falling back to the far baseline would make the
  // count drop as soon as weeks of progress turn into a taper.
  let targetSessionCount = state === 'taper'
    ? (previousLine?.targetSessionCount ?? baseline)
    : baseline + sessionCountDelta;
  if (sessionCountDelta < 0 && criticality === 'critical') {
    // A critical need never drops to zero.
    targetSessionCount = Math.max(targetSessionCount, 1);
  }
  targetSessionCount = Math.max(targetSessionCount, 0);

  const candidateTemplateIds = rankCandidateTemplates(key, templates, allRelevantKeyIds);
  const dominantTemplate = templates.find((t) => t.id === candidateTemplateIds[0]);
  const numericRanges = numericBaselineRanges(dominantTemplate, volumeMultiplier);

  let decision: WeeklyPrescriptionDecision = preKeepDecision;
  if (previousLine && targetSessionCount === previousLine.targetSessionCount && candidateTemplateIds.join('|') !== previousLine.candidateTemplateIds.join('|')) {
    decision = 'replace';
  }

  const line: WeeklyPrescriptionLine = {
    id: makeId('weeklyline'),
    slotId,
    primaryKey: key,
    goalIds: entry.goalIds,
    targetSessionCount,
    ...numericRanges,
    candidateTemplateIds,
    decision,
    reason: entry.decision.reason,
    ruleId: 'ASCEND_HEURISTIC(WEEKLY-PRESCRIPTION-STATE-DELTA)',
    sourceProgressionState: state,
    specificityWeight,
  };

  if (previousLine && linesMateriallyEqual(line, previousLine)) {
    line.decision = 'keep';
  }

  return line;
}

/**
 * Every line is always computed in full, never skipped because the signature matches: 'keep' is an outcome and no
 * shortcut. `consecutiveKeepWeeks` and `reviewDue` describe the whole week and not one line.
 */
export function buildWeeklyPrescription(inputs: WeeklyPrescriptionBuildInputs): WeeklyPrescription {
  const { goalOverviews, resolvedDemand, asOf, weekStartDate, previousWeekPrescription } = inputs;

  const goalDaysToGoal = goalOverviews
    .map((o) => ({ goalId: o.goal.id, targetDate: activeGoalTargetDate(o.goal) }))
    .filter((g): g is { goalId: string; targetDate: string } => g.targetDate !== undefined)
    .map((g) => ({ goalId: g.goalId, daysToGoal: daysBetween(asOf, g.targetDate) }));

  const nearestDaysToGoal = goalDaysToGoal.length > 0 ? Math.min(...goalDaysToGoal.map((g) => g.daysToGoal)) : undefined;
  const specificityRampBand: SpecificityRampBand = nearestDaysToGoal !== undefined ? computeSpecificityRampBand(nearestDaysToGoal) : 'base';

  // `resolvedDemand` only holds the id of a key, so the key itself comes from the goals.
  const keyByKeyId = new Map<string, CapabilityKey>();
  for (const overview of goalOverviews) {
    for (const gap of overview.gaps) keyByKeyId.set(keyId(gap.key), gap.key);
  }

  const allRelevantKeyIds = new Set(resolvedDemand.keys());

  const lines: WeeklyPrescriptionLine[] = [];
  for (const [kId, entry] of resolvedDemand) {
    const key = keyByKeyId.get(kId);
    // Cannot happen while `resolvedDemand` comes from `resolveWeeklyCapabilityDemand`.
    if (!key) continue;
    lines.push(deriveLine(kId, key, entry, inputs, specificityRampBand, allRelevantKeyIds));
  }

  // So the result does not depend on the order of the map.
  lines.sort((a, b) => a.slotId.localeCompare(b.slotId));

  const skeletonSignature = lines.map((l) => `${l.slotId}:${l.targetSessionCount}:${l.candidateTemplateIds.join('|')}`).join(';');
  const skeletonUnchanged = previousWeekPrescription !== null && previousWeekPrescription.skeletonSignature === skeletonSignature;
  const consecutiveKeepWeeks = skeletonUnchanged ? previousWeekPrescription!.consecutiveKeepWeeks + 1 : 0;
  const reviewDue = consecutiveKeepWeeks >= REVIEW_DUE_AFTER_CONSECUTIVE_KEEP_WEEKS;

  return {
    id: makeId('weeklyprescription'),
    weekStartDate,
    lines,
    strengthConstraintSnapshot: inputs.strengthStrategy
      ? { strategyId: inputs.strengthStrategy.id, sessionsPerWeek: inputs.strengthStrategy.sessionsPerWeek }
      : undefined,
    skeletonSignature,
    consecutiveKeepWeeks,
    reviewDue,
    specificityRampBand,
    goalSnapshot: goalDaysToGoal,
    generatedBy: ['engine/weeklyPrescriptionBuilder.ts#buildWeeklyPrescription'],
    computedAt: new Date().toISOString(),
  };
}
