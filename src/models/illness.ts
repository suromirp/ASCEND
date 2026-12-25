// A status kept with the settings, no training history: it changes nothing about what was trained.

/**
 * The "neck check": symptoms only above the neck (nose, throat), or fever and symptoms below it (chest, aching
 * muscles), plus stomach flu.
 */
export type IllnessKind = 'above_neck' | 'below_neck' | 'stomach';

export interface IllnessEpisode {
  id: string;
  kind: IllnessKind;
  /** ISO date. */
  startDate: string;
  /** ISO date of "weer beter"; absent while ill. */
  endDate?: string;
}
