// With a threshold heart rate (LTHR) the zones follow the default split of Garmin for %LTHR, so that ASCEND shows the
// same numbers as a Garmin watch. Without it, the Garmin default for a maximum heart rate. Heart rate stays a guide
// next to effort (RPE) and the talk test, never the only truth.

import type { Intensity } from '../../data/workoutStructure';

export interface HeartRateSettings {
  maxHr?: number;
  lthr?: number;
  // The first threshold, measured in a lab. Absent: the top of zone 2 is a share of `lthr`.
  lt1Hr?: number;
  restingHr?: number;
}

/** One set of numbers, or the numbers of a day: a run of the past is read with what held then (heartAnchors.ts#heartRateByDay). */
export type HeartRateBasis = HeartRateSettings | ((day: string) => HeartRateSettings | undefined);

export const heartRateFor = (basis: HeartRateBasis | undefined, day: string): HeartRateSettings | undefined => (typeof basis === 'function' ? basis(day) : basis);

// Fractions of the base heart rate.
type Band = [number, number];

// Garmin, running, share of the threshold heart rate.
const LTHR_ZONES: Record<Intensity, Band> = {
  1: [0.66, 0.81],
  2: [0.81, 0.89],
  3: [0.89, 0.96],
  4: [0.96, 1.01],
};

// Garmin default, share of the maximum heart rate.
const MAX_ZONES: Record<Intensity, Band> = {
  1: [0.5, 0.6],
  2: [0.6, 0.7],
  3: [0.7, 0.8],
  4: [0.8, 0.95],
};

const valid = (n: number | undefined, min: number, max: number): n is number => typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;

// Own estimates, not measured. The first threshold counts when it lies between this share of the threshold and this many
// beats below the top of zone 3; zone 2 stays at least this wide.
const LT1_RULES = { minShare: 0.75, belowZone3Top: 3, zone2Width: 8 } as const;

/** The first threshold when it can set the top of zone 2; undefined when it does not fit the threshold. */
export function usableLt1(hr: HeartRateSettings | undefined): number | undefined {
  if (!hr || !valid(hr.lthr, 100, 220) || !valid(hr.lt1Hr, 80, 210)) return undefined;
  const lt1 = Math.round(hr.lt1Hr);
  const fits = lt1 >= hr.lthr * LT1_RULES.minShare && lt1 <= Math.round(hr.lthr * LTHR_ZONES[3][1]) - LT1_RULES.belowZone3Top;
  return fits ? lt1 : undefined;
}

export function zoneBpm(intensity: Intensity, hr: HeartRateSettings | undefined): [number, number] | undefined {
  if (!hr) return undefined;
  const [base, bands] = valid(hr.lthr, 100, 220) ? [hr.lthr, LTHR_ZONES] : valid(hr.maxHr, 120, 230) ? [hr.maxHr, MAX_ZONES] : [undefined, undefined];
  if (!base || !bands) return undefined;
  const [lo, hi] = bands[intensity];
  const band: [number, number] = [Math.round(base * lo), Math.round(base * hi)];
  const lt1 = usableLt1(hr);
  if (lt1 === undefined) return band;
  const start2 = Math.min(Math.round(base * LTHR_ZONES[2][0]), lt1 - LT1_RULES.zone2Width);
  if (intensity === 1) return [band[0], start2];
  if (intensity === 2) return [start2, lt1];
  return intensity === 3 ? [lt1, band[1]] : band;
}

/**
 * The middle of the zone, because that is where most of a run happens. Only to show: the watch and the stored targets
 * keep the full zone.
 */
export function zoneAim(intensity: Intensity, hr: HeartRateSettings | undefined): number | undefined {
  const bpm = zoneBpm(intensity, hr);
  return bpm ? Math.round((bpm[0] + bpm[1]) / 2) : undefined;
}

export function zoneAimText(intensity: Intensity, hr: HeartRateSettings | undefined): string | undefined {
  const aim = zoneAim(intensity, hr);
  return aim === undefined ? undefined : `mik op ${aim}`;
}

/** "zone 2, mik op 143", or just "zone 2". */
export function zoneText(intensity: Intensity, zone: string, hr: HeartRateSettings | undefined): string {
  const aim = zoneAimText(intensity, hr);
  return aim ? `${zone}, ${aim}` : zone;
}
