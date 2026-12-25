// "Wat speelde er": your own note next to the history; it never changes a log or a number of the watch. On a training
// (`logId` set) alcohol was the evening before and wiet the hours before, so it may show on the morning of `date`. On
// a day without `logId` it happened on `date`, so it may show the morning after. `affectedMorning`
// (engine/planning/influence.ts) turns this into a date.

export type InfluenceReason =
  | 'alcohol'
  | 'wiet'
  | 'ziek'
  | 'kort_geslapen'
  | 'laat_gegeten'
  | 'cafeine'
  | 'stress'
  // Only suggested from the weather or the logbook and confirmed with a tap, never a chip of their own.
  | 'warm'
  | 'zware_beendag'
  | 'anders';

/** Glasses: 1 or 2, 3 to 5, 6 or more. */
export type AlcoholAmount = 'weinig' | 'matig' | 'veel';

export interface InfluenceReasonNote {
  reason: InfluenceReason;
  /** Only with alcohol; absent until you chose the amount. */
  amount?: AlcoholAmount;
  /** Only with 'anders': your own word, at most 40 characters. */
  label?: string;
}

export interface InfluenceEntry {
  id: string;
  /** ISO date; its meaning depends on `logId`, see the top of the file. */
  date: string;
  logId?: string;
  reasons: InfluenceReasonNote[];
  /**
   * "Niet meetellen voor hartslag" on a training, "Deze nacht niet meetellen" on a day. Separate from the reasons:
   * each can stand without the other. Absent means off.
   */
  excludeHeartRate?: boolean;
  /** You opened the sheet of the training, so its sign turns dim. */
  seen?: boolean;
  /** ISO time of the last change; the newer one wins on restore. */
  updatedAt: string;
}
