import { describe, expect, it } from 'vitest';
import { ahnBox, coversLine, gridOf, groundAt, groundLine, rdOf, readTiff, type AhnBox } from './ahn';
import { tiffOf } from './ahnPicture.testutil';

// Made-up places in Flevoland and the Dutch grid.
const A = { lat: 52.5, lon: 5.5 };
const B = { lat: 52.503, lon: 5.505 };
const slope = (_x: number, y: number) => (y - 500_000) / 100;
const gridFor = (box: AhnBox, ground: (x: number, y: number) => number, spread = false) => {
  const tiff = readTiff(tiffOf(box, ground, spread))!;
  return gridOf(box, tiff, tiff.strips)!;
};

describe('heights of the bare ground', () => {
  it('turns degrees into the Dutch grid', () => {
    // The point of reference, in Amersfoort.
    expect(rdOf({ lat: 52.1551744, lon: 5.38720621 })).toEqual({ x: 155_000, y: 463_000 });
  });
  it('asks a box of whole hundreds of metres with room, coarser for a wide line, and nothing abroad', () => {
    const box = ahnBox([A, B])!;
    expect([box.west, box.south, box.east, box.north].every((v) => v % 100 === 0)).toBe(true);
    expect(box.cell).toBe(5);
    expect(coversLine(box, [A, B])).toBe(true);
    expect(coversLine(box, [{ lat: 52.52, lon: 5.5 }])).toBe(false);
    expect(ahnBox([A, { lat: 52.6, lon: 5.6 }])?.cell ?? 20).toBe(20);
    expect(ahnBox([{ lat: 47, lon: 10 }, { lat: 47.01, lon: 10 }])).toBeUndefined();
    expect(ahnBox([A])).toBeUndefined();
  });
  it.each([false, true])('reads a picture of numbers, spread %s', (spread) => {
    const box = ahnBox([A, B])!;
    const grid = gridFor(box, slope, spread);
    expect(groundAt(grid, A)).toBeCloseTo(slope(0, rdOf(A).y), 1);
  });
  it('refuses another kind of file and a picture of another size', () => {
    const box = ahnBox([A, B])!;
    expect(readTiff(new TextEncoder().encode('<html>busy</html>').buffer)).toBeUndefined();
    expect(readTiff(tiffOf(box, slope).slice(0, 60))).toBeUndefined();
    const tiff = readTiff(tiffOf(box, slope))!;
    expect(gridOf({ ...box, east: box.east + 100 }, tiff, tiff.strips)).toBeUndefined();
  });
  it('goes straight over a short gap and gives up on a long one', () => {
    const box = ahnBox([A, B])!;
    const mid = rdOf({ lat: 52.5015, lon: 5.5025 });
    const holed = (r: number) => gridFor(box, (x, y) => (Math.hypot(x - mid.x, y - mid.y) < r ? 3.4e38 : 5));
    const line = groundLine([A, B], holed(15))!;
    expect(line.every((p) => Math.abs(p.ele! - 5) < 0.01)).toBe(true);
    expect(groundLine([A, B], holed(140))).toBeUndefined();
  });
});
