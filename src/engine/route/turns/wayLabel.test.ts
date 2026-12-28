import { expect, it } from 'vitest';
import { cumulative } from '../routeGeometry';
import { wayLabelM, type OpenMap } from './wayLabel';

// Made up, in the sea: one metre is one pixel, north is up and you stand at 180, 500.
const M = 1 / 111_195;
const LON = M / Math.cos((54 * Math.PI) / 180);
const at = (e: number, n: number) => ({ lat: 54 + n * M, lon: 4 + e * LON });
const route = [at(0, -200), at(0, 600)];
const open: OpenMap = { left: 0, right: 360, top: 100, bottom: 560, taken: [{ left: 288, right: 360, top: 412 }], at: (p) => ({ x: 180 + (p.lon - 4) / LON, y: 500 - (p.lat - 54) / M }) };
const label = (way: ReturnType<typeof at>[], others: ReturnType<typeof at>[] = [], before?: number, map: OpenMap | undefined = open) => wayLabelM(way, cumulative(way), route, 1, others, map, before);

it('stands on its own way, clear of your route', () => {
  expect(label([at(0, 200), at(400, 200)])).toBeCloseTo(48, 0);
});
it('goes further along the way when the round buttons are there', () => {
  // Low on the right are the buttons; the way goes up from there.
  const m = label([at(0, 50), at(90, 50), at(90, 400)], [], undefined, { ...open, taken: [{ left: 270, right: 360, top: 412 }] })!;
  expect(m).toBeGreaterThan(120);
});
it('stands nowhere rather than half under the sheet or on your route', () => {
  expect(label([at(0, -70), at(400, -70)])).toBeUndefined();
  expect(label([at(0, 100), at(5, 300), at(0, 500)])).toBeUndefined();
});
it('stays where it was as long as it can, and clear of another label', () => {
  const way = [at(0, 200), at(-400, 200)];
  expect(label(way, [], 100)).toBe(100);
  expect(label(way, [at(-60, 200)])).toBeUndefined();
  expect(label(way, [at(-60, 200)], undefined, undefined)).toBeUndefined();
});
