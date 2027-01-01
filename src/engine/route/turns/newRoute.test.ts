import { describe, expect, it } from 'vitest';
import type { RoutePoint } from '../../../models/route';
import type { TurnHint, TurnLine } from '../../../models/turnCue';
import { cumulative, metersBetween } from '../routeGeometry';
import { backM, beginsBehind, better, jumpEnds, newRoute, pastJump, pieceAhead, placeBack, placesToJoin, type LeftAt } from './newRoute';
import { pointAt } from './terrain';
import { turnCues } from './turnCues';

// Made up, in the sea: metres to the east and north of a point.
const M = 1 / 111_195;
const LON = M / Math.cos((54 * Math.PI) / 180);
const at = (east: number, north: number): RoutePoint => ({ lat: 54 + north * M, lon: 4 + east * LON });
const path = (...corners: [number, number][]): RoutePoint[] =>
  corners.flatMap(([e, n], i) => {
    if (i === 0) return [at(e, n)];
    const [pe, pn] = corners[i - 1];
    const steps = Math.max(1, Math.round(Math.hypot(e - pe, n - pn) / 50));
    return Array.from({ length: steps }, (_, k) => at(pe + ((e - pe) * (k + 1)) / steps, pn + ((n - pn) * (k + 1)) / steps));
  });
const turn = (points: RoutePoint[], [e, n]: [number, number], side: 'left' | 'right'): TurnHint => ({ at: points.findIndex((p) => metersBetween(p, at(e, n)) < 1), kind: 'turn', side, angle: side === 'left' ? -90 : 90 });
const total = (l: TurnLine) => cumulative(l.points).at(-1)!;

// East, north, west and south again.
const points = path([0, 0], [1000, 0], [1000, 1000], [0, 1000], [0, 0]);
const line: TurnLine = { points, hints: [turn(points, [1000, 0], 'left'), turn(points, [1000, 1000], 'left'), turn(points, [0, 1000], 'left')] };
const place = (m: number) => pointAt(points, cumulative(points), m);
// Straight on where the route goes left.
const missed: LeftAt = { me: at(1150, 0), heading: 90, alongM: 1000, found: true };

describe('pieceAhead', () => {
  const along = cumulative(points);
  it('is the nearest piece you still have to run, not where you left it', () => {
    const near = pieceAhead(line, along, { me: at(900, 700), alongM: 1000, found: true });
    expect(near.m).toBeCloseTo(1700, 0);
    expect(near.far).toBeCloseTo(100, 0);
  });
  it('is the nearest of all when you were never on it', () => {
    expect(pieceAhead(line, along, { me: at(900, 700), alongM: 0, found: false }).m).toBeCloseTo(1700, 0);
  });
});

describe('placesToJoin', () => {
  it('goes to a piece further on, and home as the last way out', () => {
    const [first, ...rest] = placesToJoin(line, missed);
    expect(first).toBeGreaterThan(1100);
    expect(first).toBeLessThan(1900);
    expect(rest.at(-1)).toBeCloseTo(4000, 0);
  });
  it('never asks for a place at a turn, or for the piece behind you', () => {
    for (let east = 1050; east < 1600; east += 50) {
      for (const m of placesToJoin(line, { ...missed, me: at(east, 0) }).slice(0, -1)) {
        expect(m).toBeGreaterThan(1000);
        expect([1000, 2000, 3000].every((c) => Math.abs(c - m) >= 29)).toBe(true);
      }
    }
  });
  it('a run that begins beside the route goes to the nearest piece, not to its start', () => {
    expect(placesToJoin(line, { me: at(1150, 500), alongM: 0, found: false })[0]).toBeCloseTo(1620, -1);
  });
  it('before you began the end is no place to go to: the whole run would be gone', () => {
    for (const me of [at(-150, 0), at(-110, -110), at(1150, 500)]) {
      const places = placesToJoin(line, { me, heading: 90, alongM: 0, found: false });
      expect(places.length).toBeGreaterThan(0);
      expect(Math.max(...places)).toBeLessThan(3900);
    }
  });
  it('near the end only home is left', () => {
    expect(placesToJoin(line, { me: at(100, 60), heading: 180, alongM: 3930, found: true })).toEqual([total(line)]);
  });
});

describe('better', () => {
  const of = (extraM: number) => ({ line, sameM: 0, extraM, wayM: 0 });
  const best = (a: number, b: number) => better(of(a), of(b)).extraM;
  it('is the least change, and never a large cut in place of a long way round', () => {
    expect(best(900, 600)).toBe(600);
    expect(best(900, -400)).toBe(-400);
    expect(best(900, -2000)).toBe(900);
    expect(better(undefined, of(-2000)).extraM).toBe(-2000);
  });
  it('turns you round only when that is clearly shorter', () => {
    // From where you missed the turn, back to it.
    const back = path([1150, 0], [1000, 0], [1000, 120]);
    const placeM = placeBack(line, missed)!;
    expect(placeM).toBeCloseTo(1120, 0);
    const round = newRoute(line, missed, placeM, { points: back, hints: [] })!;
    expect(backM(line, missed, round, placeM)).toBeCloseTo(150, 0);
    expect(round.extraM).toBeCloseTo(150, 0);
    expect(better(of(400), round, 90).extraM).toBe(400);
    expect(better(of(500), round, 90)).toBe(round);
    // You already turned.
    expect(better(of(400), round, 270)).toBe(round);
    expect(placeBack(line, { ...missed, found: false })).toBeUndefined();
    expect(placeBack(line, { ...missed, alongM: 3950 })).toBeUndefined();
  });
});

describe('newRoute', () => {
  const round = path([1150, 0], [1150, 300], [1000, 300], [1000, 600]);
  const answer: TurnLine = { points: round, hints: [turn(round, [1150, 300], 'left'), turn(round, [1000, 300], 'right')] };

  it('is your route up to where you left it, then from where you are, then your route again', () => {
    const made = newRoute(line, missed, 1600, answer)!;
    expect(made.line.points[0]).toBe(points[0]);
    expect(made.line.points.at(-1)).toBe(points.at(-1));
    expect(made.sameM).toBe(1000);
    expect(made.extraM).toBeCloseTo(150, 0);
    // The first left was yours already; then the way back, and the last two as they were.
    const cues = turnCues(made.line);
    expect(cues.map((c) => c.key)).toEqual(['left', 'left', 'right', 'left', 'left']);
    const along = cumulative(made.line.points);
    expect(metersBetween(pointAt(made.line.points, along, cues[1].atM), at(1150, 300))).toBeLessThan(1);
    expect(metersBetween(pointAt(made.line.points, along, cues[4].atM), at(0, 1000))).toBeLessThan(1);
    // Nothing sounds on the straight piece between where you left and where you are.
    expect(cues.some((c) => c.atM > 1001 && c.atM < 1149)).toBe(false);
  });
  it('keeps what is behind you as long as it was, also between two points', () => {
    const made = newRoute(line, { ...missed, alongM: 1020 }, 1600, answer)!;
    const along = cumulative(made.line.points);
    expect(metersBetween(pointAt(made.line.points, along, 1020), place(1020))).toBeLessThan(0.5);
  });
  it('knows the straight piece to where you were, which nobody runs', () => {
    const made = newRoute(line, missed, 1600, answer)!.line;
    expect(made.jumps).toHaveLength(1);
    expect(made.jumps![0].fromM).toBeCloseTo(1000, 0);
    expect(made.jumps![0].toM).toBeCloseTo(1150, 0);
    expect(pastJump(made, 1000)).toBeCloseTo(1150, 0);
    expect(pastJump(made, 1200)).toBe(1200);
    expect(pastJump(line, 1000)).toBe(1000);
    const [end] = jumpEnds(made);
    expect(metersBetween(made.points[end], missed.me)).toBeLessThan(0.5);
    // Beside that piece you are not beside your route.
    expect(pieceAhead(made, cumulative(made.points), { me: at(1075, 40), alongM: 1000, found: true }).far).toBeGreaterThan(70);
    // Off again before you were on it: no place in the middle of that piece.
    expect(Math.min(...placesToJoin(made, { me: at(1100, 60), heading: 90, alongM: 1000, found: true }))).toBeGreaterThan(1150);
  });
  it('says that it begins behind you', () => {
    const made = newRoute(line, missed, 1600, answer)!;
    expect(beginsBehind(made.line, made.sameM, 0)).toBe(false);
    expect(beginsBehind(made.line, made.sameM, 90)).toBe(false);
    expect(beginsBehind(made.line, made.sameM, 180)).toBe(true);
    expect(beginsBehind(made.line, made.sameM, undefined)).toBe(false);
    expect(beginsBehind(line, 1000, 270)).toBe(false);
  });
  it('refuses a way that sends you back, comes the wrong way in, or ends somewhere else', () => {
    expect(newRoute(line, missed, 1600, { points: round, hints: [{ at: 3, kind: 'around', angle: 180 }] })).toBeUndefined();
    const down = path([1150, 0], [1150, 900], [1000, 900], [1000, 600]);
    expect(newRoute(line, missed, 1600, { points: down, hints: [] })).toBeUndefined();
    expect(newRoute(line, missed, 1500, answer)).toBeUndefined();
    expect(newRoute(line, { ...missed, me: at(1500, 0) }, 1600, answer)).toBeUndefined();
  });
  it('goes home when that is asked, with nothing of the old route after it', () => {
    const back = path([1150, 0], [1150, -200], [0, -200], [0, 0]);
    const made = newRoute(line, missed, total(line), { points: back, hints: [] })!;
    expect(made.extraM).toBeCloseTo(200 + 1150 + 200 - 3000, 0);
    expect(turnCues(made.line)).toHaveLength(1);
  });
});
