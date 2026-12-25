import { describe, expect, it, vi } from 'vitest';
import type { TurnAnswer, TurnLine } from '../../../models/turnCue';
import type { RoutePoint } from '../../../models/route';
import { lineLength, metersBetween } from '../routeGeometry';
import { MAX_VIAS, findTurns, guidedLine, sameLine, viasAlong } from './turnRequest';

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
const square = path([0, 0], [1000, 0], [1000, 1000], [0, 1000], [0, 0]);
const spur = path([0, 0], [1000, 0], [1000, 1000], [1500, 1000], [1000, 1000], [0, 1000], [0, 0]);
const plain = (points: RoutePoint[]): TurnLine => ({ points, hints: [] });
const ok = (line: TurnLine): TurnAnswer => ({ ok: true, line });
const no = (reason: 'offline' | 'busy' | 'none'): TurnAnswer => ({ ok: false, reason });

describe('viasAlong', () => {
  it('keeps begin and end, stays off the corners and close enough together', () => {
    const vias = viasAlong(square);
    expect(vias[0]).toEqual(square[0]);
    expect(vias[vias.length - 1]).toEqual(square[square.length - 1]);
    for (const corner of [at(1000, 0), at(1000, 1000), at(0, 1000)]) expect(Math.min(...vias.map((v) => metersBetween(v, corner)))).toBeGreaterThan(10);
    vias.slice(1).forEach((v, i) => expect(metersBetween(vias[i], v)).toBeLessThan(350));
  });
  it('keeps the end of a piece there and back', () => {
    expect(Math.min(...viasAlong(spur).map((v) => metersBetween(v, at(1500, 1000))))).toBeLessThan(1);
  });
  it('does not ask for more points on a long loop than fit', () => {
    const vias = viasAlong(path([0, 0], [15_000, 0], [15_000, 15_000], [0, 15_000], [0, 0]));
    expect(vias.length).toBeGreaterThan(20);
    expect(vias.length).toBeLessThanOrEqual(MAX_VIAS);
  });
  it('follows the direction you run', () => {
    expect(metersBetween(viasAlong([...square].reverse())[1], at(0, 100))).toBeLessThan(120);
  });
  it('leaves a line without length alone', () => {
    expect(viasAlong([at(0, 0), at(0, 0)])).toHaveLength(1);
  });
});

describe('sameLine', () => {
  it('accepts the other side of a street and refuses another round', () => {
    expect(sameLine(square, path([0, 20], [1000, 20], [1000, 1000], [0, 1000], [0, 20]))).toBe(true);
    expect(sameLine(square, path([0, 0], [1000, 0], [1000, 700], [0, 700], [0, 0]))).toBe(false);
    expect(sameLine(square, spur)).toBe(false);
  });
  it('does not mind how many points a line has', () => {
    expect(sameLine(square, [at(0, 0), at(1000, 0), at(1000, 1000), at(0, 1000), at(0, 0)])).toBe(true);
  });
  it('refuses the same streets the other way round', () => {
    expect(sameLine(square, [...square].reverse())).toBe(false);
  });
});

describe('guidedLine', () => {
  // There and back over 40 m at one of the points asked for, as a route planner does with a point on a wrong path.
  const withFalseSpur = (via: RoutePoint): TurnLine => {
    const i = square.findIndex((p, k) => k > 0 && Math.abs(metersBetween(square[k - 1], via) + metersBetween(via, p) - metersBetween(square[k - 1], p)) < 1);
    const aside: RoutePoint = { lat: via.lat + 35 * M, lon: via.lon };
    return { points: [...square.slice(0, i), via, aside, via, ...square.slice(i)], hints: [{ at: i + 1, kind: 'around', angle: 180 }] };
  };

  it('gives the same loop with its real turning point, and nothing else', async () => {
    const answer = ok(plain(square));
    expect(await guidedLine(square, async () => answer)).toBe(answer);
    const tip = spur.findIndex((p) => metersBetween(p, at(1500, 1000)) < 1);
    const back = ok({ points: spur, hints: [{ at: tip, kind: 'around', angle: 180 }] });
    expect(await guidedLine(spur, async () => back)).toBe(back);
    expect(await guidedLine(square, async () => ok(plain(path([0, 0], [500, 0], [500, 500], [0, 0]))))).toEqual(no('none'));
    expect(await guidedLine(square, async () => no('busy'))).toEqual(no('busy'));
  });
  it('asks again without the point that sent it there and back', async () => {
    const asked: RoutePoint[][] = [];
    const answer = await guidedLine(square, async (vias) => {
      asked.push(vias);
      return ok(asked.length === 1 ? withFalseSpur(vias[2]) : plain(square));
    });
    expect(answer).toEqual(ok(plain(square)));
    expect(asked[1]).toEqual(asked[0].filter((_, i) => i !== 2));
  });
  it('gives up after three tries', async () => {
    const ask = vi.fn(async (vias: RoutePoint[]) => ok(withFalseSpur(vias[2])));
    expect(await guidedLine(square, ask)).toEqual(no('none'));
    expect(ask).toHaveBeenCalledTimes(3);
    expect(lineLength(square)).toBeCloseTo(4000, -2);
  });
});

describe('findTurns', () => {
  const found = ok(plain(square));
  const setup = (first: TurnAnswer[], second: TurnAnswer[]) => {
    const source = (answers: TurnAnswer[]) => vi.fn(async () => answers.shift() ?? found);
    const run = { first: source(first), second: source(second), pause: vi.fn(async () => undefined), onBusy: vi.fn() };
    return { ...run, answer: findTurns(square, [run.first, run.second], run.pause, run.onBusy) };
  };
  it('goes to the second source at once when the first refuses', async () => {
    const run = setup([no('busy')], []);
    expect(await run.answer).toBe(found);
    expect(run.pause).not.toHaveBeenCalled();
    expect(run.first).toHaveBeenCalledTimes(1);
  });
  it('leaves the second source alone when the first knows the turns', async () => {
    const run = setup([], []);
    await run.answer;
    expect(run.second).not.toHaveBeenCalled();
  });
  it('waits when both refuse, and asks only the busy ones again', async () => {
    const run = setup([no('none')], [no('busy'), no('busy')]);
    expect(await run.answer).toBe(found);
    expect(run.first).toHaveBeenCalledTimes(1);
    expect(run.second).toHaveBeenCalledTimes(3);
    expect(run.onBusy).toHaveBeenCalledTimes(2);
  });
  it('stops after three rounds, each after a longer wait', async () => {
    const all = Array.from({ length: 9 }, () => no('busy'));
    const run = setup([...all], [...all]);
    expect(await run.answer).toEqual(no('busy'));
    expect(run.first).toHaveBeenCalledTimes(3);
    const waits = (run.pause.mock.calls as unknown as [number][]).map(([ms]) => ms);
    expect(waits).toHaveLength(2);
    expect(waits[1]).toBeGreaterThan(waits[0]);
  });
  it('does not ask a service again that shut us out', async () => {
    const shut: TurnAnswer = { ok: false, reason: 'busy', shut: true };
    const run = setup([shut], [no('busy')]);
    expect(await run.answer).toBe(found);
    expect(run.first).toHaveBeenCalledTimes(1);
    const both = setup([shut], [shut]);
    expect(await both.answer).toEqual(no('busy'));
    expect(both.pause).not.toHaveBeenCalled();
  });
  it('does not wait without a network, or when neither has turns', async () => {
    expect(await setup([no('offline')], []).answer).toEqual(no('offline'));
    const run = setup([no('none')], [no('none')]);
    expect(await run.answer).toEqual(no('none'));
    expect(run.pause).not.toHaveBeenCalled();
  });
});
