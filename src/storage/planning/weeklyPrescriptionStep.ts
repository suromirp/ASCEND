// The start step of the weekly prescription, apart from React so it can be tested. It writes only what differs in
// content: when nothing changes there is no write, no notice and no line in the change log. The caller shows the
// outcome.

import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import {
  TrainingGoalsRepo,
  SessionLogsRepo,
  CapabilityEvidenceRepo,
  PlannedSessionsRepo,
  SessionTemplatesRepo,
  GoalEngineConfigRepo,
  StrengthProgramStrategiesRepo,
  WeeklyPrescriptionsRepo,
  TrainingPrescriptionsRepo,
  PlanChangeProposalsRepo,
  GoalMilestonesRepo,
  MetaRepo,
  ProgramsRepo,
  SettingsRepo,
} from '../core/database';
import { todayISO } from '../../utils/dates';
import { activeGoalDemandKeys, computeProgressionDecisionsForKeys } from '../../engine/forge/program/progressionDecisions';
import { resolveHorizonZone } from '../../engine/planning/planningHorizon';
import { extractEvidenceFromLogs } from '../../engine/goals/capability';
import { computeReadiness } from '../../engine/goals/readiness';
import { computeCapacity } from '../../engine/goals/capacity';
import { targetPackWeightKg } from '../../engine/goals/demand';
import { computeActiveGoalOverviews } from '../../engine/goals/goalOverview';
import { computeWeeklyPrescriptionPlan } from '../../engine/planning/weeklyPrescriptionEngine';
import { changesOnAllowedDays, changesTheRoundKeeps, diffWeeklyPrescriptionPlan, realPlanChanges, samePlannedSession as sameSession, settleWithRound } from '../../engine/planning/weeklyPrescriptionDiff';
import { previewProgramHorizon, readHorizonStore, type HorizonStore } from '../core/databaseHorizon';
import { activeStrengthStrategy } from '../../engine/forge/program/strengthProgram';
import { applyPlanChangeItems } from '../../engine/planning/proposalEngine';
import type { TrainingGoal } from '../../models/goals';
import { declinedKinds } from '../../engine/planning/plannerCard';
import type { StoredResponse } from '../../engine/planning/learning';
import { askBeforeApplying } from '../../engine/planning/changeImpact';
import { planEndDay } from '../../engine/planning/programLayout';
import { dayRules, recoveryState, planKnows } from '../../engine/week/dayRules';
import { closingRecoveries, isClosable } from '../../engine/goals/goalClosingState';
import { isTemplatePlannable, fixedFrequencySports, templateSport, type Sport } from '../../engine/history/sports';
import { racePrepDecides } from '../../engine/running/racePrep';
import { strengthTrainingOn } from '../../engine/forge/program/strengthTraining';
import { planningAvailability } from '../../engine/week/timeBudget';

export type WeeklyPrescriptionStepOutcome =
  // `wrote` can still be true: only derived prescriptions were stored then.
  | { kind: 'unchanged'; wrote: boolean }
  // Nothing was written: the changes wait for your approval.
  | { kind: 'ask'; wrote: false; proposal: PlanChangeProposal; realChanges: PlanChangeItem[]; planned: PlannedSession[]; templates: SessionTemplate[]; goals: TrainingGoal[] }
  // Written, with a line in the change log.
  | { kind: 'applied'; wrote: true; proposal: PlanChangeProposal; realChanges: PlanChangeItem[]; planned: PlannedSession[]; templates: SessionTemplate[]; updatedSessions: PlannedSession[] };

// Only what the planning run leaves in place. Without this the prescription adds a training at every opening that
// the run takes out again, with two notices each time.
// The run reads the change log, so it must already see `proposal` in there: a test that the prescription removed
// comes back otherwise. The storage is read once for all rounds.
const ROUND_CHECKS = 8;
export async function keptByPlanningRound(changes: PlanChangeItem[], planned: PlannedSession[], proposal?: PlanChangeProposal): Promise<PlanChangeItem[]> {
  let store: HorizonStore | undefined;
  return settleWithRound(changes, async (current) => {
    const { sessions } = applyPlanChangeItems(current, planned);
    store ??= await readHorizonStore(planned);
    const proposals = proposal ? [...store.proposals, { ...proposal, changes: current, resolvedAt: new Date().toISOString(), resolution: 'accepted' as const }] : store.proposals;
    const round = await previewProgramHorizon({ sessions, releaseAnchors: false, store: { ...store, proposals } });
    return changesTheRoundKeeps(current, planned, round.after);
  }, ROUND_CHECKS);
}

export async function runWeeklyPrescriptionStep(asOf: string = todayISO(), { onlyAsk = false }: { onlyAsk?: boolean } = {}): Promise<WeeklyPrescriptionStepOutcome> {
  const [allGoals, logs, manualEvidence, planned, tpls, engineConfig, strategies, previousPrescriptions, programs, appSettings, storedTraining, responses] = await Promise.all([
    TrainingGoalsRepo.getAll(),
    SessionLogsRepo.getAll(),
    CapabilityEvidenceRepo.getAll(),
    PlannedSessionsRepo.getAll(),
    SessionTemplatesRepo.getAll(),
    GoalEngineConfigRepo.get(),
    StrengthProgramStrategiesRepo.getAll(),
    WeeklyPrescriptionsRepo.getAll(),
    ProgramsRepo.getAll(),
    SettingsRepo.get(),
    TrainingPrescriptionsRepo.getAll(),
    MetaRepo.get<Record<string, StoredResponse>>('adviceResponses'),
  ]);
  // A goal whose day has come asks for no training any more, also while you did not close it yet.
  const goals = allGoals.filter((g) => g.status !== 'active' || !isClosable(g) || g.targetDate > asOf);

  const keys = activeGoalDemandKeys(goals);
  // No active goal asks for anything.
  if (keys.length === 0) return { kind: 'unchanged', wrote: false };

  const forecastWeekStarts = [
    ...new Set(planned.filter((s) => resolveHorizonZone(s.weekStartDate, asOf) === 'forecast').map((s) => s.weekStartDate)),
  ].sort();
  // Nothing is planned that far ahead yet.
  if (forecastWeekStarts.length === 0) return { kind: 'unchanged', wrote: false };

  const allEvidence = [...extractEvidenceFromLogs(logs), ...manualEvidence];
  const readiness = computeReadiness(logs, planned, 28, asOf, programs[0]?.startDate);
  const packWeightTargetKg = goals
    .filter((g) => g.status === 'active')
    .map((g) => targetPackWeightKg(g.requirements))
    .find((v) => v !== undefined);
  const capacity = computeCapacity(logs, 28, asOf, packWeightTargetKg);
  const recentLogs = [...logs].sort((a, b) => b.completedDate.localeCompare(a.completedDate));
  const decisionsByKey = computeProgressionDecisionsForKeys(keys, allEvidence, readiness, capacity, engineConfig.guardrails, recentLogs, asOf, goals);
  const overviews = computeActiveGoalOverviews(goals, allEvidence, engineConfig.availability, engineConfig.guardrails, asOf);

  const { prescriptions, newTrainingPrescriptions, proposal } = computeWeeklyPrescriptionPlan(
    forecastWeekStarts, goals, overviews, decisionsByKey, planned, tpls, planningAvailability(engineConfig.availability, appSettings.restDay),
    activeStrengthStrategy(strategies) ?? null, previousPrescriptions, [], programs[0] ?? null,
    engineConfig.strategy.sameDayPairingPreference, asOf,
    // A sport with a fixed number per week keeps that number, so nothing is added or removed. With strength
    // switched off no strength training comes back this way.
    (t) => isTemplatePlannable(t, appSettings.enabledSports) && planKnows(t, !strengthTrainingOn(appSettings)) && !fixedFrequencySports(appSettings).includes(templateSport(t) as Sport),
  );

  // The plan ends the day before the main goal, so never a session on that day or later, nor on a race day or a day of a trek.
  const anchorDay = planEndDay(allGoals, await GoalMilestonesRepo.getAll(), asOf, appSettings.afterMainGoal, appSettings);
  const raceDays = new Set([...planned.filter((s) => s.templateId === 'tpl_race').map((s) => s.scheduledDate), ...(programs[0]?.trekDays ?? [])]);
  // Nor on a day where the day rules allow no addition: a holiday or trip, a period without a gym, an illness and
  // building back from it, and the recovery after a closed goal.
  const addRules = dayRules({ today: asOf, leave: appSettings.leavePeriods, illness: appSettings.illnessEpisodes, ...recoveryState(closingRecoveries(allGoals)) });
  // For a day in the past the rule answers 'history'. Then only a holiday, a trip or a period without a gym blocks
  // it.
  const addBlocked = (date: string) => {
    const v = addRules.may({ date, step: 'add' });
    return !v.ok && (v.cause !== 'history' || v.also.some((c) => c === 'off' || c === 'trek' || c === 'nogym'));
  };
  const blockedDay = (date: string) => (!!anchorDay && date >= anchorDay) || raceDays.has(date) || addBlocked(date);
  const byTemplate = new Map(tpls.map((t) => [t.id, t]));
  const byRow = new Map(planned.map((s) => [s.id, s]));
  const declined = declinedKinds(responses, allGoals);
  const wanted = changesOnAllowedDays(proposal.changes, blockedDay, (templateId) => declined.has(templateId));
  const allowedChanges = wanted.filter((c) => {
    const row = c.newSessionDraft ?? (c.plannedSessionId ? byRow.get(c.plannedSessionId) : undefined);
    return !row || !(c.action === 'add' || c.action === 'remove') || !racePrepDecides(byTemplate.get(row.templateId), row.scheduledDate);
  });

  // The engine gives fresh ids and times on every run, so without this comparison every opening writes and reports
  // the same.
  const delta = diffWeeklyPrescriptionPlan(
    { prescriptions, newTrainingPrescriptions, changes: allowedChanges },
    { weekly: previousPrescriptions, training: storedTraining },
  );
  proposal.changes = await keptByPlanningRound(delta.changes, planned, proposal);

  // Worked out before anything is stored, so the count below can compare the outcome.
  const { sessions: updatedSessions, unsupported } = applyPlanChangeItems(proposal.changes, planned);

  // A new prescription is no change while the row of the training stays the same: it is a new calculation that
  // nobody can see. The prescription itself is still stored below.
  const realChanges = realPlanChanges(proposal.changes, { before: planned, after: updatedSessions });

  // By the setting for changes this becomes a question instead of being applied in the background. A training that
  // stands on the plan moves only after your word, unless you chose that the app does everything itself. A refused set
  // is not asked again, because its id follows from the changes themselves.
  const otherDay = appSettings.changeApplyMode !== 'auto_all' && realChanges.some((c) => c.action === 'move' || c.action === 'swap');
  if (realChanges.length > 0 && (otherDay || askBeforeApplying(realChanges, planned, asOf, appSettings.changeApplyMode))) {
    return { kind: 'ask', wrote: false, proposal, realChanges, planned, templates: tpls, goals: allGoals };
  }
  // Only whether there is a question, so nothing is stored.
  if (onlyAsk) return { kind: 'unchanged', wrote: false };

  if (unsupported.length > 0) {
    // All or nothing, never a part of the changes.
    console.error('Weekly Prescription Builder: refusing to apply, unsupported plan change items present', unsupported);
    return { kind: 'unchanged', wrote: false };
  }

  let wrote = false;

  const plannedById = new Map(planned.map((s) => [s.id, s]));
  for (const session of updatedSessions) {
    const before = plannedById.get(session.id);
    if (!before || !sameSession(before, session)) {
      await PlannedSessionsRepo.put(session);
      wrote = true;
    }
  }

  // A session has at most one current prescription, so replace it and never add a second.
  for (const prescription of delta.trainingToWrite) {
    const existing = await TrainingPrescriptionsRepo.byPlannedSession(prescription.plannedSessionId);
    if (existing) await TrainingPrescriptionsRepo.delete(existing.id);
    await TrainingPrescriptionsRepo.put(prescription);
    wrote = true;
  }

  // One row per week. Why it changed is in the change log.
  for (const wp of delta.weeklyToWrite) {
    const existing = await WeeklyPrescriptionsRepo.byWeekStartDate(wp.weekStartDate);
    if (existing) await WeeklyPrescriptionsRepo.delete(existing.id);
    await WeeklyPrescriptionsRepo.put(wp);
    wrote = true;
  }

  // The prescriptions above are derived data, so they give no line in the log and no notice.
  if (realChanges.length === 0) return { kind: 'unchanged', wrote };

  // Resolved at once, because the forecast range applies by itself.
  await PlanChangeProposalsRepo.put({ ...proposal, resolvedAt: new Date().toISOString(), resolution: 'accepted' });

  return { kind: 'applied', wrote: true, proposal, realChanges, planned, templates: tpls, updatedSessions };
}
