// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const net = vi.hoisted(() => ({ turns: vi.fn(), rings: vi.fn() }));
vi.mock('../integrations/brouter', () => ({ brouterTurns: net.turns }));
vi.mock('../integrations/valhalla', () => ({ valhallaTurns: async () => ({ ok: false, reason: 'busy', shut: true }), valhallaPaths: async () => ({ ok: false, reason: 'none' }) }));
vi.mock('../integrations/overpass', () => ({ fetchRoundabouts: net.rings }));
vi.mock('../integrations/routing', () => ({ isOffline: () => false, routeGate: async (job: () => unknown, skip?: () => unknown) => skip?.() ?? job() }));
const { followTurns, useTurnsAhead } = await import('./routeTurns');
vi.mock('./useAppData', () => ({ useAppData: () => ({ settings: {} }) }));
const { TurnsAhead } = await import('../components/route/guide/TurnsAhead');
const { foundTurns, keepFoundTurns } = await import('../storage/route/foundTurns');

const M = 1 / 111_195;
const at = (e: number, n: number) => ({ lat: 54 + n * M, lon: 4 + (e * M) / Math.cos((54 * Math.PI) / 180) });
const loop = [at(0, 0), at(500, 0), at(500, 500), at(0, 500), at(0, 0)];
const other = loop.map((p) => ({ ...p, lat: p.lat + 0.01 }));
const found = (points: typeof loop) => ({ ok: true, line: { points, hints: [{ at: 1, kind: 'turn', side: 'left', angle: -90 }] } });
let now = Date.parse('2026-01-01T12:00:00Z');
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // An hour later for every test, so that a refusal is long ago.
  now += 3_600_000;
  vi.useFakeTimers({ now });
  localStorage.clear();
  net.turns.mockReset().mockImplementation(async (vias: typeof loop) => found(vias[0].lat === loop[0].lat ? loop : other));
  net.rings.mockReset().mockResolvedValue([]);
});
afterEach(async () => {
  await vi.advanceTimersByTimeAsync(80_000);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('one search for a route', () => {
  it('tells the steps, then the answer, and keeps it', async () => {
    const heard = vi.fn();
    followTurns(loop, true, heard);
    await pass(10);
    expect(heard.mock.calls.map(([step, answer]) => [step, answer?.ok])).toEqual([['turns', undefined], ['roundabouts', undefined], ['roundabouts', true]]);
    expect(foundTurns(loop)?.whole).toBe(true);
  });

  it('is taken over by the start of the run without asking twice', async () => {
    let answer: (v: unknown) => void = () => undefined;
    net.turns.mockImplementation(() => new Promise((resolve) => { answer = resolve; }));
    const leave = followTurns(loop, true, vi.fn());
    await pass(10);
    leave();
    const start = vi.fn();
    followTurns(loop, true, start);
    await pass(3_000);
    answer(found(loop));
    await pass(10);
    expect(net.turns).toHaveBeenCalledTimes(1);
    expect(start).toHaveBeenLastCalledWith('roundabouts', expect.objectContaining({ ok: true }));
  });

  it('asks nothing more once everyone left', async () => {
    net.turns.mockResolvedValue({ ok: false, reason: 'busy' });
    followTurns(loop, true, vi.fn())();
    await pass(60_000);
    expect(net.turns).toHaveBeenCalledTimes(1);
  });

  it('says that it tries again, and a new try after a failure is a new search', async () => {
    net.turns.mockResolvedValue({ ok: false, reason: 'busy' });
    const heard = vi.fn();
    followTurns(loop, true, heard);
    await pass(30_000);
    expect(heard).toHaveBeenCalledWith('again', undefined);
    expect(heard).toHaveBeenLastCalledWith('again', { ok: false, reason: 'busy' });
    net.turns.mockResolvedValue(found(loop));
    const next = vi.fn();
    followTurns(loop, true, next);
    await pass(10);
    expect(next).toHaveBeenLastCalledWith('roundabouts', expect.objectContaining({ ok: true }));
  });

  it('asks only for the roundabouts when the turns are there, and starts without them when that takes long', async () => {
    const { line } = found(loop);
    keepFoundTurns(loop, line as never, false);
    net.rings.mockReturnValue(new Promise(() => undefined));
    const heard = vi.fn();
    followTurns(loop, true, heard);
    await pass(5_900);
    expect(heard.mock.calls).toEqual([['roundabouts']]);
    await pass(200);
    expect(heard).toHaveBeenLastCalledWith('roundabouts', expect.objectContaining({ ok: true }));
    expect(net.turns).not.toHaveBeenCalled();
  });
});

it('sends nothing more after the time limit, with the screen still open', async () => {
  net.turns.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve({ ok: false, reason: 'busy' }), 40_000)));
  const heard = vi.fn();
  followTurns(loop, true, heard);
  await pass(76_000);
  expect(heard).toHaveBeenLastCalledWith('again', { ok: false, reason: 'busy' });
  const asked = net.turns.mock.calls.length;
  await pass(200_000);
  expect(net.turns).toHaveBeenCalledTimes(asked);
});

describe('ahead of the run', () => {
  const Look = ({ points }: { points: typeof loop }) => {
    useTurnsAhead(points, true);
    return null;
  };

  it('fetches the route you stay at, not the ones you pass', async () => {
    const root = createRoot(document.createElement('div'));
    await act(async () => root.render(createElement(Look, { points: other })));
    await pass(1_000);
    await act(async () => root.render(createElement(Look, { points: loop })));
    await pass(1_000);
    // The same route as a new list goes on counting.
    await act(async () => root.render(createElement(Look, { points: [...loop] })));
    await pass(1_100);
    expect(net.turns).toHaveBeenCalledTimes(1);
    expect(foundTurns(loop)?.whole).toBe(true);
    expect(foundTurns(other)).toBeUndefined();
    await act(async () => root.unmount());
  });

  it('waits while the search for routes still runs, also with a first loop on the screen', async () => {
    const root = createRoot(document.createElement('div'));
    const show = (search: object) => act(async () => root.render(createElement(TurnsAhead, { points: loop, search: { stage: 'plans', more: false, other: { busy: false }, ...search } as never })));
    for (const busy of [{ stage: 'searching' }, { more: true }, { other: { busy: true } }]) {
      await show(busy);
      await pass(5_000);
    }
    expect(net.turns).not.toHaveBeenCalled();
    await show({});
    await pass(2_100);
    expect(net.turns).toHaveBeenCalledTimes(1);
    await act(async () => root.unmount());
  });

  it('leaves a busy planner alone for a minute, but the start of the run may ask', async () => {
    net.turns.mockResolvedValue({ ok: false, reason: 'busy', shut: true });
    followTurns(loop, true, vi.fn());
    await pass(100);
    net.turns.mockClear();
    const root = createRoot(document.createElement('div'));
    await act(async () => root.render(createElement(Look, { points: other })));
    await pass(5_000);
    expect(net.turns).not.toHaveBeenCalled();
    followTurns(other, true, vi.fn());
    await pass(100);
    expect(net.turns).toHaveBeenCalled();
    await act(async () => root.unmount());
  });

  it('asks nothing for a route that is there already', async () => {
    keepFoundTurns(loop, found(loop).line as never);
    const root = createRoot(document.createElement('div'));
    await act(async () => root.render(createElement(Look, { points: loop })));
    await pass(5_000);
    expect(net.turns).not.toHaveBeenCalled();
    expect(net.rings).not.toHaveBeenCalled();
    await act(async () => root.unmount());
  });
});
