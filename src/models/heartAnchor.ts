// The history behind both thresholds, maximum and resting heart rate; the number itself is in `settings.heartRate`.
// Append-only: one line per change. Optional in a backup, so the schema number does not move.

/**
 * `restingHr` comes from your mornings (engine/integrations/sourceAnchors.ts). `lt1Hr` is the first threshold, from a
 * lab test.
 */
export const ANCHOR_FIELDS = ['lthr', 'lt1Hr', 'maxHr', 'restingHr'] as const;
export type AnchorField = (typeof ANCHOR_FIELDS)[number];

export const ANCHOR_SOURCES = ['zelf', 'testloop', 'wedstrijd', 'labtest', 'horloge', 'intervals.icu', 'eigen logs', 'ochtenden'] as const;
export type AnchorSource = (typeof ANCHOR_SOURCES)[number];

/** How the lab read the second threshold from its curve. The same curve gives numbers that differ by 10 beats or more. */
export const LAB_METHODS = ['modifiedDmax', 'restPlus1', 'fixed4', 'breathing', 'other'] as const;
export type LabMethod = (typeof LAB_METHODS)[number];

export const MAX_ANCHOR_ENTRIES = 100;

export interface AnchorEntry {
  field: AnchorField;
  value: number;
  source: AnchorSource;
  /** Only for `lthr` from a lab test. */
  method?: LabMethod;
  /** The day of the measurement. Absent when unknown: then `changedOn` counts. */
  measuredOn?: string;
  changedOn: string;
  /** This line puts the previous line back: its value, source and day of measurement. */
  back?: true;
  /** The number was there before this history, so where it came from is unknown. */
  baseline?: true;
  /** The day of your own choice, when the line that said so is gone (a restore, or the list was full). See `chosenUntil`. */
  holds?: string;
  /** The app set this number from a source; absent means you did. */
  auto?: true;
  /** You had cleared the field before this line, so the lines below it were no longer the number. */
  wasEmpty?: true;
  /**
   * What the source said when you chose this resting heart rate. Your choice holds until the source differs clearly
   * from it.
   */
  against?: number;
}
