import type { StreamSet } from '../../../models/activityDetail';
import { isNum } from '../../../utils/guards';
import { trackOf, clockAt, round } from './track';
import { stretchByDistance } from './stretches';
import { MIN_PIECE_M } from './pieces';

// Wind at chest height of a runner against the wind at 10 metres.
const CHEST_WIND_FACTOR = 0.65;

// A piece of the run.

export interface WindAgainst {
  // km/h against you at chest height between two distances, negative for tailwind, null when unknown.
  (startM: number, endM: number): number | null;
}

// The wind against you.

export interface HourlyWind {
  /** Seconds since the start of the run to the hour mark (negative for the hour it began in). */
  atSec: number;
  speedKmh: number;
  /** Direction the wind comes from, degrees clockwise from north. */
  fromDeg: number;
}

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Compass bearing between two points, degrees clockwise from north. */
export function bearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const y = Math.sin(rad(lon2 - lon1)) * Math.cos(rad(lat2));
  const x = Math.cos(rad(lat1)) * Math.sin(rad(lat2)) - Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(rad(lon2 - lon1));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Headwind is positive: running towards where the wind comes from. At chest height. */
export function headwindComponent(speedKmh: number, fromDeg: number, headingDeg: number): number {
  return CHEST_WIND_FACTOR * speedKmh * Math.cos(rad(headingDeg - fromDeg));
}

/** Reads the track and does not keep it. Null when the piece is under 100 m (no heading) or has no wind. */
export function windAgainstFn(set: StreamSet, wind: HourlyWind[]): WindAgainst | undefined {
  const pos = set.position;
  if (!pos || wind.length === 0) return undefined;
  const tr = trackOf(set);
  if (!tr) return undefined;
  const t0 = tr.p[0].t;
  const at = (k: number) => {
    const lat = pos.lat[tr.p[k].i];
    const lon = pos.lon[tr.p[k].i];
    return isNum(lat) && isNum(lon) ? { lat, lon } : undefined;
  };
  return (a, b) => {
    const s = stretchByDistance(tr, a, b);
    let first: { lat: number; lon: number } | undefined;
    let last: { lat: number; lon: number } | undefined;
    for (let k = s.from; k < Math.min(s.to, tr.p.length); k++) {
      const q = at(k);
      if (!q) continue;
      first ??= q;
      last = q;
    }
    if (!first || !last) return null;
    // Flat-earth distance in metres, enough here.
    const dy = (last.lat - first.lat) * 111_320;
    const dx = (last.lon - first.lon) * 111_320 * Math.cos(rad((last.lat + first.lat) / 2));
    if (Math.hypot(dx, dy) < MIN_PIECE_M) return null;
    const heading = bearing(first.lat, first.lon, last.lat, last.lon);
    const mid = (clockAt(tr, a) + clockAt(tr, b)) / 2 - t0;
    const hour = wind.reduce((best, w) => (Math.abs(w.atSec - mid) < Math.abs(best.atSec - mid) ? w : best), wind[0]);
    return round(headwindComponent(hour.speedKmh, hour.fromDeg, heading), 1);
  };
}

/** The wind per kilometre as stored beside the series. */
export function windPerKm(set: StreamSet, wind: WindAgainst | undefined): (number | null)[] | undefined {
  if (!wind) return undefined;
  const tr = trackOf(set);
  if (!tr) return undefined;
  const out: (number | null)[] = [];
  for (let a = 0; a < tr.total - 1e-6; a += 1000) {
    const b = Math.min(a + 1000, tr.total);
    if (b - a < MIN_PIECE_M) break;
    out.push(wind(a, b));
  }
  return out.some((v) => v !== null) ? out : undefined;
}

/** The stored wind as a function again; any other piece has no known wind once the track is gone. */
export function windFromStored(perKm: readonly (number | null)[] | undefined): WindAgainst | undefined {
  if (!perKm || perKm.length === 0) return undefined;
  return (a, b) => {
    const k = Math.round(a / 1000);
    return Math.abs(a - k * 1000) < 1e-3 && b - a <= 1000 + 1e-3 ? (perKm[k] ?? null) : null;
  };
}
