// How fast performance grows on average. engine/goals/goalGap.ts turns the gap to a goal into weeks of work with
// these numbers. They are averages for healthy adults with a wide spread between people: no prediction for you and no
// medical advice.

type GrowthEvidence = 'sterk' | 'matig' | 'zwak' | 'expert' | 'afgeleid';

export interface GrowthRate {
  /** Average growth per week as a fraction (0.0055 is 0.55% per week): the middle of the band. */
  weekly: number;
  /**
   * The low end is the careful choice, the high end is for who just starts. No study gives these limits; they are
   * derived.
   */
  low: number;
  high: number;
  evidence: GrowthEvidence;
  source: string;
}

/** The sports that have a performance meter. */
export const GOAL_GROWTH: Record<'run' | 'walk' | 'trail', GrowthRate> = {
  run: {
    weekly: 0.0055, low: 0.003, high: 0.008,
    evidence: 'afgeleid',
    source: 'het midden van de band van 0,3 tot 0,8% per week, afgeleid uit meerdere bronnen (Munoz e.a. 2014 vond 0,35 tot 0,5% bij recreatieve lopers, verder Nuuttila e.a. 2022 en Daniels), niet uit één studie',
  },
  // Pace with a time limit or a cutoff. No training study was found, so this is the same estimate as for cycling
  // power.
  walk: { weekly: 0.005, low: 0.003, high: 0.008, evidence: 'zwak', source: 'afgeleid, geen studie over het tempo van recreatieve wandelaars' },
  trail: { weekly: 0.0055, low: 0.003, high: 0.008, evidence: 'zwak', source: 'het hardlooptempo, doorgetrokken naar inspanningskilometers; de groei op een ultra is niet onderzocht' },
};

/**
 * The weeks of work at which a meter stands at half: filled = HALF_WEEKS / (HALF_WEEKS + weeks). Ten weeks is a usual
 * training block (buildWeeks.recommended in data/goalKinds.ts).
 */
export const HALF_WEEKS = 10;

/**
 * The margin on a time limit or cutoff (engine/goals/limitReadiness.ts, AppSettings.limitMargin). Absent means ten
 * percent, the advice.
 */
export type LimitMarginChoice = 'ten' | 'five' | 'none';
export const LIMIT_MARGINS: Record<LimitMarginChoice, number> = { ten: 0.1, five: 0.05, none: 0 };
export const resolveLimitMargin = (v: unknown): LimitMarginChoice => (v === 'five' || v === 'none' ? v : 'ten');

/**
 * AppSettings.goalGrowth: 'average' is the middle of the band and the advice, also when absent; 'careful' is the low
 * end, so more weeks of work and a lower meter.
 */
export type GrowthChoice = 'average' | 'careful';
export const resolveGrowthChoice = (v: unknown): GrowthChoice => (v === 'careful' ? 'careful' : 'average');
export const growthPer = (rate: GrowthRate, choice: GrowthChoice = 'average'): number => (choice === 'careful' ? rate.low : rate.weekly);

/**
 * Growth of the estimated maximum per week. The direction is strong (beginners gain much faster), the numbers are
 * weak and derived from Ralston 2018, Latella 2020 and Rhea 2003. The level here follows from how long you have done
 * the exercise (engine/forge/program/strengthReadiness.ts#strengthLevelFor). Your level for the strength block
 * (engine/forge/program/strengthLevel.ts) is something else and does not touch this growth.
 */
export type StrengthLevel = 'beginner' | 'gevorderd' | 'ervaren';
export const STRENGTH_GROWTH: Record<StrengthLevel, GrowthRate> = {
  beginner: { weekly: 0.01, low: 0.005, high: 0.02, evidence: 'zwak', source: 'Ralston e.a. 2018 (ongetrainden winnen in de eerste maanden 1 tot 3% per week)' },
  gevorderd: { weekly: 0.0025, low: 0.0015, high: 0.004, evidence: 'zwak', source: 'afgeleid uit Rhea 2003 en Latella e.a. 2020' },
  ervaren: { weekly: 0.001, low: 0.0005, high: 0.0015, evidence: 'zwak', source: 'Latella e.a. 2020 (powerlifters na het eerste wedstrijdjaar)' },
};
