// The steps to build the easy run with the short test yourself, for the sheet of the watch. Reads the same as
// sending and status. Undefined when this training does not carry the test.

import { useMemo } from 'react';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { useAppData } from '../../state/AppDataContext';
import { SHORT_TEST_RUN_ID, shortTestDone, watchShortTest } from '../../engine/running/shortTest';
import { shortTestManualFor, type WatchManual } from '../../engine/integrations/watchWorkout';
import { buildWorkoutPlan } from '../../engine/forge/session/workoutPlan';
import { todayISO } from '../../utils/dates';
import { useTrainingPlaces } from '../route/useTrainingPlaces';

export function useShortTestManual(template: SessionTemplate, session: PlannedSession | undefined): WatchManual | undefined {
  const { settings, plannedSessions, sessionLogs, program } = useAppData();
  const places = useTrainingPlaces();
  const today = todayISO();
  return useMemo(() => {
    if (!session || template.id !== SHORT_TEST_RUN_ID) return undefined;
    const shortTest = watchShortTest(settings, plannedSessions, shortTestDone(today, sessionLogs));
    if (!shortTest) return undefined;
    // The plan as it goes to the watch: on the day of the planned training.
    const plan = buildWorkoutPlan(template, session.scheduledDate, program);
    return shortTestManualFor(session, template, plan, places?.[session.id], settings.watchPlaceWorkout, shortTest);
  }, [template, session, settings, plannedSessions, sessionLogs, program, places, today]);
}
