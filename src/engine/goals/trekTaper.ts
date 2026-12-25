// Light days before a tocht. A line of reasoning, not a study: a longer effort asks for fresher legs, and legs
// recover from hard training in about two to four days. A tocht with the importance 'training' has no taper, only the
// one light day that every trek has. The light day after it is in engine/week/leave.ts.

import type { TrekImportance } from '../../models/leave';

const TREK_LIGHT_DAYS_BEFORE_DEFAULT = 1;

export function trekLightDaysBefore(days: number, importance: TrekImportance | undefined): number {
  if (importance !== 'goal') return TREK_LIGHT_DAYS_BEFORE_DEFAULT;
  if (days <= 1) return 2;
  if (days <= 3) return 3;
  return 4;
}
