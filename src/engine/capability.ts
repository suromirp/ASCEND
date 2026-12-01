// ASCEND — Capability Engine
//
// Algorithm Contract v0.2 LOCKED v2 §3-§9. Extracts CapabilityEvidence from
// what was actually done (SessionLog[]) — never from templates or planned
// sessions — and turns it into a CapabilityEstimate per CapabilityKey.
// Deliberately independent of engine/readiness.ts (v0.2 §2.2, §36):
// Readiness answers "how available is this today", Capability answers
// "what can you demonstrably do" — this file never imports readiness.ts
// and never reads a ReadinessState.
//
// V1 heuristics only, same spirit as readiness.ts: every threshold below
// (recency bands, the "second-best of 2+ recent points" repeatable-anchor
// rule, the confidence ladder) is a versionable ASCEND_HEURISTIC (v0.2
// §69), not hidden science — isolated here so a formula can be swapped
// later without touching extraction or the Demand/Gap engines.

import { isWorkSet } from './workSets';
import type { SessionLog } from '../models/training';
import type { CapabilityEvidence, CapabilityKey, CapabilityEstimate, CapabilityDimension, RecencyBand, Confidence } from '../models/capability';
import type { MeasuredValue } from '../models/units';
import { UNIT_COMPARISON_DIRECTION } from '../models/units';
import { daysBetween } from '../utils/dates';
import { logSport, isIndoorLog } from './sports';
import { effectiveStrengthData } from './exerciseCorrection';

// Exported (Phase 6) so any caller matching a CapabilityKey against a
// Map<string, ...> keyed the same way (e.g. engine/adaptiveReplanner.ts's
// ProgressionDecision lookup) uses the exact same stringification — never
// a second, potentially-drifting reimplementation of "dimension[:discipline]".
export function keyId(key: CapabilityKey): string {
  return key.discipline ? `${key.dimension}:${key.discipline}` : key.dimension;
}

// discipline inference is a deliberate v1 simplification: the app's own
// SessionType already distinguishes 'cardio' (running sessions, e.g. Easy
// Run) from 'hiking' (real hikes and outdoor long runs alike — see
// data/defaultProgram.ts, where tpl_long_run is type 'hiking'). Good enough
// for direct/proxy dimension mapping without inventing a full
// modality-classification system on top of the free-form ActivityModality
// string.
function inferDiscipline(log: SessionLog): string | undefined {
  return logSport(log);
}

// --- Evidence extraction from SessionLog (v0.2 §4-§5) -----------------------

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

  // aerobic_engine: any non-recovery training session with a duration is
  // DIRECT evidence of general cardiorespiratory endurance (v0.2 §9.1) —
  // deliberately discipline-agnostic ("deels overdraagbaar tussen sporten").
  if (log.type !== 'recovery' && log.durationMinutes > 0) {
    push({ dimension: 'aerobic_engine' }, { amount: log.durationMinutes, unit: 'min' }, 'direct');
  }

  // Fase 4 — a ride. What transfers, and what doesn't (sports-science
  // boundary agreed for hiking goals): aerobic engine fully (above);
  // cycling's own endurance/leg tolerance in km (the unit a ride and a
  // cycling goal are both measured in); climbing only outdoors — fully for
  // cycling's own ascent key, and as PROXY at half the height for general
  // (hiking) climbing capacity: the legs and lungs work, but without
  // carrying body weight uphill on foot. Never time on feet, impact,
  // descent or pack weight.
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
      // ASCEND_HEURISTIC(CYCLING-CLIMB-TRANSFER-50): half the height, as
      // proxy evidence — a deliberately cautious, unvalidated factor.
      push({ dimension: 'ascent_capacity' }, { amount: Math.round(gain * 0.5), unit: 'm_elevation_gain' }, 'proxy');
    }
    return evidence;
  }

  if (log.type === 'hiking' || log.type === 'cardio') {
    // endurance_duration & mechanical_tolerance are discipline-specific
    // (v0.2 §9.3-§9.4) — direct evidence from time actually spent training
    // in that discipline.
    const outdoor = log.outdoorData;
    const cardio = log.cardioData;
    const distanceKm = outdoor?.distanceKm ?? cardio?.distanceKm;
    if (discipline && log.durationMinutes > 0) {
      push({ dimension: 'endurance_duration', discipline }, { amount: log.durationMinutes, unit: 'min' }, 'direct');
      push({ dimension: 'mechanical_tolerance', discipline }, { amount: log.durationMinutes, unit: 'min' }, 'direct');
    }
    // A run's distance too: a race goal asks for kilometers, and a run of
    // 8 km is exactly that evidence (production feedback: "10 km, nog
    // niets bekend" after an 8 km long run). computeCapabilityEstimate
    // compares in the goal's own unit, never min against km.
    if (discipline === 'running' && distanceKm !== undefined && distanceKm > 0) {
      push({ dimension: 'endurance_duration', discipline }, { amount: distanceKm, unit: 'km' }, 'direct');
      push({ dimension: 'mechanical_tolerance', discipline }, { amount: distanceKm, unit: 'km' }, 'direct');
    }

    const elevationGainM = outdoor?.elevationGainM ?? cardio?.elevationGainM;
    const elevationLossM = outdoor?.elevationLossM;
    const backpackWeightKg = outdoor?.backpackWeightKg;
    const isEstimatedElevation = outdoor?.estimatedElevation ?? cardio?.estimatedElevation ?? false;

    // ascent_capacity: real outdoor D+ is DIRECT; an incline-treadmill/
    // simulated estimate is still relevant ascent evidence, but only PROXY
    // — never conflated with a real outdoor measurement (v0.2 §9.5).
    if (elevationGainM !== undefined && elevationGainM > 0) {
      push({ dimension: 'ascent_capacity' }, { amount: elevationGainM, unit: 'm_elevation_gain' }, isEstimatedElevation ? 'proxy' : 'direct');
    }

    // descent_tolerance stays fully independent of ascent (v0.2 §9.6) —
    // only ever derived from a real elevationLossM (outdoor only; there is
    // no treadmill equivalent for descent).
    if (elevationLossM !== undefined && elevationLossM > 0) {
      push({ dimension: 'descent_tolerance' }, { amount: elevationLossM, unit: 'm_elevation_loss' }, 'direct');
    }

    // load_carriage: pack weight actually carried, DIRECT (v0.2 §9.7).
    if (backpackWeightKg !== undefined && backpackWeightKg > 0) {
      push({ dimension: 'load_carriage' }, { amount: backpackWeightKg, unit: 'kg' }, 'direct');
    }

    // sustainable_output (pace) — discipline-specific, and only derived for
    // running: v0.2 §18.2 explicitly warns a cycling target speed without
    // route/wind/equipment context is unreliable, so no cycling pace
    // evidence is derived here either.
    // Only from a run that was hard (effort 6 or more): an easy zone 2 run
    // is slow on purpose and says nothing about the pace you can hold in a
    // race (production feedback: "nu aantoonbaar 8:47 min/km" against a
    // 4:30 race pace, from easy runs only).
    if (discipline === 'running' && distanceKm !== undefined && distanceKm > 0 && log.durationMinutes > 0 && (log.rpe ?? 0) >= SUSTAINED_PACE_MIN_RPE) {
      push({ dimension: 'sustainable_output', discipline }, { amount: log.durationMinutes / distanceKm, unit: 'min_per_km' }, 'derived');
    }
  }

  // strength: only when actual set/weight data exists — deliberately
  // produces NO evidence when strength is tracked externally (Strength
  // Program Strategy Addendum v0.1 §1/§4: ASCEND must not assume missing
  // exercise-level data means no strength training happened). Absence of
  // evidence here is never read as zero — computeCapabilityEstimate below
  // reads it as confidence: 'unknown', matching v0.2 §23's "missing data
  // is never interpreted as bad capability".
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

// Effort from which a run's average pace says something about the pace you
// can sustain (RPE 6 = steady, still controlled).
const SUSTAINED_PACE_MIN_RPE = 6;

export function extractEvidenceFromLogs(logs: SessionLog[]): CapabilityEvidence[] {
  return logs.flatMap(extractEvidenceFromLog);
}

// --- Capability Engine: estimate from evidence (v0.2 §3, §6, §7) -----------

// ASCEND_HEURISTIC(RECENCY-BANDS-PER-DIMENSION): sports-science review
// (Fase 6, item C1) — a single uniform 21/56/120-day window for every
// dimension treats "40 min easy run three weeks ago" and "8kg pack carry
// three weeks ago" as equally fresh, which they are not. Still no
// universal N-day rule (v0.2 §3) — these are starting defaults per rough
// physiological category, not individually validated per dimension:
// - Aerobic/cardio engine (aerobic_engine, sustainable_output): decays
//   fastest — cardiorespiratory fitness detraining shows measurably within
//   2-3 weeks of reduced training, so a tighter window keeps confidence
//   honest about how current the evidence really is.
// - Ascent/descent/load-carriage (ascent_capacity, descent_tolerance,
//   load_carriage): mountain-specific, largely neuromuscular/eccentric-
//   tolerance exposure that fades with disuse but is less purely
//   cardiovascular than running pace — a tighter "current" band than the
//   general default still weighs recent specific exposure most heavily,
//   without decaying quite as fast as pure aerobic capacity.
// - Strength: slowest decay — strength/neuromuscular adaptations are
//   consistently found to persist longer under reduced training than
//   aerobic capacity does, so a wider window avoids under-crediting a
//   lifter for a month without a session that isn't actually relevant to
//   their real current strength.
// - Everything else (endurance_duration, mechanical_tolerance,
//   fatigue_resistance, multi_day_durability): the original general
//   default — broad time-on-feet/durability exposure without a strong
//   reason yet to diverge either way.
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

// Direction-aware "is a more capable than b" — the single place this
// question is answered, reused by peak/repeatable-anchor/trend below.
function isBetter(a: MeasuredValue, b: MeasuredValue): boolean {
  return UNIT_COMPARISON_DIRECTION[a.unit] === 'higher_is_more' ? a.amount > b.amount : a.amount < b.amount;
}

function bestOf(values: MeasuredValue[]): MeasuredValue | undefined {
  return values.reduce<MeasuredValue | undefined>((acc, v) => (acc === undefined || isBetter(v, acc) ? v : acc), undefined);
}

function average(values: number[]): number | undefined {
  return values.length === 0 ? undefined : values.reduce((sum, v) => sum + v, 0) / values.length;
}

// ASCEND_HEURISTIC(PEAK-CONFIRMATION-MARGIN): Fase 6 (sports-science review,
// item C2). A standardized strength/rep test (same exercise, same load
// definition every time) can reasonably demand the anchor be within a tight
// ~5% of the peak to call it confirmed. A route/hike performance cannot:
// terrain, weather, and pack all move the numbers around without the
// underlying capability actually changing, so demanding near-exact
// agreement would flag almost every real outdoor peak as "unconfirmed"
// even when it plainly was. This widens the margin for everything outdoor/
// route-based instead — a coarser, more qualitative bar, not the same
// precision as a controlled strength test. Scoped to the two numbers
// actually available here (peak vs. anchor magnitude); folding in
// completion-quality/RPE as a further qualitative signal is a larger
// change than this margin fix and is left for a future pass.
function peakConfirmationMarginFor(dimension: CapabilityDimension): number {
  return dimension === 'strength' ? 0.05 : 0.15;
}

function relativeDifference(a: MeasuredValue, b: MeasuredValue): number {
  if (b.amount === 0) return a.amount === 0 ? 0 : Infinity;
  return Math.abs(a.amount - b.amount) / Math.abs(b.amount);
}

export function computeCapabilityEstimate(key: CapabilityKey, allEvidence: CapabilityEvidence[], asOf: string, unit?: MeasuredValue['unit']): CapabilityEstimate {
  const sameKey = allEvidence.filter((e) => e.key.dimension === key.dimension && e.key.discipline === key.discipline);
  // One unit only: the asked one when there is evidence in it, otherwise
  // the most common one. Never minutes and kilometers in one estimate.
  const counts = new Map<string, number>();
  for (const e of sameKey) counts.set(e.measured.unit, (counts.get(e.measured.unit) ?? 0) + 1);
  const chosen = unit && counts.has(unit) ? unit : [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const matching = sameKey.filter((e) => e.measured.unit === chosen);

  // No evidence at all: UNKNOWN, never a computed zero (v0.2 §23 — this is
  // the guarantee the Strength Program Strategy Addendum v0.1 leans on for
  // externally-tracked strength work).
  if (matching.length === 0) {
    return { key, confidence: 'unknown', unconfirmedPeak: false, evidenceRefs: [], asOf };
  }

  const withBand = matching.map((e) => ({ evidence: e, band: recencyBand(e.date, asOf, key.dimension) }));
  const peakExposure = bestOf(matching.map((e) => e.measured));

  // Repeatable anchor: corroborated by more than one current/supporting
  // data point, not a single outlier (v0.2 §7). Sorted best-first; the
  // SECOND-best of 2+ recent points is the anchor — deliberately not the
  // single best, which is exactly what peakExposure already captures.
  const recentOrSupporting = withBand.filter((e) => e.band === 'current' || e.band === 'supporting');
  const recentSortedBest = [...recentOrSupporting].sort((a, b) => (isBetter(a.evidence.measured, b.evidence.measured) ? -1 : 1));
  const repeatableAnchor: MeasuredValue | undefined =
    recentSortedBest.length >= 2 ? recentSortedBest[1].evidence.measured : recentSortedBest[0]?.evidence.measured;

  // Unconfirmed when the all-time peak isn't corroborated by that anchor —
  // e.g. one exceptional session weeks ago vs. several controlled recent
  // ones (v0.2 §7's "30 km once vs. 18-20 km repeatedly" example). Within
  // peakConfirmationMarginFor's context-dependent margin counts as
  // confirmed — real repeat performances are essentially never bit-for-bit
  // identical, especially outdoors.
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
