import type { SessionTemplate } from '../../models/training';
import { isBodyweightTemplate, sportKind, type SportKind } from '../../engine/history/sportKind';
import type { PictogramName } from '../core/pictograms';
import { anySportDefinition, sportDefinition } from '../../data/sports';

// The colours and icons of the kinds of training. The kinds themselves come from engine/history/sportKind.ts.
export { isMountainTrip, sportKind } from '../../engine/history/sportKind';
export type { SportKind };

export const SPORT_COLOR: Record<SportKind, string> = {
  run: sportDefinition('running').colorToken,
  strength: 'var(--color-sport-strength)',
  walk: sportDefinition('hiking').colorToken,
  mountain: 'var(--color-sport-mountain)',
  bike: sportDefinition('cycling').colorToken,
  rest: 'var(--color-status)',
};

export const SPORT_PICTOGRAM: Record<SportKind, PictogramName> = {
  run: sportDefinition('running').pictogram as PictogramName,
  strength: 'kracht',
  walk: sportDefinition('hiking').pictogram as PictogramName,
  mountain: 'bergtocht',
  bike: sportDefinition('cycling').pictogram as PictogramName,
  rest: 'rust',
};

// The same sport and colour as strength, with its own icon.
export const BODYWEIGHT_PICTOGRAM: PictogramName = 'eigengewicht';

export function sportPictogram(template: SessionTemplate): PictogramName {
  // A sport that only counts (swimming, padel, football) has its own icon in sage.
  if (template.countedSport) return anySportDefinition(template.countedSport).pictogram ?? 'rekken';
  if (isBodyweightTemplate(template)) return BODYWEIGHT_PICTOGRAM;
  return SPORT_PICTOGRAM[sportKind(template)];
}

export function sportColor(template: SessionTemplate): string {
  if (template.countedSport) return anySportDefinition(template.countedSport).colorToken;
  return SPORT_COLOR[sportKind(template)];
}
