// Estimates climb and descent from distance times incline; it is no measurement. The descent counts as descending at
// home, never as a real one, because a treadmill lacks the uneven path.

// In percent. Steeper than this gives braking work and sore muscles, and so does a long time on any decline.
const DECLINE_WARN_PERCENT = -3;
const DECLINE_WARN_MINUTES = 20;

export interface InclineMetres {
  gainM: number;
  lossM: number;
}

export function inclineMetres(distanceKm: number, inclinePercent: number): InclineMetres {
  const metres = Math.round((distanceKm * 1000 * Math.abs(inclinePercent)) / 100);
  return inclinePercent < 0 ? { gainM: 0, lossM: metres } : { gainM: metres, lossM: 0 };
}

// Undefined when the setting is safe.
export function declineWarning(inclinePercent: number | '', minutes: number | ''): string | undefined {
  if (inclinePercent === '' || inclinePercent >= 0) return undefined;
  if (inclinePercent < DECLINE_WARN_PERCENT) return 'Dieper dan min 3 procent geeft remwerk en spierpijn in je bovenbenen.';
  if (minutes !== '' && minutes > DECLINE_WARN_MINUTES) return 'Lang lopen op een min-stand geeft remwerk en spierpijn in je bovenbenen.';
  return undefined;
}
