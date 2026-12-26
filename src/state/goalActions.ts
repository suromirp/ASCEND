// Goals and milestones, strength tracked elsewhere, saving settings, and a notice without a calendar change.

import { useCallback } from 'react';
import type { TrainingGoal, GoalMilestone, GoalClosingOutcome } from '../models/goals';
import { readGoalClosing, withResult } from '../engine/goals/goalClosing';
import type { CelebrationEvent } from '../components/history/CompletionMoment';
import { haptics } from '../utils/haptics';
import { playMilestoneChime } from '../utils/sound';
import { pickVictoryQuote } from '../utils/quotes';
import { quoteFirstLanguage } from '../engine/settings/quoteSettings';
import { TrainingGoalsRepo, GoalMilestoneProgressRepo, SettingsRepo, milestoneProgressId, type AppSettings, type SettingsWrite } from '../storage/core/database';
import { withPackWeight } from '../engine/goals/gr5Profile';
import { orderForRestored } from '../engine/goals/goalList';
import type { PlanChangeProposal, RecentPlanChange } from '../models/planChange';
import { strengthTrackedExternally } from '../engine/forge/program/strengthProgram';
import { todayISO } from '../utils/dates';
import { makeId } from '../utils/id';
import { bumpPlanRevision, rereadStored } from './planningSync';
import { undoReentryNow } from '../storage/body/reentryUndo';
import { REENTRY_UNDONE_TITLE, reentryUndoneLine } from '../engine/body/reentry';
import { isMarathonGoal } from '../engine/goals/mainGoal';
import type { UndoRestore } from './appDataTypes';
import type { Dispatch, SetStateAction } from 'react';

export function useGoalActions(deps: {
  trainingGoals: TrainingGoal[];
  goalMilestones: GoalMilestone[];
  settings: AppSettings;
  setSettings: Dispatch<SetStateAction<AppSettings>>;
  setCelebration: Dispatch<SetStateAction<CelebrationEvent | null>>;
  setRecentChange: Dispatch<SetStateAction<RecentPlanChange | null>>;
  refresh: (fromOtherWindow?: boolean) => Promise<void>;
}) {
  const { trainingGoals, goalMilestones, settings, setSettings, setCelebration, setRecentChange, refresh } = deps;
  const clearMilestoneManually = useCallback(
    async (goalId: string, milestoneId: string) => {
      // One row per milestone, also when a log cleared it at the same moment.
      const added = await GoalMilestoneProgressRepo.addOnce({
        id: milestoneProgressId(goalId, milestoneId),
        goalId,
        milestoneId,
        clearedDate: todayISO(),
      });
      if (!added) {
        await refresh();
        return;
      }
      const title = goalMilestones.find((m) => m.goalId === goalId && m.id === milestoneId)?.title;
      await refresh();
      haptics.success();
      if (settings.introSoundEnabled) playMilestoneChime();
      if (title) setCelebration({ id: makeId('celebration'), kind: 'milestone', title, quote: pickVictoryQuote(quoteFirstLanguage(settings)) });
    },
    [goalMilestones, refresh, settings, setCelebration],
  );

  // The UI edits only targetDate and targetDistanceKm; the ladder content is static. targetDistanceKm is stored
  // as a 'distance'/'TOTAL_EVENT' GoalRequirement, upserted by kind. Setting or clearing targetDate also switches
  // the status between 'active' and 'paused', since an active goal needs a date.
  const updateGoal = useCallback(
    async (goalId: string, patch: { targetDistanceKm?: number; packWeightKg?: number }) => {
      const goal = trainingGoals.find((g) => g.id === goalId);
      if (!goal) return;
      const now = new Date().toISOString();
      let requirements = goal.requirements;
      if ('targetDistanceKm' in patch) {
        const withoutDistance = goal.requirements.filter((r) => r.kind !== 'distance');
        // discipline 'hiking': only called for the GR5 goal (the marathon uses its own settings path). Without it the
        // demand keys carry discipline undefined and never match evidence, which is always discipline-specific.
        requirements = patch.targetDistanceKm !== undefined
          ? [...withoutDistance, { id: makeId('req'), kind: 'distance' as const, scope: 'TOTAL_EVENT' as const, target: { amount: patch.targetDistanceKm, unit: 'km' as const }, discipline: 'hiking' }]
          : withoutDistance;
      }
      // Each goal carries its own backpack weight, so another trip can differ.
      if ('packWeightKg' in patch) requirements = withPackWeight({ ...goal, requirements }, patch.packWeightKg, now).requirements;
      // The date stays: another date is a proposal (planGoalChange).
      await TrainingGoalsRepo.put({ ...goal, requirements, updatedAt: now });
      await refresh();
    },
    [trainingGoals, refresh],
  );

  // Changing the result or taking over the log time does not change planning, so it is saved without a proposal;
  // recovery and the choice for what comes next stay.
  const setGoalResult = useCallback(
    async (goalId: string, result: { outcome: GoalClosingOutcome; minutes?: number; logId?: string; daysDone?: number }) => {
      const goal = trainingGoals.find((g) => g.id === goalId);
      const closing = goal ? readGoalClosing(goal.closing) : undefined;
      if (!goal || !closing) return;
      await TrainingGoalsRepo.put({ ...goal, closing: withResult(closing, result), updatedAt: new Date().toISOString() });
      await refresh();
    },
    [trainingGoals, refresh],
  );

  const archiveGoal = useCallback(
    async (goalId: string) => {
      const goal = trainingGoals.find((g) => g.id === goalId);
      if (!goal) return;
      await TrainingGoalsRepo.put({ ...goal, status: 'archived', targetDate: undefined, updatedAt: new Date().toISOString() });
      // MarathonGoalCard shows its filled view from settings.marathonRaceType, not from the goal. Clearing it on
      // archive resets the card to unconfigured.
      if (isMarathonGoal(goal)) {
        const nextSettings = await SettingsRepo.set({ marathonRaceType: undefined, marathonTargetDate: undefined, marathonTargetTimeMinutes: undefined });
        setSettings(nextSettings);
      }
      await refresh();
    },
    [trainingGoals, refresh, setSettings],
  );

  const unarchiveGoal = useCallback(
    async (goalId: string) => {
      const goal = trainingGoals.find((g) => g.id === goalId);
      if (!goal || goal.status !== 'archived') return;
      // A restored goal goes to the end of the list you see now.
      const order = orderForRestored(trainingGoals, new Set(goalMilestones.map((m) => m.goalId)), todayISO());
      await TrainingGoalsRepo.put({ ...goal, status: 'paused', order, updatedAt: new Date().toISOString() });
      await refresh();
    },
    [trainingGoals, goalMilestones, refresh],
  );

  const strengthExternal = strengthTrackedExternally();

  // A screen builds a new strength model from the settings of the same render as this function, so that is the base. Who
  // reads the storage first passes what it read.
  const shownStrength = settings.strengthModel;
  const updateSettings = useCallback(async (patch: Partial<AppSettings>, write: SettingsWrite = { strengthBase: shownStrength }): Promise<AppSettings> => {
    const next = await SettingsRepo.set(patch, write);
    setSettings(next);
    return next;
  }, [setSettings, shownStrength]);

  // An illness status change without a calendar change still gets its own notice, so "Ongedaan maken" undoes this
  // tap and never an older change.
  const showStatusOnlyChange = useCallback(async (proposal: PlanChangeProposal, restore?: UndoRestore, lengths: string[] = []) => {
    setRecentChange({
      id: proposal.id,
      trigger: proposal.trigger,
      title: proposal.issue,
      lines: lengths.length > 0 ? lengths : ['Je planning hoefde niet te veranderen.'],
      why: proposal.consequences,
      before: [],
      addedIds: [],
      written: [],
      settingsBefore: restore?.settings,
      configBefore: restore?.config,
      createdAt: new Date().toISOString(),
    });
    await rereadStored(refresh);
  }, [refresh, setRecentChange]);

  // Undo of an easier restart, from "Aangepast door ASCEND" in Week. As with Akkoord, planning and duration
  // records read it again (refresh), and the outcome sits in the notice bar, which stays when the sheet closes.
  // Its own change-log row (storage/body/reentryUndo.ts) gives the notice its id, so undo refers to it.
  const undoReentry = useCallback(async (from: string): Promise<void> => {
    const { settings: next, before, record } = await undoReentryNow(from);
    setSettings(next);
    bumpPlanRevision();
    await refresh();
    // Restart already gone (double tap, or expired): nothing was restored or logged, so no notice either.
    if (!record) return;
    setRecentChange({
      id: record.id,
      trigger: 'reentry_planned',
      title: REENTRY_UNDONE_TITLE,
      lines: [reentryUndoneLine(from > todayISO() ? from : todayISO())],
      why: 'Je zette de rustiger instap terug in Aangepast door ASCEND.',
      before: [],
      addedIds: [],
      settingsBefore: { reentryWeeks: before },
      createdAt: new Date().toISOString(),
    });
  }, [refresh, setRecentChange, setSettings]);

  return { clearMilestoneManually, updateGoal, setGoalResult, archiveGoal, unarchiveGoal, strengthExternal, updateSettings, showStatusOnlyChange, undoReentry };
}
