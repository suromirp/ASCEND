// What you can demonstrably do, read from logs only and never from templates or planned sessions. It stays apart from
// readiness.ts, which answers how available you are today. Every threshold here is a heuristic of our own, not a
// validated number.

import { isWorkSet } from '../forge/session/workSets';
import type { SessionLog } from '../../models/training';
import type { CapabilityEvidence, CapabilityKey, CapabilityEstimate, CapabilityDimension, RecencyBand, Confidence } from '../../models/capability';
import type { MeasuredValue } from '../../models/units';
import { UNIT_COMPARISON_DIRECTION } from '../../models/units';
import { daysBetween } from '../../utils/dates';
import { logSport, isIndoorLog } from '../history/sports';
import { effectiveStrengthData } from '../forge/exercises/exerciseCorrection';

/** The one text form of a key, so that every map keyed on it agrees. */
export function keyId(key: CapabilityKey): string {
  return key.discipline ? `${key.dimension}:${key.discipline}` : key.dimension;
}

function inferDiscipline(log: SessionLog): string | undefined {
  return logSport(log);
}

export function extractEvidenceFromLog(log: SessionLog): CapabilityEvidence[] {
  const evidence: CapabilityEvidence[] = [];
  const discipline = inferDiscipline(log);

  function push(key: CapabilityKey, measured: MeasuredValue, evidenceType: CapabilityEvidence['evidenceType']): void {
    evidence.push({
      id: `${log.id}:${keyId(key)}`,
      key,
      measured,
      date: log.completedDate,
      evidenceType,
      source: 'sessionLog',
      sourceId: log.id,
      rpe: log.rpe,
    });
  }

  // Deliberately without a discipline: general endurance carries over between sports.
  if (log.type !== 'recovery' && log.durationMinutes > 0) {
    push({ dimension: 'aerobic_engine' }, { amount: log.durationMinutes, unit: 'min' }, 'direct');
  }

  // What a ride carries over: the aerobic engine in full, its own endurance in km (the unit of a cycling goal), and
  // climbing only outdoors. Never time on feet, impact, descent or pack weight.
  if (discipline === 'cycling') {
    const data = log.cardioData ?? log.outdoorData;
    const distanceKm = data?.distanceKm;
    if (distanceKm !== undefined && distanceKm > 0) {
      push({ dimension: 'endurance_duration', discipline }, { amount: distanceKm, unit: 'km' }, 'direct');
      push({ dimension: 'mechanical_tolerance', discipline }, { amount: distanceKm, unit: 'km' }, 'direct');
    }
    const gain = data?.elevationGainM;
    if (!isIndoorLog(log) && !data?.estimatedElevation && gain !== undefined && gain > 0) {
      push({ dimension: 'ascent_capacity', discipline }, { amount: gain, unit: 'm_elevation_gain' }, 'direct');
      // Half the height, as proxy evidence for climbing on foot: legs and lungs work, but nobody carries their body
      // weight uphill. A cautious factor of our own, not a validated one.
      push({ dimension: 'ascent_capacity' }, { amount: Math.round(gain * 0.5), unit: 'm_elevation_gain' }, 'proxy');
    }
    return evidence;
  }

  if (log.type === 'hiking' || log.type === 'cardio') {
    const outdoor = log.outdoorData;
    const cardio = log.cardioData;
    const distanceKm = outdoor?.distanceKm ?? cardio?.distanceKm;
    if (discipline && log.durationMinutes > 0) {
      push({ dimension: 'endurance_duration', discipline }, { amount: log.durationMinutes, unit: 'min' }, 'direct');
      push({ dimension: 'mechanical_tolerance', discipline }, { amount: log.durationMinutes, unit: 'min' }, 'direct');
    }
    // A race goal asks for kilometres, so a run counts in km too. computeCapabilityEstimate compares within one unit.
    if (discipline === 'running' && distanceKm !== undefined && distanceKm > 0) {
      push({ dimension: 'endurance_duration', discipline }, { amount: distanceKm, unit: 'km' }, 'direct');
      push({ dimension: 'mechanical_tolerance', discipline }, { amount: distanceKm, unit: 'km' }, 'direct');
    }

    const elevationGainM = outdoor?.elevationGainM ?? cardio?.elevationGainM;
    const elevationLossM = outdoor?.elevationLossM;
    const backpackWeightKg = outdoor?.backpackWeightKg;
    const isEstimatedElevation = outdoor?.estimatedElevation ?? cardio?.estimatedElevation ?? false;

    // Simulated climbing, such as an incline treadmill, is only proxy evidence.
    if (elevationGainM !== undefined && elevationGainM > 0) {
      push({ dimension: 'ascent_capacity' }, { amount: elevationGainM, unit: 'm_elevation_gain' }, isEstimatedElevation ? 'proxy' : 'direct');
    }

    // Descent is never derived from ascent, and a treadmill has no equivalent for it.
    if (elevationLossM !== undefined && elevationLossM > 0) {
      push({ dimension: 'descent_tolerance' }, { amount: elevationLossM, unit: 'm_elevation_loss' }, 'direct');
    }

    if (backpackWeightKg !== undefined && backpackWeightKg > 0) {
      push({ dimension: 'load_carriage' }, { amount: backpackWeightKg, unit: 'kg' }, 'direct');
    }

    // Running only: the average speed of a ride says little without route, wind and equipment. Only from a hard run,
    // because an easy zone 2 run is slow on purpose and says nothing about the pace you can hold in a race.
    if (discipline === 'running' && distanceKm !== undefined && distanceKm > 0 && log.durationMinutes > 0 && (log.rpe ?? 0) >= SUSTAINED_PACE_MIN_RPE) {
      push({ dimension: 'sustainable_output', discipline }, { amount: log.durationMinutes / distanceKm, unit: 'min_per_km' }, 'derived');
    }
  }

  // Strength that is tracked in another app has no sets here. Then there is no evidence, which reads as unknown and
  // never as zero.
  const strengthData = effectiveStrengthData(log);
  if (log.type === 'strength' && strengthData && strengthData.length > 0) {
    const heaviestSet = strengthData
      .flatMap((exercise) => exercise.sets.filter(isWorkSet))
      .reduce<number>((max, set) => (set.weightKg !== undefined && set.weightKg > max ? set.weightKg : max), 0);
    if (heaviestSet > 0) {
      push({ dimension: 'strength' }, { amount: heaviestSet, unit: 'kg' }, 'direct');
    }
  }

  return evidence;
}

// Effort (RPE) from which the average pace of a run says something about the pace you can sustain: steady, still
// controlled.
const SUSTAINED_PACE_MIN_RPE = 6;

export function extractEvidenceFromLogs(logs: SessionLog[]): CapabilityEvidence[] {
  return logs.flatMap(extractEvidenceFromLog);
}

// How old evidence may be, in days, per rough physiological group. Aerobic fitness fades within two to three weeks of
// less training, so its bands are the tightest. Climbing, descending and carrying fade a little slower, and strength
// lasts longest. The rest keeps the general default. Starting values, not validated per dimension.
type RecencyBandDays = Record<'current' | 'supporting' | 'historical', number>;

const DEFAULT_RECENCY_BAND_MAX_DAYS: RecencyBandDays = { current: 21, supporting: 56, historical: 120 };
const AEROBIC_RECENCY_BAND_MAX_DAYS: RecencyBandDays = { current: 14, supporting: 35, historical: 90 };
const MOUNTAIN_SPECIFIC_RECENCY_BAND_MAX_DAYS: RecencyBandDays = { current: 14, supporting: 42, historical: 100 };
const STRENGTH_RECENCY_BAND_MAX_DAYS: RecencyBandDays = { current: 28, supporting: 70, historical: 150 };

const RECENCY_BAND_MAX_DAYS_BY_DIMENSION: Partial<Record<CapabilityDimension, RecencyBandDays>> = {
  aerobic_engine: AEROBIC_RECENCY_BAND_MAX_DAYS,
  sustainable_output: AEROBIC_RECENCY_BAND_MAX_DAYS,
  ascent_capacity: MOUNTAIN_SPECIFIC_RECENCY_BAND_MAX_DAYS,
  descent_tolerance: MOUNTAIN_SPECIFIC_RECENCY_BAND_MAX_DAYS,
  load_carriage: MOUNTAIN_SPECIFIC_RECENCY_BAND_MAX_DAYS,
  strength: STRENGTH_RECENCY_BAND_MAX_DAYS,
};

function recencyBandMaxDaysFor(dimension: CapabilityDimension): RecencyBandDays {
  return RECENCY_BAND_MAX_DAYS_BY_DIMENSION[dimension] ?? DEFAULT_RECENCY_BAND_MAX_DAYS;
}

export function recencyBand(evidenceDate: string, asOf: string, dimension: CapabilityDimension): RecencyBand {
  const maxDays = recencyBandMaxDaysFor(dimension);
  const ageDays = daysBetween(evidenceDate, asOf);
  if (ageDays <= maxDays.current) return 'current';
  if (ageDays <= maxDays.supporting) return 'supporting';
  if (ageDays <= maxDays.historical) return 'historical';
  return 'older';
}

function isBetter(a: MeasuredValue, b: MeasuredValue): boolean {
  return UNIT_COMPARISON_DIRECTION[a.unit] === 'higher_is_more' ? a.amount > b.amount : a.amount < b.amount;
}

function bestOf(values: MeasuredValue[]): MeasuredValue | undefined {
  return values.reduce<MeasuredValue | undefined>((acc, v) => (acc === undefined || isBetter(v, acc) ? v : acc), undefined);
}

function average(values: number[]): number | undefined {
  return values.length === 0 ? undefined : values.reduce((sum, v) => sum + v, 0) / values.length;
}

// How far the peak may lie from the repeatable anchor and still count as confirmed. A strength test is standardised;
// outdoors terrain, weather and pack move the numbers without any change in what you can do, so 5% there would leave
// almost every real peak unconfirmed.
function peakConfirmationMarginFor(dimension: CapabilityDimension): number {
  return dimension === 'strength' ? 0.05 : 0.15;
}

function relativeDifference(a: MeasuredValue, b: MeasuredValue): number {
  if (b.amount === 0) return a.amount === 0 ? 0 : Infinity;
  return Math.abs(a.amount - b.amount) / Math.abs(b.amount);
}

export function computeCapabilityEstimate(key: CapabilityKey, allEvidence: CapabilityEvidence[], asOf: string, unit?: MeasuredValue['unit']): CapabilityEstimate {
  const sameKey = allEvidence.filter((e) => e.key.dimension === key.dimension && e.key.discipline === key.discipline);
  // One unit only: the asked one when there is evidence in it, otherwise the most common one. Minutes and kilometres
  // never share an estimate.
  const counts = new Map<string, number>();
  for (const e of sameKey) counts.set(e.measured.unit, (counts.get(e.measured.unit) ?? 0) + 1);
  const chosen = unit && counts.has(unit) ? unit : [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const matching = sameKey.filter((e) => e.measured.unit === chosen);

  // No evidence is unknown, never a calculated zero.
  if (matching.length === 0) {
    return { key, confidence: 'unknown', unconfirmedPeak: false, evidenceRefs: [], asOf };
  }

  const withBand = matching.map((e) => ({ evidence: e, band: recencyBand(e.date, asOf, key.dimension) }));
  const peakExposure = bestOf(matching.map((e) => e.measured));

  // The second best of the recent points, so that a single outlier never becomes the anchor. The best one is already
  // peakExposure.
  const recentOrSupporting = withBand.filter((e) => e.band === 'current' || e.band === 'supporting');
  const recentSortedBest = [...recentOrSupporting].sort((a, b) => (isBetter(a.evidence.measured, b.evidence.measured) ? -1 : 1));
  const repeatableAnchor: MeasuredValue | undefined =
    recentSortedBest.length >= 2 ? recentSortedBest[1].evidence.measured : recentSortedBest[0]?.evidence.measured;

  // Real repeat performances are never identical, so a peak within the margin counts as confirmed.
  const unconfirmedPeak =
    peakExposure !== undefined &&
    (repeatableAnchor === undefined || relativeDifference(peakExposure, repeatableAnchor) > peakConfirmationMarginFor(key.dimension));

  const hasSubstantiveRecent = recentOrSupporting.some((e) => e.evidence.evidenceType === 'direct' || e.evidence.evidenceType === 'derived');
  const confidence: Confidence =
    recentOrSupporting.length >= 2 && hasSubstantiveRecent ? 'high' : recentOrSupporting.length >= 1 ? 'medium' : 'low';

  const currentAvg = average(withBand.filter((e) => e.band === 'current').map((e) => e.evidence.measured.amount));
  const supportingAvg = average(withBand.filter((e) => e.band === 'supporting').map((e) => e.evidence.measured.amount));
  let trend: CapabilityEstimate['trend'] = 'unknown';
  if (currentAvg !== undefined && supportingAvg !== undefined && supportingAvg !== 0) {
    const direction = UNIT_COMPARISON_DIRECTION[matching[0].measured.unit];
    const diff = direction === 'higher_is_more' ? currentAvg - supportingAvg : supportingAvg - currentAvg;
    const relativeDiff = diff / Math.abs(supportingAvg);
    trend = relativeDiff > 0.1 ? 'rising' : relativeDiff < -0.1 ? 'declining' : 'stable';
  }

  return {
    key,
    peakExposure,
    repeatableAnchor,
    confidence,
    trend,
    unconfirmedPeak,
    evidenceRefs: matching.map((e) => e.id),
    asOf,
  };
}
