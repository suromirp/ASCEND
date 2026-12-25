// Works out the forecast weeks one by one and places the result. Only for the forecast: the caller must never pass
// this week or the next, because those change through your approval.

import type { PlannedSession, SessionTemplate, SessionLog } from '../../models/training';
import { patternSlotOf } from './programLayout';
import type { Program } from '../../models/program';
import type { TrainingAvailability, TrainingStrategyProfile } from '../../models/goalEngineConfig';
import type { PlanChangeProposal, PlanChangeItem } from '../../models/planChange';
import type { TrainingGoal } from '../../models/goals';
import type { ProgressionDecision } from '../../models/progression';
import type { TrainingPrescription } from '../../models/prescription';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import type { WeeklyPrescription } from '../../models/weeklyPrescription';
import type { GoalOverview } from '../goals/goalOverview';
import { keyId } from '../goals/capability';
import { committedWeekStartDates } from './planningHorizon';
import { reconcileWeekComposition, type ReconciliationTarget } from '../week/weekReconciliation';
import { URGENT_GOAL_SWAP_THRESHOLD_PCT, CALM_GOAL_SWAP_THRESHOLD_PCT } from '../forge/program/strengthScheduling';
import {
  resolveWeeklyCapabilityDemand,
  computeBaselineCoverage,
  buildWeeklyPrescription,
  dedupeDesiredSlots,
  type DesiredSlot,
} from './weeklyPrescriptionBuilder';
import { proposeRunningPrescription } from './specialists/running';
import { proposeCyclingPrescription } from './specialists/cycling';
import { templateSport, WEEK_SHAPE_STRENGTH } from '../history/sports';
import { proposeMountainAdventurePrescription } from './specialists/mountainAdventure';
import { writeTrainingPrescription } from '../forge/program/prescriptionWriter';
import { addDays } from '../../utils/dates';
import { makeId } from '../../utils/id';
import { hasRole, isTestOrRace } from './templateRoles';
import { ISSUE_NOT_ALL_PLACED } from './proposalIssues';

const SOURCE = 'engine/weeklyPrescriptionEngine.ts#computeWeeklyPrescriptionPlan';
// Rest is never taken out for something else.
const PROTECTED_TYPES = new Set(['recovery'] as const);
// Tests, races and accepted extra trainings stand in a week for a reason of their own, so the prescription never
// removes them. "Bergconditie" is the exception, because the prescription swaps it with the long run itself.
const keptOutsidePattern = (t: Pick<SessionTemplate, 'id' | 'roles'>) => isTestOrRace(t) || (hasRole(t, 'extra') && t.id !== 'tpl_bergconditie');

/**
 * True for a session of the weekly pattern or one that fills its slot, for a strength training that only your week shape
 * gives a day, and for anything you or an accepted proposal fixed.
 */
export function keepsInPlace(template: Pick<SessionTemplate, 'id' | 'defaultDayOfWeek' | 'roles'>, session?: Pick<PlannedSession, 'lock' | 'leave'>): boolean {
  // A period of yours put it there or moved it.
  return !!session?.lock || !!session?.leave || template.defaultDayOfWeek !== undefined || WEEK_SHAPE_STRENGTH.includes(template.id) || patternSlotOf(template.id) !== template.id || keptOutsidePattern(template);
}

// The full target for the week: the new requests plus what the 'keep' lines already have. The highest count per
// template wins, so a shared template is not counted twice.
function buildTargetTemplateIds(lines: WeeklyPrescription['lines'], desiredSlots: DesiredSlot[]): string[] {
  const countByTemplate = new Map<string, number>();
  for (const slot of desiredSlots) {
    countByTemplate.set(slot.templateId, Math.max(countByTemplate.get(slot.templateId) ?? 0, slot.count));
  }
  for (const line of lines) {
    if (line.decision !== 'keep') continue;
    const templateId = line.candidateTemplateIds[0];
    if (!templateId || line.targetSessionCount <= 0) continue;
    countByTemplate.set(templateId, Math.max(countByTemplate.get(templateId) ?? 0, line.targetSessionCount));
  }
  return [...countByTemplate.entries()].flatMap(([templateId, count]) => Array<string>(count).fill(templateId));
}

// A session that is another candidate for the same line already serves it. Without this it would be taken out and
// replaced by the first candidate.
function satisfyWithExistingSessions(targetIds: string[], lines: WeeklyPrescription['lines'], weekSessions: PlannedSession[]): string[] {
  const available = new Map<string, number>();
  for (const s of weekSessions) if (s.status !== 'skipped') available.set(s.templateId, (available.get(s.templateId) ?? 0) + 1);
  const take = (id: string) => {
    const n = available.get(id) ?? 0;
    if (n <= 0) return false;
    available.set(id, n - 1);
    return true;
  };
  const result: string[] = [];
  const unmatched: string[] = [];
  for (const id of targetIds) (take(id) ? result : unmatched).push(id);
  for (const id of unmatched) {
    const substitute = lines.filter((l) => l.candidateTemplateIds[0] === id).flatMap((l) => l.candidateTemplateIds.slice(1)).find(take);
    result.push(substitute ?? id);
  }
  return result;
}

function buildReconciliationTarget(lines: WeeklyPrescription['lines'], desiredSlots: DesiredSlot[], weekSessions: PlannedSession[]): ReconciliationTarget {
  const familyTemplateIds = new Set(lines.flatMap((l) => l.candidateTemplateIds));
  const targetTemplateIds = satisfyWithExistingSessions(buildTargetTemplateIds(lines, desiredSlots), lines, weekSessions);

  return {
    isInFamily: (_session, template) => familyTemplateIds.has(template.id),
    targetTemplateIds,
    removeReason: (template) => `Weekprescriptie: ${template.name} hoort niet meer bij de berekende samenstelling van deze week.`,
    addReason: (template) => `Weekprescriptie: ${template.name} toegevoegd volgens de berekende weekprescriptie.`,
    protectedTypes: PROTECTED_TYPES,
    urgentSwapThresholdPct: URGENT_GOAL_SWAP_THRESHOLD_PCT,
    calmSwapThresholdPct: CALM_GOAL_SWAP_THRESHOLD_PCT,
    source: SOURCE,
    // Your own weekly pattern is the program: the prescription adds to it and never takes a session of it out.
    keepInPlace: (session, template) => keepsInPlace(template, session),
  };
}

// Strength has its own program and rest has nothing to scale, so neither gets a prescription here.
function buildPrescriptionForLine(
  template: SessionTemplate,
  decision: ProgressionDecision,
  plannedSessionId: string,
  line: WeeklyPrescription['lines'][number],
): TrainingPrescription | null {
  const midpoint = (range?: { min: { amount: number }; max: { amount: number } }) => (range ? (range.min.amount + range.max.amount) / 2 : undefined);

  if (templateSport(template) === 'cycling') {
    const candidate = proposeCyclingPrescription({ decision, plannedSessionId, candidateDurationMinutes: midpoint(line.targetDuration) });
    return writeTrainingPrescription(candidate);
  }
  if (template.type === 'cardio') {
    const candidate = proposeRunningPrescription({ decision, plannedSessionId, candidateDistanceKm: midpoint(line.targetDistance) });
    return writeTrainingPrescription(candidate);
  }
  if (template.type === 'hiking') {
    const candidate = proposeMountainAdventurePrescription({
      // The numbers of the line already hold the taper, so the specialist must not apply it again.
      decision: { ...decision, taperReductionFactor: undefined },
      plannedSessionId,
      candidateElevationGainM: midpoint(line.elevationGain),
      candidateElevationLossM: midpoint(line.elevationLoss),
      candidatePackWeightKg: line.packWeight?.amount,
    });
    return writeTrainingPrescription(candidate);
  }
  return null;
}

export interface WeeklyPrescriptionPlanResult {
  prescriptions: WeeklyPrescription[];
  newTrainingPrescriptions: TrainingPrescription[];
  proposal: PlanChangeProposal;
}

export function computeWeeklyPrescriptionPlan(
  weekStarts: string[],
  goals: TrainingGoal[],
  goalOverviews: GoalOverview[],
  decisionsByKey: Map<string, ProgressionDecision>,
  plannedSessions: PlannedSession[],
  templates: SessionTemplate[],
  availability: TrainingAvailability,
  strengthStrategy: StrengthProgramStrategy | null,
  previousPrescriptions: WeeklyPrescription[],
  sessionLogs: SessionLog[],
  program: Program | null | undefined,
  sameDayPairingPreference: TrainingStrategyProfile['sameDayPairingPreference'] | undefined,
  asOf: string,
  // A sport that is switched off gives no new or changed sessions. Its existing ones stay outside this pass, so
  // nothing moves or removes them either.
  isTemplatePlannable: (template: SessionTemplate) => boolean = () => true,
): WeeklyPrescriptionPlanResult {
  const plannableTemplates = templates.filter(isTemplatePlannable);
  // What is needed from the goals is already in `goalOverviews` and `decisionsByKey`.
  void goals;
  const templateById = new Map(templates.map((t) => [t.id, t]));

  // Once, before the weeks.
  const resolvedDemand = resolveWeeklyCapabilityDemand(goalOverviews, decisionsByKey);

  // The last committed week, and never a forecast week that has not happened yet.
  const [, latestCommittedWeekStart] = committedWeekStartDates(asOf);
  const anchorBaselineCoverage = computeBaselineCoverage(latestCommittedWeekStart, plannedSessions, templates);

  const prescriptions: WeeklyPrescription[] = [];
  const items: PlanChangeItem[] = [];
  const alternatives: PlanChangeProposal['alternatives'] = [];
  const newTrainingPrescriptions: TrainingPrescription[] = [];
  let noFreeDayWeekCount = 0;

  // In order, because each week compares itself with the one before. A stored week goes before a fresh one, which
  // only fills the gap when nothing was stored yet.
  const persistedByWeek = new Map(previousPrescriptions.map((p) => [p.weekStartDate, p]));
  const freshByWeek = new Map<string, WeeklyPrescription>();

  const sortedWeekStarts = [...weekStarts].sort();
  sortedWeekStarts.forEach((weekStartDate, index) => {
    // From 1: two weeks ahead is 1.
    const weeksIntoForecast = index + 1;
    const previousWeekStart = addDays(weekStartDate, -7);
    const previousWeekPrescription = persistedByWeek.get(previousWeekStart) ?? freshByWeek.get(previousWeekStart) ?? null;

    const prescription = buildWeeklyPrescription({
      weekStartDate,
      weeksIntoForecast,
      goalOverviews,
      resolvedDemand,
      anchorBaselineCoverage,
      plannedSessions,
      templates: plannableTemplates,
      previousWeekPrescription,
      strengthStrategy,
      asOf,
    });
    prescriptions.push(prescription);
    freshByWeek.set(weekStartDate, prescription);

    // Over all lines together, never per line.
    const desiredSlots = dedupeDesiredSlots(prescription.lines, plannableTemplates);
    const target = buildReconciliationTarget(prescription.lines, desiredSlots, plannedSessions.filter((s) => s.weekStartDate === weekStartDate));

    const week = reconcileWeekComposition(
      weekStartDate, target, plannedSessions, templateById, availability, new Set(), goalOverviews, sessionLogs, program, sameDayPairingPreference,
    );
    items.push(...week.items);
    alternatives.push(...week.alternatives);
    if (week.noFreeDay) noFreeDayWeekCount++;

    // Lines with the same number of sessions but other numbers: the sessions that are already planned get a new
    // prescription.
    const handledSessionIds = new Set(items.map((i) => i.plannedSessionId).filter((id): id is string => !!id));
    const weekSessions = plannedSessions.filter((s) => s.weekStartDate === weekStartDate && s.status !== 'skipped');

    for (const line of prescription.lines) {
      if (line.decision !== 'progress' && line.decision !== 'reduce' && line.decision !== 'taper') continue;
      const servingSessions = weekSessions.filter((s) => !handledSessionIds.has(s.id) && line.candidateTemplateIds.includes(s.templateId));
      const sourceDecision = resolvedDemand.get(keyId(line.primaryKey))?.decision;
      if (!sourceDecision) continue;

      for (const session of servingSessions) {
        const template = templateById.get(session.templateId);
        if (!template) continue;

        const written = buildPrescriptionForLine(template, sourceDecision, session.id, line);
        if (!written) continue;
        newTrainingPrescriptions.push(written);
        handledSessionIds.add(session.id);
        items.push({ plannedSessionId: session.id, action: 'replace', newPrescriptionId: written.id, reason: written.reason, generatedBy: written.generatedBy });
      }
    }
  });

  const unplaceableNote = noFreeDayWeekCount > 0
    // A week also counts here when a day is free but not allowed: no training day, too little time, or too close to
    // a heavy day.
    ? ` In ${noFreeDayWeekCount} ${noFreeDayWeekCount === 1 ? 'week' : 'weken'} past niet alles: er is geen dag waar het bij kan.`
    : '';

  const proposal: PlanChangeProposal = {
    id: makeId('planchange'),
    trigger: 'weekly_prescription_computed',
    issue: items.length > 0 ? 'Weekplan bijgewerkt' : noFreeDayWeekCount > 0 ? ISSUE_NOT_ALL_PLACED : 'Geen aanpassingen nodig',
    changes: items,
    alternatives,
    consequences: `Geldt over twee weken. Deze en volgende week blijven zoals ze zijn.${unplaceableNote}`,
    explanation: 'De oefeningen van je krachttrainingen blijven zoals ze zijn.',
    createdAt: new Date().toISOString(),
  };

  return { prescriptions, newTrainingPrescriptions, proposal };
}
