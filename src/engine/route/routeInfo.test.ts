import { describe, expect, it } from 'vitest';
import type { RoutePoint } from '../../models/route';
import { mapBrouter, surfaceOfTags } from '../../integrations/brouter';
import { backLine, bailLine, bailMark, bailPoint, elevationProfile, surfaceLine, STEEP_GRADE } from './routeInfo';
import { sunDay } from './sun';

// A made-up point in the middle of the country.
const PLACE = { lat: 52.1, lon: 5.9 };
// Winter.
const OFFSET = 60;
const DATE = '2026-11-22';

const step = (n: number, east = 0.0013) => ({ lat: PLACE.lat, lon: PLACE.lon + n * east });

describe('back before dark', () => {
  const day = sunDay(DATE, PLACE.lat, PLACE.lon, OFFSET);
  const sunset = (day as { sunset: number }).sunset;
  const base = { date: DATE, today: DATE, place: PLACE, utcOffsetMin: OFFSET, enabled: true };

  it('says what time you are back and when the sun sets, if you are back within an hour before it', () => {
    const line = backLine({ ...base, nowMin: sunset - 90, durationMin: 50 });
    expect(line).toMatch(/^Je bent rond \d\d:\d\d terug; de zon gaat om \d\d:\d\d onder\.$/);
  });

  it('says "ging" when you are back after sunset', () => {
    const line = backLine({ ...base, nowMin: sunset - 30, durationMin: 60 });
    expect(line).toMatch(/de zon ging om \d\d:\d\d onder\.$/);
  });

  it('stays quiet when you are back well before sunset', () => {
    expect(backLine({ ...base, nowMin: 9 * 60, durationMin: 60 })).toBeUndefined();
    expect(backLine({ ...base, nowMin: sunset - 125, durationMin: 60 })).toBeUndefined();
  });

  it('shows the line exactly from an hour before sunset', () => {
    expect(backLine({ ...base, nowMin: sunset - 120, durationMin: 60 })).toBeDefined();
    expect(backLine({ ...base, nowMin: sunset - 121, durationMin: 60 })).toBeUndefined();
  });

  it('stays quiet when the setting is off, the duration is unknown or the day is not today', () => {
    expect(backLine({ ...base, nowMin: sunset - 30, durationMin: 60, enabled: false })).toBeUndefined();
    expect(backLine({ ...base, nowMin: sunset - 30, durationMin: undefined })).toBeUndefined();
    expect(backLine({ ...base, nowMin: sunset - 30, durationMin: 60, today: '2026-11-21' })).toBeUndefined();
  });

  it('stays quiet before sunrise and on a day without sunset', () => {
    expect(backLine({ ...base, nowMin: 3 * 60, durationMin: 600 })).toBeUndefined();
    expect(backLine({ ...base, date: '2026-06-21', today: '2026-06-21', place: { lat: 80, lon: 5 }, nowMin: 1200, durationMin: 60 })).toBeUndefined();
  });

  it('rounds the return to 5 minutes and is the same with the same input', () => {
    const a = backLine({ ...base, nowMin: sunset - 40, durationMin: 52 });
    expect(a).toBe(backLine({ ...base, nowMin: sunset - 40, durationMin: 52 }));
    expect(/rond \d\d:(\d)[05] terug/.test(a ?? '')).toBe(true);
  });
});

describe('elevation profile', () => {
  const along = (eles: number[]): RoutePoint[] => eles.map((ele, i) => ({ ...step(i, 0.0015), ele }));

  it('gives a calm line and no profile for a flat loop', () => {
    const p = elevationProfile({ points: along([10, 10.5, 10, 10.2, 10, 10.4, 10]), ascentM: 3 });
    expect(p).toEqual({ kind: 'flat', line: 'Vrijwel vlak, dus geen profiel.' });
  });

  it('without elevations no profile', () => {
    expect(elevationProfile({ points: [step(0), step(1), step(2)], ascentM: 100 })).toBeUndefined();
  });

  it('colours only stretches steeper than 8 percent as steep', () => {
    // Each step is about 100 m (0.0015 degrees longitude here); 12 m per step is over 8 percent.
    const eles = [0, 0, 0, 0, 0, 12, 24, 36, 48, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60];
    const p = elevationProfile({ points: along(eles), ascentM: 60 });
    expect(p?.kind).toBe('profile');
    if (p?.kind !== 'profile') return;
    expect(p.segments.some((s) => s.steep)).toBe(true);
    expect(p.segments.some((s) => !s.steep)).toBe(true);
    expect(p.steepM).toBeGreaterThan(100);
    expect(p.line).toContain('Steiler dan 8 %');
    expect(p.highM).toBeGreaterThan(50);
    expect(p.lowM).toBeLessThan(5);
    // Height goes up on screen: a higher point has a smaller y.
    const first = p.segments[0];
    const last = p.segments[p.segments.length - 1];
    expect(last.y2).toBeLessThan(first.y1);
    expect(p.segments.every((s) => s.x2 >= s.x1 && s.y1 >= 0 && s.y1 <= p.height)).toBe(true);
  });

  it('names no steep stretch on a gently rolling loop', () => {
    const eles = Array.from({ length: 30 }, (_, i) => 20 * Math.sin(i / 5) + 20);
    const p = elevationProfile({ points: along(eles), ascentM: 80 });
    expect(p?.kind).toBe('profile');
    if (p?.kind !== 'profile') return;
    expect(p.segments.some((s) => s.steep)).toBe(false);
    expect(p.line).not.toContain('Steiler');
    expect(STEEP_GRADE).toBe(0.08);
  });
});

describe('surface', () => {
  const run = (surfaces: (RoutePoint['surface'])[]): RoutePoint[] => surfaces.map((surface, i) => ({ ...step(i), ...(surface ? { surface } : {}) }));

  it('reads the surface from the WayTags of BRouter', () => {
    expect(surfaceOfTags('highway=track surface=unpaved tracktype=grade3 foot=permissive')).toBe('unpaved');
    expect(surfaceOfTags('highway=track tracktype=grade2 foot=permissive')).toBe('unpaved');
    expect(surfaceOfTags('highway=track tracktype=grade1')).toBe('paved');
    expect(surfaceOfTags('highway=secondary surface=asphalt route_bicycle_rcn=yes')).toBe('paved');
    expect(surfaceOfTags('highway=path')).toBe('unpaved');
    expect(surfaceOfTags('highway=cycleway')).toBe('paved');
    expect(surfaceOfTags('highway=path surface=paving_stones')).toBe('paved');
    expect(surfaceOfTags('highway=residential surface=gravel')).toBe('unpaved');
    expect(surfaceOfTags('foot=yes')).toBeUndefined();
    expect(surfaceOfTags('')).toBeUndefined();
  });

  it('puts the surface on the points of the answer', () => {
    const head = ['Longitude', 'Latitude', 'Distance', 'WayTags'];
    const coords = [[5.9, 52.1], [5.901, 52.1], [5.902, 52.1], [5.903, 52.1]];
    const raw = { features: [{ geometry: { coordinates: coords }, properties: { messages: [head, ['5901000', '52100000', '68', 'highway=track surface=gravel'], ['5903000', '52100000', '137', 'highway=residential surface=asphalt']] } }] };
    const points = mapBrouter(raw);
    expect(points?.map((p) => p.surface)).toEqual([undefined, 'unpaved', 'paved', 'paved']);
  });

  it('says the split rounded to 5 percent', () => {
    // Four unpaved and two paved steps: two thirds unpaved, rounded to 65.
    expect(surfaceLine(run([undefined, 'unpaved', 'unpaved', 'unpaved', 'unpaved', 'paved', 'paved']))).toBe('Ongeveer 65 % onverhard, 35 % verhard.');
  });

  it('says almost everything when one side stays under 5 percent', () => {
    expect(surfaceLine(run(Array(30).fill('paved').map((s, i) => (i === 0 ? undefined : s))))).toBe('Vrijwel alles verhard.');
    expect(surfaceLine(run(['paved', 'unpaved', 'unpaved']))).toBeDefined();
  });

  it('says nothing when the source did not give the surface or knows too few stretches', () => {
    expect(surfaceLine(run([undefined, undefined, undefined, undefined]))).toBeUndefined();
    expect(surfaceLine(run([undefined, 'paved', undefined, undefined, undefined, undefined]))).toBeUndefined();
    expect(surfaceLine([])).toBeUndefined();
  });
});

describe('bailing out', () => {
  // A square loop of fixed steps, start at the bottom left.
  const lap = (): RoutePoint[] => {
    const pts: RoutePoint[] = [];
    const side = 20;
    const d = 0.001;
    const at = (x: number, y: number): RoutePoint => ({ lat: PLACE.lat + y * d * 0.7, lon: PLACE.lon + x * d });
    for (let i = 0; i <= side; i++) pts.push(at(i, 0));
    for (let i = 1; i <= side; i++) pts.push(at(side, i));
    for (let i = 1; i <= side; i++) pts.push(at(side - i, side));
    for (let i = 1; i <= side; i++) pts.push(at(0, side - i));
    return pts;
  };

  it('picks between 35 and 65 percent the point closest to the start', () => {
    const pts = lap();
    const b = bailPoint({ points: pts, repeatedShare: 0 });
    expect(b).toBeDefined();
    if (!b) return;
    expect(b.atM / (pts.length ? lastCum(pts) : 1)).toBeGreaterThanOrEqual(0.35);
    expect(b.atM / lastCum(pts)).toBeLessThanOrEqual(0.65);
    // Every other point in that window is at least as far from the start.
    expect(b.backM).toBeGreaterThan(0);
    expect(bailLine(b)).toMatch(/^Onderweg kun je hier afhaken: \d+,\d km hemelsbreed terug\.$/);
    // The map in the Briefing shows the same number as an icon, without a sentence.
    expect(bailMark(b)).toBe(bailLine(b)!.match(/(\d+,\d km)/)![1]);
    expect(bailMark(undefined)).toBeUndefined();
  });

  it('is deterministic', () => {
    expect(bailPoint({ points: lap(), repeatedShare: 0 })).toEqual(bailPoint({ points: lap(), repeatedShare: 0 }));
  });

  it('gives nothing for a loop that largely returns over the same path', () => {
    expect(bailPoint({ points: lap(), repeatedShare: 0.9 })).toBeUndefined();
  });

  it('gives nothing for a line that is too short or a point that is already near the start', () => {
    expect(bailPoint({ points: [step(0), step(1)], repeatedShare: 0 })).toBeUndefined();
    const tiny = [step(0, 0.00001), step(1, 0.00001), step(2, 0.00001), step(3, 0.00001), step(4, 0.00001), step(0, 0.00001)];
    expect(bailPoint({ points: tiny, repeatedShare: 0 })).toBeUndefined();
    expect(bailLine(undefined)).toBeUndefined();
  });
});

function lastCum(pts: RoutePoint[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const k = Math.cos((pts[i].lat * Math.PI) / 180);
    total += Math.hypot((pts[i].lat - pts[i - 1].lat) * 111_195, (pts[i].lon - pts[i - 1].lon) * 111_195 * k);
  }
  return total;
}
