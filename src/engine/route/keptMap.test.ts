import { describe, expect, it } from 'vitest';
import { areaAt, besideArea, piecesAround, type KeptArea } from './keptMap';

// Made up, in the sea.
const place = { lat: 53.5, lon: 3.5 };
const area: KeptArea = { id: 'a', name: 'Zee', ...place, at: '2026-12-30T10:00:00Z', bytes: 1, whole: true };
const pieceAt = (lat: number, lon: number, z: number) => {
  const n = 2 ** z;
  const rad = (lat * Math.PI) / 180;
  return { z, x: Math.floor(((lon + 180) / 360) * n), y: Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n) };
};

describe('piecesAround', () => {
  const pieces = piecesAround(place);
  it('holds the place and the corners at every depth, each piece once', () => {
    const keys = new Set(pieces.map((p) => `${p.z}/${p.x}/${p.y}`));
    expect(keys.size).toBe(pieces.length);
    for (let z = 0; z <= 14; z++) {
      for (const [lat, lon] of [[53.5, 3.5], [53.585, 3.64], [53.415, 3.36]]) {
        const p = pieceAt(lat, lon, z);
        expect(keys.has(`${p.z}/${p.x}/${p.y}`)).toBe(true);
      }
    }
  });
  it('stays far below what one download may ask', () => {
    for (const lat of [0, 53.5, 70]) expect(piecesAround({ lat, lon: 3.5 }).length).toBeLessThan(1500);
  });
  it('wraps round the date line', () => {
    expect(piecesAround({ lat: 0, lon: 179.99 }).every((p) => p.x >= 0 && p.x < 2 ** p.z)).toBe(true);
  });
});

describe('where a kept map helps', () => {
  it('inside the square, and only once it is whole', () => {
    expect(areaAt([area], { lat: 53.58, lon: 3.6 })).toBe(area);
    expect(areaAt([area], { lat: 53.6, lon: 3.5 })).toBeUndefined();
    expect(areaAt([{ ...area, whole: false }], place)).toBeUndefined();
  });
  it('a missing piece beside the square is empty, one far away is missing', () => {
    expect(besideArea([area], pieceAt(53.5, 3.9, 14))).toBe(true);
    expect(besideArea([area], pieceAt(47.5, 10.5, 14))).toBe(false);
    expect(besideArea([], pieceAt(53.5, 3.5, 14))).toBe(false);
  });
});
