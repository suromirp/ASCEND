// The steps of the training you run now, from the same source as your watch (engine/running/runSteps.ts).

import { useMemo } from 'react';
import { judgmentOptions, pacesFromLogs } from '../../../engine/running/testJudgment';
import { runSteps, type RunStep } from '../../../engine/running/runSteps';
import { shortTestDone, watchShortTest } from '../../../engine/running/shortTest';
import { useAppData } from '../../../state/useAppData';
import { todayISO } from '../../../utils/dates';
import { useTrainingPlaces } from '../useTrainingPlaces';

/** `kept`: the ones the phone is already counting. */
export function useRunSteps(templateId: string | undefined, sessionId: string | undefined, kept: RunStep[] | undefined): RunStep[] | undefined {
  const { settings, plannedSessions, sessionLogs, program, templates } = useAppData();
  const places = useTrainingPlaces();
  const today = todayISO();
  return useMemo(() => {
    if (kept) return kept;
    const template = templates.find((t) => t.id === templateId);
    const session = plannedSessions.find((s) => (sessionId ? s.id === sessionId : s.templateId === templateId && s.scheduledDate === today));
    if (!template || !session) return undefined;
    // The phone shows the test whenever the Briefing does, also when you keep it off your watch.
    const shortTest = watchShortTest({ ...settings, shortTestWatch: true }, plannedSessions, shortTestDone(today, sessionLogs));
    return runSteps({ session, template, program, paces: pacesFromLogs(sessionLogs, judgmentOptions(settings, templates)).paces, options: { placeWorkout: settings.watchPlaceWorkout, ...(places ? { places } : {}), ...(shortTest ? { shortTest } : {}) } });
  }, [kept, templateId, sessionId, settings, plannedSessions, sessionLogs, program, templates, places, today]);
}
