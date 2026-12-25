// Three concepts stay apart: capability (what you can demonstrably do, slow to change), readiness (how available that
// is today, engine/goals/readiness.ts) and confidence (how sure the app is). Capability never reads readiness.

import type { MeasuredValue } from './units';
import type { TerrainContext } from './goals';
import type { RuleClass } from './evidence';

/**
 * Not every goal uses every dimension. Terrain is no dimension: it is context on evidence and demand
 * (`TerrainContext`).
 */
export type CapabilityDimension =
  | 'aerobic_engine'
  | 'sustainable_output'
  | 'endurance_duration'
  | 'mechanical_tolerance'
  | 'ascent_capacity'
  | 'descent_tolerance'
  | 'load_carriage'
  | 'multi_day_durability'
  | 'fatigue_resistance'
  | 'strength';

/**
 * `discipline` is absent for dimensions that no sport owns, such as ascent_capacity or strength. sustainable_output,
 * endurance_duration and mechanical_tolerance need it: a cycling output is never stored as a running pace.
 */
export interface CapabilityKey {
  dimension: CapabilityDimension;
  discipline?: string;
}

// A proxy never counts one to one as the thing it supports.
type EvidenceType = 'direct' | 'derived' | 'proxy' | 'manual';

export interface CapabilityEvidence {
  id: string;
  key: CapabilityKey;
  measured: MeasuredValue;
  context?: TerrainContext;
  /** ISO date. */
  date: string;
  evidenceType: EvidenceType;
  source: 'sessionLog' | 'manualEntry';
  /** The id of the log when `source` is 'sessionLog'. */
  sourceId?: string;
  completionQuality?: 'as_expected' | 'harder' | 'easier' | 'partial' | 'aborted';
  rpe?: number;
}

export type Confidence = 'high' | 'medium' | 'low' | 'unknown';

/** Bands instead of a decay curve, so the outcome stays explainable. The boundaries are a heuristic of the app. */
export type RecencyBand = 'current' | 'supporting' | 'historical' | 'older';

export interface CapabilityEstimate {
  key: CapabilityKey;
  /** The best single value ever recorded, however old. Never mix it up with `repeatableAnchor`. */
  peakExposure?: MeasuredValue;
  /** What you can repeat now, supported by more than one recent data point. */
  repeatableAnchor?: MeasuredValue;
  confidence: Confidence;
  trend?: 'rising' | 'stable' | 'declining' | 'unknown';
  /** True when nothing else supports `peakExposure`, for example one exceptional session. */
  unconfirmedPeak: boolean;
  /** Ids of `CapabilityEvidence`. */
  evidenceRefs: string[];
  /** ISO date-time. */
  asOf: string;
}

/** A coarse category on purpose: a percentage would claim precision that is not there. */
export type GapStatus = 'exceeds' | 'meets' | 'near' | 'gap' | 'major_gap' | 'unknown';

export type Criticality = 'critical' | 'important' | 'supporting' | 'not_relevant';

/** What the goal asks of this dimension, before it is compared with an estimate. */
export interface CapabilityDemand {
  key: CapabilityKey;
  demand: MeasuredValue;
  criticality: Criticality;
}

/** Missing data never reads as zero capability: without an estimate the status is 'unknown', not a gap. */
export interface CapabilityGap {
  key: CapabilityKey;
  demand: MeasuredValue;
  currentEstimate?: MeasuredValue;
  status: GapStatus;
  confidence: Confidence;
  criticality: Criticality;
  explanation: string;
}

/**
 * A range you can train, which need not equal the event: the full distance of a trek of several days is not copied in
 * training.
 */
export interface PreparationTarget {
  key: CapabilityKey;
  targetRange: { min: MeasuredValue; max: MeasuredValue };
  context?: TerrainContext;
  criticality: Criticality;
  confidence: Confidence;
  ruleClass: RuleClass;
  evidenceRefs: string[];
  explanation: string;
}
