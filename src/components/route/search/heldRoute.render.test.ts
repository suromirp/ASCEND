// @vitest-environment happy-dom
// The better route through the real hook, with a made-up planner: it takes the place of a first one you left alone, and
// every way of using or changing the first one keeps that one on the screen.
import { act, createElement, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { RouteProposal, RouteStyle } from '../../../models/route';

const { templates, program } = buildDefaultProgramData();
const template = templates.find((t) => t.id === 'tpl_easy_run')!;
const app = { settings: { homeLocation: { name: '', lat: 50, lon: 5 }, routeStart: 'approx' }, program, sessionLogs: [], plannedSessions: [], updateSettings: async () => undefined, weather: {}, templates };
const planner = vi.hoisted(() => ({ end: () => undefined as void }));

vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => app }));
vi.mock('../useGuideSpots', () => ({ useGuideSpots: () => ({ status: 'ready', spots: [], own: [] }) }));
vi.mock('../../running/useAscentAsks', () => ({ useAscentAsks: () => ({}) }));
vi.mock('../../../integrations/mapLibre', () => ({ loadMapLibre: async () => undefined }));
vi.mock('../../../storage/route/places', () => ({ readPlaceStore: async () => ({ ok: true, places: [], routes: [] }) }));
vi.mock('../../../storage/route/routeStart', () => ({ getRouteStartPoint: async () => undefined, locateStartHere: async () => ({ ok: false, reason: 'timeout' }), START_LOCATE_LIMIT_MS: 1 }));
vi.mock('../../../storage/route/routeProposal', () => ({
  PROPOSAL_LIMIT_MS: 1000,
  hasRouteConsent: async () => true,
  grantRouteConsent: async () => undefined,
  // The first answer shows at once; the search ends when the test says so, with a better one.
  findRoutes: (_at: unknown, _target: unknown, options: { onPartial: (plans: unknown) => void }) => new Promise((done) => {
    options.onPartial(first);
    planner.end = () => done({ kind: 'plans', plans: { ...first, better: { style: 'adventure', proposal: loop('adventure', BETTER) } } });
  }),
  findOtherLoop: async () => ({ ok: false, reason: 'nothing' }),
}));

import { useRouteSearch } from './useRouteSearch';
import { forgetSearches } from '../../../storage/route/searchMemory';

const FIRST = 7_000;
const BETTER = 5_500;
function loop(style: RouteStyle, distanceM: number): RouteProposal {
  const points = Array.from({ length: 5 }, (_, i) => ({ lat: 50 + (i % 4) * 0.004 * (distanceM / FIRST), lon: 5 + ((i * 2) % 4) * 0.004, ele: 20 }));
  return { style, source: 'brouter', points, distanceM, ascentM: 0, repeatedShare: 0 };
}
const first = { adventure: { ok: true, proposal: loop('adventure', FIRST) }, simple: { ok: true, proposal: loop('simple', FIRST) }, shown: 'adventure' };

let root: Root;
let model: ReturnType<typeof useRouteSearch>;
function Probe() {
  const hook = useRouteSearch({ template, date: '2026-12-28' });
  useEffect(() => { model = hook; });
  return null;
}
const settle = () => act(async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); });
const shown = () => (model.pickedOutcome?.ok ? model.pickedOutcome.proposal.distanceM : undefined);

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  forgetSearches();
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
  act(() => root.render(createElement(Probe)));
  await settle();
  expect(shown()).toBe(FIRST);
});
afterEach(() => { act(() => root.unmount()); vi.unstubAllGlobals(); });

describe('at the end of the search', () => {
  it('the better route takes the place of a first one you left alone', async () => {
    await act(async () => planner.end());
    await settle();
    expect(shown()).toBe(BETTER);
    expect(model.swapped).toBe(true);
    expect(model.takeBetter).toBeUndefined();
  });
  it.each([
    ['used (sent, saved or run)', () => model.hold!()],
    ['chosen on the map or in the list', () => model.setChosen('adventure')],
  ])('a first one you %s stays, and the better one is offered', async (_, touch) => {
    await act(async () => touch());
    await act(async () => planner.end());
    await settle();
    expect(shown()).toBe(FIRST);
    expect(model.swapped).toBeUndefined();
    await act(async () => model.takeBetter!());
    expect(shown()).toBe(BETTER);
  });
});
