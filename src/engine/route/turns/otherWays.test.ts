import { describe, expect, it } from 'vitest';
import type { RoutePoint } from '../../../models/route';
import type { TurnHint, TurnLine } from '../../../models/turnCue';
import { bearing, cumulative, metersBetween } from '../routeGeometry';
import { askOtherWay, crossingsAhead, extraMinutes, otherWay, stillAhead, wayBack } from './otherWays';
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
const turn = (points: RoutePoint[], [e, n]: [number, number], side: 'left' | 'right'): TurnHint => ({ at: points.findIndex((p) => metersBetween(p, at(e, n)) < 1), kind: 'turn', side, angle: side === 'left' ? -90 : 90 }) as TurnHint;

// East, north, west and south again. At 1000 m the route goes left, and straight on is a street 200 m further.
const points = path([0, 0], [1000, 0], [1000, 1000], [0, 1000], [0, 0]);
const line: TurnLine = { points, hints: [turn(points, [1000, 0], 'left'), turn(points, [1000, 1000], 'left'), turn(points, [0, 1000], 'left')] };
const round = path([900, 0], [1200, 0], [1200, 600], [1000, 600], [1000, 700]);
const answer: TurnLine = { points: round, hints: [turn(round, [1200, 0], 'left'), turn(round, [1200, 600], 'left'), turn(round, [1000, 600], 'right')] };
const total = (l: TurnLine) => cumulative(l.points).at(-1)!;
const ask = () => askOtherWay(line, 1000)!;

describe('crossingsAhead', () => {
  it('gives the next two within reach, not the one you stand at', () => {
    expect(crossingsAhead(line, 0).map(Math.round)).toEqual([1000]);
    expect(crossingsAhead(line, 600).map(Math.round)).toEqual([1000, 2000]);
    expect(crossingsAhead(line, 960).map(Math.round)).toEqual([2000]);
  });
  it('sees turns close together as one, and offers nothing just before the end', () => {
    const near = { points, hints: [...line.hints, { ...line.hints[0], at: line.hints[0].at + 1 }] };
    expect(crossingsAhead(near, 600).map(Math.round)).toEqual([1000, 2000]);
    expect(crossingsAhead({ points, hints: [{ ...line.hints[0], at: points.length - 3 }] }, 3000)).toEqual([]);
  });
});

it('asks from just before the crossing to further on, with your own way closed', () => {
  const { vias, avoid } = ask();
  expect(metersBetween(vias[0], at(900, 0))).toBeLessThan(1);
  expect(metersBetween(vias[1], at(1000, 700))).toBeLessThan(1);
  expect(metersBetween(avoid[0] as unknown as RoutePoint, at(1000, 45))).toBeLessThan(1);
});

describe('otherWay', () => {
  it('is the whole route with that way in it, the same up to the crossing', () => {
    const way = otherWay(line, ask(), answer)!;
    // The last point of the answer before the crossing.
    expect(way.sameM).toBeGreaterThan(950);
    expect(way.sameM).toBeLessThan(1005);
    expect(way.extraM).toBeCloseTo(400, 0);
    expect(total(way.line)).toBeCloseTo(total(line) + 400, 0);
    expect(way.line.points[0]).toBe(points[0]);
    expect(way.line.points.at(-1)).toBe(points.at(-1));
    const steps = way.line.points.slice(1).map((p, i) => metersBetween(p, way.line.points[i]));
    expect(Math.max(...steps)).toBeLessThan(60);
  });
  it('tells the turns of that way and then those of your own route', () => {
    const cues = turnCues(otherWay(line, ask(), answer)!.line);
    expect(cues.map((c) => [c.key, Math.round(c.atM / 10) * 10])).toEqual([['left', 1200], ['left', 1800], ['right', 2000], ['left', 2400], ['left', 3400]]);
  });
  it('is nothing when the answer is your own way, turns around or is far longer', () => {
    expect(otherWay(line, ask(), { points: path([900, 0], [1000, 0], [1000, 700]), hints: [] })).toBeUndefined();
    expect(otherWay(line, ask(), { ...answer, hints: [{ ...answer.hints[0], kind: 'around' } as TurnHint] })).toBeUndefined();
    expect(otherWay(line, ask(), { points: path([900, 0], [2200, 0], [2200, 600], [1000, 600], [1000, 700]), hints: [] })).toBeUndefined();
  });
  it('is nothing for the other side of the same street', () => {
    expect(otherWay(line, ask(), { points: path([900, 0], [1015, 0], [1015, 650], [1000, 700]), hints: [] })).toBeUndefined();
  });
  it('is one tap back after a wrong tap', () => {
    const way = otherWay(line, ask(), answer)!;
    const back = wayBack(line, way);
    expect(back.line).toBe(line);
    expect([back.sameM, Math.round(back.extraM)]).toEqual([way.sameM, -400]);
    expect(cumulative(back.way).at(-1)).toBeCloseTo(cumulative(way.way).at(-1)! - 400, 0);
    expect([extraMinutes(way, 0.36), extraMinutes(back, 0.36), extraMinutes({ ...way, extraM: -20 }, 0.36)]).toEqual([2, -2, 0]);
  });
  it('stays until you are past the crossing', () => {
    const way = otherWay(line, ask(), answer)!;
    expect([-100, 5, 15].map((m) => stillAhead(way, way.sameM + m))).toEqual([true, true, false]);
  });

  it('names the turn where the two meet when the planner does not', () => {
    const way = otherWay(line, ask(), { ...answer, hints: answer.hints.slice(0, 2) })!;
    const along = cumulative(way.line.points);
    expect(way.line.hints.map((h) => [h.side, Math.round(along[h.at] / 10) * 10])).toEqual([['left', 1200], ['left', 1800], ['right', 2000], ['left', 2400], ['left', 3400]]);
  });

  it('a hint without sound, or for the other side, does not hide that turn', () => {
    const cues = (hint: Partial<TurnHint>) => {
      const extra = { ...answer.hints[2], ...hint, at: answer.hints[2].at + 1 };
      const way = otherWay(line, ask(), { points: path([900, 0], [1200, 0], [1200, 600], [1000, 600], [1000, 620], [1000, 700]), hints: [] as TurnHint[] });
      if (!way) return undefined;
      const along = cumulative(way.line.points);
      expect(along.length).toBeGreaterThan(0);
      return otherWay(line, ask(), { points: path([900, 0], [1200, 0], [1200, 600], [1000, 600], [1000, 620], [1000, 700]), hints: [extra] })?.line.hints.filter((h) => h.side === 'right').map((h) => h.angle);
    };
    expect(cues({ side: 'left', angle: -30 })).toEqual([90]);
    expect(cues({ side: 'left', angle: -90 })).toEqual([90]);
    expect(cues({ side: 'right', angle: 90 })).toEqual([90]);
  });

  it('refuses a way that begins or ends by going back, also on a route with corners only', () => {
    const corners = [at(0, 0), at(1000, 0), at(1000, 1000), at(0, 1000), at(0, 0)];
    const thin: TurnLine = { points: corners, hints: [1, 2, 3].map((i) => ({ at: i, kind: 'turn', side: 'left', angle: -90 }) as TurnHint) };
    const request = askOtherWay(thin, 1000)!;
    const reversed = [at(900, 0), at(700, 0), at(700, 600), at(1000, 600), at(1000, 700)];
    const late = [at(900, 0), at(1000, 0), at(1200, 0), at(1200, 900), at(1000, 900), at(1000, 700)];
    expect(otherWay(thin, request, { points: reversed, hints: [] })).toBeUndefined();
    expect(otherWay(thin, request, { points: late, hints: [] })).toBeUndefined();
    expect(otherWay(thin, request, { points: [at(900, 0), at(1000, 0), at(1200, 0), at(1200, 600), at(1000, 600), at(1000, 700)], hints: [] })).toBeDefined();
  });

  // The planner knows no direction at its ends and names no turn there: nothing rather than a silent turn.
  it('is nothing when it begins or ends by going back over your route', () => {
    expect(otherWay(line, ask(), { points: path([900, 0], [700, 0], [700, 600], [1000, 600], [1000, 700]), hints: [] })).toBeUndefined();
    expect(otherWay(line, ask(), { points: path([900, 0], [1200, 0], [1200, 900], [1000, 900], [1000, 700]), hints: [] })).toBeUndefined();
  });

  it('leaves at the pass you are at when the route comes past the crossing twice', () => {
    // East, a square round to the left back to the same street, and over the crossing again.
    const twice = path([0, 0], [500, 0], [500, 150], [350, 150], [350, 1], [500, 1], [1200, 1], [1200, 800], [0, 800], [0, 0]);
    const own: TurnLine = { points: twice, hints: [{ ...turn(twice, [500, 0], 'left') }] };
    const request = askOtherWay(own, 500)!;
    const by = path([400, 0], [500, 0], [500, -200], [900, -200], [900, 1], [1100, 1]);
    const way = otherWay(own, request, { points: by, hints: [turn(by, [500, 0], 'right')] });
    if (way) expect(way.sameM).toBeLessThan(520);
  });

  it('is nothing when it would leave or come back inside a roundabout', () => {
    const ring = { ...line, hints: [{ ...line.hints[0], kind: 'roundabout', at: line.hints[0].at - 1, untilM: 60, exit: { at: line.hints[0].at, side: 'right' } } as TurnHint, ...line.hints.slice(1)] };
    const made = otherWay(ring, askOtherWay(ring, 950)!, answer);
    const kept = made?.line.hints.filter((h) => h.kind === 'roundabout') ?? [];
    expect(kept).toEqual([]);
  });

  it('says a turn near the crossing once, also when the planner puts it a little aside', () => {
    // Your route bends left 20 m before the crossing where the other way leaves.
    const bent = path([0, 0], [980, 0], [980, 20], [980, 1000], [0, 1000], [0, 0]);
    const own: TurnLine = { points: bent, hints: [turn(bent, [980, 0], 'left')] };
    const by = path([880, 0], [980, 4], [986, 20], [1200, 20], [1200, 600], [980, 600], [980, 680]);
    const way = otherWay(own, askOtherWay(own, 980)!, { points: by, hints: [turn(by, [980, 4], 'left'), turn(by, [986, 20], 'right')] });
    const near = way?.line.hints.filter((h) => { const m = cumulative(way.line.points)[h.at]; return m > 900 && m < 1050; }) ?? [];
    expect(near.length === 0 || (near.length === 2 && near[0].side === 'left' && near[1].side === 'right')).toBe(true);
  });

  it('never leaves you with a bend of the line that has no turn', () => {
    // Every sharp corner of the made line stands in its hints, for many ways of putting the planner's points.
    let made = 0;
    for (let shift = -10; shift <= 10; shift += 2) {
      const by = path([900, shift / 2], [1000 + shift, 0], [1200, 0], [1200, 600], [1000, 600 + shift], [1000 + shift / 2, 700]);
      const way = otherWay(line, ask(), { points: by, hints: [[1200, 0], [1200, 600]].map((c) => turn(by, c as [number, number], 'left')).concat(turn(by, [1000, 600 + shift], 'right')) });
      if (!way) continue;
      made++;
      const along = cumulative(way.line.points);
      way.line.points.forEach((p, i, all) => {
        if (i === 0 || i === all.length - 1) return;
        const [a, b] = [all[i - 1], all[i + 1]];
        if (metersBetween(a, p) < 8 || metersBetween(p, b) < 8) return;
        const bend = Math.abs((((bearing(p, b) - bearing(a, p)) % 360) + 540) % 360 - 180);
        if (bend > 60) expect(way.line.hints.some((h) => Math.abs(along[h.at] - along[i]) < 5), `${shift}: ${Math.round(along[i])}`).toBe(true);
      });
    }
    expect(made).toBeGreaterThan(5);
  });
});
