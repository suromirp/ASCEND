// Loopband met helling: omhoog is stijging (D+), een min-stand is daling (D−). Een schatting uit afstand ×
// helling, geen meting. De daling telt als thuisafdaling (HOME_CEILING_M in placeAdvice.ts), nooit als echte
// afdaling (REAL_DESCENT_M): de band mist het oneffen pad.

// Dieper dan dit (min 3 procent) geeft remwerk en spierpijn; ook lang lopen op een min-stand.
export const DECLINE_WARN_PERCENT = -3;
export const DECLINE_WARN_MINUTES = 20;

export interface InclineMetres {
  gainM: number;
  lossM: number;
}

export function inclineMetres(distanceKm: number, inclinePercent: number): InclineMetres {
  const metres = Math.round((distanceKm * 1000 * Math.abs(inclinePercent)) / 100);
  return inclinePercent < 0 ? { gainM: 0, lossM: metres } : { gainM: metres, lossM: 0 };
}

// Een zin voor onder het veld, of niets als de stand veilig is.
export function declineWarning(inclinePercent: number | '', minutes: number | ''): string | undefined {
  if (inclinePercent === '' || inclinePercent >= 0) return undefined;
  if (inclinePercent < DECLINE_WARN_PERCENT) return 'Dieper dan min 3 procent geeft remwerk en spierpijn in je bovenbenen.';
  if (minutes !== '' && minutes > DECLINE_WARN_MINUTES) return 'Lang lopen op een min-stand geeft remwerk en spierpijn in je bovenbenen.';
  return undefined;
}
