import { useMemo } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { loadBodyKg } from '../../engine/body/weightTrend';
import { moveLegNote } from '../../engine/body/legDayEase';
import { resolveLegEase } from '../../engine/settings/legEaseSettings';
import { resolveVariantDuration } from '../../engine/planning/substitutions';
import { useTrainingPlaces } from '../route/useTrainingPlaces';
import { todayISO } from '../../utils/dates';
import { legFactorsOf } from '../../engine/body/legIndexLearning';
import type { PlannedSession, SessionTemplate } from '../../models/training';

/**
 * The quiet line when a heavy leg day or a hard training moves (moveLegNote): it blocks nothing. `endState` is the
 * planning with every item of the proposal applied, because the line is about what you have after Akkoord: a proposal
 * can itself drop a leg day or move the test.
 */
export function useLegMoveNotes(moves: { sessionId?: string; toDate?: string }[], endState?: PlannedSession[]): { line: string; explain: string }[] {
  const { sessionLogs, plannedSessions: storedSessions, templates, program, settings, injuryNotes } = useAppData();
  const plannedSessions = endState ?? storedSessions;
  const mode = resolveLegEase(settings);
  const places = useTrainingPlaces();
  const bodyKg = loadBodyKg(settings);
  const legSafe = legFactorsOf(settings).safe;
  const key = moves.map((m) => `${m.sessionId}:${m.toDate}`).join('|');
  return useMemo(() => {
    if (mode === 'uit') return [];
    const out: { line: string; explain: string }[] = [];
    try {
      const deps = {
        logs: sessionLogs, plannedSessions, templates, program, bodyKg, today: todayISO(),
        minutesOf: (s: PlannedSession, t: SessionTemplate) => resolveVariantDuration(t, 'full', s.scheduledDate, program), places,
        injuries: injuryNotes, checkIns: settings.morningCheckIns ?? [], factor: legSafe,
      };
      for (const m of moves) {
        if (!m.sessionId || !m.toDate) continue;
        const note = moveLegNote({ sessionId: m.sessionId, toDate: m.toDate, deps, mode });
        if (note && !out.some((o) => o.line === note.line)) out.push(note);
      }
    } catch (err) {
      console.error('Beenindex bij het verplaatsen: berekening mislukt:', err);
    }
    return out;
    // The list of moves is the content of `key`.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key, mode, sessionLogs, plannedSessions, templates, program, bodyKg, injuryNotes, settings.morningCheckIns, legSafe, places]);
}
