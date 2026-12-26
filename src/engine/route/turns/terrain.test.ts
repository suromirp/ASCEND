import { describe, expect, it } from 'vitest';
import type { RoutePoint } from '../../../models/route';
import { cumulative } from '../routeGeometry';
import { climbLeft, climbsOf, gradeAt, groundAt, groundMeters, heightAt, namedClimbs, pointAt, slopeNow, steepnessOf, terrainOf } from './terrain';

// Made up, in the sea: 2 km north, flat for one kilometre and then 100 m up.
const M = 1 / 111_195;
const line: RoutePoint[] = Array.from({ length: 41 }, (_, i) => ({ lat: 54 + i * 50 * M, lon: 4, ele: i <= 20 ? 10 : 10 + (i - 20) * 5, surface: i <= 10 ? 'paved' : 'unpaved', ...(i > 10 && i <= 20 ? { gravel: true as const } : {}) }));
const along = cumulative(line);

describe('terrain of a guided run', () => {
  const t = terrainOf(line);
  it('knows height and slope along the line', () => {
    expect(t.totalM).toBeCloseTo(2000, 0);
    expect(heightAt(t, 500)).toBeCloseTo(10, 1);
    expect(heightAt(t, 1500)).toBeCloseTo(60, 0);
    expect(gradeAt(t, 500)).toBeCloseTo(0, 2);
    expect(gradeAt(t, 1500)).toBeCloseTo(0.1, 2);
  });
  it('names steepness uphill only', () => {
    expect([-0.2, 0, 0.03, 0.06, 0.1].map(steepnessOf)).toEqual([0, 0, 1, 2, 3]);
  });
  it('keeps what you run on apart', () => {
    expect(groundAt(t, 100)).toBe('paved');
    expect(groundAt(t, 700)).toBe('gravel');
    expect(groundAt(t, 1900)).toBe('path');
    expect(Math.round(groundMeters(t).path)).toBe(1000);
  });
  it('counts the climb that is still ahead', () => {
    expect(climbLeft(line, along, 0)).toBe(100);
    expect(climbLeft(line, along, 1500)).toBe(50);
    expect(climbLeft(line, along, 2000)).toBe(0);
  });
  it('gives no graph and no climb without heights', () => {
    const flat = line.map(({ lat, lon }) => ({ lat, lon }));
    expect(terrainOf(flat).heights).toEqual([]);
    expect(climbLeft(flat, along, 0)).toBeUndefined();
    expect(gradeAt(terrainOf(flat), 500)).toBe(0);
  });
  it('finds a place between two points and stays on the line', () => {
    expect(pointAt(line, along, 75).lat).toBeCloseTo(54 + 75 * M, 6);
    expect(pointAt(line, along, 99_999).lat).toBeCloseTo(line[40].lat, 6);
  });
});

/** A made-up line in the sea with a height for every 20 m. */
const hills = (heights: number[]) => terrainOf(heights.map((ele, i) => ({ lat: 54 + i * 20 * M, lon: 4, ele })));
const ramp = (from: number, to: number, steps: number) => Array.from({ length: steps }, (_, i) => from + ((to - from) * (i + 1)) / steps);

describe('climbs of a guided run', () => {
  // 400 m flat, 400 m up at 5%, 400 m down, 400 m flat, 200 m up at 10%, 200 m down.
  const t = hills([...ramp(10, 10, 21), ...ramp(10, 30, 20), ...ramp(30, 10, 20), ...ramp(10, 10, 20), ...ramp(10, 30, 10), ...ramp(30, 10, 10)]);
  const climbs = climbsOf(t);
  it('gives each climb its average slope, without the flat before it', () => {
    expect(climbs).toHaveLength(2);
    expect(climbs.map((c) => Math.round(c.grade * 100))).toEqual([5, 9]);
    expect(climbs[0].fromM).toBeGreaterThan(340);
    expect(climbs[0].toM).toBeLessThan(860);
  });
  it('keeps one climb with a small dip as one', () => {
    expect(climbsOf(hills([...ramp(0, 20, 20), ...ramp(20, 17, 8), ...ramp(17, 40, 20)]))).toHaveLength(1);
  });
  it('calls a bridge, noise, a long gentle rise and a way down no climb', () => {
    expect(climbsOf(hills([...ramp(0, 0, 10), ...ramp(0, 6, 5), ...ramp(6, 0, 5)]))).toEqual([]);
    expect(climbsOf(hills(Array.from({ length: 100 }, (_, i) => 10 + 2 * Math.sin(i * 1.7))))).toEqual([]);
    expect(climbsOf(hills(ramp(0, 30, 100)))).toEqual([]);
    expect(climbsOf(hills(ramp(60, 0, 50)))).toEqual([]);
    expect(climbsOf(terrainOf([]))).toEqual([]);
  });
  it('ends a climb at the end of the loop', () => {
    expect(climbsOf(hills([...ramp(5, 5, 10), ...ramp(5, 45, 20)]))).toHaveLength(1);
  });
  it('is not fooled by a bump or a long flat', () => {
    const flat = (m: number, steps: number) => ramp(m, m, steps);
    // The heights are smoothed, so a wall of 200 m at 10% shows as 8 or 9%.
    const walls = (heights: number[]) => climbsOf(hills(heights)).map((c) => c.grade > 0.075 && c.grade <= 0.1);
    // A wall of 200 m at 10%, with a bump of 4 m far after it and far before it.
    expect(walls([...flat(0, 20), ...ramp(0, 20, 10), ...flat(20, 30), ...ramp(20, 24, 5), ...ramp(24, 0, 20)])).toEqual([true]);
    expect(walls([...flat(0, 10), ...ramp(0, 4, 5), ...flat(4, 40), ...ramp(4, 24, 10), ...flat(24, 10)])).toEqual([true]);
    // Two walls with 1 km and with 400 m of flat between them.
    for (const gap of [50, 20]) expect(walls([...flat(0, 10), ...ramp(0, 20, 10), ...flat(20, gap), ...ramp(20, 40, 10), ...flat(40, 10)])).toEqual([true, true]);
  });
  it('shows the slope where you are, and on the flat that of a climb close by with its distance', () => {
    expect(slopeNow(t, climbs, 100)).toEqual({ grade: climbs[0].grade, inM: climbs[0].fromM - 100 });
    for (const m of [600, 820, 1000, 1500, 1950]) expect(slopeNow(t, climbs, m).inM === undefined || Math.abs(gradeAt(t, m)) < 0.02).toBe(true);
    // Down with a climb ahead: the way down.
    expect(slopeNow(t, climbs, 1050)).toEqual({ grade: gradeAt(t, 1050) });
    expect(gradeAt(t, 1050)).toBeLessThan(-0.04);
    expect(slopeNow(t, climbs, 1950).grade).toBeLessThan(0);
    // Too far away: the slope here.
    expect(slopeNow(t, [{ fromM: 700, toM: 900, grade: 0.1, riseM: 20 }], 100)).toEqual({ grade: gradeAt(t, 100) });
  });
  it('leaves out the lower of two numbers that would stand on each other, and keeps them inside the graph', () => {
    expect(namedClimbs(t, climbs, 0.1)).toHaveLength(2);
    expect(namedClimbs(t, [{ ...climbs[0], riseM: 9 }, climbs[1]], 0.9)).toMatchObject([climbs[1]]);
    const near = [{ fromM: 0, toM: 0.02 * t.totalM, grade: 0.1, riseM: 9 }, { fromM: 0.1 * t.totalM, toM: 0.2 * t.totalM, grade: 0.1, riseM: 10 }];
    expect(namedClimbs(t, near, 0.16).map((c) => c.at)).toEqual([0.2]);
    expect(namedClimbs(t, [near[0]], 0.16)[0].at).toBe(0.08);
  });
});
