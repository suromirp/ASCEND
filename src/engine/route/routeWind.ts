// The wind decides which way round a loop goes: start into it, have it behind you on the way
// back. It uses the forecast the app already has, so nothing new leaves the phone. Unknown or
// weak wind changes nothing. Pure and deterministic; only the point order changes.

import type { RoutePoint, RouteProposal } from '../../models/route';
import type { WeatherForecast } from '../../models/weather';
import { pad } from '../../utils/pad';
import { canReverse, reverseProposal } from './routeAdjust';
import { bearing, cumulative, metersBetween } from './routeGeometry';

// Below this wind (km/h) nothing happens: 3 Beaufort starts at 12 km/h.
export const WIND_MIN_KMH = 12;
// From this mean cosine the line says into or with the wind (1 is head on, 0 is crosswind).
const WIND_CLEAR = 0.3;
// Beyond this distance from the forecast place the forecast says nothing about the loop.
export const WIND_MAX_DISTANCE_M = 25_000;

export interface LoopWind {
  // Where the wind comes from, in degrees (0 is north, 90 east).
  fromDeg: number;
  kmh: number;
}

const COMPASS = ['noord', 'noordoost', 'oost', 'zuidoost', 'zuid', 'zuidwest', 'west', 'noordwest'];
export const windWord = (deg: number): string => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

// The wind at the start hour from the forecast. Without an hour it is now; today, a past usual
// hour becomes now. Undefined when too far, without a direction or without that hour.
export function windForStart(forecast: WeatherForecast | undefined, date: string, startHour: number | undefined, now: Date, start?: RoutePoint): LoopWind | undefined {
  if (!forecast) return undefined;
  if (start && metersBetween(start, forecast.place) > WIND_MAX_DISTANCE_M) return undefined;
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const usual = startHour ?? (date === today ? now.getHours() : undefined);
  if (usual === undefined) return undefined;
  const hour = date === today ? Math.max(usual, now.getHours()) : usual;
  const at = forecast.hours.find((h) => h.time === `${date}T${pad(hour)}:00`);
  if (!at || at.windDirDeg === undefined || !Number.isFinite(at.windDirDeg) || !Number.isFinite(at.windKmh)) return undefined;
  return { fromDeg: at.windDirDeg, kmh: at.windKmh };
}

// Fix the wind for one search key, so a later forecast does not change the loop.
export interface WindPin {
  key: string;
  wind: LoopWind | undefined;
}
export function pinWind(pin: WindPin | undefined, key: string, live: LoopWind | undefined, forecastKnown: boolean): WindPin | undefined {
  if (pin?.key === key) return pin;
  return live !== undefined || forecastKnown ? { key, wind: live } : pin;
}

const RAD = Math.PI / 180;

// Mean cosine between walking direction and wind origin over the first and last third by
// distance (1 head on, -1 tail). Thirds, not halves: the first half of a loop gives the same
// wind in both directions.
export function windEnds(points: readonly RoutePoint[], fromDeg: number): { start: number; end: number } | undefined {
  if (points.length < 2) return undefined;
  const cum = cumulative([...points]);
  const total = cum[cum.length - 1];
  if (!(total > 0)) return undefined;
  const third = total / 3;
  let a = 0;
  let aLen = 0;
  let b = 0;
  let bLen = 0;
  for (let i = 1; i < points.length; i++) {
    const len = cum[i] - cum[i - 1];
    if (!(len > 0)) continue;
    const cos = Math.cos((bearing(points[i - 1], points[i]) - fromDeg) * RAD);
    // A segment crossing a third's edge counts in proportion.
    const inStart = Math.max(0, Math.min(cum[i], third) - cum[i - 1]);
    const inEnd = Math.max(0, cum[i] - Math.max(cum[i - 1], total - third));
    a += cos * inStart;
    aLen += inStart;
    b += cos * inEnd;
    bLen += inEnd;
  }
  if (!(aLen > 0) || !(bLen > 0)) return undefined;
  return { start: a / aLen, end: b / bLen };
}

const windMakes = (w: LoopWind | undefined): w is LoopWind => !!w && w.kmh >= WIND_MIN_KMH;

// The direction whose first third runs most into the wind. Weak or unknown wind, or out and
// back: unchanged. A tie keeps the loop.
export function orientByWind(p: RouteProposal, wind: LoopWind | undefined): RouteProposal {
  if (!windMakes(wind) || !canReverse(p)) return p;
  const here = windEnds(p.points, wind.fromDeg);
  const back = windEnds([...p.points].reverse(), wind.fromDeg);
  if (!here || !back) return p;
  return back.start > here.start + 1e-6 ? reverseProposal(p) : p;
}

// The one line about the loop as it stands now; empty when the wind says nothing.
export function windLine(p: RouteProposal, wind: LoopWind | undefined): string {
  if (!windMakes(wind) || !canReverse(p)) return '';
  const ends = windEnds(p.points, wind.fromDeg);
  if (!ends) return '';
  const what = `${windWord(wind.fromDeg)}, ${Math.round(wind.kmh)} km/u`;
  if (ends.start >= WIND_CLEAR) {
    return ends.end <= -WIND_CLEAR ? `Je begint tegen de wind in (${what}) en hebt hem op de terugweg mee.` : `Je begint tegen de wind in (${what}).`;
  }
  if (ends.start <= -WIND_CLEAR) {
    return ends.end >= WIND_CLEAR ? `Je begint met de wind mee (${what}) en loopt de terugweg ertegenin.` : `Je begint met de wind mee (${what}).`;
  }
  return `De wind (${what}) staat dwars op deze lus.`;
}
