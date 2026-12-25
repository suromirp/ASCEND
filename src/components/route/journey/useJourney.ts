import { useHasTrekGoal } from './useHasTrekGoal';
import { useTrekShelter } from './useTrekShelter';
import { useStagesTrek } from './useStagesTrek';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { JOURNEY_TASKS, type JourneyTask } from '../../../data/journeyTasks';
import { bootBreakInStatus, bootGoalKm, type BootBreakInStatus, type BootsState } from '../../../engine/body/bootBreakIn';
import { derivedDoneLines, journeyProgress, tasksForRoute, tasksForShelter, EMPTY_JOURNEY, markDone, normalizeJourneyState, pickJourneyTask, postponeTask, unmarkDone, withBootsDone, withDerivedDone, type JourneyPick, type JourneyState } from '../../../engine/goals/journey';
import { usableSweatEntries } from '../../../engine/body/sweat';
import { departingTrek } from '../../../engine/goals/journeyAccess';
import { trekLink } from '../../../engine/route/trekStages';
import { todayISO } from '../../../utils/dates';

// The reisplanner as the screens use it: the stored state, this week's task and the changes.
// Everything it decides lives in engine/goals/journey.ts.
export function useJourney(): {
  goalDate: string | undefined;
  state: JourneyState | undefined;
  // Tasks the data marks done (task id -> why); they cannot be unticked by hand.
  derived: Record<string, string>;
  pick: JourneyPick | undefined;
  // The tasks that belong to where you sleep (huts, tent or both) and to your route.
  tasks: JourneyTask[];
  progress: { done: number; total: number };
  tick: (taskId: string, opts?: { keepForWeek?: boolean }) => void;
  untick: (taskId: string) => void;
  postpone: (taskId: string) => void;
  // Breaking in the boots: the state from the log, and saving or clearing the date.
  boots: BootBreakInStatus;
  setBoots: (boots: BootsState | undefined) => void;
} {
  const { settings, updateSettings, trainingGoals, goalMilestones, sessionLogs } = useAppData();
  const today = todayISO();
  // Without a trek goal there is no journey; its date counts even when the main goal is a race.
  const trek = useHasTrekGoal();
  const departing = trek ? departingTrek(trainingGoals, new Set(goalMilestones.map((m) => m.goalId)), today) : undefined;
  const goalDate = departing?.targetDate;
  const stored = useMemo(() => normalizeJourneyState(settings.journey).state, [settings.journey]);
  const boots = useMemo(
    () => bootBreakInStatus({ boots: stored?.boots, logs: sessionLogs, goalKm: bootGoalKm(settings.bootBreakInKm), today, departure: goalDate }),
    [stored?.boots, sessionLogs, settings.bootBreakInKm, today, goalDate],
  );
  // What follows from your data counts as done without a flag: sweat measurements and the boots.
  // Only measurements of trainings that still exist count.
  const sweat = useMemo(() => usableSweatEntries(settings.sweatEntries, sessionLogs), [settings.sweatEntries, sessionLogs]);
  const state = useMemo(
    () => withBootsDone(withDerivedDone(stored, sweat), boots, today),
    [stored, sweat, boots, today],
  );
  const derived = useMemo(() => derivedDoneLines(sweat, boots), [sweat, boots]);
  const { shelter } = useTrekShelter();
  const { route } = useStagesTrek(departing?.id);
  // The links open the trek this screen counts to, also while another one is underway.
  const tasks = useMemo(
    () => tasksForRoute(tasksForShelter(JOURNEY_TASKS, shelter), route)
      .map((t) => (t.link?.to ? { ...t, link: { ...t.link, to: trekLink(t.link.to, departing?.id) } } : t)),
    [shelter, route, departing?.id],
  );
  const pick = pickJourneyTask(tasks, state, today, goalDate);
  const progress = journeyProgress(tasks, state);

  // Two quick taps must not overwrite each other with an older state.
  const latest = useRef(stored);
  useEffect(() => { latest.current = stored; }, [stored]);
  const commit = useCallback((next: JourneyState) => {
    latest.current = next;
    void updateSettings({ journey: next });
  }, [updateSettings]);

  return {
    goalDate,
    state,
    derived,
    pick,
    tasks,
    progress,
    tick: (taskId, opts) => commit(markDone(latest.current, taskId, todayISO(), opts?.keepForWeek)),
    untick: (taskId) => commit(unmarkDone(latest.current, taskId)),
    postpone: (taskId) => commit(postponeTask(latest.current, taskId, todayISO())),
    boots,
    setBoots: (next) => {
      const base = latest.current ?? EMPTY_JOURNEY;
      const rest: JourneyState = { ...base };
      delete rest.boots;
      commit(next ? { ...rest, boots: next } : rest);
    },
  };
}
