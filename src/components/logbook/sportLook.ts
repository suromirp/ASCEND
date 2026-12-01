import type { SessionLog } from '../../models/training';
import { customName, logSport } from '../../engine/sports';
import { sportOfLog } from '../../engine/sportOfLog';
import type { PictogramName } from '../pictograms';
import { BODYWEIGHT_PICTOGRAM, isMountainTrip } from '../sportKind';
import { isBodyweightLog } from '../../engine/sportKind';
import { anySportDefinition, sportDefinition } from '../../data/sports';

// Hoe een sport eruitziet in het Logboek: de kleur van het bolletje, het
// pictogram in de getinte schijf en het woord. Alleen weergave; welke sport een
// log was beslist engine/sports.ts#logSport.
export type SportKey = 'run' | 'strength' | 'walk' | 'mountain' | 'bike' | 'other';

export const SPORT_LOOK: Record<SportKey, { label: string; color: string; icon: PictogramName }> = {
  run: { label: 'Lopen', color: sportDefinition('running').colorToken, icon: sportDefinition('running').pictogram as PictogramName },
  strength: { label: 'Kracht', color: 'var(--color-sport-strength)', icon: 'kracht' },
  walk: { label: 'Wandelen', color: sportDefinition('hiking').colorToken, icon: sportDefinition('hiking').pictogram as PictogramName },
  mountain: { label: 'Bergtocht', color: 'var(--color-sport-mountain)', icon: 'bergtocht' },
  bike: { label: 'Fietsen', color: sportDefinition('cycling').colorToken, icon: sportDefinition('cycling').pictogram as PictogramName },
  other: { label: 'Overig', color: 'var(--color-ink-dim)', icon: 'rekken' },
};

// The look of one log: a sport that only counts (zwemmen, padel, voetbal) with its own name and pictogram.
export function lookOfLog(log: Pick<SessionLog, 'type' | 'sport' | 'cardioData' | 'outdoorData' | 'countedSport' | 'customSport' | 'strengthData' | 'exerciseCorrections'> & { templateId?: string }): { label: string; color: string; icon: PictogramName } {
  // A sport of your own: its name, in sage, with the body (no pictogram of its own).
  // Ook een log van voor 14 november dat zijn sport alleen in het templateId noemt (engine/sportOfLog.ts).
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
