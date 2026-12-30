// @vitest-environment happy-dom
import { act, createElement, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GuidedState } from '../../../integrations/routeCues';
import type { TurnLine } from '../../../models/turnCue';

const net = vi.hoisted(() => ({ turns: vi.fn(), offline: false, phone: false }));
vi.mock('../../../integrations/brouter', () => ({ brouterTurns: net.turns }));
vi.mock('../../../integrations/phoneRoutes', () => ({ phoneCovers: () => net.phone, noWaysHere: () => net.offline && !net.phone, gateFor: () => (job: () => unknown) => job() }));
const { useNewRoute } = await import('./useNewRoute');

const M = 1 / 111_195;
const LON = M / Math.cos((54 * Math.PI) / 180);
const at = (e: number, n: number) => ({ lat: 54 + n * M, lon: 4 + e * LON });
const path = (...c: [number, number][]) => c.flatMap(([e, n], i) => (i === 0 ? [at(e, n)] : Array.from({ length: 10 }, (_, k) => at(c[i - 1][0] + ((e - c[i - 1][0]) * (k + 1)) / 10, c[i - 1][1] + ((n - c[i - 1][1]) * (k + 1)) / 10))));
const line = { points: path([0, 0], [1000, 0], [1000, 1000], [0, 1000], [0, 0]), hints: [10, 20, 30].map((i) => ({ at: i, kind: 'turn', side: 'left', angle: -90 })) } as TurnLine;
// The planner goes straight to where it is asked, and onto the route from the side it goes on.
const planner = async ([from, to]: { lat: number; lon: number }[]) => {
  const before = { lat: to.lat - 30 * M, lon: to.lon };
  return { ok: true, line: { points: [from, before, to], hints: [] } };
};

let root: Root;
let seen: ReturnType<typeof useNewRoute>;
const take = vi.fn();
const byHand = vi.fn();
function Probe({ line, state, can, wanted }: { line: TurnLine; state: GuidedState; can: boolean; wanted: boolean }) {
  const now = useNewRoute(line, state, { can, wanted, quiet: true, take, takeByHand: byHand });
  useEffect(() => {
    seen = now;
  });
  return null;
}
const show = (state: Partial<GuidedState> = {}, options: { can?: boolean; wanted?: boolean; line?: TurnLine } = {}) =>
  act(async () => root.render(createElement(Probe, { line: options.line ?? line, can: options.can ?? true, wanted: options.wanted ?? true, state: { phase: 'off', found: true, alongM: 1000, bearing: 90, accuracyM: 5, ...at(1080, 0), ...state } })));

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers({ now: 1_000_000 });
  net.phone = false;
  net.offline = false;
  net.turns.mockReset().mockImplementation(planner);
  take.mockReset().mockResolvedValue(true);
  byHand.mockReset().mockResolvedValue(true);
  root = createRoot(document.body.appendChild(document.createElement('div')));
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('asks one new route by itself once you are off, and goes on on it', async () => {
  await show();
  expect(net.turns).toHaveBeenCalledTimes(1);
  expect(net.turns.mock.calls[0][0][0]).toEqual(at(1080, 0));
  expect(take).toHaveBeenCalledTimes(1);
  expect(take.mock.calls[0][0].sameM).toBe(1000);
  expect(seen.taken?.before).toBe(line);
  // It still says off for some seconds: that is no reason to ask again.
  await show({ ...at(1090, 0) }, { line: take.mock.calls[0][0].line });
  expect(net.turns).toHaveBeenCalledTimes(1);
});

it('asks nothing on the route, beside it, with the setting off, in an older app, with an unsure place or without a network', async () => {
  await show({ phase: 'on' });
  await show({ ...at(1020, 200) });
  // The wrong way round you are on the line itself.
  await show({ ...at(700, 0), backwards: true });
  await show({}, { wanted: false });
  await show({}, { can: false });
  await show({ accuracyM: 80 });
  await show({ lat: undefined, lon: undefined });
  net.offline = true;
  await show();
  expect(net.turns).not.toHaveBeenCalled();
  net.offline = false;
  await show();
  expect(net.turns).toHaveBeenCalledTimes(1);
});

it('asks without a network when the phone itself knows the ways here', async () => {
  net.offline = true;
  net.phone = true;
  await show();
  expect(net.turns).toHaveBeenCalled();
});

it('leaves a busy service alone for a while, and one that shut us out longer each time', async () => {
  net.turns.mockResolvedValue({ ok: false, reason: 'busy' });
  await show();
  await show({ ...at(1100, 0) });
  expect(net.turns).toHaveBeenCalledTimes(1);
  net.turns.mockResolvedValue({ ok: false, reason: 'busy', shut: true });
  vi.setSystemTime(Date.now() + 31_000);
  await show({ ...at(1120, 0) });
  expect(net.turns).toHaveBeenCalledTimes(2);
  // Being back on the route does not shorten it.
  await show({ phase: 'on', ...at(1000, 100) });
  vi.setSystemTime(Date.now() + 110_000);
  await show({ ...at(1140, 0) });
  expect(net.turns).toHaveBeenCalledTimes(2);
  vi.setSystemTime(Date.now() + 11_000);
  await show({ ...at(1150, 0) });
  expect(net.turns).toHaveBeenCalledTimes(3);
  vi.setSystemTime(Date.now() + 230_000);
  await show({ ...at(1160, 0) });
  expect(net.turns).toHaveBeenCalledTimes(3);
  net.turns.mockImplementation(planner);
  vi.setSystemTime(Date.now() + 11_000);
  await show({ ...at(1170, 0) });
  expect(net.turns).toHaveBeenCalledTimes(4);
  expect(take).toHaveBeenCalledTimes(1);
});

it('a tap during the wait asks once, and makes the wait neither shorter nor longer', async () => {
  net.turns.mockResolvedValue({ ok: false, reason: 'busy', shut: true });
  await show();
  await act(async () => seen.toStart());
  expect(net.turns).toHaveBeenCalledTimes(2);
  net.turns.mockResolvedValue({ ok: false, reason: 'busy' });
  await act(async () => seen.toStart());
  expect(net.turns).toHaveBeenCalledTimes(3);
  vi.setSystemTime(Date.now() + 110_000);
  await show({ ...at(1100, 0) });
  expect(net.turns).toHaveBeenCalledTimes(3);
  vi.setSystemTime(Date.now() + 11_000);
  await show({ ...at(1110, 0) });
  expect(net.turns).toHaveBeenCalledTimes(4);
});

it('takes nothing when you came back while it searched, or when the phone refuses', async () => {
  let answer: (a: unknown) => void = () => undefined;
  net.turns.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
  await show();
  expect(seen.busy).toBe(true);
  await show({ phase: 'on', ...at(1000, 100) });
  await act(async () => answer(await planner([at(1080, 0), at(1000, 200)])));
  expect(take).not.toHaveBeenCalled();
  expect(seen.busy).toBe(false);
  take.mockResolvedValue(false);
  net.turns.mockImplementation(planner);
  vi.setSystemTime(Date.now() + 31_000);
  await show();
  expect(take).toHaveBeenCalledTimes(1);
  expect(seen.taken).toBeUndefined();
});

it('gives your old route back on a tap, and then leaves you to it until you are on it', async () => {
  await show();
  const made = take.mock.calls[0][0].line;
  await show({ phase: 'on' }, { line: made });
  await act(async () => seen.toOld());
  expect(byHand.mock.calls[0][0]).toEqual({ line, sameM: 1000 });
  expect(seen.taken).toBeUndefined();
  vi.setSystemTime(Date.now() + 60_000);
  // First the phone waits and says nothing, then it says off.
  await show({ phase: 'on' });
  await show();
  expect(net.turns).toHaveBeenCalledTimes(1);
  await show({ phase: 'on', ...at(1000, 100), alongM: 1100 });
  await show({ ...at(1080, 200), alongM: 1100 });
  expect(net.turns).toHaveBeenCalledTimes(2);
});

it('goes to the start on a tap, and says so when that does not work', async () => {
  await show();
  net.turns.mockResolvedValueOnce({ ok: false, reason: 'none' });
  await act(async () => seen.toStart());
  expect(seen.failed).toBe(true);
  net.turns.mockImplementation(async (vias: { lat: number; lon: number }[]) => ({ ok: true, line: { points: vias, hints: [] } }));
  await act(async () => seen.toStart());
  expect(net.turns.mock.calls.at(-1)![0][1]).toMatchObject(at(0, 0));
  expect(seen.failed).toBe(false);
  expect(seen.taken?.home).toBe(true);
});

it('stops offering your old route after two minutes', async () => {
  await show();
  await act(async () => vi.advanceTimersByTime(121_000));
  expect(seen.taken).toBeUndefined();
});

it('two new routes in a row: the old one is still your own', async () => {
  await show();
  const first = take.mock.calls[0][0].line;
  vi.setSystemTime(Date.now() + 26_000);
  await show({ ...at(1160, 0), alongM: 1000 }, { line: first });
  vi.setSystemTime(Date.now() + 26_000);
  await show({ ...at(1240, -60), alongM: 1000 }, { line: first });
  expect(take).toHaveBeenCalledTimes(2);
  await act(async () => seen.toOld());
  expect(byHand.mock.calls[0][0]).toEqual({ line, sameM: 1000 });
});

it('takes no answer for a place you are long gone from, and asks again from where you are', async () => {
  let answer: (a: unknown) => void = () => undefined;
  net.turns.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
  await show();
  await show({ phase: 'on', ...at(1000, 1000), alongM: 2000 });
  await show({ ...at(900, 1080), alongM: 2000 });
  await act(async () => answer(await planner([at(1080, 0), at(1000, 200)])));
  expect(take).not.toHaveBeenCalled();
  await show({ ...at(899, 1080), alongM: 2000 });
  expect(net.turns.mock.calls.at(-1)![0][0]).toEqual(at(899, 1080));
  expect(take.mock.calls[0][0].sameM).toBe(2000);
});

it('asks less and less often when nothing brings you back on a route', async () => {
  net.turns.mockResolvedValue({ ok: false, reason: 'none' });
  for (let sec = 0; sec < 1800; sec += 10) {
    vi.setSystemTime(Date.now() + 10_000);
    await show({ ...at(1080 + sec, 0) });
  }
  expect(net.turns.mock.calls.length).toBeLessThan(40);
});

it('a busy service stays alone also when you are back on the route for a moment', async () => {
  net.turns.mockResolvedValue({ ok: false, reason: 'busy' });
  await show();
  await show({ phase: 'on', ...at(1000, 20) });
  await show({ ...at(1090, 0) });
  expect(net.turns).toHaveBeenCalledTimes(1);
});

it('is calm only until you should have turned onto the new route', async () => {
  await show();
  expect(seen.turning).toBe(true);
  await act(async () => vi.advanceTimersByTime(26_000));
  expect(seen.turning).toBe(false);
  expect(seen.taken).toBeDefined();
});

// As the planner, but over a far point first, so that the way is about `m` metres longer.
const over = (m: number): typeof planner => async ([from, to]) => {
  const { line: straight } = await planner([from, to]);
  return { ok: true, line: { points: [from, { lat: from.lat - (m / 2) * M, lon: from.lon }, ...straight.points], hints: [] } };
};

it('a long way round is compared with places further on, and the one that adds least is taken without a word', async () => {
  net.turns.mockImplementationOnce(over(2000)).mockImplementationOnce(over(1500));
  await show();
  expect(net.turns).toHaveBeenCalledTimes(3);
  const places = net.turns.mock.calls.map(([[, to]]) => JSON.stringify(to));
  expect(new Set(places).size).toBe(3);
  expect(take).toHaveBeenCalledTimes(1);
  expect(take.mock.calls[0][0].longM).toBeUndefined();
  expect(seen.taken!.extraM).toBeLessThan(500);
});

it('when every way is long it takes the least long one and says so; the short way home does not win from your training', async () => {
  let n = 0;
  net.turns.mockImplementation((points: { lat: number; lon: number }[]) => (Math.abs(points[1].lat - 54) < 1e-9 && Math.abs(points[1].lon - 4) < 1e-9 ? planner(points) : over([3000, 1200, 2500, 2800][n++] ?? 2800)(points)));
  const long = { points: path([0, 0], [6000, 0], [6000, 6000], [0, 6000], [0, 0]), hints: [] } as TurnLine;
  await show(at(1080, -600), { line: long });
  expect(net.turns.mock.calls.length).toBeGreaterThan(3);
  expect(net.turns.mock.calls.length).toBeLessThanOrEqual(5);
  expect(take.mock.calls[0][0].longM).toBeGreaterThan(500);
  expect(seen.taken!.extraM).toBeGreaterThan(500);
  expect(seen.taken!.extraM).toBeLessThan(1500);
});

it('comparing stops in time, and at a refusal, with the best so far', async () => {
  net.turns.mockImplementation(async (points: { lat: number; lon: number }[]) => {
    vi.setSystemTime(Date.now() + 5_000);
    return over(2000)(points);
  });
  await show();
  expect(net.turns).toHaveBeenCalledTimes(2);
  expect(net.turns.mock.calls[1][1].timeoutMs).toBeLessThan(5_000);
  expect(take).toHaveBeenCalledTimes(1);
  take.mockClear();
  net.turns.mockReset().mockImplementationOnce(over(2000)).mockResolvedValue({ ok: false, reason: 'busy', shut: true });
  vi.setSystemTime(Date.now() + 400_000);
  await show({ ...at(1300, 0) });
  expect(net.turns).toHaveBeenCalledTimes(2);
  expect(take.mock.calls[0][0].longM).toBeGreaterThan(500);
});

it('the way home and a large cut never win from a long way round, and home stays the way out when nothing else answers', async () => {
  const home = (to: { lat: number; lon: number }) => Math.abs(to.lat - 54) < 1e-9 && Math.abs(to.lon - 4) < 1e-9;
  // Three km still to go; home is some 1.9 km shorter.
  net.turns.mockImplementation((points: { lat: number; lon: number }[]) => (home(points[1]) ? planner(points) : over(1800)(points)));
  await show();
  expect(net.turns.mock.calls.some(([[, to]]) => home(to))).toBe(false);
  expect(take.mock.calls[0][0].longM).toBeGreaterThan(500);
  take.mockClear();
  net.turns.mockReset().mockImplementation(async (points: { lat: number; lon: number }[]) => (home(points[1]) ? planner(points) : { ok: false, reason: 'none' }));
  vi.setSystemTime(Date.now() + 400_000);
  await show({ ...at(1300, 0) });
  expect(take.mock.calls[0][0].extraM).toBeLessThan(-1000);
});

it('turns back when every way on is a long one, and says how far that is', async () => {
  // Missed the turn at 1000 m and ran 200 m on. Only the way back is short.
  net.turns.mockImplementation(async (points: { lat: number; lon: number }[]) => {
    const back = points[1].lat < 54 + 200 * M && points[1].lon > 4 + 900 * LON;
    return back ? { ok: true, line: { points: [points[0], at(1000, 0), points[1]], hints: [] } } : over(3000)(points);
  });
  await show(at(1200, 0));
  const route = take.mock.calls[0][0];
  expect(route.backM).toBeGreaterThan(190);
  expect(route.backM).toBeLessThan(210);
  expect(route.longM).toBeUndefined();
});
