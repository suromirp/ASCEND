// Compares what a goal demands with what you have shown. Missing data is never read as bad capability: it gives the
// status 'unknown', never a gap against zero.

import { isDemandMet } from '../integrations/units';
import { UNIT_COMPARISON_DIRECTION, formatMeasuredValue } from '../../models/units';
import type { MeasuredValue } from '../../models/units';
import type { CapabilityDemand, CapabilityEstimate, CapabilityGap, GapStatus, Confidence } from '../../models/capability';

// Coarse steps on purpose, because the ratio is not precise enough for more.
function statusFromRatio(ratio: number): GapStatus {
  if (ratio >= 1.1) return 'exceeds';
  if (ratio >= 1.0) return 'meets';
  if (ratio >= 0.85) return 'near';
  if (ratio >= 0.6) return 'gap';
  return 'major_gap';
}

function capabilityRatio(demand: MeasuredValue, current: MeasuredValue): number {
  const direction = UNIT_COMPARISON_DIRECTION[demand.unit];
  // How much of the demand is covered, so 1 or more is good, also for a unit where lower is better, such as pace.
  return direction === 'higher_is_more' ? current.amount / demand.amount : demand.amount / current.amount;
}

export function computeCapabilityGap(demand: CapabilityDemand, estimate: CapabilityEstimate): CapabilityGap {
  // The repeatable anchor is the firmer proof; the peak only counts when there is none, and the confidence says so.
  const currentEstimate = estimate.repeatableAnchor ?? estimate.peakExposure;

  if (currentEstimate === undefined) {
    return {
      key: demand.key,
      demand: demand.demand,
      currentEstimate: undefined,
      status: 'unknown',
      confidence: estimate.confidence,
      criticality: demand.criticality,
      explanation: 'Hier is nog niets over jou bekend, geen tekortkoming, gewoon nog niet gemeten.',
    };
  }

  // Different units, such as a demand in distance and proof in time, cannot be compared honestly, and a conversion
  // would be a guess. That is the same as knowing nothing.
  if (demand.demand.unit !== currentEstimate.unit) {
    return {
      key: demand.key,
      demand: demand.demand,
      currentEstimate,
      status: 'unknown',
      confidence: 'unknown',
      criticality: demand.criticality,
      explanation: 'Wat dit doel vraagt en wat er over jou bekend is, zijn niet rechtstreeks te vergelijken, geen tekortkoming, gewoon niet in dezelfde eenheid.',
    };
  }

  const ratio = capabilityRatio(demand.demand, currentEstimate);
  const status = statusFromRatio(ratio);
  const met = isDemandMet(demand.demand, currentEstimate);

  return {
    key: demand.key,
    demand: demand.demand,
    currentEstimate,
    status,
    confidence: estimate.confidence,
    criticality: demand.criticality,
    explanation: met
      ? `Doel vraagt ${formatMeasuredValue(demand.demand)}; aantoonbaar ${formatMeasuredValue(currentEstimate)} (vertrouwen: ${confidenceLabel(estimate.confidence)}).`
      : `Doel vraagt ${formatMeasuredValue(demand.demand)}; nu aantoonbaar ${formatMeasuredValue(currentEstimate)} (vertrouwen: ${confidenceLabel(estimate.confidence)}).`,
  };
}

function confidenceLabel(confidence: Confidence): string {
  switch (confidence) {
    case 'high': return 'hoog';
    case 'medium': return 'gemiddeld';
    case 'low': return 'laag';
    case 'unknown': return 'onbekend';
  }
}

export function computeCapabilityGaps(demands: CapabilityDemand[], estimates: CapabilityEstimate[]): CapabilityGap[] {
  return demands.map((demand) => {
    const estimate = estimates.find((e) => e.key.dimension === demand.key.dimension && e.key.discipline === demand.key.discipline);
    return computeCapabilityGap(
      demand,
      estimate ?? { key: demand.key, confidence: 'unknown', unconfirmedPeak: false, evidenceRefs: [], asOf: new Date().toISOString() },
    );
  });
}
