// Stretching, injuries, own measurements, days off and the rest day.

import { useCallback, useMemo } from 'react';
import type { Program } from '../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { TrainingGoal, GoalMilestone } from '../models/goals';
import type { InjuryNote } from '../models/injury';
import type { CapabilityEvidence } from '../models/capability';
import type { GoalEngineConfig } from '../models/goalEngineConfig';
import {
  PlannedSessionsRepo,
  InjuryNotesRepo,
  CapabilityEvidenceRepo,
  SettingsRepo,
  StretchCompletionRepo,
  type AppSettings,
  type StretchCompletion,
} from '../storage/core/database';
import type { LeavePeriod } from '../models/leave';
import { sortPeriods } from '../engine/week/leave';
import { leaveWordsChange, withNote } from '../engine/week/leaveEdit';
import { planLeaveChange, type LeavePlan } from '../engine/week/leaveProposal';
import { applyRestDayInOrder, planRestDayChange, type RestDayPlan } from '../engine/week/restDayProposal';
import { staleItems } from '../engine/planning/proposalEngine';
import { isSportEnabled } from '../engine/history/sports';
import type { PlanChangeProposal, RecentPlanChange } from '../models/planChange';
import { todayISO, addDays } from '../utils/dates';
import { parseKindAmounts } from '../engine/history/kindAmount';
import { makeId } from '../utils/id';
import { resolveVariantDuration } from '../engine/planning/substitutions';
import { patternDays, previewPlanPass } from '../engine/planning/planPass';
import { planEndDay } from '../engine/planning/programLayout';
import { raceBlocks } from '../engine/running/raceBlock';
import { afterGoalWindows } from '../engine/running/afterGoalWindows';
import { mainGoal } from '../engine/goals/mainGoal';
import type { CommitOutcome, UndoRestore } from './appDataTypes';
import { planSettled } from './planningSync';
import { PLAN_CHANGED_MEANWHILE, writePlanSettings, type PlanChangeExtra } from '../storage/week/planChangeWrite';
import type { Dispatch, SetStateAction } from 'react';
import { mainGoalIsMountain } from '../engine/forge/muscles/mountainMuscles';
import { legComplaintOpen } from '../engine/body/legSpots';
import { effectiveTimeBudget } from '../engine/week/timeBudget';
import { placementStartDate, resolveEveningBefore } from '../engine/today/eveningBefore';

export function useBodyAndLeave(deps: {
  program: Program | null;
  plannedSessions: PlannedSession[];
  sessionLogs: SessionLog[];
  trainingGoals: TrainingGoal[];
  goalMilestones: GoalMilestone[];
  injuryNotes: InjuryNote[];
  goalEngineConfig: GoalEngineConfig;
  settings: AppSettings;
  setSettings: Dispatch<SetStateAction<AppSettings>>;
  templates: SessionTemplate[];
  planChangeLog: PlanChangeProposal[];
  stretchCompletion: StretchCompletion;
  setStretchCompletion: Dispatch<SetStateAction<StretchCompletion>>;
  setRecentChange: Dispatch<SetStateAction<RecentPlanChange | null>>;
  refresh: (fromOtherWindow?: boolean) => Promise<void>;
  commitPlanChangeOutcome: (proposal: PlanChangeProposal, title: string, restore?: UndoRestore | undefined, extra?: PlanChangeExtra | undefined) => Promise<CommitOutcome>;
  commitPlanChange: (proposal: PlanChangeProposal, title: string, restore?: UndoRestore | undefined, extra?: PlanChangeExtra | undefined) => Promise<boolean>;
  showStatusOnlyChange: (proposal: PlanChangeProposal, restore?: UndoRestore | undefined) => Promise<void>;
}) {
  const { program, plannedSessions, sessionLogs, trainingGoals, goalMilestones, injuryNotes, goalEngineConfig, settings, setSettings, templates, planChangeLog, stretchCompletion, setStretchCompletion, setRecentChange, refresh, commitPlanChangeOutcome, commitPlanChange, showStatusOnlyChange } = deps;
  // Stores the date last checked off, not a boolean, so the box reads unchecked again the next day without a reset.
  const toggleStretchRoutine = useCallback(
    async (kind: keyof StretchCompletion) => {
      const today = todayISO();
      const isDoneToday = stretchCompletion[kind] === today;
      const next = await StretchCompletionRepo.set({ [kind]: isDoneToday ? undefined : today });
      setStretchCompletion(next);
    },
    [stretchCompletion, setStretchCompletion],
  );

  const addInjury = useCallback(
    async (input: Omit<InjuryNote, 'id'>) => {
      await InjuryNotesRepo.put({ ...input, id: makeId('injury') });
      await refresh();
    },
    [refresh],
  );

  // Resolving is a status change, not a rewrite: unlike SessionLog this store may be updated in place.
  const resolveInjury = useCallback(
    async (id: string) => {
      const note = injuryNotes.find((n) => n.id === id);
      if (!note) return;
      await InjuryNotesRepo.put({ ...note, resolvedDate: todayISO() });
      await refresh();
    },
    [injuryNotes, refresh],
  );

  const deleteInjury = useCallback(
    async (id: string) => {
      await InjuryNotesRepo.delete(id);
      await refresh();
    },
    [refresh],
  );

  // Baseline questions are manual evidence, never a fake SessionLog: always evidenceType 'manual' and source
  // 'manualEntry'.
  const addManualCapabilityEvidence = useCallback(
    async (input: Omit<CapabilityEvidence, 'id' | 'evidenceType' | 'source'>) => {
      await CapabilityEvidenceRepo.put({ ...input, id: makeId('evidence'), evidenceType: 'manual', source: 'manualEntry' });
      await refresh();
    },
    [refresh],
  );

  const deleteCapabilityEvidence = useCallback(
    async (id: string) => {
      await CapabilityEvidenceRepo.delete(id);
      await refresh();
    },
    [refresh],
  );

  // The rest of the planning run over the week a proposal gives, as the sync runs it after Akkoord, for the preview.
  const planPreviewPass = useCallback((sessions: PlannedSession[], leave?: LeavePeriod[], restDayOverride?: number): PlannedSession[] => {
    const today = todayISO();
    const anchor = planEndDay(trainingGoals, goalMilestones, today, settings.afterMainGoal, settings);
    const ladder = new Set(goalMilestones.map((m) => m.goalId));
    const mainGoalId = mainGoal(trainingGoals, ladder)?.id;
    const restDay = restDayOverride ?? settings.restDay ?? 1;
    let n = 0;
    const periods = leave ?? settings.leavePeriods;
    return previewPlanPass(sessions, {
      today, placeFrom: placementStartDate(today, new Date(), resolveEveningBefore(settings).time), planChangeLog, logs: sessionLogs, templates, program, blocks: raceBlocks(trainingGoals, mainGoalId, anchor, today, settings), afterGoals: afterGoalWindows(trainingGoals, mainGoalId, anchor, today, settings), restDay, goalDay: anchor,
      dailyTimeBudget: effectiveTimeBudget(goalEngineConfig.availability, settings.restDay), sameDayPairingPreference: goalEngineConfig.strategy.sameDayPairingPreference,
      slotDays: patternDays(templates, settings, restDay),
      minutesOf: (s, t) => resolveVariantDuration(t, 'full', s.scheduledDate, program),
      newId: () => `preview-pass-${n++}`,
      leave: periods, hikingEnabled: isSportEnabled('hiking', settings.enabledSports), trekRest: settings.trekLegRest, leaveCrowding: settings.leaveCrowding, leaveAround: settings.leaveAround ?? 'wide', fixedSports: settings.sportHandling ?? null, kindAmounts: parseKindAmounts(settings.kindAmount).value ?? null, sportChange: settings.sportDurationChange,
    });
  }, [trainingGoals, goalMilestones, settings, sessionLogs, templates, program, goalEngineConfig, planChangeLog]);

  // Days off, vacations and treks: adding or removing one is computed with the same planning run as the sync.
  // Nothing is stored until Akkoord (applyLeave).
  const leavePeriods = useMemo(() => sortPeriods(settings.leavePeriods ?? []), [settings.leavePeriods]);
  const planLeave = useCallback((mode: 'add' | 'remove', period: LeavePeriod, replaces?: LeavePeriod): LeavePlan => {
    const today = todayISO();
    const anchor = planEndDay(trainingGoals, goalMilestones, today, settings.afterMainGoal, settings);
    const ladder = new Set(goalMilestones.map((m) => m.goalId));
    const mainGoalId = mainGoal(trainingGoals, ladder)?.id;
    const restDay = settings.restDay ?? 1;
    const blocks = raceBlocks(trainingGoals, mainGoalId, anchor, today, settings);
    const slotDays = patternDays(templates, settings, restDay);
    return planLeaveChange({
      mode, period, replaces, existing: settings.leavePeriods ?? [], sessions: plannedSessions, logs: sessionLogs, templates, today,
      goals: trainingGoals, mountainGoal: mainGoalIsMountain(trainingGoals, ladder),
      context: (periods) => {
        let n = 0;
        return {
          today, placeFrom: placementStartDate(today, new Date(), resolveEveningBefore(settings).time), planChangeLog, logs: sessionLogs, templates, program, blocks, afterGoals: afterGoalWindows(trainingGoals, mainGoalId, anchor, today, settings), restDay, goalDay: anchor,
          dailyTimeBudget: effectiveTimeBudget(goalEngineConfig.availability, settings.restDay), sameDayPairingPreference: goalEngineConfig.strategy.sameDayPairingPreference,
          slotDays,
          minutesOf: (s, t) => resolveVariantDuration(t, 'full', s.scheduledDate, program),
          newId: () => `leave-${n++}`,
          noGymLegComplaint: legComplaintOpen(injuryNotes, today),
          until: addDays(replaces && replaces.endDate > period.endDate ? replaces.endDate : period.endDate, 21),
          leave: periods, hikingEnabled: isSportEnabled('hiking', settings.enabledSports), trekRest: settings.trekLegRest, leaveCrowding: settings.leaveCrowding, leaveAround: settings.leaveAround ?? 'wide', fixedSports: settings.sportHandling ?? null, kindAmounts: parseKindAmounts(settings.kindAmount).value ?? null, sportChange: settings.sportDurationChange,
        };
      },
    });
  }, [trainingGoals, goalMilestones, settings, plannedSessions, sessionLogs, templates, program, goalEngineConfig, injuryNotes, planChangeLog]);

  const applyLeave = useCallback(async (plan: LeavePlan): Promise<'applied' | 'stale'> => {
    await planSettled();
    // Dry run on the stored rows first: when planning changed since the proposal, nothing is stored.
    if (staleItems(plan.proposal.changes, await PlannedSessionsRepo.getAll()).length > 0) return 'stale';
    const stored = await SettingsRepo.get();
    const current = stored.leavePeriods ?? [];
    const after = plan.mode === 'add' ? [...current.filter((p) => p.id !== plan.period.id), plan.period] : current.filter((p) => p.id !== plan.period.id);
    // Undo puts the periods back with the planning, and Akkoord stores both in one write.
    const restore = { settings: { leavePeriods: current } };
    const next = { leavePeriods: sortPeriods(after) };
    const outcome = await commitPlanChangeOutcome(plan.proposal, plan.proposal.issue, restore, { settings: next });
    if (outcome === 'stale') return 'stale';
    if (outcome === 'nothing') {
      setSettings(await writePlanSettings(next));
      await showStatusOnlyChange(plan.proposal, restore);
    }
    return 'applied';
  }, [commitPlanChangeOutcome, showStatusOnlyChange, setSettings]);

  const saveLeaveNote = useCallback(async (periodId: string, note: string, hills?: boolean) => {
    await planSettled();
    const stored = await SettingsRepo.get();
    const current = stored.leavePeriods ?? [];
    const before = current.find((p) => p.id === periodId);
    if (!before) return;
    const next = withNote(current, periodId, note, hills);
    const words = leaveWordsChange(before, next.find((p) => p.id === periodId) ?? before);
    setSettings(await SettingsRepo.set({ leavePeriods: sortPeriods(next) }));
    setRecentChange({
      id: makeId('leavenote'),
      trigger: 'leave_note',
      title: words.title,
      lines: ['Je planning blijft zoals ze was.'],
      why: words.why,
      before: [],
      addedIds: [],
      written: [],
      settingsBefore: { leavePeriods: current },
      createdAt: new Date().toISOString(),
    });
  }, [setRecentChange, setSettings]);

  // The proposal for another rest day, with the same planning run as the sync. Nothing is stored until Akkoord.
  const planRestDay = useCallback((restDay: number): RestDayPlan => {
    const today = todayISO();
    const anchor = planEndDay(trainingGoals, goalMilestones, today, settings.afterMainGoal, settings);
    const ladder = new Set(goalMilestones.map((m) => m.goalId));
    const mainGoalId = mainGoal(trainingGoals, ladder)?.id;
    let n = 0;
    return planRestDayChange({
      restDay, sessions: plannedSessions, logs: sessionLogs, templates, today, anchor,
      context: {
        today, placeFrom: placementStartDate(today, new Date(), resolveEveningBefore(settings).time), planChangeLog, logs: sessionLogs, templates, program, blocks: raceBlocks(trainingGoals, mainGoalId, anchor, today, settings), afterGoals: afterGoalWindows(trainingGoals, mainGoalId, anchor, today, settings), restDay, goalDay: anchor,
        dailyTimeBudget: effectiveTimeBudget(goalEngineConfig.availability, settings.restDay), sameDayPairingPreference: goalEngineConfig.strategy.sameDayPairingPreference,
        slotDays: patternDays(templates, settings, restDay),
        minutesOf: (s, t) => resolveVariantDuration(t, 'full', s.scheduledDate, program),
        newId: () => `restday-${n++}`,
        leave: settings.leavePeriods, hikingEnabled: isSportEnabled('hiking', settings.enabledSports), trekRest: settings.trekLegRest, leaveCrowding: settings.leaveCrowding, leaveAround: settings.leaveAround ?? 'wide', fixedSports: settings.sportHandling ?? null, kindAmounts: parseKindAmounts(settings.kindAmount).value ?? null, sportChange: settings.sportDurationChange,
      },
    });
  }, [trainingGoals, goalMilestones, settings, plannedSessions, sessionLogs, templates, program, goalEngineConfig, planChangeLog]);

  const applyRestDay = useCallback(async (plan: RestDayPlan) => {
    await planSettled();
    const stored = await SettingsRepo.get();
    const restore = { settings: { restDay: stored.restDay } };
    const committed = await applyRestDayInOrder(plan, {
      commit: () => commitPlanChange(plan.proposal, plan.proposal.issue, restore, { settings: { restDay: plan.restDay as AppSettings['restDay'] } }),
      storeRestDay: async (day) => {
        setSettings(await writePlanSettings({ restDay: day as AppSettings['restDay'] }));
      },
      showUnchanged: () => showStatusOnlyChange(plan.proposal, restore),
    });
    if (!committed) throw new Error(PLAN_CHANGED_MEANWHILE);
  }, [commitPlanChange, showStatusOnlyChange, setSettings]);

  return { toggleStretchRoutine, addInjury, resolveInjury, deleteInjury, addManualCapabilityEvidence, deleteCapabilityEvidence, planPreviewPass, leavePeriods, planLeave, applyLeave, saveLeaveNote, planRestDay, applyRestDay };
}
