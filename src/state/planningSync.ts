// The planning sync: one round at a time, only when something changed, and the registers every planning step
// reads. Also the channel to other open windows.

import { useEffect } from 'react';
import type { Program } from '../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { InjuryNote } from '../models/injury';
import type { TrainingGoal } from '../models/goals';
import {
  ProgramsRepo,
  SessionTemplatesRepo,
  PlannedSessionsRepo,
  SessionLogsRepo,
  TrainingGoalsRepo,
  GoalMilestonesRepo,
  SettingsRepo,
  type AppSettings,
  syncProgramHorizon,
  type ProgramHorizonResult,
  InjuryNotesRepo,
  GoalEngineConfigRepo,
} from '../storage/core/database';
import { loadBodyKg } from '../engine/body/weightTrend';
import { goalDetailsOf } from '../engine/goals/goalLabels';
import { packWeightOf } from '../engine/goals/gr5Profile';
import { dayPackKg, trekDemandOf } from '../engine/goals/trekDay';
import { resolveTestRest } from '../engine/running/testRest';
import { setFreshnessContext, setHardSameDayAllowed, setLegFactor, setLongRunThenLegs, setTestRestHours, setWeekendBlock } from '../engine/planning/scheduler';
import { legFactorsOf } from '../engine/body/legIndexLearning';
import { flatChoice } from '../data/modalities';
import { getTrainingPlaces, peekTrainingPlaces } from '../storage/route/trainingPlace';
import { leaveKey } from '../engine/week/leaveEdit';
import { setPlanLeave } from '../engine/week/leave';
import { openDaysWith, setOpenDays, type OpenDays } from '../engine/week/openDays';
import { createSerialQueue } from '../utils/serialQueue';
import { chainTouch, type SyncTouch } from '../engine/history/undoGuard';
import type { RecentPlanChange } from '../models/planChange';
import { todayISO } from '../utils/dates';
import { makeId } from '../utils/id';
import { setCalmStart } from '../engine/today/calmStart';
import { acceptedLeadIn, setRaceLeadIn } from '../engine/running/raceLeadIn';
import { setSessionCap } from '../engine/planning/sessionCap';
import { tightLegDaysOf } from '../engine/forge/session/leftOutLegs';
import { replacedItemsOf } from '../engine/forge/session/leftOutReplaced';
import { setLeftOutLegDays, setLeftOutPain, setLeftOutReplaced } from '../engine/forge/session/leftOutPain';
import { leftOutMinutes } from '../engine/history/sessionMerge';
import { keepPassed } from '../storage/planning/passedLengths';
import { setAheadTemplates } from '../engine/planning/trainedAhead';
import { setDurationAdjustments, setRaceReturns, setRecentSessionMaxima, recentSessionMaxima, setLearnedDurations, setFixedSessionMinutes, setExtraSessionMinutes, setAmbition, setKindAmounts, setStartBuild, resolveVariantDuration } from '../engine/planning/substitutions';
import { durationScopeFor } from '../engine/history/durationScope';
import { programAnchorDate } from '../engine/planning/programLayout';
import { isRaceGoal } from '../engine/running/raceBlock';
import { hikePeriods } from '../engine/running/ladderRaces';
import { bootSettled } from './boot';
import { stringHash } from '../utils/stringHash';

export const syncChannel: BroadcastChannel | null = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('ascend-data') : null;

// The program follows the date of the main goal (storage/core/database.ts#syncProgramHorizon). Checked on every
// refresh, run only when something it depends on changed. Serialized, so two refreshes never add the same weeks
// twice.
let horizonKeyDone = '';
export function lastHorizonKey(): string {
  return horizonKeyDone;
}
export function setLastHorizonKey(key: string) {
  horizonKeyDone = key;
}
function planFingerprint(planned: PlannedSession[]): number {
  const lines = [...planned].sort((a, b) => a.id.localeCompare(b.id)).map((s) => `${s.id}|${s.scheduledDate}|${s.status}|${s.templateId}|${s.plannedMinutes ?? ''}|${s.lock ? 1 : 0}`);
  return stringHash(lines.join(''));
}
// One sync at a time (utils/serialQueue.ts): the next starts only when the one before has finished. A caller
// waiting over a minute is let go, so no button or screen waits forever.
export const horizonQueue = createSerialQueue({ timeoutMs: 60_000, name: 'Planningssync' });
// Whatever changes the plan waits for the queued syncs, so it never works on a plan a sync is still writing
// (the app opens before its first sync). It reads the stored plan afterwards, never the screen state.
export function planSettled(): Promise<void> {
  return horizonQueue.run(async () => undefined).then(() => undefined);
}

// After a change that is stored: a screen that cannot be read again may not read as a change that failed.
export async function rereadStored(refresh: () => Promise<void>): Promise<void> {
  try {
    await refresh();
  } catch (err) {
    console.error('Opnieuw lezen na een opgeslagen wijziging mislukt:', err);
  }
}

// A notice that something failed: no rows to put back, so no undo.
export function failureNotice(title: string, line: string): RecentPlanChange {
  return { id: makeId('failed'), trigger: 'session_moved', title, lines: [line], summary: line, why: '', before: [], addedIds: [], failed: true, createdAt: new Date().toISOString() };
}
// Raised after every Akkoord and every move or skip of your own, so the sync checks the week at once instead of
// the next day.

let planRevision = 0;
export function bumpPlanRevision() {
  planRevision++;
}
const raceDaysOf = (goals: readonly TrainingGoal[]) => new Set(goals.filter((g) => g.targetDate && isRaceGoal(g)).map((g) => g.targetDate!));
// The durations, spacing and leg index every planning step reads. Set before the sync too, so the sync and its
// week check never use the previous refresh's state.
export function setPlanningRegisters(program: Program | null, tpls: SessionTemplate[], planned: PlannedSession[], logs: SessionLog[], loadedSettings: AppSettings, goals: TrainingGoal[], injuries: InjuryNote[], openDays?: OpenDays) {
  // Volume after illness follows the illness history wherever a duration is shown or planned; strength trainings
  // take your estimate or the duration learned from logs; the ambition in force (engine/history/durationScope.ts).
  const scope = durationScopeFor(loadedSettings, logs, tpls, program, todayISO(), goals);
  setDurationAdjustments(scope.durationAdjustments);
  // No session in the next two weeks asks over 110% of the longest of its kind in the last 30 days. A run on the
  // date of a running goal is that race, not a reference for the 110%.
  setRecentSessionMaxima(recentSessionMaxima(logs, todayISO(), raceDaysOf(goals)));
  setRaceReturns(scope.raceReturns);
  setLearnedDurations(scope.learnedDurations);
  setHardSameDayAllowed(!!loadedSettings.hardSameDay);
  setLongRunThenLegs(!!loadedSettings.longRunThenLegs);
  setWeekendBlock(loadedSettings.weekendBlock !== false);
  setPlanLeave(loadedSettings.leavePeriods);
  setOpenDays(openDaysWith(openDays, loadedSettings.illnessEpisodes, todayISO()));
  setTestRestHours(resolveTestRest(loadedSettings.testRest));
  // The planner's leg index with the same inputs as the Benen card.
  const lastWeight = loadBodyKg(loadedSettings);
  setFreshnessContext({ today: todayISO(), bodyKg: lastWeight, program, minutesOf: (s, t) => resolveVariantDuration(t, 'full', s.scheduledDate, program), places: peekTrainingPlaces });
  // Your own leg index: the planner never computes below 1 (engine/body/legIndexLearning.ts#legIndexSafeFactor).
  setLegFactor(legFactorsOf(loadedSettings).safe);
  setFixedSessionMinutes(planned);
  // After it a length more than two weeks away counts every training before it as done.
  setAheadTemplates(tpls);
  setLeftOutPain(injuries, todayISO());
  setAmbition(scope.ambition);
  setKindAmounts(scope.kindAmounts);
  setStartBuild(scope.startBuild);
  setCalmStart(scope.calmStart, scope.raceLadder);
  setRaceLeadIn(scope.raceLeadIn);
  setSessionCap(scope.sessionCap);
  // Last, because it reckons with every length above. The freshness is weighed without the extra minutes, or an exercise that waits would change its own reason.
  setExtraSessionMinutes([]);
  setLeftOutReplaced(replacedItemsOf(planned, tpls, logs, loadedSettings.strengthModel));
  setLeftOutLegDays(tightLegDaysOf(planned, tpls, logs));
  setExtraSessionMinutes(leftOutMinutes(planned, logs));
}

// Always as stored. A preview never sets these to values you did not accept: it passes its own registers to the
// planning run.
export async function primePlanningRegisters() {
  const [programs, tpls, planned, logs, loadedSettings, goals, injuries, config] = await Promise.all([ProgramsRepo.getAll(), SessionTemplatesRepo.getAll(), PlannedSessionsRepo.getAll(), SessionLogsRepo.getAll(), SettingsRepo.get(), TrainingGoalsRepo.getAll(), InjuryNotesRepo.getAll(), GoalEngineConfigRepo.get(), getTrainingPlaces()]);
  // Since when a beginner's plan has hikes: noted the first time a goal or a setting puts them in or takes them out.
  const calmHikes = hikePeriods(loadedSettings, goals, todayISO());
  const settings = JSON.stringify(calmHikes) === JSON.stringify(loadedSettings.calmHikes) ? loadedSettings : { ...loadedSettings, calmHikes };
  if (settings !== loadedSettings) await SettingsRepo.set({ calmHikes });
  setPlanningRegisters(programs[0] ?? null, tpls, planned, logs, settings, goals, injuries, config.availability);
  await keepPassed({ today: todayISO(), program: programs[0] ?? null, templates: tpls, sessions: planned, logs, settings, goals, raceDates: raceDaysOf(goals) });
}

// What the week check repaired in the last sync, until refresh() shows it.
let repairsToShow: ProgramHorizonResult['repairs'];
export function pendingRepairs(): ProgramHorizonResult['repairs'] {
  return repairsToShow;
}
export function clearPendingRepairs() {
  repairsToShow = undefined;
}
// Every row the syncs since the last refresh wrote or took off the plan, with how it was before the first and
// after the last (engine/history/undoGuard.ts#chainTouch).
let pendingTouched = new Map<string, SyncTouch>();
export function takeSyncTouched(): Map<string, SyncTouch> {
  const out = pendingTouched;
  pendingTouched = new Map();
  return out;
}

// The stored phases are part of the key, so a reset or import that rewrites the program also triggers a sync.
export async function horizonKey(): Promise<string> {
    const [programs, goals, milestones, settings, planned, places] = await Promise.all([
      ProgramsRepo.getAll(), TrainingGoalsRepo.getAll(), GoalMilestonesRepo.getAll(), SettingsRepo.get(), PlannedSessionsRepo.getAll(), getTrainingPlaces(),
    ]);
    return JSON.stringify([
      todayISO(),
      planRevision,
      // Any change to the planned sessions, by a step or by you, reruns the sync and week check.
      planFingerprint(planned),
      // A flat version of a hill training leaves the legs fresher, which the check around a test reads.
      planned.filter((s) => s.scheduledDate >= todayISO() && flatChoice(s.templateId, places[s.id])).map((s) => s.id).sort(),
      programs[0]?.startDate,
      programs[0]?.phases,
      // A repeated week changes the wave week Saturday follows; a rest week trained through and days held before a
      // change do too.
      programs[0]?.repeatedWeeks,
      programs[0]?.skippedRestWeeks,
      programs[0]?.heldWeekDays,
      programAnchorDate(goals, milestones, todayISO()),
      settings.longSundaySession,
      settings.enabledSports,
      settings.programPhaseOverrides,
      settings.restDay,
      // Free days, holidays and treks: what planning reads, never the note, so a new note starts no run.
      leaveKey(settings.leavePeriods),
      // A step of the light start with strength changes lengths.
      settings.strengthStart,
      // An easier restart changes lengths, so the round runs again.
      settings.reentryWeeks,
      // The preparation of a race is your Akkoord and lapses with its goal, so the round runs again at once.
      acceptedLeadIn(settings.raceLeadIn, goals, todayISO()),
      settings.raceLeadInMode,
      // Soft or strict rest after a mountain trek: switching replans at once.
      settings.trekLegRest,
      // Drop or shift a training moved for a holiday.
      settings.leaveCrowding,
      // Adjusting duration after a sport: "Vanzelf" replans at once.
      settings.sportDurationChange,
      // How far planning may shift around a holiday.
      settings.leaveAround ?? 'wide',
      // How fast the long run grows toward a race.
      settings.longRunGrowth,
      // Planning after the main goal.
      settings.afterMainGoal,
      // Your Akkoord on neutral waves without a goal.
      settings.noGoalWaves,
      // Build of the start: walking and jogging in it or not.
      settings.beginnerBuild,
      settings.beginnerStart,
      // Your Akkoord on the very light ladder: other lengths in the start.
      settings.beginnerLadder,
      // The calm start with a goal and your Akkoord on the ladder toward a race or a trek.
      settings.calmStart,
      settings.calmLadder,
      settings.calmStrength,
      settings.calmHikes,
      // Your Akkoord on phases that count back from a trek.
      settings.trekPhases,
      // Your Akkoord on hikes that follow the route of your trek.
      settings.trekRoute,
      // Your Akkoord on a walk on the day before your main trek.
      settings.walkBeforeMain,
      // Your Akkoord on the build-up around several races.
      settings.raceBuildUp,
      // Your Akkoord on the calm days around a race.
      settings.calmGoalDays,
      settings.trekPhasesFrom,
      // Whether a goal without a date steers the plan.
      settings.goalWithoutDate,
      // Your direction, the Monday its wave starts, the waves and the week that belong to it.
      settings.direction,
      settings.directionStart,
      settings.waves,
      settings.weekBudget,
      settings.weekShape,
      settings.strengthTraining,
      // The amount per kind and what an own sport does with your week.
      settings.kindAmount,
      settings.sportHandling,
      // The rules for hard days next to each other.
      settings.weekendBlock,
      settings.hardSameDay,
      settings.longRunThenLegs,
      settings.testRest,
      // Time per training changes lengths, so the round runs again.
      settings.sessionCap,
      // The fourth run in the build phase is off on Rustig.
      settings.ambition,
      // Intermediate goals change the plan too. The backpack target sets the pack ladder and the route the hikes.
      goals.map((g) => [g.id, g.kind, g.status, g.targetDate, g.passedDate, g.planRole, g.priority, g.priorityChosen, g.details?.days, goalDetailsOf(g).distanceKm, goalDetailsOf(g).targetMinutes, g.requirements.length, packWeightOf(g.requirements), trekDemandOf(g)?.hike, dayPackKg(g)]),
    ]);
}

// True when the sync ran (something it depends on changed).
export function syncProgramHorizonWhenChanged(prime?: () => Promise<void>): Promise<boolean> {
  const currentKey = horizonKey;
  return horizonQueue
    .run(async () => {
      // A repair from opening that overran may still write the plan: let it finish first.
      await bootSettled();
      if ((await currentKey()) === horizonKeyDone) return false;
      await prime?.();
      const result = await syncProgramHorizon();
      for (const t of result.touched ?? []) pendingTouched.set(t.id, chainTouch(pendingTouched.get(t.id), { before: t.before, after: t.after }));
      // Two syncs before one refresh: both notices count.
      if (result.repairs) repairsToShow = repairsToShow
        ? { lines: [...repairsToShow.lines, ...result.repairs.lines], before: [...repairsToShow.before, ...result.repairs.before.filter((b) => !repairsToShow!.before.some((p) => p.id === b.id))], stored: [...repairsToShow.stored, ...result.repairs.stored.filter((b) => !repairsToShow!.stored.some((p) => p.id === b.id))], addedIds: [...(repairsToShow.addedIds ?? []), ...(result.repairs.addedIds ?? [])], items: [...(repairsToShow.items ?? []), ...(result.repairs.items ?? [])] }
        : result.repairs;
      horizonKeyDone = await currentKey();
      return true;
    })
    .then((ran) => ran ?? false);
}

// Another open window wrote something: reread, without starting a sync of your own.
export function useRefreshFromOtherWindows(deps: {
  refresh: (fromOtherWindow?: boolean) => Promise<void>;
}) {
  const { refresh } = deps;
  useEffect(() => {
    if (!syncChannel) return;
    const onMessage = () => void refresh(true);
    syncChannel.addEventListener('message', onMessage);
    return () => syncChannel.removeEventListener('message', onMessage);
  }, [refresh]);
}
