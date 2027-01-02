// @vitest-environment happy-dom
import { act, createElement, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GuidedState } from '../../../integrations/routeCues';
import type { TurnLine } from '../../../models/turnCue';

const net = vi.hoisted(() => ({ turns: vi.fn() }));
vi.mock('../../../integrations/brouter', () => ({ brouterTurns: net.turns }));
vi.mock('../../../integrations/routing', () => ({ isOffline: () => navigator.onLine === false, routeGate: (job: () => unknown) => job() }));
const { useOtherWays } = await import('./useOtherWays');

const M = 1 / 111_195;
const LON = M / Math.cos((54 * Math.PI) / 180);
const at = (e: number, n: number) => ({ lat: 54 + n * M, lon: 4 + e * LON });
const path = (...c: [number, number][]) => c.flatMap(([e, n], i) => (i === 0 ? [at(e, n)] : Array.from({ length: 10 }, (_, k) => at(c[i - 1][0] + ((e - c[i - 1][0]) * (k + 1)) / 10, c[i - 1][1] + ((n - c[i - 1][1]) * (k + 1)) / 10))));
const line = { points: path([0, 0], [1000, 0], [1000, 1000], [0, 1000], [0, 0]), hints: [10, 20].map((i) => ({ at: i, kind: 'turn', side: 'left', angle: -90 })) } as TurnLine;
const WAY = { ok: true, line: { points: path([900, 0], [1200, 0], [1200, 600], [1000, 600], [1000, 700]), hints: [] } };
const NONE = { ok: false, reason: 'none' };

let root: Root;
let seen: ReturnType<typeof useOtherWays>;
const take = vi.fn();
function Probe({ line, state, on }: { line: TurnLine; state: GuidedState; on: boolean }) {
  const now = useOtherWays(line, 4000, state, on, true, take);
  useEffect(() => {
    seen = now;
  });
  return null;
}
const show = (alongM: number, options: { on?: boolean; phase?: GuidedState['phase']; line?: TurnLine } = {}) =>
  act(async () => root.render(createElement(Probe, { line: options.line ?? line, on: options.on ?? true, state: { phase: options.phase ?? 'on', found: true, alongM } })));

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  net.turns.mockReset().mockResolvedValue(NONE);
  take.mockReset().mockResolvedValue(true);
  root = createRoot(document.body.appendChild(document.createElement('div')));
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('asks once per crossing, and shows a way until you are past it', async () => {
  net.turns.mockResolvedValueOnce(WAY);
  await show(700);
  await show(760);
  expect(net.turns).toHaveBeenCalledTimes(2);
  expect(seen.ways.map((w) => w.minutes)).toEqual([2]);
  await show(1100);
  expect(seen.ways).toEqual([]);
  expect(net.turns).toHaveBeenCalledTimes(2);
});

it('asks nothing off the route, without the app version for it, or without a network', async () => {
  await show(700, { phase: 'off' });
  await show(700, { on: false });
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValueOnce(false);
  await show(700);
  expect(net.turns).not.toHaveBeenCalled();
});

it('leaves a busy service alone for a minute', async () => {
  vi.useFakeTimers();
  net.turns.mockResolvedValue({ ok: false, reason: 'busy' });
  await show(600);
  await show(700);
  expect(net.turns).toHaveBeenCalledTimes(1);
  vi.setSystemTime(Date.now() + 61_000);
  await show(730);
  expect(net.turns).toHaveBeenCalledTimes(2);
});

it('after a tap your old route is the other way there', async () => {
  net.turns.mockResolvedValueOnce(WAY);
  await show(700);
  const way = seen.ways[0];
  await act(async () => seen.choose(way));
  expect(take).toHaveBeenCalledWith(way, expect.any(Function));
  await show(720, { line: way.line });
  expect(seen.ways.map((w) => [w.line === line, w.minutes])).toEqual([[true, -2]]);
});

it('says so when the phone stays on the old route, but not when you did not unlock', async () => {
  net.turns.mockResolvedValueOnce(WAY);
  await show(700);
  take.mockResolvedValue(undefined);
  await act(async () => seen.choose(seen.ways[0]));
  expect(seen.refused).toBeUndefined();
  take.mockResolvedValue(false);
  await act(async () => seen.choose(seen.ways[0]));
  expect(seen.refused).toBe('stayed');
  expect(seen.ways).toHaveLength(1);
});

it('keeps one function for the labels, and tells after the unlocking whether you are still in time', async () => {
  net.turns.mockResolvedValueOnce(WAY);
  await show(700);
  const { choose, ways } = seen;
  let inTime: () => boolean = () => true;
  let done: (taken: undefined) => void = () => undefined;
  take.mockImplementation((_way: unknown, check: () => boolean) => { inTime = check; return new Promise((resolve) => { done = resolve; }); });
  await act(async () => void choose(ways[0]));
  await act(async () => void choose(ways[0]));
  expect(take).toHaveBeenCalledTimes(1);
  expect(inTime()).toBe(true);
  await show(1100);
  expect(seen.choose).toBe(choose);
  expect(inTime()).toBe(false);
  await act(async () => done(undefined));
  expect(seen.refused).toBe('passed');
});

it('does not ask again in this run once the service shut us out', async () => {
  vi.useFakeTimers();
  net.turns.mockResolvedValue({ ok: false, reason: 'busy', shut: true });
  await show(600);
  vi.setSystemTime(Date.now() + 3_600_000);
  await show(700);
  expect(net.turns).toHaveBeenCalledTimes(1);
});
