import type { SessionLog } from '../../../models/training';
import { customName, logSport } from '../../../engine/history/sports';
import { sportOfLog } from '../../../engine/history/sportOfLog';
import type { PictogramName } from '../../core/pictograms';
import { BODYWEIGHT_PICTOGRAM, isMountainTrip } from '../sportKind';
import { isBodyweightLog } from '../../../engine/history/sportKind';
import { anySportDefinition, sportDefinition } from '../../../data/sports';

// How a sport looks in the logbook. Which sport a log was is decided by logSport.
export type SportKey = 'run' | 'strength' | 'walk' | 'mountain' | 'bike' | 'other';

export const SPORT_LOOK: Record<SportKey, { label: string; color: string; icon: PictogramName }> = {
  run: { label: 'Lopen', color: sportDefinition('running').colorToken, icon: sportDefinition('running').pictogram as PictogramName },
  strength: { label: 'Kracht', color: 'var(--color-sport-strength)', icon: 'kracht' },
  walk: { label: 'Wandelen', color: sportDefinition('hiking').colorToken, icon: sportDefinition('hiking').pictogram as PictogramName },
  mountain: { label: 'Bergtocht', color: 'var(--color-sport-mountain)', icon: 'bergtocht' },
  bike: { label: 'Fietsen', color: sportDefinition('cycling').colorToken, icon: sportDefinition('cycling').pictogram as PictogramName },
  other: { label: 'Overig', color: 'var(--color-ink-dim)', icon: 'rekken' },
};

// A sport that only counts (swimming, padel, football) has its own name and icon.
export function lookOfLog(log: Pick<SessionLog, 'type' | 'sport' | 'cardioData' | 'outdoorData' | 'countedSport' | 'customSport' | 'strengthData' | 'exerciseCorrections'> & { templateId?: string }): { label: string; color: string; icon: PictogramName } {
  // A custom sport has no icon of its own. Also for an older log that only names its sport in the templateId.
  const { countedSport, customSport } = sportOfLog(log);
  if (customSport) return { label: customName(customSport), color: 'var(--color-sage)', icon: 'lichaam' };
  if (countedSport) {
    const def = anySportDefinition(countedSport);
    return { label: def.label, color: def.colorToken, icon: def.pictogram ?? 'rekken' };
  }
  const look = SPORT_LOOK[sportKeyOfLog(log)];
  return isBodyweightLog(log) ? { ...look, icon: BODYWEIGHT_PICTOGRAM } : look;
}

export function sportKeyOfLog(log: Pick<SessionLog, 'type' | 'sport' | 'cardioData' | 'outdoorData'> & { templateId?: string }): SportKey {
  if (log.type === 'strength') return 'strength';
  if (isMountainTrip(log)) return 'mountain';
  const sport = logSport(log);
  if (sport === 'running') return 'run';
  if (sport === 'hiking') return 'walk';
  if (sport === 'cycling') return 'bike';
  return 'other';
}
