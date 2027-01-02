import { useMemo } from 'react';
import type { PlannedSession } from '../../models/training';
import { useAppData } from '../../state/AppDataContext';
import { shortTestBriefing, shortTestDone, shortTestOn } from '../../engine/running/shortTest';
import { judgmentOptions, pacesFromLogs } from '../../engine/running/testJudgment';
import { todayISO } from '../../utils/dates';

/** What the Briefing of an easy run says about the short test: the steps, the proposal or nothing. */
export function useShortTestBriefing(session: PlannedSession | undefined, minutes: number | undefined, place: string | undefined) {
  const { settings, sessionLogs, plannedSessions, templates } = useAppData();
  const today = todayISO();
  return useMemo(() => shortTestBriefing({
    session, minutes, sessions: plannedSessions, on: shortTestOn(settings.shortTest), series: settings.shortTestSeries,
    paces: pacesFromLogs(sessionLogs, judgmentOptions(settings, templates)).paces, place,
    ...shortTestDone(today, sessionLogs),
  }), [session, minutes, plannedSessions, settings, sessionLogs, templates, today, place]);
}
