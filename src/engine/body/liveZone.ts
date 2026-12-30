// The zone of a heart rate of this moment, and the zones as one bar to put it on. Only to show.

import { zoneBpm, type HeartRateSettings } from './heartRateZones';

// Beats that zone 5 is wide at least, so that it stays in sight without a known maximum.
const LEAST_ZONE_5 = 10;

/** 0 is below zone 1. */
type LiveZone = 0 | 1 | 2 | 3 | 4 | 5;

export interface ZoneBar {
  zone: LiveZone;
  /** Where the bpm stands on the bar, 0 to 1; it stays in sight below zone 1 and above the maximum. */
  at: number;
  /** The same on a bar with five parts of one width. */
  evenAt: number;
  /** Zone 1 to 5: the first beat, and its share of the bar. */
  parts: { zone: 1 | 2 | 3 | 4 | 5; from: number; share: number }[];
}

/** Undefined without a threshold or maximum: then there are no zones. */
export function zoneBar(bpm: number, hr: HeartRateSettings | undefined): ZoneBar | undefined {
  const bands = ([1, 2, 3, 4] as const).map((z) => zoneBpm(z, hr));
  const [one, two, three, four] = bands;
  if (!one || !two || !three || !four) return undefined;
  const tops = [one[1], two[1], three[1], four[1]];
  const high = Math.max(four[1] + LEAST_ZONE_5, hr?.maxHr ?? 0);
  const edges = [one[0], ...tops, high];
  const parts = ([1, 2, 3, 4, 5] as const).map((zone, i) => ({ zone, from: edges[i], share: (edges[i + 1] - edges[i]) / (high - one[0]) }));
  // A beat on the border counts in the lower zone, as in engine/history/hrTime.ts#zoneSeconds.
  const above = tops.findIndex((top) => bpm <= top);
  const zone = bpm < one[0] ? 0 : ((above === -1 ? 5 : above + 1) as LiveZone);
  const inside = zone === 0 ? 0 : Math.min(1, (bpm - edges[zone - 1]) / (edges[zone] - edges[zone - 1]));
  return { zone, at: Math.max(0, Math.min(1, (bpm - one[0]) / (high - one[0]))), evenAt: zone === 0 ? 0 : (zone - 1 + inside) / 5, parts };
}

// The band of the zone you train in, and the beats outside it at which the pin reaches the end of the bar.
const BAND = { from: 0.3, to: 0.7 };
const SIDE_BEATS = 25;

/** Your heart rate against the one zone of this step: left of the band is too easy, right of it too hard. Zone 1 has no too easy. */
export function heartBand(zone: 1 | 2 | 3 | 4, bpm: number | undefined, hr: HeartRateSettings | undefined): { from: number; to: number; at?: number } | undefined {
  const edges = zoneBpm(zone, hr);
  if (!edges) return undefined;
  const [low, high] = [zone === 1 ? edges[0] : (zoneBpm((zone - 1) as 1 | 2 | 3, hr)?.[1] ?? edges[0]), edges[1]];
  const band = { from: zone === 1 ? 0 : BAND.from, to: BAND.to };
  if (bpm === undefined) return band;
  const at =
    bpm > high ? band.to + ((bpm - high) / SIDE_BEATS) * (1 - band.to)
    : bpm < low ? band.from - ((low - bpm) / SIDE_BEATS) * band.from
    : band.from + ((bpm - low) / (high - low)) * (band.to - band.from);
  return { ...band, at: Math.max(0.03, Math.min(0.97, at)) };
}
