// @vitest-environment happy-dom
// One run of the search: from memory without a call, "Opnieuw" past the memory for that search only, and nothing left
// of a search that was abandoned.
import { act, createElement, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RoutePlans } from '../../../engine/route/planner/planInput';
import type { SearchRunInput } from './useSearchRun';

const net = vi.hoisted(() => ({ calls: [] as { lat: number; partial: (p: unknown) => void; done: (r: unknown) => void }[] }));
vi.mock('../../../integrations/mapLibre', () => ({ loadMapLibre: async () => undefined }));
vi.mock('../../../storage/route/routeProposal', () => ({
  findRoutes: (at: { lat: number }, _t: unknown, o: { onPartial: (p: unknown) => void }) => new Promise((done) => { net.calls.push({ lat: at.lat, partial: o.onPartial, done }); }),
}));

import { useSearchRun } from './useSearchRun';
import { forgetSearches, keepSearch, wakeSearches } from '../../../storage/route/searchMemory';

const plans = (name: string): RoutePlans => ({ simple: { ok: false, reason: 'nothing' }, adventure: { ok: true, proposal: { style: 'adventure', source: 'brouter', points: [{ lat: 0, lon: 0 }], distanceM: 1, ascentM: 0, repeatedShare: 0 } }, shown: 'adventure', ...{ name } });
const dispatch = vi.fn();
const base = (at: number, attempt = 0): SearchRunInput => ({ may: true, key: `${attempt}|${at}`, keyNow: { current: '' }, dispatch, attempt, choice: 'here', question: 'q', lat: at, lon: 5, exactLat: undefined, exactLon: undefined, terrainLat: undefined, terrainLon: undefined, target: { distanceKm: 7, ascentM: 0 }, named: 'adventure', held: false, options: {} });

let root: Root;
let seen: ReturnType<typeof useSearchRun>;
function Probe({ input }: { input: SearchRunInput }) {
  const run = useSearchRun(input);
  useEffect(() => { seen = run; });
  return null;
}
const run = async (input: SearchRunInput) => { await act(async () => root.render(createElement(Probe, { input }))); };

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  net.calls = [];
  dispatch.mockClear();
  // The kept loops were read, as after the first moment of a visit (useSearchWake.render.test.ts has that moment).
  await forgetSearches();
  await wakeSearches();
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
});
afterEach(() => { act(() => root.unmount()); vi.unstubAllGlobals(); });

describe('one run of the search', () => {
  it('a place seen before answers without a call', async () => {
    keepSearch('q', { lat: 50, lon: 5 }, plans('a'));
    await run(base(50));
    expect(net.calls).toHaveLength(0);
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'answer', key: '0|50' }));
  });
  it('"Opnieuw" asks again, and another place after it still comes from memory', async () => {
    keepSearch('q', { lat: 50, lon: 5 }, plans('a'));
    keepSearch('q', { lat: 51, lon: 5 }, plans('b'));
    await run(base(50, 1));
    expect(net.calls).toHaveLength(1);
    await act(async () => net.calls[0].done({ kind: 'plans', plans: plans('new') }));
    await run(base(51, 1));
    expect(net.calls).toHaveLength(1);
    expect(dispatch).toHaveBeenLastCalledWith(expect.objectContaining({ key: '1|51' }));
    // The answer of the search asked anew is kept, and coming back to that same search does not drop it.
    await run(base(50, 1));
    await run(base(51, 1));
    await run(base(50));
    expect(net.calls).toHaveLength(2);
    expect(dispatch).toHaveBeenLastCalledWith(expect.objectContaining({ key: '0|50', answer: { kind: 'plans', plans: plans('new') } }));
  });
  it('a retry of your position that another choice overtakes does not ask that place anew', async () => {
    keepSearch('q', { lat: 51, lon: 5 }, plans('b'));
    // "Opnieuw" for the position: nothing may be searched yet. Then a tap on another place.
    await run({ ...base(50, 1), may: false });
    await run({ ...base(51, 1), choice: 'home' });
    expect(net.calls).toHaveLength(0);
  });
  it('coming back to an abandoned search shows nothing of its early loop', async () => {
    await run(base(50));
    await act(async () => net.calls[0].partial(plans('early')));
    expect(seen.plans).toBeDefined();
    await run(base(51));
    await run(base(50));
    expect(seen.plans).toBeUndefined();
    expect(net.calls).toHaveLength(3);
  });

  // The first loop takes 52 minutes, the one the search ends with fits.
  const ends = (): RoutePlans => ({ ...plans('end'), better: { style: 'adventure', proposal: { style: 'adventure', source: 'brouter', points: [{ lat: 0, lon: 1 }], distanceM: 2, ascentM: 0, repeatedShare: 0 } } });
  const answered = () => (dispatch.mock.lastCall![0] as { answer: { plans: RoutePlans } }).answer.plans;
  const length = (p: RoutePlans) => (p.adventure.ok ? p.adventure.proposal.distanceM : 0);
  it('a better loop takes the place of an untouched one, without a question', async () => {
    await run(base(50));
    await act(async () => net.calls[0].done({ kind: 'plans', plans: ends() }));
    expect(length(answered())).toBe(2);
    expect(answered().better).toBeUndefined();
    expect(seen.swapped).toBe(true);
  });
  it('a loop you did something with while the search ran stays, and the better one is offered', async () => {
    const input = base(50);
    await run(input);
    await run({ ...input, held: true });
    await act(async () => net.calls[0].done({ kind: 'plans', plans: ends() }));
    expect(length(answered())).toBe(1);
    expect(answered().better).toBeDefined();
    expect(seen.swapped).toBeUndefined();
  });
  it('a next visit opens on the better loop, also after you kept the first', async () => {
    await run({ ...base(50), held: true });
    await act(async () => net.calls[0].done({ kind: 'plans', plans: ends() }));
    await run(base(51));
    dispatch.mockClear();
    await run(base(50));
    expect(net.calls).toHaveLength(2);
    expect(length(answered())).toBe(2);
    expect(answered().better).toBeUndefined();
  });
});
