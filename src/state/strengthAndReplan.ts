// The background planning after opening (availability, weekly prescription) and the strength program steps:
// activate, place, review and recommend.

import { useCallback, type Dispatch, type SetStateAction } from 'react';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import {
  ProgramsRepo,
  SessionTemplatesRepo,
  PlannedSessionsRepo,
  SessionLogsRepo,
  TrainingGoalsRepo,
  InjuryNotesRepo,
  CapabilityEvidenceRepo,
  PlanChangeProposalsRepo,
  StrengthProgramStrategiesRepo,
  StrengthProgramRecommendationsRepo,
  GoalEngineConfigRepo,
  SettingsRepo,
} from '../storage/core/database';
import { extractEvidenceFromLogs } from '../engine/goals/capability';
import { planningAvailability } from '../engine/week/timeBudget';
import { floorWeeks, openWeeks } from '../engine/week/floorWeeks';
import { runWeeklyPrescriptionStep } from '../storage/planning/weeklyPrescriptionStep';
import { applyPlanChangeItems } from '../engine/planning/proposalEngine';
import { plannerCard } from '../engine/planning/plannerCard';
import { prescriptionSummary, describeChanges } from '../engine/planning/changeImpact';
import { applyScheduleAnomalyFixNow } from '../storage/planning/scheduleAnomalyFix';
import { snapshotWritten } from '../storage/history/undoPlanChange';
import type { Advice } from '../engine/today/adviceEngine';
import type { BlockUndo, PlanChangeProposal, RecentPlanChange } from '../models/planChange';
import type { PlannedSession } from '../models/training';
import type { SyncTouch } from '../engine/history/undoGuard';
import { blockNoticeText, placedNowNotice, touchedBlocks, type MovedBlock } from '../engine/forge/program/strengthBlockUndo';
import { joinGoalAndBlock } from '../engine/goals/goalBlockNotice';
import type { SwapMove } from '../engine/forge/session/exerciseSwaps';
import { strengthBlockText } from '../text/strengthBlock';
import { computeActiveGoalOverviews } from '../engine/goals/goalOverview';
import {
  activeStrengthStrategy,
  daysUntilBlockEnd,
  firstOpenDay,
  startedNow,
  computeStrengthReviewTriggers,
  buildStrengthProgramRecommendation,
  type StrengthReviewSignals,
} from '../engine/forge/program/strengthProgram';
import { placementStartDate, resolveEveningBefore } from '../engine/today/eveningBefore';
import { computeStrengthPlacementPlan, computeStrengthPlacementPlanForCommittedRange } from '../engine/forge/program/strengthScheduling';
import { todayISO, daysBetween, localDateOf } from '../utils/dates';
import { injuryChangedSince } from '../engine/body/injuryKind';
import type { ActivateBlock } from '../storage/forge/strengthBlockAccept';
import { serialActivation, writePlacementRows, writeStrengthBlock, type ActivationTicket } from '../storage/forge/strengthBlockWrite';
import { bumpPlanRevision, planSettled } from './planningSync';
import { plannerAdviceNow } from './plannerAdviceNow';

// Writes the rows a placement touched and its record in the change log. Gives back what the notice needs to undo it.
async function writePlacement(proposal: PlanChangeProposal, planned: PlannedSession[], updated: PlannedSession[], ticket: ActivationTicket, block?: StrengthProgramStrategy, move?: SwapMove, plan?: { blockId: string; from?: string; today: string }): Promise<Pick<RecentPlanChange, 'before' | 'addedIds'> & Pick<MovedBlock, 'swaps' | 'plan'>> {
  const touchedIds = new Set(proposal.changes.map((c) => c.plannedSessionId).filter((id): id is string => Boolean(id)));
  const originalIds = new Set(planned.map((s) => s.id));
  const rows = updated.filter((s) => touchedIds.has(s.id) || !originalIds.has(s.id));
  const moved = await writePlacementRows({ rows, proposal: { ...proposal, resolvedAt: new Date().toISOString(), resolution: 'accepted' }, ticket, ...(block ? { block } : {}), ...(move ? { move } : {}), ...(plan ? { plan } : {}) });
  return { ...moved, before: planned.filter((s) => touchedIds.has(s.id)), addedIds: updated.filter((s) => !originalIds.has(s.id)).map((s) => s.id) };
}

export function useStrengthAndReplan(deps: {
  setRecentChange: Dispatch<SetStateAction<RecentPlanChange | null>>;
  setPlannerAdvice: Dispatch<SetStateAction<Advice | null>>;
  refresh: (fromOtherWindow?: boolean) => Promise<void>;
}) {
  const { setRecentChange, setPlannerAdvice, refresh } = deps;
  // Decides what each forecast week holds (weeklyPrescriptionEngine.ts); candidatePlacement.ts decides where.
  // Reads the repos, since it fires right after refresh(). No active goal or no forecast weeks: nothing.
  const runWeeklyPrescriptionBuild = useCallback(async () => {
    // Read, compute, compare with storage and write only the difference: storage/planning/weeklyPrescriptionStep.ts.
    // Nothing changed means nothing written, no notice and no log line.
    const outcome = await runWeeklyPrescriptionStep();

    if (outcome.kind === 'ask') {
      setPlannerAdvice(plannerCard(outcome));
      return;
    }
    // An earlier question no longer holds.
    setPlannerAdvice(null);

    if (outcome.kind === 'applied') {
      // Say what changed, even though it was automatic.
      const { proposal, realChanges, planned, templates: tpls, updatedSessions } = outcome;
      const touched = new Set(realChanges.map((c) => c.plannedSessionId).filter((id): id is string => Boolean(id)));
      const originalIds = new Set(planned.map((s) => s.id));
      const before = planned.filter((x) => touched.has(x.id));
      const addedIds = updatedSessions.filter((x) => !originalIds.has(x.id)).map((x) => x.id);
      setRecentChange({
        id: proposal.id,
        trigger: proposal.trigger,
        title: 'Weekplanning bijgewerkt',
        lines: describeChanges(realChanges, planned, tpls),
        summary: prescriptionSummary(realChanges),
        why: proposal.consequences,
        before,
        addedIds,
        written: await snapshotWritten(before, addedIds),
        createdAt: new Date().toISOString(),
      });
    }

    if (outcome.wrote) await refresh();
  }, [refresh, setRecentChange, setPlannerAdvice]);

  // The question worked out again on the plan of now, so it never stands there with days that no longer fit.
  const recheckPlannerAdvice = useCallback(async () => {
    const now = await plannerAdviceNow();
    setPlannerAdvice((prev) => (prev?.id === now?.id ? prev : now));
  }, [setPlannerAdvice]);

  // Activation of a strength program in one transaction: placement is recomputed fresh on live data here, rather
  // than trusting the preview a moment earlier.
  const activateStrengthProgram = useCallback(
    (strategy: StrengthProgramStrategy, accepted?: Parameters<ActivateBlock>[1]): Promise<boolean> => serialActivation(async (ticket) => {
      const [planned, tpls, engineConfig, goals, logs, manualEvidence, programs] = await Promise.all([
        PlannedSessionsRepo.getAll(),
        SessionTemplatesRepo.getAll(),
        GoalEngineConfigRepo.get(),
        TrainingGoalsRepo.getAll(),
        SessionLogsRepo.getAll(),
        CapabilityEvidenceRepo.getAll(),
        ProgramsRepo.getAll(),
      ]);
      const asOf = todayISO();
      const allEvidence = [...extractEvidenceFromLogs(logs), ...manualEvidence];
      const overviews = computeActiveGoalOverviews(goals, allEvidence, engineConfig.availability, engineConfig.guardrails, asOf);

      const { restDay, leavePeriods } = await SettingsRepo.get();
      const proposal = computeStrengthPlacementPlan(strategy, planned, tpls, planningAvailability(engineConfig.availability, restDay), asOf, overviews, programs[0] ?? null, engineConfig.strategy.sameDayPairingPreference, leavePeriods);
      const { sessions: updatedSessions, unsupported } = applyPlanChangeItems(proposal.changes, planned);
      if (unsupported.length > 0) {
        // Never a partial apply, as in the weekly prescription.
        console.error('Strength placement: refusing to apply, unsupported plan change items present', unsupported);
        return false;
      }

      // Only one strategy is 'active' or 'ending' at a time; a new block retires the previous one to 'completed'
      // instead of deleting it. A second save right after the first updates that block.
      const strategiesBefore = accepted ? await StrengthProgramStrategiesRepo.getAll() : [];
      ticket.check();
      await writeStrengthBlock(strategy, new Date(), ticket);
      const { before, addedIds } = await writePlacement(proposal, planned, updatedSessions, ticket);
      // After your Akkoord the notice undoes the block, your choices and the planning in one go.
      const [strategiesAfter, stored, written] = await Promise.all([StrengthProgramStrategiesRepo.getAll(), SettingsRepo.get(), snapshotWritten(before, addedIds)]);
      // Let go while reading: a newer Akkoord may have written, and its notice stays.
      if (accepted && !ticket.released()) {
        const blockUndo: BlockUndo = { ...touchedBlocks(strategiesBefore, strategiesAfter), modelBefore: accepted.modelBefore, modelAfter: stored.strengthModel };
        const count = before.length + addedIds.length;
        const notice: RecentPlanChange = {
          id: proposal.id,
          trigger: proposal.trigger,
          ...blockNoticeText(blockUndo),
          summary: count === 0 ? strengthBlockText.notice.planSame : strengthBlockText.notice.planChanged(count),
          lines: describeChanges(proposal.changes, planned, tpls),
          before,
          addedIds,
          written,
          blockUndo,
          createdAt: new Date().toISOString(),
        };
        const { joins } = accepted;
        // With the goal of the same Akkoord it is one notice, so one undo takes back both.
        setRecentChange((prev) => (joins ? joinGoalAndBlock(prev, notice, joins) : undefined) ?? notice);
      }
      await refresh();
      return true;
    }),
    [refresh, setRecentChange],
  );

  const applyStrengthPlacementToCommittedRange = useCallback(
    // In the same row as activation: two writers of planning never interleave.
    // Only your own Akkoord gives a notice with undo; restarting the program also comes through here.
    (strategy: StrengthProgramStrategy, yourAkkoord = false): Promise<boolean> => serialActivation(async (ticket) => {
      // Your Akkoord writes the planning: let a running planning round finish first.
      await planSettled();
      const [planned, tpls, logs, engineConfig, goals, manualEvidence, programs, changes] = await Promise.all([
        PlannedSessionsRepo.getAll(),
        SessionTemplatesRepo.getAll(),
        SessionLogsRepo.getAll(),
        GoalEngineConfigRepo.get(),
        TrainingGoalsRepo.getAll(),
        CapabilityEvidenceRepo.getAll(),
        ProgramsRepo.getAll(),
        PlanChangeProposalsRepo.getAll(),
      ]);
      const asOf = todayISO();
      const floors = floorWeeks(changes, planned);
      const allEvidence = [...extractEvidenceFromLogs(logs), ...manualEvidence];
      const overviews = computeActiveGoalOverviews(goals, allEvidence, engineConfig.availability, engineConfig.guardrails, asOf);

      // asOf for the overviews stays today; the evening limit only affects where placement starts.
      const settings = await SettingsRepo.get();
      const proposal = computeStrengthPlacementPlanForCommittedRange(strategy, planned, tpls, planningAvailability(engineConfig.availability, settings.restDay), logs, placementStartDate(asOf, new Date(), resolveEveningBefore(settings).time), overviews, programs[0] ?? null, engineConfig.strategy.sameDayPairingPreference, settings.leavePeriods, floors);
      if (proposal.changes.length === 0) return false;

      const { sessions: updatedSessions, unsupported } = applyPlanChangeItems(proposal.changes, planned);
      if (unsupported.length > 0) {
        console.error('Strength placement (committed range): refusing to apply, unsupported plan change items present', unsupported);
        return false;
      }

      // The length of the block counts from its first training, so its start comes along. Read again: the caller holds
      // the block as it was when the screen opened.
      const block = (await StrengthProgramStrategiesRepo.getAll()).find((s) => s.id === strategy.id);
      const now = block ? startedNow(block, firstOpenDay(asOf, floors), new Date().toISOString()) : undefined;
      const move = block && now ? { templateIds: block.sessionTemplateIds, from: block.startDate, to: now.startDate, doneIds: logs.flatMap((l) => (l.templateId && l.completedDate === now.startDate ? [l.templateId] : [])) } : undefined;
      const { before, addedIds, swaps, plan } = await writePlacement(proposal, planned, updatedSessions, ticket, now, move, { blockId: strategy.id, ...(block && now ? { from: block.startDate } : {}), today: firstOpenDay(asOf, floors) });
      const written = await snapshotWritten(before, addedIds);
      const rowIn = (rows: PlannedSession[], id: string) => rows.find((s) => s.id === id) ?? null;
      const touched = new Map([...before.map((s) => s.id), ...addedIds].map((id): [string, SyncTouch] => [id, { before: rowIn(before, id), after: rowIn(written, id) }]));
      const lines = describeChanges(proposal.changes, planned, tpls);
      if (yourAkkoord && !ticket.released()) setRecentChange((prev) => placedNowNotice(prev, { strategyId: strategy.id, proposal, lines, before, addedIds, touched, now: new Date().toISOString(), weeks: openWeeks(floors, asOf), ...(block && now ? { moved: { before: block, after: now, ...(swaps ? { swaps } : {}) } } : {}), ...(plan ? { plan } : {}) }));
      bumpPlanRevision();
      await refresh();
      return true;
    }),
    [refresh, setRecentChange],
  );

  // The schedule anomaly fix, applied. Recomputed fresh on live data, since detection has no id to check staleness
  // against. False when nothing was left to fix, so the caller never reports false success.
  const applyScheduleAnomalyFix = useCallback(async (): Promise<boolean> => {
    await planSettled();
    // Your Akkoord on the card: what it moves is yours.
    const fixed = await applyScheduleAnomalyFixNow();
    if (!fixed) return false;
    bumpPlanRevision();
    await refresh();
    return true;
  }, [refresh]);

  // The manual trigger: computes and stores a recommendation at once.
  const reportStrengthSchemaEnded = useCallback(async () => {
    const [strategies, goals, logs, manualEvidence, engineConfig] = await Promise.all([
      StrengthProgramStrategiesRepo.getAll(),
      TrainingGoalsRepo.getAll(),
      SessionLogsRepo.getAll(),
      CapabilityEvidenceRepo.getAll(),
      GoalEngineConfigRepo.get(),
    ]);
    const asOf = todayISO();
    const allEvidence = [...extractEvidenceFromLogs(logs), ...manualEvidence];
    const overviews = computeActiveGoalOverviews(goals, allEvidence, engineConfig.availability, engineConfig.guardrails, asOf);
    const rec = buildStrengthProgramRecommendation({
      currentStrategy: activeStrengthStrategy(strategies),
      triggers: ['user_reported_schema_ended'],
      goalOverviews: overviews,
      asOf,
    });
    await StrengthProgramRecommendationsRepo.put(rec);
    await refresh();
  }, [refresh]);

  const resolveStrengthRecommendation = useCallback(
    async (id: string, resolution: 'accepted' | 'dismissed') => {
      const recs = await StrengthProgramRecommendationsRepo.getAll();
      const rec = recs.find((r) => r.id === id);
      if (!rec) return;
      await StrengthProgramRecommendationsRepo.put({ ...rec, resolvedAt: new Date().toISOString(), resolution });
      await refresh();
    },
    [refresh],
  );

  // The review check at opening only suggests, never rewrites, and only when nothing is pending, so restarts do not
  // stack recommendations. Reads the repos, since it fires right after refresh().
  const runStrengthReviewCheck = useCallback(async () => {
    const [strategies, existingRecs, goals, logs, manualEvidence, injuries, engineConfig, proposals] = await Promise.all([
      StrengthProgramStrategiesRepo.getAll(),
      StrengthProgramRecommendationsRepo.getAll(),
      TrainingGoalsRepo.getAll(),
      SessionLogsRepo.getAll(),
      CapabilityEvidenceRepo.getAll(),
      InjuryNotesRepo.getAll(),
      GoalEngineConfigRepo.get(),
      PlanChangeProposalsRepo.getAll(),
    ]);

    const currentStrategy = activeStrengthStrategy(strategies);
    if (!currentStrategy) return; // Nothing to review yet.
    if (existingRecs.some((r) => !r.resolvedAt)) return; // One is already pending.

    const asOf = todayISO();
    const allEvidence = [...extractEvidenceFromLogs(logs), ...manualEvidence];
    const overviews = computeActiveGoalOverviews(goals, allEvidence, engineConfig.availability, engineConfig.guardrails, asOf);

    // More than one 48-hour spacing cascade in 4 weeks is the "repeated lower-body conflicts" signal. It reuses the
    // reason text proposeMove stamps on its cascade proposals, not a second formula.
    const recentLegConflictCount = proposals.filter(
      (p) => daysBetween(localDateOf(p.createdAt), asOf) <= 28 && p.changes.some((c) => c.reason?.includes('48 uur hersteltijd')),
    ).length;

    const signals: StrengthReviewSignals = {
      daysUntilBlockEnd: daysUntilBlockEnd(currentStrategy, asOf),
      userReportedSchemaEnded: false,
      activeGoalChangedSinceBlockStart: goals.some((g) => g.status === 'active' && g.updatedAt > currentStrategy.updatedAt),
      goalEnteredNewPhaseSinceBlockStart: overviews.some((o) => o.focus.reasons.some((r) => r.component === 'phase')),
      availabilityOrPriorityChangedSinceBlockStart: Boolean(engineConfig.updatedAt && engineConfig.updatedAt > currentStrategy.updatedAt),
      recentLegConflictCount,
      injuryChangedSinceBlockStart: injuryChangedSince(injuries, currentStrategy.updatedAt),
    };

    const triggers = computeStrengthReviewTriggers(signals);
    if (triggers.length === 0) return;

    const rec = buildStrengthProgramRecommendation({ currentStrategy, triggers, goalOverviews: overviews, asOf });
    await StrengthProgramRecommendationsRepo.put(rec);
    await refresh();
  }, [refresh]);

  const rebuildRecommendations = useCallback(async () => {
    // The review check skips while one is pending; a deliberate rebuild wants a fresh look, so dismiss it first.
    const pendingRecs = await StrengthProgramRecommendationsRepo.getAll();
    for (const rec of pendingRecs.filter((r) => !r.resolvedAt)) {
      await StrengthProgramRecommendationsRepo.put({ ...rec, resolvedAt: new Date().toISOString(), resolution: 'dismissed' });
    }
    await runStrengthReviewCheck();
    await runWeeklyPrescriptionBuild();
    await refresh();
  }, [refresh, runStrengthReviewCheck, runWeeklyPrescriptionBuild]);

  return { runWeeklyPrescriptionBuild, recheckPlannerAdvice, activateStrengthProgram, applyStrengthPlacementToCommittedRange, applyScheduleAnomalyFix, reportStrengthSchemaEnded, resolveStrengthRecommendation, runStrengthReviewCheck, rebuildRecommendations };
}
