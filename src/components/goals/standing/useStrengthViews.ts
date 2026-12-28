import { useMemo } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { legFactorsOf } from '../../../engine/body/legIndexLearning';
import { loadBodyKg } from '../../../engine/body/weightTrend';
import { effectiveStrengthData } from '../../../engine/forge/exercises/exerciseCorrection';
import { exerciseHistories, exerciseViews, legsTiredAt, type ExerciseView } from '../../../engine/forge/program/strengthHistory';
import { strengthModelKey } from '../../../engine/forge/program/strengthSettings/strengthModelKey';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import { todayISO } from '../../../utils/dates';

const NONE: ExerciseView[] = [];

/** Every exercise as Forge reads it, for the row Kracht and for the answer of "Je stand". None with strength off. */
export function useStrengthViews(): { settings: ReturnType<typeof resolveStrengthSettings>; views: ExerciseView[] } {
  const { sessionLogs, templates, program, settings, injuryNotes } = useAppData();
  const today = todayISO();
  const bodyKg = loadBodyKg(settings);
  const strengthKey = strengthModelKey(settings.strengthModel);
  const legSafe = legFactorsOf(settings).safe;
  return useMemo(() => {
    const s = resolveStrengthSettings(JSON.parse(strengthKey) as typeof settings.strengthModel);
    if (!s.enabled) return { settings: s, views: NONE };
    const strengthLogs = sessionLogs.filter((l) => (effectiveStrengthData(l)?.length ?? 0) > 0);
    const deps = { logs: sessionLogs, templates, program, bodyKg, sore: { injuries: injuryNotes, checkIns: settings.morningCheckIns ?? [] }, factor: legSafe };
    return { settings: s, views: exerciseViews(exerciseHistories(strengthLogs, templates, deps), s, bodyKg, today, legsTiredAt(today, undefined, deps)) };
  }, [strengthKey, sessionLogs, templates, program, bodyKg, today, injuryNotes, settings.morningCheckIns, legSafe]);
}
