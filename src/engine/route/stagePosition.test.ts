import { describe, expect, it } from 'vitest';
import { COARSE_M, distanceKm, pathLengthKm, remainingAlongPath, stageHasCoords, stagePosition, stagePositionText, type StageLike } from './stagePosition';

// Made-up places on a flat stretch: a stage from west to east.
const A = { lat: 46.0, lon: 7.0 };
// About 7.7 km east of A.
const B = { lat: 46.0, lon: 7.1 };
// Further on.
const C = { lat: 46.0, lon: 7.2 };

const one: StageLike = { to: 'Dorp B', coords: { start: A, end: B } };

describe('afstand', () => {
  it('is right in a straight line', () => {
    expect(distanceKm(A, A)).toBe(0);
    expect(distanceKm(A, B)).toBeGreaterThan(7.6);
    expect(distanceKm(A, B)).toBeLessThan(7.9);
    // A degree of longitude at 46 north is about 77 km.
    expect(distanceKm({ lat: 46, lon: 7 }, { lat: 46, lon: 8 })).toBeCloseTo(77.3, 0);
  });

  it('adds up a path', () => {
    expect(pathLengthKm([A, B, C])).toBeCloseTo(distanceKm(A, B) + distanceKm(B, C), 6);
    expect(pathLengthKm([A])).toBe(0);
  });

  it('the rest of a path from the nearest piece', () => {
    const path = [A, B, C];
    const mid = { lat: 46.0, lon: 7.05 };
    expect(remainingAlongPath(path, mid)).toBeCloseTo(distanceKm(mid, B) + distanceKm(B, C), 1);
    // Beside the path the position on the path counts.
    const beside = { lat: 46.01, lon: 7.05 };
    expect(remainingAlongPath(path, beside)).toBeCloseTo(remainingAlongPath(path, mid), 0);
    // Before the start the whole line counts.
    expect(remainingAlongPath(path, { lat: 46, lon: 6.9 })).toBeCloseTo(pathLengthKm(path), 6);
  });
});

describe('stageHasCoords', () => {
  it('asks for a start and an end', () => {
    expect(stageHasCoords(one)).toBe(true);
    expect(stageHasCoords({ to: 'x' })).toBe(false);
    expect(stageHasCoords({ to: 'x', coords: { start: A, end: { lat: NaN, lon: 7 } } })).toBe(false);
  });
});

describe('stagePosition', () => {
  it('without coordinates there is nothing to say', () => {
    expect(stagePosition([{ to: 'Dorp B' }], A)).toBeUndefined();
    expect(stagePosition([], A)).toBeUndefined();
    // Nor a merged day with a stage without coordinates.
    expect(stagePosition([one, { to: 'Dorp C' }], A)).toBeUndefined();
  });

  it('measures in a straight line to the end if there is no path', () => {
    const p = stagePosition([one], { lat: 46.0, lon: 7.05 })!;
    expect(p.method).toBe('straight');
    expect(p.kmToEnd).toBeCloseTo(distanceKm({ lat: 46, lon: 7.05 }, B), 6);
    expect(p.nextName).toBe('Dorp B');
    expect(p.arrived).toBe(false);
  });

  it('measures along the points of the stage if there are any', () => {
    const bend = { lat: 46.02, lon: 7.05 };
    const stage: StageLike = { to: 'Dorp B', coords: { start: A, end: B, path: [A, bend, B] } };
    const p = stagePosition([stage], bend)!;
    expect(p.method).toBe('path');
    expect(p.kmToEnd).toBeCloseTo(distanceKm(bend, B), 1);
    // Along the bend it is farther than straight.
    expect(stagePosition([stage], A)!.kmToEnd).toBeGreaterThan(distanceKm(A, B));
  });

  it('says you are there close to the end', () => {
    const p = stagePosition([one], { lat: 46.0, lon: 7.0995 })!;
    expect(p.arrived).toBe(true);
    expect(stagePositionText(p)).toBe('Je bent bij Dorp B.');
  });

  it('on a merged day the next place is the end of the first stage as long as you are not past it', () => {
    const two: StageLike = { to: 'Dorp C', coords: { start: B, end: C } };
    const early = stagePosition([one, two], { lat: 46.0, lon: 7.04 })!;
    expect(early.nextName).toBe('Dorp B');
    expect(early.kmToNext).toBeCloseTo(distanceKm({ lat: 46, lon: 7.04 }, B), 6);
    expect(early.kmToEnd).toBeCloseTo(early.kmToNext + distanceKm(B, C), 6);
    expect(early.endName).toBe('Dorp C');

    const late = stagePosition([one, two], { lat: 46.0, lon: 7.15 })!;
    expect(late.nextName).toBe('Dorp C');
    expect(late.kmToEnd).toBeCloseTo(distanceKm({ lat: 46, lon: 7.15 }, C), 6);
  });

  it('a place far from the stage gives no number', () => {
    expect(stagePosition([one], { lat: 48.5, lon: 2.3 })).toBeUndefined();
  });
});

describe('stagePositionText', () => {
  it('names the distance and the way of measuring', () => {
    const straight = stagePosition([one], { lat: 46.0, lon: 7.05 })!;
    expect(stagePositionText(straight)).toMatch(/^Nog ongeveer 3,\d km in een rechte lijn tot Dorp B\.$/);
    const bend = { lat: 46.02, lon: 7.05 };
    const path = stagePosition([{ to: 'Dorp B', coords: { start: A, end: B, path: [A, bend, B] } }], A)!;
    expect(stagePositionText(path)).toMatch(/^Nog ongeveer \d+,?\d* km langs de route tot Dorp B\.$/);
  });

  it('names the next place first on a merged day', () => {
    const two: StageLike = { to: 'Dorp C', coords: { start: B, end: C } };
    const text = stagePositionText(stagePosition([one, two], { lat: 46.0, lon: 7.04 })!);
    expect(text).toContain('tot Dorp B');
    expect(text).toContain('Dorp C');
    expect(text).not.toMatch(/[–—]/);
  });

  it('rounds more than ten kilometres to whole kilometres', () => {
    const far: StageLike = { to: 'Verderop', coords: { start: A, end: { lat: 46.0, lon: 7.3 } } };
    expect(stagePositionText(stagePosition([far], A)!)).toMatch(/^Nog ongeveer \d+ km in een rechte lijn tot Verderop\.$/);
  });
});

describe('a rough spot, past the end and a route that bends back', () => {
  it('says honestly that a rough spot is approximate', () => {
    const fine = stagePosition([one], { lat: 46.0, lon: 7.05 }, 20)!;
    expect(stagePositionText(fine)).not.toContain('na bekend');
    expect(COARSE_M).toBe(500);
    const coarse = stagePosition([one], { lat: 46.0, lon: 7.05 }, 3000)!;
    expect(stagePositionText(coarse)).toMatch(/^Nog ongeveer 3,\d km in een rechte lijn tot Dorp B\. Je plek is op ongeveer 3 km na bekend\.$/);
  });

  it('its own sentence past the end, also with a path', () => {
    const past = stagePosition([one], { lat: 46.0, lon: 7.13 })!;
    expect(past.pastEnd).toBe(true);
    expect(past.arrived).toBe(false);
    expect(stagePositionText(past)).toBe('Je bent voorbij Dorp B, het eind van deze etappe.');
    const withPath: StageLike = { to: 'Dorp B', coords: { start: A, end: B, path: [A, B] } };
    expect(stagePosition([withPath], { lat: 46.0, lon: 7.13 })!.pastEnd).toBe(true);
    // Near the end or before it is not past.
    expect(stagePosition([one], { lat: 46.0, lon: 7.05 })!.pastEnd).toBe(false);
    expect(stagePosition([one], { lat: 46.0, lon: 7.0999 })!.pastEnd).toBe(false);
  });

  it('with a path the stage you are closest to counts, also if the route bends back', () => {
    // The second stage runs back to the start of the first, so the day ends at A.
    const one2: StageLike = { to: 'Dorp B', coords: { start: A, end: B, path: [A, B] } };
    const back: StageLike = { to: 'Terug bij A', coords: { start: B, end: A, path: [B, { lat: 46.02, lon: 7.05 }, A] } };
    const p = stagePosition([one2, back], { lat: 46.0, lon: 7.01 })!;
    expect(p.nextName).toBe('Dorp B');
    expect(p.method).toBe('path');
    // Without a path the old rule applies.
    const plain = stagePosition([one, { to: 'Dorp C', coords: { start: B, end: C } }], { lat: 46.0, lon: 7.04 })!;
    expect(plain.nextName).toBe('Dorp B');
  });
});
