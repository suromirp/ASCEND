import { describe, expect, it } from 'vitest';
import type { RoutePoint } from '../../../models/route';
import { cumulative } from '../routeGeometry';
import { climbLeft, gradeAt, groundAt, groundMeters, heightAt, pointAt, steepnessOf, terrainOf } from './terrain';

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
