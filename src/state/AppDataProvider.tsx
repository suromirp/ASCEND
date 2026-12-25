// All data and actions in one context. The actions live per topic in their own hooks, called here in a fixed order.

import { plannerCardHolds } from '../engine/planning/plannerCard';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { readSession, sessionSnapshot, subscribeSession } from '../utils/forgeSessionStore';
import { openDraftId as openDraftIdOf } from '../engine/history/sessionStatus';
import type { Program } from '../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { TrainingGoal, GoalMilestone, GoalMilestoneProgress } from '../models/goals';
import type { InjuryNote } from '../models/injury';
import type { CapabilityEvidence } from '../models/capability';
import type { StrengthProgramStrategy, StrengthProgramRecommendation } from '../models/strengthProgram';
import { DEFAULT_GOAL_ENGINE_CONFIG, type GoalEngineConfig } from '../models/goalEngineConfig';
import type { CelebrationEvent } from '../components/history/CompletionMoment';
import {
  ProgramsRepo,
  SessionTemplatesRepo,
  PlannedSessionsRepo,
  SessionLogsRepo,
  TrainingGoalsRepo,
  GoalMilestonesRepo,
  GoalMilestoneProgressRepo,
  InjuryNotesRepo,
  CapabilityEvidenceRepo,
  PlanChangeProposalsRepo,
  StrengthProgramStrategiesRepo,
  StrengthProgramRecommendationsRepo,
  GoalEngineConfigRepo,
  SettingsRepo,
  MetaRepo,
  StretchCompletionRepo,
  resetScheduleToDefault,
  restartProgramAtWeekOne,
  rebuildPlanningFromWeekOne,
  DEFAULT_SETTINGS,
  type AppSettings,
  type StretchCompletion,
  ActivityStreamsRepo,
} from '../storage/core/database';
import { storageWrites } from '../storage/core/databaseSchema';
import { migrateToGoalEngine, migrateStrengthProgramDefault } from '../storage/goals/goalMigration';
import { tidyOldProposals } from '../storage/planning/proposalTidy';
import { noteBackupMade } from '../storage/integrations/autoBackup';
import { withPlausibleDurations } from '../engine/history/logDuration';
import { describeWriteError } from '../storage/core/storageError';
import { syncGr5MilestoneDefinitions } from '../storage/goals/goalMilestoneSync';
import { goalDetailsOf } from '../engine/goals/goalLabels';
import { updateMissedMemory } from '../storage/week/missedTraining';
import { resolveMissedMemory, MISSED_MEMORY_KEY, type MissedMemory, type ResolvedMissedMemory } from '../engine/week/missedTraining';
import { extractEvidenceFromLogs } from '../engine/goals/capability';
import { carryTargetTimeAnswers, type Advice } from '../engine/today/adviceEngine';
import { resetAllDataAndAgenda } from '../storage/integrations/watchWorkouts';
import { eraseRunLogs } from '../integrations/runLogs';
import { setTestMode } from '../storage/route/testMode';
import type { BootStep } from '../engine/core/bootWatch';
import { weeklyPatternTemplates, fixedFrequencySports, DEFAULT_ENABLED_SPORTS, SPORT_LABEL, type Sport } from '../engine/history/sports';
import { computeSportFrequencyPlan } from '../engine/history/sportFrequency';
import type { PlanChangeProposal, RecentPlanChange } from '../models/planChange';
import { computeActiveGoalOverviews } from '../engine/goals/goalOverview';
import { activeStrengthStrategy } from '../engine/forge/program/strengthProgram';
import { mondayOfWeek, todayISO } from '../utils/dates';
import { displayProgram, racePhaseNaming } from '../engine/planning/phaseNames';
import { raceLadderOf } from '../engine/running/ladderRaces';
import { withProgramExercises } from '../engine/integrations/macrofactorProgram';
import { withCountingSports } from '../engine/history/sportTemplate';
import { PLAN_CHECK_WHY, joinPlanCheck, joinsNotice, planCheckRecord } from '../engine/forge/program/repairAudit';
import { makeId } from '../utils/id';
import { buildBackupEnvelope, backupFileName, logIdsInEnvelope } from '../storage/integrations/backupExport';
import { backupFileText } from '../storage/integrations/backupFile';
import { backupMadeSettings } from '../engine/integrations/backupSince';
import { webBackupFileAdapter } from '../storage/integrations/backupFileAdapter';
import { runManualBackup } from '../storage/integrations/manualBackup';
import { AppDataContext } from './useAppData';
import type { AdviceResponse, AppData } from './appDataTypes';
import { bootMigrationListeners, currentBootMigration, useBoot, useResumeSync } from './boot';
import {
  clearPendingRepairs,
  takeSyncTouched,
  failureNotice,
  pendingRepairs,
  primePlanningRegisters,
  setPlanningRegisters,
  syncChannel,
  syncProgramHorizonWhenChanged,
  useRefreshFromOtherWindows,
} from './planningSync';
import { effectiveTimeBudget } from '../engine/week/timeBudget';
import { usePlanChangeActions } from './planChangeActions';
import { useStrengthAndReplan } from './strengthAndReplan';
import { useLeftOutActions } from './leftOutBack';
import { useLogActions, useWatchAndSourceActions } from './logActions';
import { useWeekReplanActions } from './weekReplanActions';
import { useMoveActions } from './moveActions';
import { useGoalActions } from './goalActions';
import { useNotesAndIllness } from './notesAndIllness';
import { appendSportRestOffers } from '../storage/history/sportRestOffers';
import type { SportRestOffer } from '../engine/history/sportRestOffer';
import { useHorizonActions } from './horizonActions';
import { useBodyAndLeave } from './bodyAndLeave';
import { useAdviceAndWeek } from './adviceAndWeek';
import { snapshotWritten } from '../storage/history/undoPlanChange';
import { refreshWritten } from '../engine/history/undoGuard';
import { onHealthWeightChange } from '../storage/integrations/healthConnect';
import { createLatestRunner } from './latestGate';

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  // Which opening step is running, for the watch on the opening screen (App.tsx).
  const [bootStep, setBootStep] = useState<BootStep>('migraties');
  const [bootMigration, setBootMigration] = useState<string | null>(currentBootMigration);
  useEffect(() => {
    bootMigrationListeners.add(setBootMigration);
    return () => void bootMigrationListeners.delete(setBootMigration);
  }, []);
  const [program, setProgram] = useState<Program | null>(null);
  // The templates as stored; `templates` below is what the app shows (a strength program from MacroFactor fills
  // the strength templates).
  const [storedTemplates, setTemplates] = useState<SessionTemplate[]>([]);
  const [plannedSessions, setPlannedSessions] = useState<PlannedSession[]>([]);
  const [sessionLogs, setSessionLogs] = useState<SessionLog[]>([]);
  const [trainingGoals, setTrainingGoals] = useState<TrainingGoal[]>([]);
  const [goalMilestones, setGoalMilestones] = useState<GoalMilestone[]>([]);
  const [goalMilestoneProgress, setGoalMilestoneProgress] = useState<GoalMilestoneProgress[]>([]);
  const [injuryNotes, setInjuryNotes] = useState<InjuryNote[]>([]);
  const [capabilityEvidence, setCapabilityEvidence] = useState<CapabilityEvidence[]>([]);
  const [goalEngineConfig, setGoalEngineConfig] = useState<GoalEngineConfig>(DEFAULT_GOAL_ENGINE_CONFIG);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const strengthProgram = settings.strengthModel?.program;
  // A sport that counts (swimming, padel, football) has a derived template while it counts: its logs then count
  // in the leg index and the week check like any training.
  const { sportHandling, sportCounting, customSports } = settings;
  const templates = useMemo(
    () => withCountingSports(withProgramExercises(storedTemplates, strengthProgram, todayISO()), { sportHandling, sportCounting, customSports }),
    [storedTemplates, strengthProgram, sportHandling, sportCounting, customSports],
  );
  const [stretchCompletion, setStretchCompletion] = useState<StretchCompletion>({});
  const [celebration, setCelebration] = useState<CelebrationEvent | null>(null);
  const [recentChange, setRecentChange] = useState<RecentPlanChange | null>(null);
  const [planChangeLog, setPlanChangeLog] = useState<PlanChangeProposal[]>([]);
  const [adviceResponses, setAdviceResponses] = useState<Record<string, AdviceResponse>>({});
  const [missedMemory, setMissedMemory] = useState<ResolvedMissedMemory | null>(null);
  // A read in loadState that began before an answer, or while one is being written, must not overwrite it:
  // the sequence number counts answers, and the pending count tracks writes in flight.
  const missedSeq = useRef(0);
  // Only the outcome of the last started loadState is shown.
  const loadRunner = useRef(createLatestRunner());
  const missedWriting = useRef(0);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  // Planned sessions with a log being written: a second tap before the first write lands must not create a second log.
  const loggingInFlight = useRef(new Set<string>());
  const reportStorageError = useCallback((err: unknown) => {
    setStorageNotice(describeWriteError(err));
  }, []);
  const [plannerAdvice, setPlannerAdvice] = useState<Advice | null>(null);
  const [strengthProgramStrategies, setStrengthProgramStrategies] = useState<StrengthProgramStrategy[]>([]);
  const [strengthRecommendation, setStrengthRecommendation] = useState<StrengthProgramRecommendation | null>(null);

  // Every write ends in refresh(). Telling other open windows to reload keeps a stale window from writing old state
  // back over a change made elsewhere.
  // Reads everything from storage and shows it, without a planning sync. Only the newest read shows
  // (state/latestGate.ts): an older one that finishes later stops, and returns once the newest has shown.
  const loadState = useCallback(() => loadRunner.current.run(async (stillLatest) => {
    const missedSeqAtRead = missedSeq.current;
    const [programs, tpls, planned, storedLogs, goals, milestones, progress, injuries, manualEvidence, engineConfig, loadedSettings, loadedStretchCompletion, strengthStrategies, strengthRecs, proposals, responses, missedRaw] = await Promise.all([
      ProgramsRepo.getAll(),
      SessionTemplatesRepo.getAll(),
      PlannedSessionsRepo.getAll(),
      SessionLogsRepo.getAll(),
      TrainingGoalsRepo.getAll(),
      GoalMilestonesRepo.getAll(),
      GoalMilestoneProgressRepo.getAll(),
      InjuryNotesRepo.getAll(),
      CapabilityEvidenceRepo.getAll(),
      GoalEngineConfigRepo.get(),
      SettingsRepo.get(),
      StretchCompletionRepo.get(),
      StrengthProgramStrategiesRepo.getAll(),
      StrengthProgramRecommendationsRepo.getAll(),
      PlanChangeProposalsRepo.getAll(),
      MetaRepo.get<Record<string, AdviceResponse>>('adviceResponses'),
      MetaRepo.get<unknown>(MISSED_MEMORY_KEY).catch(() => undefined),
    ]);
    if (!stillLatest()) return;
    // A strength workout left open for days reads as its estimate (engine/history/logDuration.ts).
    const logs = withPlausibleDurations(storedLogs, tpls);
    setProgram(programs[0] ?? null);
    setPlanChangeLog(proposals);
    // A "Liever niet" on TARGET-TIME under the old id moves once to the id with the target time.
    const carried = carryTargetTimeAnswers(responses ?? {}, goals.map((g) => ({ id: g.id, updatedAt: g.updatedAt, targetMinutes: goalDetailsOf(g).targetMinutes })));
    if (carried) await MetaRepo.set('adviceResponses', carried);
    if (!stillLatest()) return;
    setAdviceResponses(carried ?? responses ?? {});
    if (missedSeq.current === missedSeqAtRead && missedWriting.current === 0) setMissedMemory(resolveMissedMemory(missedRaw));
    setTemplates(tpls);
    setPlannedSessions(planned);
    setSessionLogs(logs);
    setTrainingGoals(goals);
    setGoalMilestones(milestones);
    setGoalMilestoneProgress(progress);
    setInjuryNotes(injuries);
    setCapabilityEvidence(manualEvidence);
    setGoalEngineConfig(engineConfig);
    setPlanningRegisters(programs[0] ?? null, tpls, planned, logs, loadedSettings, goals, injuries, engineConfig.availability);
    setSettings(loadedSettings);
    setStretchCompletion(loadedStretchCompletion);
    setStrengthProgramStrategies(strengthStrategies);
    setStrengthRecommendation(strengthRecs.find((r) => !r.resolvedAt) ?? null);
    // The week check repaired something: say what, with undo.
    const repaired = pendingRepairs();
    clearPendingRepairs();
    // The notice of your last change takes each row the syncs wrote or removed as planning left it, but only when
    // that still matched what the notice recorded before planning ran. So its undo is not refused because planning
    // moved on, and a writer without a notice is never taken over (engine/history/undoGuard.ts#refreshWritten).
    const syncTouched = takeSyncTouched();
    const noticeIds = (c: RecentPlanChange) => [...c.before.map((s) => s.id), ...c.addedIds];
    // Rows the week check repaired that join a notice now, as they are now.
    const repairedIds = repaired ? [...new Set([...repaired.before, ...repaired.stored].map((s) => s.id).concat(repaired.addedIds ?? []))] : [];
    const repairedRows = new Map((repairedIds.length > 0 ? await snapshotWritten([], repairedIds) : []).map((s) => [s.id, s]));
    const freshFor = (ids: string[]) => new Map(ids.map((x) => [x, repairedRows.get(x) ?? null]));
    // Not on a fresh install: there is nothing of yours to repair yet. A plan you agreed to is yours before its first log.
    if (repaired && (logs.length > 0 || proposals.length > 0)) {
      const id = makeId('plancheck');
      const why = PLAN_CHECK_WHY;
      const now = new Date().toISOString();
      // A new record per round, with what changed in duration or kind (engine/forge/program/repairAudit.ts).
      await PlanChangeProposalsRepo.put(planCheckRecord(repaired, id, now));
      setRecentChange((prev) => {
        // Right after a change of yours (a move, an Akkoord) the repairs join that notice, so its undo still puts
        // everything back as it was before your change.
        if (joinsNotice(prev, Date.now())) {
          // The record of this round goes along, so undoing the joined notice reverts it too.
          const joined = joinPlanCheck(prev, repaired, id);
          const joinedIds = noticeIds(joined).filter((x) => !noticeIds(prev).includes(x));
          return { ...joined, written: refreshWritten(prev.written, syncTouched, noticeIds(joined), freshFor(joinedIds)) };
        }
        const notice: RecentPlanChange = { id, trigger: 'plan_check', title: 'Planning bijgewerkt', lines: repaired.lines, why, before: repaired.before, addedIds: repaired.addedIds ?? [], createdAt: now };
        return { ...notice, written: refreshWritten([], syncTouched, noticeIds(notice), freshFor(noticeIds(notice))) };
      });
    } else if (syncTouched.size > 0) {
      setRecentChange((prev) => {
        if (!prev || prev.failed) return prev;
        const ids = noticeIds(prev).filter((x) => syncTouched.has(x));
        return ids.length === 0 ? prev : { ...prev, written: refreshWritten(prev.written, syncTouched, ids) };
      });
    }
  }), []);

  // What you change shows at once. The planning sync runs afterwards in its own queue and its result is read
  // once more, so a hanging sync never keeps the screen from showing your change.
  const refresh = useCallback(async (fromOtherWindow = false) => {
    await loadState();
    if (fromOtherWindow) return;
    syncChannel?.postMessage('changed');
    if (await syncProgramHorizonWhenChanged(primePlanningRegisters)) {
      await loadState();
      syncChannel?.postMessage('changed');
    }
  }, [loadState]);
  useRefreshFromOtherWindows({ refresh });
  // New weight from Health Connect: read again without a planning round, so the next manual entry uses the new list.
  useEffect(() => onHealthWeightChange(() => void loadState().catch(() => undefined)), [loadState]);
  const { commitPlanChangeOutcome, commitPlanChange, respondToAdvice, undoRecentChange } = usePlanChangeActions({ setGoalEngineConfig, setSettings, setRecentChange, recentChange, setAdviceResponses, refresh });
  const { runWeeklyPrescriptionBuild, recheckPlannerAdvice, activateStrengthProgram, applyStrengthPlacementToCommittedRange, applyScheduleAnomalyFix, reportStrengthSchemaEnded, resolveStrengthRecommendation, runStrengthReviewCheck, rebuildRecommendations } = useStrengthAndReplan({ setRecentChange, setPlannerAdvice, refresh });
  useResumeSync();
  useBoot({ setLoading, setBootError, setBootStep, loadState, refresh, runWeeklyPrescriptionBuild, runStrengthReviewCheck });

  const templateById = useMemo(() => new Map(templates.map((t) => [t.id, t])), [templates]);
  const { planWeekReplan, applyWeekReplan } = useWeekReplanActions({ templates, setRecentChange, refresh });

  // The same computeActiveGoalOverviews the strength-review functions call on fresh repo reads, exposed here so
  // UI consumers can read the current goal focus without waiting for a refresh.
  const goalOverviews = useMemo(
    () =>
      computeActiveGoalOverviews(
        trainingGoals,
        [...extractEvidenceFromLogs(sessionLogs), ...capabilityEvidence],
        goalEngineConfig.availability,
        goalEngineConfig.guardrails,
        todayISO(),
      ),
    [trainingGoals, sessionLogs, capabilityEvidence, goalEngineConfig],
  );

  const sessionsForWeek = useCallback(
    (weekStartDate: string) => plannedSessions.filter((s) => mondayOfWeek(s.scheduledDate) === weekStartDate),
    [plannedSessions],
  );
  const { announceSaved, showCalmMoment, logSession, undoLog, setLogFeedback, alignWithWatch, skipMissed } = useLogActions({ goalMilestoneProgress, settings, setCelebration, setRecentChange, loggingInFlight, reportStorageError, refresh });

  // An answer on the card ("Niet nu", "Liever niet", what ASCEND skipped itself): on screen at once, then on this device.
  const rememberMissed = useCallback((change: (m: ResolvedMissedMemory) => MissedMemory) => {
    const seq = ++missedSeq.current;
    missedWriting.current++;
    setMissedMemory((m) => resolveMissedMemory(change(m ?? resolveMissedMemory(undefined))));
    void updateMissedMemory(change)
      .then((stored) => {
        if (missedSeq.current === seq) setMissedMemory(stored);
      })
      .catch(() => undefined)
      .finally(() => {
        missedWriting.current--;
      });
  }, []);
  const { linkMissedLog, restoreFromWatch, trimWatchActivity, undoTrimWatchActivity, changeLogDay, restoreSourceUpdate, takeOverSourceNumbers, takeOverFromMacroFactor, restoreFromMacroFactor, setLogWorkout } = useWatchAndSourceActions({ setRecentChange, refresh });
  const { moveSession, suggestMoves, moveContext, dragContextFor, dragVerdicts, applyProposal, proposeSkip, proposeBackOnPlan, changeKind } = useMoveActions({ program, plannedSessions, sessionLogs, trainingGoals, goalMilestones, goalEngineConfig, settings, templates, setRecentChange, refresh, sessionsForWeek, planChangeLog, reportStorageError });
  const { clearMilestoneManually, updateGoal, setGoalResult, archiveGoal, unarchiveGoal, strengthExternal, updateSettings, showStatusOnlyChange, undoReentry } = useGoalActions({ trainingGoals, goalMilestones, settings, setSettings, setCelebration, setRecentChange, refresh });
  const { saveInfluence, saveSweat, saveSweatPre, removeInfluence, clearInfluences, planIllness, applyIllness } = useNotesAndIllness({ plannedSessions, sessionLogs, setSettings, settings, templates, commitPlanChangeOutcome, showStatusOnlyChange, program, trainingGoals });
  const { updateGoalEngineConfig, planHorizonChangeImpl, applyHorizonPlanImpl, planWeekLoadChange, planGoalChange, planGoalRole, planGoalPriority, setGoalOrder, planMarathonGoal } = useHorizonActions({ setGoalEngineConfig, setRecentChange, setStorageNotice, refresh });
  const { toggleStretchRoutine, addInjury, resolveInjury, deleteInjury, addManualCapabilityEvidence, deleteCapabilityEvidence, planPreviewPass, leavePeriods, planLeave, applyLeave, saveLeaveNote, planRestDay, applyRestDay } = useBodyAndLeave({ program, plannedSessions, sessionLogs, trainingGoals, goalMilestones, injuryNotes, goalEngineConfig, settings, setSettings, templates, planChangeLog, stretchCompletion, setStretchCompletion, setRecentChange, refresh, commitPlanChangeOutcome, commitPlanChange, showStatusOnlyChange });
  // A training left open (a draft in Forge) counts for the planner as still running, not as missed.
  const sessionSnap = useSyncExternalStore(subscribeSession, sessionSnapshot);
  const { putBack, takeOff } = useLeftOutActions(refresh);
  const leftOut = useMemo(() => ({ putBack, takeOff }), [putBack, takeOff]);
  const openDraftId = useMemo(() => openDraftIdOf(sessionSnap ? readSession() : undefined, sessionLogs), [sessionSnap, sessionLogs]);
  // A question about goals that changed since is no longer asked.
  const standingPlannerAdvice = plannerAdvice && plannerCardHolds(plannerAdvice.id, trainingGoals) ? plannerAdvice : null;
  // Once asked, the question follows every change of the plan, a goal or a setting, so it also returns after undo.
  const plannerAsked = useRef(false);
  useEffect(() => {
    if (plannerAdvice) plannerAsked.current = true;
    if (plannerAsked.current) void recheckPlannerAdvice().catch((err) => console.error('Rechecking the planning question failed', err));
  }, [plannerAdvice, plannedSessions, trainingGoals, settings, recheckPlannerAdvice]);
  const { weather, answeredAdviceIds, answeredApartIds, declinedAdviceIds, advice, weekFloor, weekNoticeFor, weekFixesFor, previewDrop, legsCloseAt, proposeSwap, swapOptionsFor, kindAsksFor, influenceMoveNow } = useAdviceAndWeek({ loading, program, plannedSessions, sessionLogs, trainingGoals, goalMilestones, injuryNotes, goalEngineConfig, settings, templates, strengthProgramStrategies, planChangeLog, adviceResponses, missedMemory, openDraftId, plannerAdvice: standingPlannerAdvice, templateById, goalOverviews, dragContextFor, updateSettings, planRestDay });

  // A proposal after a heavy sport: only adds rows, on top of what is there.
  const appendSportRest = useCallback(async (rows: SportRestOffer[]) => {
    if (rows.length === 0) return;
    setSettings(await appendSportRestOffers(rows, todayISO()));
  }, [setSettings]);
  // The program as the screens show it: a race without a mountain gets other phase names
  // (engine/planning/phaseNames.ts). Display only; storage and planner read the program itself.
  const shownProgram = useMemo(
    () => displayProgram(program, racePhaseNaming(trainingGoals, goalMilestones, settings, todayISO(), raceLadderOf(settings, trainingGoals, sessionLogs, todayISO()))),
    [program, trainingGoals, goalMilestones, settings, sessionLogs],
  );
  const value: AppData = {
    loading,
    bootError,
    bootStep,
    bootMigration,
    storageNotice,
    reportStorageError,
    dismissStorageNotice: () => setStorageNotice(null),
    withdrawStorageNotice: (err: unknown) => { const text = describeWriteError(err); setStorageNotice((cur) => (cur === text ? null : cur)); },
    program: shownProgram,
    templates,
    plannedSessions,
    sessionLogs,
    trainingGoals,
    goalMilestones,
    goalMilestoneProgress,
    injuryNotes,
    capabilityEvidence,
    goalEngineConfig,
    settings,
    weather,
    stretchCompletion,
    templateById,
    goalOverviews,
    refresh,
    sessionsForWeek,
    logSession,
    announceSaved,
    showCalmMoment,
    undoLog,
    setLogFeedback,
    alignWithWatch,
    restoreFromWatch,
    skipMissed,
    leftOut,
    linkMissedLog,
    missedMemory,
    openDraftId,
    rememberMissed,
    trimWatchActivity,
    undoTrimWatchActivity,
    changeLogDay,
    restoreSourceUpdate,
    takeOverSourceNumbers,
    takeOverFromMacroFactor,
    restoreFromMacroFactor,
    setLogWorkout,
    planWeekLoadChange,
    moveSession,
    suggestMoves,
    moveContext,
    dragVerdicts,
    previewDrop,
    legsCloseAt,
    proposeSwap,
    swapOptionsFor,
    kindAsksFor,
    applyProposal,
    proposeSkip,
    proposeBackOnPlan,
    changeKind,
    clearMilestoneManually,
    updateGoal,
    setGoalResult,
    planGoalRole,
    planGoalPriority,
    setGoalOrder,
    archiveGoal,
    unarchiveGoal,
    updateSettings,
    undoReentry,
    updateGoalEngineConfig,
    planMarathonGoal,
    toggleStretchRoutine,
    addInjury,
    resolveInjury,
    deleteInjury,
    addManualCapabilityEvidence,
    deleteCapabilityEvidence,
    exportData: () =>
      runManualBackup({
        adapter: webBackupFileAdapter,
        runsWithSeries: async () => (await ActivityStreamsRepo.keys()).length,
        prepare: async () => {
          // Summarize old decided proposals first. When that fails, the backup still runs.
          await tidyOldProposals().catch(() => 0);
          const writes = storageWrites();
          const envelope = await buildBackupEnvelope();
          return { writes, text: backupFileText(envelope), fileName: backupFileName(envelope.createdAt), logIds: logIdsInEnvelope(envelope) };
        },
        // Only after a successful write. When and where is for the last backup, and it resolves a failed automatic one.
        markMade: async (at, where, logIds) => {
          await updateSettings(backupMadeSettings(at, logIds));
          await noteBackupMade(where, at).catch(() => undefined);
        },
      }),
    resetDemoData: async () => {
      // The coming trainings leave the intervals.icu calendar first.
      // Before the rest, so that a place that stays behind is not called erased.
      if (!(await eraseRunLogs())) throw new Error('run logs');
      setTestMode(false);
      await resetAllDataAndAgenda();
      await migrateToGoalEngine();
      await syncGr5MilestoneDefinitions();
      await migrateStrengthProgramDefault();
      await refresh();
    },
    resetSchedule: async (startFrom) => {
      await resetScheduleToDefault(startFrom);
      await refresh();
    },
    restartProgram: async (startFrom, mode) => {
      const weekOne = startFrom === 'this_week' ? 'Deze week is nu week 1.' : 'Volgende week wordt week 1.';
      if (mode === 'count_only') {
        await restartProgramAtWeekOne(startFrom);
        await refresh();
        return `${weekOne} Je planning is niet veranderd.`;
      }
      const appSettings = await SettingsRepo.get();
      const enabled = { ...DEFAULT_ENABLED_SPORTS, ...appSettings.enabledSports };
      await rebuildPlanningFromWeekOne(startFrom, (tpls) => weeklyPatternTemplates(tpls, { ...appSettings, enabledSports: enabled }));
      const lines = [`${weekOne} De planning is vanaf daar opnieuw opgebouwd; eigen verplaatsingen daarna zijn vervallen, je geschiedenis is bewaard.`];
      const active = activeStrengthStrategy(await StrengthProgramStrategiesRepo.getAll());
      if (active) {
        await applyStrengthPlacementToCommittedRange(active);
        // Read again: a block that was still waiting starts with these trainings.
        await activateStrengthProgram(activeStrengthStrategy(await StrengthProgramStrategiesRepo.getAll()) ?? active);
        lines.push(`Je krachtblok is toegepast (${active.sessionsPerWeek}x per week).`);
      }
      // Sports with a number per week: bring every week to that number.
      for (const sport of fixedFrequencySports({ ...appSettings, enabledSports: enabled })) {
        const perWeek = appSettings.sportFrequency![sport]!;
        const [planned, tpls, logs, engineConfig, programs] = await Promise.all([
          PlannedSessionsRepo.getAll(), SessionTemplatesRepo.getAll(), SessionLogsRepo.getAll(), GoalEngineConfigRepo.get(), ProgramsRepo.getAll(),
        ]);
        // One source for the rest day: the settings just read, for the budget and for the search.
        const { proposal, shortWeeks, restKeptWeeks } = computeSportFrequencyPlan({
          sport, perWeek, plannedSessions: planned, templates: tpls, sessionLogs: logs, program: programs[0] ?? null,
          dailyTimeBudget: effectiveTimeBudget(engineConfig.availability, appSettings.restDay), sameDayPairingPreference: engineConfig.strategy.sameDayPairingPreference, asOf: todayISO(), restDay: appSettings.restDay,
        });
        await commitPlanChange(proposal, proposal.issue);
        const notes = [
          shortWeeks > 0 ? `past in ${shortWeeks} ${shortWeeks === 1 ? 'week' : 'weken'} niet` : '',
          restKeptWeeks > 0 ? `in ${restKeptWeeks} ${restKeptWeeks === 1 ? 'week' : 'weken'} een keer minder, zodat je rustdag blijft` : '',
        ].filter(Boolean);
        lines.push(`${SPORT_LABEL[sport]}: ${perWeek}x per week${notes.length > 0 ? `, ${notes.join(', ')}` : ''}.`);
      }
      const off = (Object.keys(enabled) as Sport[]).filter((sport) => !enabled[sport]).map((sport) => SPORT_LABEL[sport]);
      if (off.length > 0) lines.push(`Niet ingepland omdat het uit staat: ${off.join(', ')}.`);
      await runWeeklyPrescriptionBuild();
      await refresh();
      return lines.join(' ');
    },
    rebuildRecommendations,
    celebration,
    dismissCelebration: () => setCelebration(null),
    planChangeLog,
    advice,
    influenceMove: influenceMoveNow,
    answeredAdviceIds,
    answeredApartIds,
    declinedAdviceIds,
    planPreviewPass,
    weekNoticeFor,
    weekFixesFor,
    weekFloor,
    leavePeriods,
    planLeave,
    applyLeave,
    saveLeaveNote,
    planRestDay,
    applyRestDay,
    planGoalChange,
    planHorizonChange: planHorizonChangeImpl,
    applyHorizonPlan: applyHorizonPlanImpl,
    respondToAdvice,
    recentChange,
    commitPlanChange,
    undoRecentChange,
    saveInfluence,
    saveSweat,
    saveSweatPre,
    appendSportRest,
    removeInfluence,
    clearInfluences,
    planIllness,
    applyIllness,
    dismissRecentChange: () => setRecentChange(null),
    showFailure: (title: string, line: string) => setRecentChange(failureNotice(title, line)),
    planWeekReplan,
    applyWeekReplan,
    strengthProgramStrategies,
    strengthExternal,
    strengthRecommendation,
    activateStrengthProgram,
    applyStrengthPlacementToCommittedRange,
    applyScheduleAnomalyFix,
    reportStrengthSchemaEnded,
    resolveStrengthRecommendation,
  };

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}
