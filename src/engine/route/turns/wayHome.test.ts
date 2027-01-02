import { expect, it } from 'vitest';
import type { RoutePoint } from '../../../models/route';
import { lineLength, metersBetween } from '../routeGeometry';
import { jumpEnds } from './newRoute';
import { turnCues } from './turnCues';
import { endsAtStart, lineHome, minutesHome, wayYouCame } from './wayHome';

// A made-up run in the sea, in metres east and north, with a place every ten metres.
const at = (x: number, y: number): RoutePoint => ({ lat: 54 + y / 111_195, lon: 4 + x / (111_195 * Math.cos((54 * Math.PI) / 180)) });
function run(noise: number, ...corners: [number, number][]): RoutePoint[] {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * noise;
  const out = [at(...corners[0])];
  for (let c = 1; c < corners.length; c++) {
    const [ax, ay] = corners[c - 1];
    const [bx, by] = corners[c];
    const steps = Math.round(Math.hypot(bx - ax, by - ay) / 10);
    for (let i = 1; i <= steps; i++) out.push(at(ax + ((bx - ax) * i) / steps + random(), ay + ((by - ay) * i) / steps + random()));
  }
  return out;
}
const keys = (track: RoutePoint[]) => turnCues(wayYouCame(track)).map((c) => c.key);
const length = (track: RoutePoint[]) => lineLength(wayYouCame(track).points);

it('turns your way around, with its corners the other way', () => {
  for (const noise of [0, 2, 4]) {
    const track = run(noise, [0, 0], [0, 500], [500, 500], [500, 900]);
    const back = wayYouCame(track);
    expect(back.points[0]).toEqual(track[track.length - 1]);
    expect(back.points[back.points.length - 1]).toEqual(track[0]);
    expect(keys(track)).toEqual(['right', 'left']);
    expect(length(track)).toBeGreaterThan(1350);
  }
});

it('says nothing on a straight road or in a wide bend', () => {
  const bend = Array.from({ length: 60 }, (_, i): [number, number] => [120 * (1 - Math.cos(i / 38)), 120 * Math.sin(i / 38)]);
  expect(keys(run(3, [0, 0], [0, 2000]))).toEqual([]);
  expect(keys(run(0, [0, -400], ...bend))).toEqual([]);
});

it('leaves out a dead end, a second lap and a road you already ran back over', () => {
  expect(length(run(2, [0, 0], [0, 500], [300, 500], [0, 500], [0, 1000]))).toBeLessThan(1120);
  const lap: [number, number][] = [[400, 400], [400, 800], [0, 800], [0, 400]];
  // One lap stays: only that says how you came by there.
  expect(length(run(2, [0, 0], [0, 400], ...lap, ...lap, ...lap, [-500, 400]))).toBeLessThan(2650);
  expect(length(run(2, [0, 0], [0, 1000], [0, 300]))).toBeLessThan(360);
});

it('never cuts through at a crossing, where one road may lie over the other', () => {
  expect(length(run(0, [0, 0], [0, 600], [400, 600], [400, 300], [-400, 300]))).toBeGreaterThan(2000);
});

it('stays on your side of a canal', () => {
  expect(length(run(0, [0, 0], [0, 800], [25, 800], [25, 100]))).toBeGreaterThan(1450);
});

it('puts the way home behind what you ran', () => {
  const track = run(0, [0, 0], [0, 500]);
  const way = { points: [at(12, 500), at(300, 500), at(300, 0), at(8, 0)], hints: [{ at: 1, kind: 'turn' as const, side: 'right' as const, angle: 90 }] };
  const { line, sameM } = lineHome(track, way);
  expect(sameM).toBeCloseTo(500, 0);
  expect(line.hints[0].at).toBe(track.length + 1);
  expect(jumpEnds(line)).toEqual([track.length]);
  expect(endsAtStart(way, track[0])).toBe(true);
  expect(endsAtStart({ ...way, points: way.points.slice(0, 3) }, track[0])).toBe(false);
  // The way you came begins where you stand.
  const own = lineHome(track, wayYouCame(track));
  expect(jumpEnds(own.line)).toEqual([track.length]);
  expect(metersBetween(own.line.points[track.length], track[track.length - 1])).toBe(0);
});

it('counts the minutes at the pace of this run', () => {
  expect(minutesHome(1800, 4400, 1860)).toBe(13);
  expect(minutesHome(1440, 50, 60)).toBe(10);
  expect(minutesHome(10, 4400, 1860)).toBe(1);
});
