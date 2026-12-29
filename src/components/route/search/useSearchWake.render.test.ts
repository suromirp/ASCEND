// @vitest-environment happy-dom
// The first moment of a visit: no search starts before the loops kept from earlier days were read, so a place you
// know opens without a call.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RoutePlans } from '../../../engine/route/planner/planInput';
import type { SearchRunInput } from './useSearchRun';

const net = vi.hoisted(() => ({ calls: 0 }));
const kept = vi.hoisted(() => ({ awake: false, plans: undefined as unknown, read: () => undefined as void }));
vi.mock('../../../integrations/mapLibre', () => ({ loadMapLibre: async () => undefined }));
vi.mock('../../../storage/route/routeProposal', () => ({
  findRoutes: () => new Promise(() => { net.calls += 1; }),
}));
vi.mock('../../../storage/route/searchMemory', () => ({
  searchesAwake: () => kept.awake,
  wakeSearches: () => new Promise<void>((done) => { kept.read = () => { kept.awake = true; done(); }; }),
  rememberedPlans: () => (kept.awake ? kept.plans : undefined),
  keepSearch: () => undefined,
  dropSearch: () => undefined,
}));

import { useSearchRun } from './useSearchRun';

const plans: RoutePlans = { simple: { ok: false, reason: 'nothing' }, adventure: { ok: true, proposal: { style: 'adventure', source: 'brouter', points: [{ lat: 0, lon: 0 }], distanceM: 1, ascentM: 0, repeatedShare: 0 } } };
const dispatch = vi.fn();
const input: SearchRunInput = { may: true, key: '0|50', keyNow: { current: '' }, dispatch, attempt: 0, choice: 'here', question: 'q', lat: 50, lon: 5, exactLat: undefined, exactLon: undefined, terrainLat: undefined, terrainLon: undefined, target: { distanceKm: 7, ascentM: 0 }, named: 'adventure', held: false, options: {} };

let root: Root;
function Probe() {
  useSearchRun(input);
  return null;
}
const render = async () => { await act(async () => root.render(createElement(Probe))); };

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  net.calls = 0;
  kept.awake = false;
  kept.plans = undefined;
  dispatch.mockClear();
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
});
afterEach(() => { act(() => root.unmount()); vi.unstubAllGlobals(); });

describe('the first search of a visit', () => {
  it('waits for the kept loops, and a place you know then opens without a call', async () => {
    kept.plans = plans;
    await render();
    expect(net.calls).toBe(0);
    expect(dispatch).not.toHaveBeenCalled();
    await act(async () => kept.read());
    expect(net.calls).toBe(0);
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'answer', key: '0|50', answer: { kind: 'plans', plans } }));
  });
  it('searches as soon as they were read and this place is not among them', async () => {
    await render();
    expect(net.calls).toBe(0);
    await act(async () => kept.read());
    expect(net.calls).toBe(1);
  });
});
