// Recording an accepted proposal, saving an answer to advice and undoing the last change.

import { watchText } from '../text/watch';
import { useCallback } from 'react';
import type { GoalEngineConfig } from '../models/goalEngineConfig';
import { SessionTemplatesRepo, TrainingGoalsRepo, MetaRepo, SettingsRepo, type AppSettings } from '../storage/core/database';
import { withPackWeight } from '../engine/goals/gr5Profile';
import { undoSwap, SWAP_UNDO_STALE } from '../storage/week/weekSwap';
import { undoKindChange, KIND_UNDO_STALE } from '../storage/history/kindChange';
import { undoWeekReplan, REPLAN_UNDO_STALE } from '../storage/week/weekReplan';
import { unlinkLogsNow } from '../storage/week/missedTraining';
import { PLANNER_RULE } from '../engine/planning/plannerCard';
import { weekText } from '../text/week';
import { inDutch } from '../text/language';
import { plannerAdviceNow } from './plannerAdviceNow';
import { PLAN_CHANGED_MEANWHILE, writePlanChange, type PlanChangeExtra, type PlanChangeWritten } from '../storage/week/planChangeWrite';
import { describeChanges } from '../engine/planning/changeImpact';
import { armFlip, disarmFlip } from '../utils/flipDom';
import { BLOCK_UNDO_STALE, PLAN_UNDO_PLANNED, PLAN_UNDO_STALE, undoPlanChangeNow } from '../storage/history/undoPlanChange';
import type { Advice } from '../engine/today/adviceEngine';
import { syncWatchWorkoutsAfterPlanChange } from '../storage/integrations/watchWorkouts';
import { restoreAlignments } from '../storage/integrations/watchAlign';
import type { PlanChangeProposal, RecentPlanChange } from '../models/planChange';
import type { SessionTemplate } from '../models/training';
import type { StoredResponse } from '../engine/planning/learning';
import { alsoAnswered, withAnswer } from '../engine/running/raceLeadInOffer';
import { withTargetMinutes } from '../engine/goals/goals';
import type { AdviceResponse, CommitOutcome, UndoRestore } from './appDataTypes';
import { bumpPlanRevision, failureNotice, planSettled, rereadStored } from './planningSync';
import type { Dispatch, SetStateAction } from 'react';

export function usePlanChangeActions(deps: {
  setGoalEngineConfig: Dispatch<SetStateAction<GoalEngineConfig>>;
  setSettings: Dispatch<SetStateAction<AppSettings>>;
  setRecentChange: Dispatch<SetStateAction<RecentPlanChange | null>>;
  recentChange: RecentPlanChange | null;
  setAdviceResponses: Dispatch<SetStateAction<Record<string, StoredResponse>>>;
  refresh: (fromOtherWindow?: boolean) => Promise<void>;
}) {
  const { setGoalEngineConfig, setSettings, setRecentChange, recentChange, setAdviceResponses, refresh } = deps;
  // The rows, the change log and what goes with them (`extra`) are one write: everything or nothing. The outcome tells
  // 'nothing' to do apart from 'stale' (stored plan changed and an item no longer fits). It throws when the write
  // fails, and then nothing was stored.
  const commitPlanChangeOutcome = useCallback(async (proposal: PlanChangeProposal, title: string, restore?: UndoRestore, extra?: PlanChangeExtra): Promise<CommitOutcome> => {
    // A 'keep' that clears the mark of a period, or with a new length, is a write too. Merging writes the fields
    // forgeAdd and mergedInto with 'keep'.
    const real = proposal.changes.filter((c) => c.action !== 'keep' || c.leave === null || c.plannedMinutes !== undefined || c.forgeAdd !== undefined || c.mergedInto !== undefined);
    if (real.length === 0) return 'nothing';
    armFlip();
    let tpls: SessionTemplate[];
    let done: PlanChangeWritten | 'stale';
    try {
      await planSettled();
      tpls = await SessionTemplatesRepo.getAll();
      done = await writePlanChange(proposal, extra);
    } catch (err) {
      disarmFlip();
      throw err;
    }
    if (done === 'stale') {
      disarmFlip();
      // The notice sends you to what is there now, so the screen has to show that.
      await refresh().catch(() => undefined);
      return 'stale';
    }
    setRecentChange({
      id: proposal.id,
      trigger: proposal.trigger,
      title,
      lines: describeChanges(proposal.changes, done.planned, tpls),
      ...(real.length > 1 && real.every((c) => c.action === 'add') ? { summary: inDutch(() => weekText.addedNotice(real.length)) } : {}),
      why: proposal.consequences,
      before: done.before,
      addedIds: done.addedIds,
      written: done.written,
      settingsBefore: restore?.settings,
      configBefore: restore?.config,
      createdAt: new Date().toISOString(),
      ...(extra?.answer ? { adviceId: extra.answer.adviceId } : {}),
    });
    if (done.settings) setSettings(done.settings);
    if (done.responses) setAdviceResponses(done.responses);
    bumpPlanRevision();
    await rereadStored(refresh);
    // The intervals.icu calendar follows now, not at the next opening; in the background, and nothing happens while
    // the switch is off.
    void syncWatchWorkoutsAfterPlanChange();
    return 'applied';
  }, [refresh, setRecentChange, setSettings, setAdviceResponses]);

  // True when applied; false for nothing to do or could not.
  const commitPlanChange = useCallback(
    async (proposal: PlanChangeProposal, title: string, restore?: UndoRestore, extra?: PlanChangeExtra): Promise<boolean> =>
      (await commitPlanChangeOutcome(proposal, title, restore, extra)) === 'applied',
    [commitPlanChangeOutcome],
  );

  // Throws when an accepted proposal was not written, so that the caller says so and the advice stays open.
  const respondToAdvice = useCallback(async (item: Advice, response: 'accepted' | 'declined') => {
    const answer: AdviceResponse = { response, at: new Date().toISOString(), ruleId: item.ruleId };
    let answered = false;
    if (response === 'accepted' && item.proposal) {
      // An added training names no row, so the write cannot see that its day closed or its place filled since the card
      // was made. The same question has to stand on the plan of now.
      if (item.ruleId === PLANNER_RULE && (await plannerAdviceNow())?.id !== item.id) {
        await refresh().catch(() => undefined);
        throw new Error(PLAN_CHANGED_MEANWHILE);
      }
      // A rest day from your rhythm goes with its layout. Undo reverts both.
      const rhythm = item.restDayRhythm;
      const restore: UndoRestore | undefined = rhythm ? { settings: { restDay: (await SettingsRepo.get()).restDay } } : undefined;
      const outcome = await commitPlanChangeOutcome(item.proposal, item.title, restore, {
        answer: { adviceId: item.id, response: answer },
        ...(rhythm ? { settings: { restDay: rhythm.restDay as AppSettings['restDay'] } } : {}),
      });
      if (outcome === 'stale') throw new Error(PLAN_CHANGED_MEANWHILE);
      answered = outcome === 'applied';
    }
    // Training through a rest week and "Deze week nog een keer" change the program through their own proposal with
    // Akkoord (planWeekLoadChange); this only records the answer, and undoing that notice brings the advice back.
    if (response === 'accepted' && (item.restWeekSkip || item.repeatWeek)) {
      setRecentChange((prev) => (prev && prev.trigger === 'week_load_changed' ? { ...prev, adviceId: item.id } : prev));
    }
    // Neutral waves without a goal: the same; undo brings the proposal back.
    if (response === 'accepted' && item.noGoalWaves) {
      setRecentChange((prev) => (prev && prev.trigger === 'direction_changed' ? { ...prev, adviceId: item.id } : prev));
    }
    // The very light ladder: undo brings the proposal back.
    if (response === 'accepted' && item.beginnerLadder) {
      setRecentChange((prev) => (prev && prev.trigger === 'availability_changed' ? { ...prev, adviceId: item.id } : prev));
    }
    // A rule of the planning on an existing plan: undo takes the consent away and brings the proposal back.
    if (response === 'accepted' && item.planUpdate) {
      setRecentChange((prev) => (prev && ['availability_changed', 'goal_changed'].includes(prev.trigger) ? { ...prev, adviceId: item.id, alsoAnswered: alsoAnswered(item) } : prev));
    }
    // The lead-in to the race block: undo removes the register and brings the proposal back.
    if (response === 'accepted' && item.raceLeadIn) {
      setRecentChange((prev) => (prev && prev.trigger === 'availability_changed' ? { ...prev, adviceId: item.id, alsoAnswered: alsoAnswered(item) } : prev));
    }
    // Easier restart: undo brings the proposal back.
    if (response === 'accepted' && item.reentry) {
      setRecentChange((prev) => (prev && prev.trigger === 'reentry_planned' ? { ...prev, adviceId: item.id } : prev));
    }
    // A goal setting (rule GR5-PACK-TENT): only on Akkoord.
    if (response === 'accepted' && item.goalChange) {
      const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.id === item.goalChange!.goalId);
      if (goal) {
        await TrainingGoalsRepo.put(withPackWeight(goal, item.goalChange.packWeightKg));
        await rereadStored(refresh);
      }
    }
    // A goal time proposal changes the goal, only on Akkoord.
    if (response === 'accepted' && item.goalTargetTime) {
      const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.id === item.goalTargetTime!.goalId);
      if (goal) {
        await TrainingGoalsRepo.put(withTargetMinutes(goal, item.goalTargetTime.minutes, new Date().toISOString()));
        await rereadStored(refresh);
      }
    }
    if (answered) return;
    const current = (await MetaRepo.get<Record<string, AdviceResponse>>('adviceResponses')) ?? {};
    const next = withAnswer(current, item, answer);
    await MetaRepo.set('adviceResponses', next);
    setAdviceResponses(next);
  }, [commitPlanChangeOutcome, refresh, setRecentChange, setAdviceResponses]);

  const undoRecentChange = useCallback(async () => {
    if (!recentChange || recentChange.failed) return;
    armFlip();
    await planSettled();
    // A swap is only undone when both rows are still what the swap wrote.
    if (recentChange.swapAfter) {
      try {
        await undoSwap(recentChange.before, recentChange.swapAfter);
      } catch (err) {
        disarmFlip();
        setRecentChange(failureNotice('Niet teruggezet', err instanceof Error && err.message === SWAP_UNDO_STALE ? SWAP_UNDO_STALE : 'Er ging iets mis; je week staat zoals hij na de ruil was.'));
        await refresh();
        return;
      }
      // Only the undo log entry; the rows are already back.
      await undoPlanChangeNow({ ...recentChange, before: [], addedIds: [] });
      setRecentChange(null);
      bumpPlanRevision();
      await refresh();
      return;
    }
    // A change of kind is only undone when the row is still what that choice wrote.
    if (recentChange.kindAfter && recentChange.before.length === 1) {
      try {
        await undoKindChange(recentChange.before[0], recentChange.kindAfter);
      } catch (err) {
        disarmFlip();
        setRecentChange(failureNotice('Niet teruggezet', err instanceof Error && err.message === KIND_UNDO_STALE ? KIND_UNDO_STALE : 'Er ging iets mis; je training staat zoals hij na de keuze was.'));
        await refresh();
        return;
      }
      await undoPlanChangeNow({ ...recentChange, before: [], addedIds: [] });
      setRecentChange(null);
      bumpPlanRevision();
      await refresh();
      return;
    }
    // A replanned week is only undone when the week is still what it wrote.
    if (recentChange.replan) {
      try {
        await undoWeekReplan({ before: recentChange.before, written: recentChange.replan.written, addedIds: recentChange.addedIds, removedIds: recentChange.replan.removedIds });
      } catch (err) {
        disarmFlip();
        setRecentChange(failureNotice('Niet teruggezet', err instanceof Error && err.message === REPLAN_UNDO_STALE ? REPLAN_UNDO_STALE : 'Er ging iets mis; je week staat zoals hij na het opnieuw plannen was.'));
        await refresh();
        return;
      }
      await undoPlanChangeNow({ ...recentChange, before: [], addedIds: [] });
      setRecentChange(null);
      bumpPlanRevision();
      await refresh();
      return;
    }
    // A log linked afterwards, or watch numbers taken over by typed trainings: when that was all the change did, only
    // the link goes or the hand-made numbers come back, and that is the undo.
    const rowsTouched = recentChange.before.length > 0 || recentChange.addedIds.length > 0;
    if (!rowsTouched && (recentChange.linkedLogIds?.length || recentChange.alignedLogIds?.length)) {
      try {
        if (recentChange.linkedLogIds?.length) await unlinkLogsNow(recentChange.linkedLogIds);
        if (recentChange.alignedLogIds?.length) await restoreAlignments(recentChange.alignedLogIds);
      } catch (err) {
        console.error('Ongedaan maken van de log mislukt:', err);
        disarmFlip();
        setRecentChange(failureNotice('Niet teruggezet', 'Er ging iets mis; je training staat zoals hij na de wijziging was.'));
        await refresh();
        return;
      }
      setRecentChange(null);
      bumpPlanRevision();
      await refresh();
      return;
    }
    // Settings, config, goals and rows back in one transaction, only when the rows are still exactly what the change
    // wrote and nothing of it was logged since. Otherwise nothing changes and the notice says so.
    let undone: Awaited<ReturnType<typeof undoPlanChangeNow>>;
    try {
      undone = await undoPlanChangeNow(recentChange);
    } catch (err) {
      disarmFlip();
      const known = err instanceof Error && [PLAN_UNDO_STALE, PLAN_UNDO_PLANNED, BLOCK_UNDO_STALE].includes(err.message);
      if (!known) console.error('Ongedaan maken mislukt:', err);
      setRecentChange(failureNotice('Niet teruggezet', known ? (err as Error).message : 'Er ging iets mis; je planning staat zoals hij na de wijziging was.'));
      await refresh();
      return;
    }
    // The link went back in the same transaction; the hand-made watch numbers come back after the rows. If that
    // fails the notice says so.
    if (recentChange.alignedLogIds?.length) {
      try {
        await restoreAlignments(recentChange.alignedLogIds);
      } catch (err) {
        console.error('Eigen cijfers terugzetten mislukt:', err);
        if (undone.settings) setSettings(undone.settings);
        if (undone.config) setGoalEngineConfig(undone.config);
        if (undone.responses) setAdviceResponses(undone.responses);
        setRecentChange(failureNotice('Half teruggezet', `Je planning staat weer zoals hij was, maar je eigen cijfers kwamen niet terug. Zet ze terug via Terugzetten bij ${watchText.link.pageTitle}.`));
        await refresh();
        return;
      }
    }
    if (undone.settings) setSettings(undone.settings);
    if (undone.config) setGoalEngineConfig(undone.config);
    if (undone.responses) setAdviceResponses(undone.responses);
    setRecentChange(null);
    await refresh();
    void syncWatchWorkoutsAfterPlanChange();
  }, [recentChange, refresh, setRecentChange, setGoalEngineConfig, setSettings, setAdviceResponses]);

  return { commitPlanChangeOutcome, commitPlanChange, respondToAdvice, undoRecentChange };
}
