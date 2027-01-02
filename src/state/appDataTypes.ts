// The shape useAppData returns, and the input of a few actions. Types only.

import type { GroundAnswer } from '../models/runGround';
import type { WeekFloorPlan } from '../engine/week/weekFloor';
import type { SportRestOffer } from '../engine/history/sportRestOffer';
import type { Program } from '../models/program';
import type { WeekReplanPlan } from '../storage/week/weekReplan';
import type { PlannedSession, SessionLog, SessionTemplate, SessionVariant } from '../models/training';
import type { TrainingGoal, GoalMilestone, GoalMilestoneProgress, GoalPriority, GoalClosing, GoalClosingOutcome } from '../models/goals';
import type { InjuryNote } from '../models/injury';
import type { CapabilityEvidence } from '../models/capability';
import type { StrengthProgramStrategy, StrengthProgramRecommendation } from '../models/strengthProgram';
import type { GoalEngineConfig } from '../models/goalEngineConfig';
import type { CelebrationEvent } from '../components/history/CompletionMoment';
import type { AppSettings, SettingsWrite, StretchCompletion } from '../storage/core/database';
import type { ActivateBlock } from '../storage/forge/strengthBlockAccept';
import type { WeekLoadKind } from '../storage/week/weekLoadPlan';
import type { ScheduleProposal } from '../engine/planning/scheduleProposals';
import type { MissedMemory, ResolvedMissedMemory } from '../engine/week/missedTraining';
import type { IllnessChange, IllnessPlan } from '../engine/body/illness';
import type { LeavePeriod } from '../models/leave';
import type { LeavePlan } from '../engine/week/leaveProposal';
import type { RestDayPlan } from '../engine/week/restDayProposal';
import type { MoveContext, MoveSuggestion } from '../engine/week/moveSuggestions';
import type { DayVerdict, MoveDecision } from '../engine/week/weekDrag';
import type { SwapOption } from '../engine/week/weekSwap';
import type { HorizonApplyStatus, HorizonChangeInput, HorizonPlan } from '../storage/planning/horizonPlan';
import type { Advice } from '../engine/today/adviceEngine';
import type { InfluenceMove } from '../engine/planning/influenceProposal';
import type { WeatherView } from './useWeather';
import type { FeedbackPatch } from '../engine/core/autoTick';
import type { LogValues } from '../engine/history/valueCorrection';
import type { LeftOutPlan } from '../engine/forge/session/leftOutExercise';
import type { SavedMoment } from '../engine/history/savedMoments';
import type { AlignRequest } from '../storage/integrations/watchAlign';
import type { StreamSet } from '../models/activityDetail';
import type { TakeoverRequest } from '../storage/integrations/macrofactorLead';
import type { BootStep } from '../engine/core/bootWatch';
import type { PlanChangeProposal, RecentPlanChange } from '../models/planChange';
import type { GoalOverview } from '../engine/goals/goalOverview';
import type { InfluenceEntry } from '../models/influence';
import type { SweatEntry } from '../models/sweat';
import type { NoteTarget } from '../engine/planning/influence';
import type { WeekNotice } from '../engine/week/weekFixProposal';
import type { StoredResponse } from '../engine/planning/learning';
import type { BackupOutcome } from '../engine/integrations/manualBackup';


// Closing a goal as a proposal: the closing, and what comes next brings along (stay fit: the direction with its
// settings, the strength block and the rows of the proposal).
export interface GoalCloseChange {
  closing: GoalClosing;
  settings?: Partial<AppSettings>;
  block?: Pick<HorizonChangeInput, 'strengthBlock' | 'startItems'>;
  notes?: string[];
}
export type AdviceResponse = StoredResponse;

export type MarathonGoalPatch = Partial<Pick<AppSettings, 'marathonRaceType' | 'marathonTargetDate' | 'marathonTargetTimeMinutes'>>;
// What committing an accepted proposal came to: applied, nothing to do, or could not (the plan changed).
export type CommitOutcome = 'applied' | 'nothing' | 'stale';

export interface AppData {
  loading: boolean;
  // Set when local storage cannot be opened at all (private mode, blocked storage, a newer version open
  // elsewhere). The app then shows why instead of an endless splash.
  bootError: string | null;
  // The opening step that is running (engine/core/bootWatch.ts).
  bootStep: BootStep;
  // The migration step that runs, or null.
  bootMigration: string | null;
  program: Program | null;
  templates: SessionTemplate[];
  plannedSessions: PlannedSession[];
  sessionLogs: SessionLog[];
  trainingGoals: TrainingGoal[];
  goalMilestones: GoalMilestone[];
  goalMilestoneProgress: GoalMilestoneProgress[];
  injuryNotes: InjuryNote[];
  capabilityEvidence: CapabilityEvidence[];
  // Read-only: no settings UI edits guardrails or availability, so this reflects DEFAULT_GOAL_ENGINE_CONFIG until
  // one does.
  goalEngineConfig: GoalEngineConfig;
  settings: AppSettings;
  // The forecast for your place.
  weather: WeatherView;
  stretchCompletion: StretchCompletion;
  templateById: Map<string, SessionTemplate>;
  goalOverviews: GoalOverview[];
  refresh: () => Promise<void>;
  sessionsForWeek: (weekStartDate: string) => PlannedSession[];
  // Resolves true when the log is in storage, also when a step after the write failed (storageNotice then says it
  // was saved). False when nothing was stored: the write failed, or this planned session or watch activity
  // already has a log or one on its way (double tap). A second tap on the same loose training while the first
  // runs gets the first outcome.
  // `batch`: no moment after "Gedaan" for this one yet; it goes into the list the caller owns, and the caller
  // then calls announceSaved(batch) once for one summary. Each caller has its own list.
  // `onWriteError`: the screen shows a failed write itself; storageNotice then stays quiet.
  logSession: (input: LogSessionInput, opts?: { batch?: SavedMoment[]; onWriteError?: (err: unknown) => void }) => Promise<boolean>;
  announceSaved: (batch: SavedMoment[]) => void;
  // The calm moment after "Hoe ging het?" for a training your watch ticked off.
  showCalmMoment: (logId: string, recovery: boolean) => void;
  // A write to local storage failed (storage full or blocked). Shown as a banner so a failed save is never silent.
  storageNotice: string | null;
  reportStorageError: (err: unknown) => void;
  dismissStorageNotice: () => void;
  // Takes down the notice at the top if it still shows the sentence of `err` (the log landed after all).
  withdrawStorageNotice: (err: unknown) => void;
  undoLog: (logId: string) => Promise<void>;
  // "Hoe ging het?" on a training ticked off by itself: adds only RPE, feel and pain to that log.
  setLogFeedback: (logId: string, patch: FeedbackPatch) => Promise<void>;
  // "Je horloge is leidend": typed trainings take over the watch numbers, with a notice and "Ongedaan maken".
  // Resolves to how many changed. The other way puts the hand-made numbers back. `from` only changes the words.
  alignWithWatch: (requests: AlignRequest[], from?: 'watch' | 'file') => Promise<number>;
  restoreFromWatch: (logIds: string[]) => Promise<number>;
  // A training that did not happen: set to skipped, on your answer ("Niet gedaan") or automatically
  // ("Zelf overslaan"), and linking a watch or MacroFactor log to a planned training after Akkoord. Each with a
  // notice and "Ongedaan maken"; no log is ever added. Resolves to how many were skipped and whether the link
  // was written.
  // An exercise you left out: on a later training, or off it again. False when that training changed or started.
  leftOut: { putBack: (plan: LeftOutPlan) => Promise<boolean>; takeOff: (hostId: string, item: { slot: string; fromId: string }) => Promise<boolean> };
  skipMissed: (sessionIds: string[], how: 'answer' | 'auto') => Promise<number>;
  linkMissedLog: (logId: string, sessionId: string) => Promise<boolean>;
  // What this device remembers of your answers on that card ("Niet nu", "Liever niet", what ASCEND skipped itself).
  // Null until read. Catch-up advice reads which links you rejected.
  missedMemory: ResolvedMissedMemory | null;
  // The planned session with a draft still in Forge, if any: it is running, not missed and not done. Pass it as
  // `openDraft` next to leave, illness and races.
  openDraftId?: string;
  rememberMissed: (change: (m: ResolvedMissedMemory) => MissedMemory) => void;
  // "Inkorten" cuts a watch activity at the end and/or start (series come from the sheet, in memory), and undoes
  // it. Both resolve to whether anything was written; the week check and counters read the new numbers through
  // the usual refresh.
  trimWatchActivity: (logId: string, streams: StreamSet, startSec: number, endSec: number) => Promise<boolean>;
  undoTrimWatchActivity: (logId: string) => Promise<boolean>;
  // "Dag wijzigen" and its way back: resolves to whether anything was written.
  // "Waar liep je?"; the same answer again takes it away.
  answerGround: (logId: string, answer: GroundAnswer) => Promise<boolean>;
  changeLogDay: (logId: string, from: string, to: string) => Promise<boolean>;
  // Corrects the duration and rating of a log made by hand; without `to` the first numbers come back.
  changeLogValues: (logId: string, from: LogValues, to?: LogValues) => Promise<boolean>;
  // "Correcties uit intervals.icu overnemen": the old numbers of an updated log come back, or the intervals.icu
  // numbers replace the cut of a log cut here. Both resolve to whether anything was written.
  restoreSourceUpdate: (logId: string) => Promise<boolean>;
  takeOverSourceNumbers: (logId: string) => Promise<boolean>;
  // "MacroFactor is leidend voor kracht": existing strength logs take over the numbers of the file; the moments go
  // into the caller's batch, announced once. restoreFromMacroFactor puts the old numbers back.
  takeOverFromMacroFactor: (requests: TakeoverRequest[], batch: SavedMoment[]) => Promise<number>;
  restoreFromMacroFactor: (logIds: string[]) => Promise<number>;
  // Fill in or correct what the hard part was, afterwards. Only this field; the rest of the log stays.
  setLogWorkout: (logId: string, workout: SessionLog['workout']) => Promise<void>;
  // Train through (or restore) a rest week, or let a week carry last week's load (or undo that): a proposal first
  // (storage/week/weekLoadPlan.ts), stored with applyHorizonPlan after Akkoord. Throws the sentence of the card
  // when nothing is left to change.
  planWeekLoadChange: (kind: WeekLoadKind, weekStart: string, on: boolean) => Promise<HorizonPlan>;
  moveSession: (sessionId: string, targetDate: string) => ScheduleProposal;
  // The best few days for this session, for one-tap move.
  suggestMoves: (sessionId: string, max?: number) => MoveSuggestion[];
  // What keeps a day closed or makes it ask, for the date picker in Week and Vandaag: the same context as dragging
  // and the suggested days.
  moveContext: () => MoveContext;
  // Dragging in Week (engine/week/weekDrag.ts): what each day says about this training, and the new week concerns
  // a move to a day would cause (skipRules: those the day already says itself).
  dragVerdicts: (sessionId: string, weekStart: string) => DayVerdict[];
  previewDrop: (sessionId: string, date: string, skipRules?: string[]) => string[];
  // Would this spot give two heavy leg days in a row that the rules do not see as a clash? Then Week asks
  // "Toch hier?" first.
  legsCloseAt: (sessionId: string, date: string) => boolean;
  // Swap two trainings of one week: the decision (at once, ask or not) and the trainings it can swap with, for
  // the action sheet in Week.
  proposeSwap: (sessionId: string, otherId: string) => MoveDecision;
  swapOptionsFor: (sessionId: string) => SwapOption[];
  // Change of kind: the dry sentences of what clashes; empty goes through at once.
  kindAsksFor: (sessionId: string, toTemplateId: string) => string[];
  applyProposal: (proposal: ScheduleProposal) => Promise<void>;
  // A skip goes through the same proposal-and-confirm pattern as a move: it is never applied silently.
  // applyProposal recognizes the same-date shape proposeSkipEngine produces and calls the skip mutator.
  proposeSkip: (sessionId: string) => ScheduleProposal;
  // "Toch doen": a skipped training back on its own day.
  proposeBackOnPlan: (sessionId: string) => ScheduleProposal;
  // Change an open running training to another kind, or 'plan' to go back to the plan. At once, with
  // "Ongedaan maken" in the notice; throws on failure (nothing changed).
  changeKind: (sessionId: string, to: string | 'plan') => Promise<void>;
  clearMilestoneManually: (goalId: string, milestoneId: string) => Promise<void>;
  // Distance and backpack of the goal. Another date goes through planGoalChange (a proposal).
  updateGoal: (goalId: string, patch: { targetDistanceKm?: number; packWeightKg?: number }) => Promise<void>;
  // Another target date or archiving a goal: first the proposal with what changes in your planning
  // (storage/planning/horizonPlan.ts); stored only by applyHorizonPlan after Akkoord. `targetDate: null` pauses
  // the goal. `close` closes the goal, with what comes after in the same proposal.
  planGoalChange: (goalId: string, change: { targetDate?: string | null; archive?: boolean; close?: GoalCloseChange }) => Promise<HorizonPlan | null>;
  // Change the result, or take over the time from your log, on a closed goal. Planning does not change, so no
  // proposal.
  setGoalResult: (goalId: string, result: { outcome: GoalClosingOutcome; minutes?: number; logId?: string; daysDone?: number }) => Promise<void>;
  // Every change of a goal or planning setting that makes the planning round run differently: the proposal, and
  // applying it after Akkoord (with undo). 'stale': the planning changed meanwhile, nothing happened. 'failed':
  // it did not work and everything is back. 'pending': still running, the notice comes when it is done.
  // 'partial': half done and restoring failed; the notice shows what changed, with undo.
  // `draw`: the race a screen wants the longest run of every week for (HorizonPlan.runRoad).
  planHorizonChange: (input: HorizonChangeInput, draw?: { roadTo: string }) => Promise<HorizonPlan>;
  // `onLate`: when the result is 'pending', called once the late run is done with how it ended, so an advice that
  // waits on it can be answered then.
  applyHorizonPlan: (plan: HorizonPlan, options?: { onLate?: (status: HorizonApplyStatus) => void }) => Promise<HorizonApplyStatus>;
  // Tussendoel or only followed (engine/running/raceBlock.ts): a proposal first, stored with applyHorizonPlan
  // after Akkoord.
  planGoalRole: (goalId: string, role: 'secondary' | 'track') => Promise<HorizonPlan | null>;
  // The label of a goal (Top, Voortop, Verkenning) as a proposal, optionally with the new order of the goals.
  // Stored with applyHorizonPlan after Akkoord; clashes with other goals are in HorizonPlan.conflicts.
  planGoalPriority: (goalId: string, priority: GoalPriority, orderIds?: string[]) => Promise<HorizonPlan | null>;
  // The order of goals in the list without a proposal: only for a move that does not touch planning.
  // Returns what was there, for undo.
  setGoalOrder: (patch: { id: string; order: number | undefined }[]) => Promise<{ id: string; order: number | undefined }[]>;
  // Soft delete: sets status 'archived' so GoalMilestoneProgress and PlanChangeProposal rows that reference this
  // goalId stay valid. computeActiveGoalOverviews filters to 'active'; callers only need to stop finding it by
  // other means.
  archiveGoal: (goalId: string) => Promise<void>;
  // Brings an archived goal back as 'paused', never straight to 'active': archiving cleared targetDate and an
  // active goal needs one. Without this the milestone ladder of GR5 would be lost, since goalMilestones are
  // pinned to the original goalId.
  unarchiveGoal: (goalId: string) => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>, write?: SettingsWrite) => Promise<AppSettings>;
  // Undoes an easier restart, refreshes the planning and leaves a notice with "Ongedaan maken".
  undoReentry: (from: string) => Promise<void>;
  // Keeps the migrated marathon TrainingGoal in step with the marathon fields of AppSettings; without it the goal
  // engines would read stale requirements and targetDate. Another date or race type changes the planning, so a
  // proposal first, stored with applyHorizonPlan after Akkoord.
  planMarathonGoal: (patch: MarathonGoalPatch) => Promise<HorizonPlan | null>;
  toggleStretchRoutine: (kind: keyof StretchCompletion) => Promise<void>;
  addInjury: (input: Omit<InjuryNote, 'id'>) => Promise<void>;
  resolveInjury: (id: string) => Promise<void>;
  deleteInjury: (id: string) => Promise<void>;
  addManualCapabilityEvidence: (input: Omit<CapabilityEvidence, 'id' | 'evidenceType' | 'source'>) => Promise<void>;
  deleteCapabilityEvidence: (id: string) => Promise<void>;
  // 'saved': written to a file; 'downloaded': handed to the browser download (cannot be confirmed); 'cancelled';
  // 'failed': with the reason in plain words. Always an outcome the caller shows; never throws.
  exportData: () => Promise<BackupOutcome>;
  resetDemoData: () => Promise<void>;
  // "SCHEMA OPNIEUW LADEN": regenerates the future weekly schedule. Unlike resetDemoData it never touches
  // sessionLogs, injuryNotes, capabilityEvidence or trainingGoals.
  resetSchedule: (startFrom: 'this_week' | 'next_week') => Promise<void>;
  // Moves week 1 of the program to this or next week, keeping planning and history. 'clean': week 1 moves and the
  // planning from there is rebuilt, with sports on/off and the active strength block applied; returns a short
  // summary. 'count_only': only the week count moves.
  restartProgram: (startFrom: 'this_week' | 'next_week', mode: 'clean' | 'count_only') => Promise<string>;
  // Recomputes the strength review and the weekly prescription on demand (both otherwise run only at app start). Never invents
  // a recommendation when nothing warrants one.
  rebuildRecommendations: () => Promise<void>;
  celebration: CelebrationEvent | null;
  dismissCelebration: () => void;
  // Apply a proposal, remember what it touched and let the user undo it right after.
  recentChange: RecentPlanChange | null;
  commitPlanChange: (proposal: PlanChangeProposal, title: string, restore?: UndoRestore) => Promise<boolean>;
  undoRecentChange: () => Promise<void>;
  // "Ziek melden" and "Weer beter" are one tap each. Notes on what influenced you sit next to the history. Each call
  // saves at once and reads the stored list first, so quick taps never overwrite each other.
  saveInfluence: (target: NoteTarget, change: (entry: InfluenceEntry) => InfluenceEntry) => Promise<void>;
  // Your weighing for sweat loss, one per training (settings.sweatEntries); one without numbers is removed.
  saveSweat: (entry: SweatEntry | { logId: string; remove: true }) => Promise<void>;
  // Your weight from before a training, kept until its log exists (settings.sweatPre, one per day); null removes it.
  saveSweatPre: (date: string, weightKg: number | null) => Promise<void>;
  // A proposal after a heavy sport (settings.sportRestOffers): adds rows, never rewrites. Throws when storage fails.
  appendSportRest: (rows: SportRestOffer[]) => Promise<void>;
  removeInfluence: (id: string) => Promise<void>;
  clearInfluences: () => Promise<void>;
  planIllness: (change: IllnessChange) => IllnessPlan | undefined;
  applyIllness: (plan: IllnessPlan) => Promise<void>;
  dismissRecentChange: () => void;
  // An action that failed, as a notice without undo (for example a swap that could not be done).
  showFailure: (title: string, line: string) => void;
  // Replan a week: the proposal for the shown week (computation only), then after Akkoord everything at once with
  // "Ongedaan maken" in the notice.
  planWeekReplan: (weekStart: string) => Promise<WeekReplanPlan | null>;
  applyWeekReplan: (plan: WeekReplanPlan) => Promise<void>;
  // Advice engine and change log.
  planChangeLog: PlanChangeProposal[];
  advice: Advice[];
  // The proposal to move a test after what you noted. Not part of `advice`: Vandaag shows it as its own quiet
  // card. Answered through respondToAdvice.
  influenceMove: InfluenceMove | undefined;
  // Advice you already answered (Akkoord or Liever niet): not shown again.
  answeredAdviceIds: Set<string>;
  // The ones of those that you declined.
  /** Answered by itself, not through another card that asked it too. */
  answeredApartIds: ReadonlySet<string>;
  declinedAdviceIds: ReadonlySet<string>;
  // The rest of the planning run over a proposed week, for its preview. With `leave`: as if those were your periods
  // (one you have not agreed to yet).
  planPreviewPass: (sessions: PlannedSession[], leave?: LeavePeriod[], restDay?: number) => PlannedSession[];
  // The concerns of a week, at once; the proposals only when asked (weekFixesFor, a few hundred ms).
  weekNoticeFor: (weekStart: string) => WeekNotice;
  weekFixesFor: (weekStart: string) => WeekNotice;
  // What stays and lapses when the running week goes back to what matters most; absent when nothing would lapse.
  weekFloor: WeekFloorPlan | undefined;
  // Changing the rest day is a proposal; applyRestDay stores rest day and planning together, only on Akkoord.
  planRestDay: (restDay: number) => RestDayPlan;
  applyRestDay: (plan: RestDayPlan) => Promise<void>;
  // Days off, vacations and treks. Adding or removing one is a proposal: planLeave computes it, applyLeave stores
  // the period and applies the proposal, only after Akkoord.
  leavePeriods: LeavePeriod[];
  planLeave: (mode: 'add' | 'remove', period: LeavePeriod, replaces?: LeavePeriod) => LeavePlan;
  // 'stale': the planning changed since the proposal was made; nothing was stored.
  applyLeave: (plan: LeavePlan) => Promise<'applied' | 'stale'>;
  // Only the words of a period (note, and without a gym "Heuvels in de buurt"): planning does not change, so
  // saved at once, with "Ongedaan maken" in the notice.
  saveLeaveNote: (periodId: string, note: string, hills?: boolean) => Promise<void>;
  respondToAdvice: (advice: Advice, response: 'accepted' | 'declined') => Promise<void>;
  // ASCEND owns block strategy, frequency, split and placement of strength; MacroFactor Workouts (or a later
  // provider) keeps owning the exercise content.
  strengthProgramStrategies: StrengthProgramStrategy[];
  // Strength sets and reps live in MacroFactor or another app: one-tap tick-off.
  strengthExternal: boolean;
  // The one unresolved suggestion, if any. A review suggests and never rewrites on its own.
  strengthRecommendation: StrengthProgramRecommendation | null;
  // Activates a strategy in one transaction: retires a previous active or ending one to 'completed', recomputes
  // the forecast placement on live data and records the append-only audit proposal.
  activateStrengthProgram: ActivateBlock;
  // The explicit opt-in to apply it sooner: the confirmation horizon stays the default, and only a separately
  // confirmed step in the wizard calls this. False when the recomputed committed-range plan held nothing
  // applicable, so the caller should treat it as nothing happened.
  /** `yourAkkoord` gives the notice with undo. */
  applyStrengthPlacementToCommittedRange: (strategy: StrengthProgramStrategy, yourAkkoord?: boolean) => Promise<boolean>;
  // Applies the fix that is proposable now (recomputed fresh); false means nothing was left to fix.
  applyScheduleAnomalyFix: () => Promise<boolean>;
  // The manual "Mijn schema is afgelopen": computes and shows a recommendation at once.
  reportStrengthSchemaEnded: () => Promise<void>;
  resolveStrengthRecommendation: (id: string, resolution: 'accepted' | 'dismissed') => Promise<void>;
}

export interface LogSessionInput {
  plannedSessionId?: string;
  templateId: string;
  type: SessionLog['type'];
  sport?: SessionLog['sport'];
  /** The source calls it a trail run. */
  trailRun?: SessionLog['trailRun'];
  // A sport that counts: swimming, padel, football.
  countedSport?: SessionLog['countedSport'];
  customSport?: SessionLog['customSport'];
  variant: SessionVariant;
  durationMinutes: number;
  rpe?: number;
  // The RPE was preselected and not touched.
  rpeAssumed?: SessionLog['rpeAssumed'];
  notes?: string;
  strengthData?: SessionLog['strengthData'];
  cardioData?: SessionLog['cardioData'];
  outdoorData?: SessionLog['outdoorData'];
  subjectiveFeel?: SessionLog['subjectiveFeel'];
  painAreas?: SessionLog['painAreas'];
  painReports?: SessionLog['painReports'];
  workout?: SessionLog['workout'];
  strengthRir?: SessionLog['strengthRir'];
  gymProfileId?: SessionLog['gymProfileId'];
  fileDurationMinutes?: SessionLog['fileDurationMinutes'];
  // The course of the training in Forge; only set when the log is made.
  forgeLog?: SessionLog['forgeLog'];
  leftOut?: SessionLog['leftOut'];
  legsAtStart?: SessionLog['legsAtStart'];
  // The day it was done. Defaults to today; a missed session logged later passes its own date.
  completedDate?: string;
  // An activity imported from a watch: source, id there and end time. Absent on manual logs.
  source?: SessionLog['source'];
  externalId?: string;
  sourceSync?: SessionLog['sourceSync'];
  completedAt?: string;
  // Only for a watch activity just after midnight that counts for the evening before.
  dayCorrection?: SessionLog['dayCorrection'];
  // Ticked off by itself: no chime, completion moment or debrief. A milestone it clears is still celebrated.
  quiet?: boolean;
}

// What undo must put back besides the planning.
export interface UndoRestore {
  settings?: Partial<AppSettings>;
}
