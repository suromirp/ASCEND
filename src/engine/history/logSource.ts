// Where the numbers of a logged training come from, in words, and which hand-made numbers are kept.

import type { SessionLog } from '../../models/training';
import type { MeasuredField, MetricSource } from '../../models/sessionMeasures';
import { durationLabel } from '../integrations/activityImport/activityDescription';
import { isAligned, MEASURED_FIELDS } from '../integrations/watchAlign';
import { FILE_SOURCE, sourcePrefix } from '../integrations/sourcePrecedence';
import { activityFileText } from '../../text/activityFile';
import { watchText } from '../../text/watch';
import { formatNumberNL } from '../../utils/number';

type LogSourceIcon = 'horloge' | 'notitie';

export interface LogSourceInfo {
  label: string;
  icon: LogSourceIcon;
}

const LABEL: Record<MetricSource, string> = {
  garmin: 'Garmin',
  manual: 'Zelf ingevuld',
  macrofactor: 'MacroFactor',
  'health-connect': 'Health Connect',
  import: 'Geïmporteerd',
};

export const fromIntervals = (log: SessionLog) => !!log.externalId && log.externalId.startsWith('intervals.icu');

/** From a file that the user picked: there is nobody to ask again. */
export const fromFile = (log: Pick<SessionLog, 'externalId'>) => !!log.externalId && sourcePrefix(log.externalId) === FILE_SOURCE;

// The source of the block that holds the numbers goes first. An id of intervals.icu is a watch activity; only the ones
// known to be a Garmin carry that name.
export function logSource(log: SessionLog): LogSourceInfo {
  const block = log.outdoorData?.source ?? log.cardioData?.source;
  const source: MetricSource = block && block !== 'manual' ? block : (log.source ?? 'manual');
  if ((source === 'manual' || source === 'import') && fromIntervals(log)) return { label: watchText.source.label, icon: 'horloge' };
  if (source === 'import' && fromFile(log)) return { label: activityFileText.source, icon: 'notitie' };
  return { label: LABEL[source], icon: source === 'manual' ? 'notitie' : 'horloge' };
}

// Whose numbers go when you put your own back: "Garmin", "je horloge", "de import".
export function sourceNoun(info: LogSourceInfo): string {
  if (info.label === watchText.source.label) return watchText.source.noun;
  if (info.label === activityFileText.source) return activityFileText.sourceNoun;
  return info.label === LABEL.import ? 'de import' : info.label;
}

const TEXT: Partial<Record<MeasuredField, (n: number) => string>> = {
  durationMinutes: (n) => durationLabel(n * 60),
  distanceKm: (n) => `${formatNumberNL(n, 1)} km`,
  elevationGainM: (n) => `${formatNumberNL(n, 0)} m D+`,
  elevationLossM: (n) => `${formatNumberNL(n, 0)} m D−`,
  avgHeartRate: (n) => `hartslag ${n}`,
  maxHeartRate: (n) => `hoogste hartslag ${n}`,
  cadence: (n) => `cadans ${n}`,
};

// "Je eigen getallen staan bewaard: 55 min, 41 m D+". Only for a log the watch took over, and only the fields that
// were really yours.
export function keptNumbersLine(log: SessionLog): string | undefined {
  if (!isAligned(log) || !log.manualMeasured) return undefined;
  const parts: string[] = [];
  for (const field of MEASURED_FIELDS) {
    const v = log.manualMeasured.values[field];
    if (typeof v === 'number') parts.push(TEXT[field]?.(v) ?? '');
  }
  const told = parts.filter(Boolean);
  return told.length > 0 ? `Je eigen getallen staan bewaard: ${told.join(', ')}` : 'Je eigen getallen staan bewaard.';
}
