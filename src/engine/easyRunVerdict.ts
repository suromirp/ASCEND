// ASCEND: het oordeel bij een rustige loop: rustig, rond je grens of te hard (I-328).
//
// De grens blijft de bovenkant van zone 2; daar stuurt ook je horloge op. Rond die grens ligt een marge
// (docs/onderzoek/Drempel volgen door de tijd.md, hoofdstuk 4, "Het oordeel te hard met de marge erbij"):
//
// - Te hard: meer dan 55 procent van de loop boven de grens plus de marge, of zwaarte 7 of meer.
// - Rond je grens: meer dan 55 procent boven de grens zelf, niet boven de marge. Een feit, geen oordeel; het telt
//   op Je stand nooit als te hard. Harder dan rustig op de kaart van je horloge (activityFit.ts#hardEffort) houdt bewust zijn eigen
//   grens van 5 slagen op de gemiddelde hartslag.
// - Rustig: anders.
//
// De marge is 3 slagen (advies; ongeveer de marge van een verse drempelmeting). Je gevoel en je hartslag wegen mee:
// voelde de loop licht (zwaarte 4 of minder, niet slechter dan normaal), dan 2 slagen erbij; bleef je hartslag in
// een lange loop vlak (drift onder de ruis, 3 procent), nog 2 erbij. Liep hij op (5 procent of meer), dan telt je
// gevoel niet mee. Geen marge is het oude oordeel: dan weegt ook niets mee. Zonder profiel telt de gemiddelde
// hartslag met dezelfde marge.
//
// Alleen tekst en inzicht: het oordeel plant niets en verandert niets aan je planning. Puur: geen React, geen opslag.

import type { SessionLog } from '../models/training';
import { zoneBpm, type HeartRateSettings } from './heartRateZones';
import { EASY_RPE_TOP } from './coach';
import { driftOf, isUnavailable, NOISE } from './runMetrics';
import { driftFromKms } from './runDetailRules';

// Meer dan dit deel van de loop boven een grens telt.
export const TOO_HARD_SHARE = 0.55;
// Vanaf deze zwaarte is een rustige loop te hard, wat de hartslag ook zegt.
export const TOO_HARD_RPE = 7;
// Wat een licht gevoel en een vlakke hartslag elk bij de marge doen.
export const FEEL_BONUS_BPM = 2;
export const DRIFT_BONUS_BPM = 2;
// Vanaf hier liep je hartslag op (een richtlijn van coaches, docs/onderzoek, Loopgegevens en vooruitgang).
export const DRIFT_RISING_PCT = 5;
// Onder de ruis van de maat is de hartslag vlak.
const DRIFT_FLAT_PCT = NOISE.driftPoints;
// Onder dit deel van de tijd met hartslag zegt het profiel te weinig (zoals engine/intensityMinutes.ts).
const MIN_HEART_RATE_COVERAGE_PCT = 80;

export type EasyJudgeMargin = 0 | 3 | 5;
export const EASY_JUDGE_MARGINS: readonly EasyJudgeMargin[] = [0, 3, 5];

export interface EasyJudge {
  marginBpm: EasyJudgeMargin;
  weighFeel: boolean;
  weighDrift: boolean;
}

export const EASY_JUDGE_ADVICE: EasyJudge = { marginBpm: 3, weighFeel: true, weighDrift: true };

// De drie instellingen (AppSettings.easyJudgeMargin, easyJudgeFeel, easyJudgeDrift). Optioneel en zonder migratie:
// ontbreekt een sleutel of staat er iets geks, dan geldt het advies.
export function resolveEasyJudge(raw: { easyJudgeMargin?: unknown; easyJudgeFeel?: unknown; easyJudgeDrift?: unknown } | undefined): EasyJudge {
  return {
    marginBpm: EASY_JUDGE_MARGINS.find((m) => m === raw?.easyJudgeMargin) ?? EASY_JUDGE_ADVICE.marginBpm,
    weighFeel: raw?.easyJudgeFeel !== false,
    weighDrift: raw?.easyJudgeDrift !== false,
  };
}

export type EasyRunVerdict =
  | { kind: 'rustig' }
  | { kind: 'rond'; marginBpm: number }
  | { kind: 'te-hard'; why: 'hartslag' | 'zwaarte' };

export interface EasyMargin {
  bpm: number;
  // Je gevoel gaf slagen erbij.
  feel: boolean;
  // Wat de hartslag in een lange loop deed; zonder lange loop of zonder meting niets.
  drift?: 'flat' | 'rising';
}

// De drift van een lange loop: eerst de kilometers van Run in detail (zoals het scherm hem toont), anders het profiel.
function driftKind(log: SessionLog): EasyMargin['drift'] {
  const fromKms = log.runDetail ? driftFromKms(log.runDetail, { easyOrLong: true }) : undefined;
  const drift = fromKms && !isUnavailable(fromKms) ? fromKms : driftOf(log.detail);
  if (isUnavailable(drift)) return undefined;
  // Ook een dalende hartslag (negatieve drift) telt als vlak: de loop was niet zwaarder dan hij leek.
  if (drift.percent < DRIFT_FLAT_PCT) return 'flat';
  return drift.percent >= DRIFT_RISING_PCT ? 'rising' : undefined;
}

export function easyRunMargin(log: SessionLog, judge: EasyJudge): EasyMargin {
  if (judge.marginBpm === 0) return { bpm: 0, feel: false };
  const drift = judge.weighDrift ? driftKind(log) : undefined;
  const calm = log.rpe !== undefined && log.rpe <= EASY_RPE_TOP && log.subjectiveFeel !== 'worse';
  const feel = judge.weighFeel && calm && drift !== 'rising';
  const bpm = judge.marginBpm + (feel ? FEEL_BONUS_BPM : 0) + (drift === 'flat' ? DRIFT_BONUS_BPM : 0);
  return { bpm, feel, ...(drift ? { drift } : {}) };
}

// Het deel van de tijd vanaf `bpm`, uit het profiel op de log; zonder genoeg hartslag niets.
export function shareAbove(log: SessionLog, bpm: number): number | undefined {
  const detail = log.detail;
  if (!detail || detail.quality.heartRateCoveragePct < MIN_HEART_RATE_COVERAGE_PCT) return undefined;
  const slices = detail.slices.filter((s) => s.sec > 0 && typeof s.heartRate === 'number' && s.heartRate > 0);
  const seconds = slices.reduce((sum, s) => sum + s.sec, 0);
  if (seconds <= 0) return undefined;
  return slices.reduce((sum, s) => sum + ((s.heartRate as number) >= bpm ? s.sec : 0), 0) / seconds;
}

// `byProfile`: de loop telt naar zijn profiel (Intensiteit tellen naar je hartslag, met genoeg hartslag); anders de
// gemiddelde hartslag.
export function easyRunVerdict(log: SessionLog, input: { hr?: HeartRateSettings; judge: EasyJudge; byProfile: boolean }): EasyRunVerdict {
  const top = zoneBpm(2, input.hr)?.[1];
  const tooHardByFeel = (log.rpe ?? 0) >= TOO_HARD_RPE;
  if (top === undefined) return tooHardByFeel ? { kind: 'te-hard', why: 'zwaarte' } : { kind: 'rustig' };
  const margin = easyRunMargin(log, input.judge);
  let overMargin = false;
  let overLimit = false;
  if (input.byProfile) {
    overMargin = (shareAbove(log, top + margin.bpm) ?? 0) > TOO_HARD_SHARE;
    overLimit = (shareAbove(log, top) ?? 0) > TOO_HARD_SHARE;
  } else {
    const avg = log.cardioData?.avgHeartRate;
    overMargin = !!avg && avg > top + margin.bpm;
    overLimit = !!avg && avg > top;
  }
  if (overMargin) return { kind: 'te-hard', why: 'hartslag' };
  if (tooHardByFeel) return { kind: 'te-hard', why: 'zwaarte' };
  if (overLimit) return { kind: 'rond', marginBpm: margin.bpm };
  return { kind: 'rustig' };
}
