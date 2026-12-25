import { describe, expect, it } from 'vitest';
import { MUSCLE_REGIONS, MUSCLE_SIDE } from '../../../data/muscleRegions';
import { EXERCISES, exerciseById } from '../../../data/exercises';
import { MUSCLE_GROUPS } from '../../../models/exercise';
import { cropFor, mainSide, muscleMarks, muscleNames, pathBounds, regionPath, sidesOf } from './muscleMap';

describe('the areas of the muscles', () => {
  it('each of the 19 muscle groups has an area on the side where it belongs', () => {
    expect(MUSCLE_GROUPS).toHaveLength(19);
    for (const g of MUSCLE_GROUPS) {
      expect(regionPath(g, MUSCLE_SIDE[g]), g).toBeTruthy();
    }
  });

  it('every area belongs to an existing muscle group and is within the figure of 200 by 440', () => {
    for (const side of ['front', 'back'] as const) {
      for (const [g, d] of Object.entries(MUSCLE_REGIONS[side])) {
        expect(MUSCLE_GROUPS as readonly string[], g).toContain(g);
        const b = pathBounds(d!);
        expect(b.x1, `${side} ${g}`).toBeGreaterThan(30);
        expect(b.x2, `${side} ${g}`).toBeLessThanOrEqual(100);
        expect(b.y1, `${side} ${g}`).toBeGreaterThan(40);
        expect(b.y2, `${side} ${g}`).toBeLessThan(400);
      }
    }
  });

  it('is only soft curves: no straight pieces and every area is closed', () => {
    for (const side of ['front', 'back'] as const) {
      for (const [g, d] of Object.entries(MUSCLE_REGIONS[side])) {
        expect(d, g).not.toMatch(/[LHV]/);
        expect(d!.trim().endsWith('Z'), g).toBe(true);
      }
    }
  });
});

describe('muscleMarks', () => {
  // Without a primary list the figure draws the heaviest list there is.
  it('draws at least one muscle for every exercise, the main muscle if there is one, without duplicates', () => {
    for (const e of EXERCISES) {
      const marks = muscleMarks(e);
      expect(marks.length, e.id).toBeGreaterThan(0);
      expect(marks.some((m) => m.level === 'primary'), e.id).toBe(e.primary.length > 0);
      expect(new Set(marks.map((m) => m.group)).size, e.id).toBe(marks.length);
      for (const m of marks) expect(regionPath(m.group, m.side), `${e.id} ${m.group}`).toBeTruthy();
    }
  });

  it('puts main muscles before helpers and counts a double muscle as a main muscle', () => {
    const marks = muscleMarks({ primary: ['chest'], secondary: ['triceps', 'chest', 'front_delts'] });
    expect(marks.map((m) => `${m.group}:${m.level}`)).toEqual(['chest:primary', 'triceps:secondary', 'front_delts:secondary']);
  });

  it('picks the side and shows both sides when the muscles are on both', () => {
    const bench = muscleMarks(exerciseById('bench-press')!);
    expect(sidesOf(bench)).toEqual(['front', 'back']);
    expect(mainSide(bench)).toBe('front');
    const pulldown = muscleMarks(exerciseById('lat-pulldown')!);
    expect(mainSide(pulldown)).toBe('back');
    expect(sidesOf(muscleMarks({ primary: ['calves'], secondary: ['hamstrings'] }))).toEqual(['back']);
  });
});

describe('cropFor', () => {
  it('makes one cut around all muscles, symmetrical around the centre line', () => {
    const marks = muscleMarks(exerciseById('back-squat')!);
    const [x, y, w, h] = cropFor(marks);
    expect(x + w / 2).toBeCloseTo(100);
    expect(w).toBeGreaterThanOrEqual(96);
    expect(h).toBeGreaterThanOrEqual(84);
    expect(y).toBeGreaterThanOrEqual(-4);
    expect(y + h).toBeLessThanOrEqual(444);
  });

  it('with square gives a square and never less than the minimum', () => {
    const [, , w, h] = cropFor(muscleMarks({ primary: ['biceps'], secondary: [] }), { square: true, minW: 100, minH: 100 });
    expect(w).toBe(h);
    expect(w).toBeGreaterThanOrEqual(100);
  });

  it('without areas falls back to the whole figure', () => {
    expect(cropFor([])).toEqual([0, 0, 200, 440]);
  });
});

describe('muscleNames', () => {
  it('writes the names as a sentence', () => {
    expect(muscleNames(['quadriceps', 'glutes'])).toBe('Quadriceps, bilspieren');
  });
});
