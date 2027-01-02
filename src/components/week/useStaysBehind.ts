// What a training leaves behind when it goes to another week: the exercises that came back in it, because those belong to
// their own week.

import { comesBackIn } from '../../engine/forge/session/leftOutFacts';
import type { PlannedSession } from '../../models/training';
import { useAppData } from '../../state/AppDataContext';
import { weekText } from '../../text/week';
import { joinNL } from '../../utils/joinNL';

export function useStaysBehind(session: PlannedSession | undefined): string | undefined {
  const { plannedSessions, sessionLogs, templates, settings } = useAppData();
  const rows = session ? comesBackIn(session, { sessions: plannedSessions, logs: sessionLogs, templates, model: settings.strengthModel }) : [];
  return rows.length === 0 ? undefined : weekText.moved.staysBehind(joinNL(rows.map((r) => r.name)), rows.length === 1);
}
