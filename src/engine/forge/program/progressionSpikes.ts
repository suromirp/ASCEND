// Detects one session that is much longer than the longest of the 30 days before it. Frandsen et al. (2023, 5,205
// recreational runners) found more running injuries once one session was over about 10% longer than that, and no such
// relation for the week-over-week ratio. Elevation and pack weight use the same shape by analogy; no study supports
// that.

import type { SessionLog } from '../../../models/training';
import { addDays } from '../../../utils/dates';

type SpikeDimension = 'distance' | 'elevationGain' | 'elevationLoss' | 'packWeight';

const DIMENSION_LABEL: Record<SpikeDimension, string> = {
  distance: 'afstand',
  elevationGain: 'D+',
  elevationLoss: 'D-',
  packWeight: 'rugzakgewicht',
};

const DIMENSION_UNIT: Record<SpikeDimension, string> = {
  distance: 'km',
  elevationGain: 'm',
  elevationLoss: 'm',
  packWeight: 'kg',
};

const ALL_DIMENSIONS: SpikeDimension[] = ['distance', 'elevationGain', 'elevationLoss', 'packWeight'];

// About 10% above the baseline, from Frandsen et al. (2023) for distance and by analogy only for the rest.
const SPIKE_RATIO_THRESHOLD = 1.1;
const BASELINE_WINDOW_DAYS = 30;

export interface SpikeSignal {
  detected: boolean;
  dimensions: SpikeDimension[];
  reason?: string;
}

function dimensionValue(log: SessionLog, dimension: SpikeDimension): number | undefined {
  switch (dimension) {
    case 'distance':
      return log.outdoorData?.distanceKm ?? log.cardioData?.distanceKm;
    case 'elevationGain':
      return log.outdoorData?.elevationGainM ?? log.cardioData?.elevationGainM;
    case 'elevationLoss':
      return log.outdoorData?.elevationLossM;
    case 'packWeight':
      return log.outdoorData?.backpackWeightKg;
  }
}

function formatValue(value: number, dimension: SpikeDimension): string {
  const rounded = dimension === 'distance' ? Math.round(value * 10) / 10 : Math.round(value);
  return `${rounded}${DIMENSION_UNIT[dimension]}`;
}

/**
 * Checks only the most recent log against the 30 days before it, never against "today", so the result does not depend
 * on when it is called. Without a baseline a dimension is never flagged: missing data is no sign of a spike.
 */
export function detectRecentSpike(logsMostRecentFirst: SessionLog[]): SpikeSignal {
  const [candidate, ...rest] = logsMostRecentFirst;
  if (!candidate) return { detected: false, dimensions: [] };

  const baselineCutoff = addDays(candidate.completedDate, -BASELINE_WINDOW_DAYS);
  const baselineLogs = rest.filter(
    (l) => l.completedDate >= baselineCutoff && l.completedDate < candidate.completedDate,
  );

  const dimensions: SpikeDimension[] = [];
  const parts: string[] = [];

  for (const dimension of ALL_DIMENSIONS) {
    const value = dimensionValue(candidate, dimension);
    if (value === undefined || value <= 0) continue;

    const baselineMax = baselineLogs.reduce((max, l) => Math.max(max, dimensionValue(l, dimension) ?? 0), 0);
    if (baselineMax === 0) continue;

    if (value > baselineMax * SPIKE_RATIO_THRESHOLD) {
      dimensions.push(dimension);
      parts.push(`${DIMENSION_LABEL[dimension]} (${formatValue(value, dimension)} t.o.v. eerder maximum ${formatValue(baselineMax, dimension)})`);
    }
  }

  if (dimensions.length === 0) return { detected: false, dimensions: [] };

  const reason = dimensions.length > 1
    ? `Deze sessie combineert meerdere nieuwe pieken tegelijk, ${parts.join(', ')}. Dat is een groter risico dan één enkele grotere sessie.`
    : `Deze sessie is aanzienlijk groter dan wat je de afgelopen ${BASELINE_WINDOW_DAYS} dagen gewend was, ${parts.join(', ')}.`;

  return { detected: true, dimensions, reason };
}
