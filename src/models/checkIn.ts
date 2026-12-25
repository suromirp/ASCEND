// How you feel, apart from what you trained. Three signals that are asked apart: muscle soreness (diffuse, both
// sides, worst after 48 to 72 hours), pain on a spot (a tendon, joint or bone you can point at) and general fatigue.

export type LegFeeling = 'fris' | 'stijf' | 'spierpijn' | 'flink';
export type EnergyFeeling = 'fit' | 'gewoon' | 'moe' | 'op';
export type SleepFeeling = 'goed' | 'gewoon' | 'matig' | 'slecht';

export interface MorningCheckIn {
  /** ISO date of the morning. */
  date: string;
  /** One tap: everything as usual. */
  allNormal?: boolean;
  legs?: LegFeeling;
  /** Only with 'spierpijn' or 'flink': 'upper' means that only the upper body is sore. Absent means the legs. */
  soreWhere?: 'upper';
  /** 'voorstel' when you confirmed the prefilled choice, 'zelf' when you chose. Absent on older mornings. */
  legsFrom?: 'voorstel' | 'zelf';
  energy?: EnergyFeeling;
  sleep?: SleepFeeling;
  /**
   * The answer came from the proposal, not from your tap, so a later verdict on the night may update it
   * (`reviseCheckInSleep`). Absent once you choose it yourself.
   */
  sleepSuggested?: boolean;
  /**
   * The spot that hurt in the last 14 days, scored 0 to 10 this morning. The pain-monitoring model asks whether it
   * settles by the next morning.
   */
  spot?: { area: string; score: number };
}

// Your verdict on a night the watch measured only partly. It lives beside the numbers of the watch and never changes
// them. 'klopt': the short night counts. 'niet_goed': the night stays out of your averages and the proposal; `hours`
// is your own estimate (5 to 9), `hoursSkipped` means you chose "Weet ik niet".
type NightVerdict = 'klopt' | 'niet_goed';

export interface NightJudgment {
  /** ISO date of the morning, the same as in the sleep record. */
  date: string;
  verdict: NightVerdict;
  hours?: number;
  hoursSkipped?: boolean;
  /**
   * Minutes of sleep the watch showed when you judged. The verdict lapses when that number changes, because the rest
   * of the night came in later. Absent on an older verdict, which always holds.
   */
  minutes?: number;
}

/**
 * Pain on a spot after a session, `score` 1 to 10 at its worst. When it got worse as you went on, the pain-monitoring
 * model does not apply: stop, it may be a bone or a tear.
 */
export interface PainReport {
  area: string;
  side?: 'links' | 'rechts' | 'beide';
  score: number;
  worseDuring?: boolean;
  /** Asked for shin, foot, hip and groin at a score of 3 or more: is it one spot on the bone? */
  onBone?: boolean;
}

// The weekly question, a short form of the OSTRC-O2 (Clarsen et al.): did leg, foot or back trouble from training get
// in the way? Such a question finds far more overuse problems than registering injuries.
type WeeklyTrouble = 'geen' | 'wel_gewoon' | 'minder' | 'niet_kunnen';
export type TroubleSeverity = 'mild' | 'matig' | 'ernstig';

export interface WeeklyHealthCheck {
  /** Monday. */
  weekStart: string;
  trouble: WeeklyTrouble;
  area?: string;
  severity?: TroubleSeverity;
  /** The day you chose "Niet nu" on the card "Hoe voelt je lijf?": the card returns the next day. */
  laterOn?: string;
}

/**
 * An answer to the question of the week, which the app no longer asks. Append-only: an answer is never rewritten or
 * removed, and the question is stored as it was shown.
 */
export interface WeeklyIntention {
  /** Monday. */
  weekStart: string;
  questionId: string;
  question: string;
  answer?: string;
  /** ISO date-time. */
  answeredAt?: string;
  /** ISO date on which you pressed "Later". */
  laterOn?: string;
}

/** How many morning checks and week checks stay in the settings. */
export const MAX_MORNING_CHECK_INS = 60;
export const MAX_WEEK_CHECKS = 26;
