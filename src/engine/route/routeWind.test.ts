import { describe, expect, it } from 'vitest';
import type { RoutePoint, RouteProposal } from '../../models/route';
import { mapForecast } from '../../integrations/openMeteo';
import { makeForecast, rawOpenMeteo } from '../../test/fixtures/weatherFixture';
import { metersBetween, offsetPoint } from './routeGeometry';
import { WIND_MAX_DISTANCE_M, WIND_MIN_KMH, orientByWind, pinWind, windForStart, windEnds, windLine, windWord } from './routeWind';

// Made-up start point.
const START: RoutePoint = { lat: 52.1, lon: 5.9 };

function line(from: RoutePoint, to: RoutePoint): RoutePoint[] {
  const steps = Math.max(1, Math.round(metersBetween(from, to) / 50));
  return Array.from({ length: steps + 1 }, (_, i) => ({ lat: from.lat + (to.lat - from.lat) * (i / steps), lon: from.lon + (to.lon - from.lon) * (i / steps), ele: 10 }));
}

// A triangle from the start.
const A = offsetPoint(START, 165, 4000);
const B = offsetPoint(A, 285, 4000);
const loopPoints: RoutePoint[] = [...line(START, A), ...line(A, B).slice(1), ...line(B, START).slice(1)];
const loop = (points: RoutePoint[] = loopPoints, style: RouteProposal['style'] = 'adventure'): RouteProposal => ({ style, source: 'brouter', points, distanceM: 12000, ascentM: 0, repeatedShare: 0 });

const SW = { fromDeg: 225, kmh: 25 };

describe('windForStart', () => {
  const forecast = makeForecast('2026-11-25', (_d, h) => (h === 9 ? { windKmh: 25, windDirDeg: 225 } : undefined));
  it('reads the wind at the hour of the start', () => {
    expect(windForStart(forecast, '2026-11-25', 9, new Date(2026, 10, 22, 8))).toEqual(SW);
  });
  it('without an hour takes the hour of now, only today', () => {
    const now = new Date(2026, 10, 25, 9, 20);
    expect(windForStart(forecast, '2026-11-25', undefined, now)).toEqual(SW);
    expect(windForStart(forecast, '2026-11-26', undefined, now)).toBeUndefined();
  });
  it('gives nothing without a forecast, without a direction or without that hour', () => {
    expect(windForStart(undefined, '2026-11-25', 9, new Date())).toBeUndefined();
    expect(windForStart(forecast, '2026-11-25', 10, new Date())).toBeUndefined();
    expect(windForStart(forecast, '2026-12-25', 9, new Date())).toBeUndefined();
  });
});

describe('windForStart: far away and an hour that is past', () => {
  const day = '2026-11-25';
  const forecast = { ...makeForecast(day, (_d, h) => (h === 9 || h === 14 ? { windKmh: 25, windDirDeg: h === 9 ? 225 : 90 } : undefined)), place: { name: '', lat: START.lat, lon: START.lon } };
  const now = new Date(2026, 10, 25, 14, 10);

  it('gives no verdict when the start is more than 25 km from the weather place', () => {
    const near = offsetPoint(START, 0, WIND_MAX_DISTANCE_M - 1000);
    const far = offsetPoint(START, 0, WIND_MAX_DISTANCE_M + 1000);
    expect(windForStart(forecast, day, 9, new Date(2026, 10, 22, 8), near)).toEqual(SW);
    expect(windForStart(forecast, day, 9, new Date(2026, 10, 22, 8), far)).toBeUndefined();
  });

  it('for today takes the hour of now when the usual hour is already past', () => {
    expect(windForStart(forecast, day, 9, now)).toEqual({ fromDeg: 90, kmh: 25 });
  });

  it('for another day keeps the usual hour, even when that is earlier than now', () => {
    expect(windForStart(forecast, day, 9, new Date(2026, 10, 24, 14, 10))).toEqual(SW);
  });

  it('is not past yet: a usual hour later today stays', () => {
    expect(windForStart(forecast, day, 14, new Date(2026, 10, 25, 8))).toEqual({ fromDeg: 90, kmh: 25 });
  });
});

describe('pinWind', () => {
  const a = { fromDeg: 225, kmh: 25 };
  const b = { fromDeg: 45, kmh: 25 };

  it('fixes the wind for one search: a new forecast does not change it', () => {
    const first = pinWind(undefined, 'k1', a, true);
    expect(first).toEqual({ key: 'k1', wind: a });
    expect(pinWind(first, 'k1', b, true)).toBe(first);
  });

  it('a new search (another key) fixes again', () => {
    const first = pinWind(undefined, 'k1', a, true);
    expect(pinWind(first, 'k2', b, true)).toEqual({ key: 'k2', wind: b });
  });

  it('waits for the forecast, and also fixes no wind or weak wind as soon as it is there', () => {
    expect(pinWind(undefined, 'k1', undefined, false)).toBeUndefined();
    expect(pinWind(undefined, 'k1', undefined, true)).toEqual({ key: 'k1', wind: undefined });
  });
});

describe('orientByWind', () => {
  it('turns the loop when the first third then goes more into the wind (southwest wind)', () => {
    // Wind from the south-west: reversed starts head into it.
    const result = orientByWind(loop(), SW);
    expect(result.points[1]).toEqual(loopPoints[loopPoints.length - 2]);
    expect(windEnds(loopPoints, 225)!.start).toBeCloseTo(0.5, 1);
    expect(windEnds(result.points, 225)!.start).toBeGreaterThan(0.9);
  });
  it('leaves the loop when it already starts into the wind', () => {
    const p = loop();
    expect(orientByWind(p, { fromDeg: 165, kmh: 25 })).toBe(p);
  });
  it('does nothing with weak or unknown wind', () => {
    const p = loop();
    expect(orientByWind(p, { fromDeg: 225, kmh: WIND_MIN_KMH - 1 })).toBe(p);
    expect(orientByWind(p, undefined)).toBe(p);
  });
  it('does nothing for an out and back loop over the same path', () => {
    const p = loop(loopPoints, 'simple');
    expect(orientByWind(p, SW)).toBe(p);
  });
  it('is deterministic and keeps the distance', () => {
    const a = orientByWind(loop(), SW);
    expect(orientByWind(loop(), SW)).toEqual(a);
    expect(a.distanceM).toBe(12000);
  });
});

describe('windLine', () => {
  it('says you start into the wind and have it behind you on the way back', () => {
    expect(windLine(orientByWind(loop(), SW), SW)).toBe('Je begint tegen de wind in (zuidwest, 25 km/u) en hebt hem op de terugweg mee.');
  });
  it('after Andersom says honestly that you start with the wind behind you', () => {
    expect(windLine(loop(), { fromDeg: 345, kmh: 25 })).toMatch(/^Je begint met de wind mee \(noord, 25 km\/u\)/);
  });
  it('says with a crosswind that it blows across', () => {
    // A west wind is crosswise to a start south-south-east.
    expect(windLine(loop(), { fromDeg: 255, kmh: 20 })).toBe('De wind (west, 20 km/u) staat dwars op deze route.');
  });
  it('is empty with weak or unknown wind and with Simpel', () => {
    expect(windLine(loop(), { fromDeg: 225, kmh: 8 })).toBe('');
    expect(windLine(loop(), undefined)).toBe('');
    expect(windLine(loop(loopPoints, 'simple'), SW)).toBe('');
  });
  it('names the wind direction in words', () => {
    expect(windWord(225)).toBe('zuidwest');
    expect(windWord(359)).toBe('noord');
  });
});

describe('the forecast', () => {
  it('takes the wind direction from Open-Meteo, and leaves it out when it is missing', () => {
    const raw = rawOpenMeteo();
    const place = { name: '', lat: 50, lon: 4 };
    expect(mapForecast(raw, place, '2026-10-22T06:00:00.000Z').hours[0].windDirDeg).toBeUndefined();
    const withDir = { ...raw, hourly: { ...raw.hourly, wind_direction_10m: raw.hourly.time.map(() => 225) } };
    expect(mapForecast(withDir, place, '2026-10-22T06:00:00.000Z').hours[0].windDirDeg).toBe(225);
  });
});
