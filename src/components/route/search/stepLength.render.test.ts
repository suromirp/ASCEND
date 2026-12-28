// @vitest-environment happy-dom
// Langer and Korter through the real hook, with a made-up planner: every tap ends in a loop that is really longer or
// shorter, or in a line.
import { act, createElement, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { RouteProposal, RouteStyle, RouteTarget } from '../../../models/route';

const { templates, program } = buildDefaultProgramData();
const template = templates.find((t) => t.id === 'tpl_easy_run')!;
const settings = { homeLocation: { name: '', lat: 50, lon: 5 }, routeStart: 'approx' };
const app = { settings, program, sessionLogs: [], plannedSessions: [], updateSettings: async () => undefined, weather: {}, templates };
// The flat length of each loop for the length asked, in shares of the training, and which way it climbs.
type Sizes = Record<RouteStyle, number | undefined>;
const planner = vi.hoisted(() => ({ loops: (_askedShare: number): Sizes => ({ adventure: 1, simple: 1 }), climb: false, other: 1, searches: 0, own: 0 }));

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
  findRoutes: async (_at: unknown, target: RouteTarget) => {
    planner.searches++;
    const asked = target.run?.flatKm ?? target.distanceKm;
    if (!planner.own) planner.own = asked;
    const sizes = planner.loops(asked / planner.own);
    const of = (style: RouteStyle) => { const s = sizes[style]; return s === undefined ? { ok: false, reason: 'nothing' } : { ok: true, proposal: loop(style, s) }; };
    return { kind: 'plans', plans: { simple: of('simple'), adventure: of('adventure') } };
  },
  findOtherLoop: async () => ({ ok: true, proposal: loop('adventure', planner.other) }),
}));

import { useRouteSearch } from './useRouteSearch';
import { forgetSearches } from '../../../storage/route/searchMemory';

// A square with one hill that is steeper on one side, so turned round it climbs a little differently.
function loop(style: RouteStyle, share: number): RouteProposal {
  const eles = planner.climb ? [20, 23, 24.5, 31, 26, 20] : [20, 20, 20, 20, 20, 20];
  const points = eles.map((ele, i) => ({ lat: 50 + (i % 5) * 0.004, lon: 5 + ((i * 2) % 5) * 0.004, ele }));
  return { style, source: 'brouter', points: [...points.slice(0, 5), { ...points[0], ele: 20 }], distanceM: share * planner.own * 1000, ascentM: 0, repeatedShare: 0 };
}

let root: Root;
let model: ReturnType<typeof useRouteSearch>;
// A walk of 8 km, as the walk sheet searches it; without it the training of the day.
let walk: RouteTarget | undefined;
function Probe() {
  const hook = useRouteSearch(walk ? { walk, date: '2026-12-28' } : { template, date: '2026-12-28' });
  useEffect(() => { model = hook; });
  return null;
}
const settle = () => act(async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); });
const tap = async (fn: () => void) => { await act(async () => fn()); await settle(); };
const longer = () => tap(() => model.stepLength('longer'));
const shorter = () => tap(() => model.stepLength('shorter'));
const shown = () => (model.pickedOutcome?.ok ? Math.round((model.pickedOutcome.proposal.distanceM / planner.own) / 10) / 100 : undefined);

async function open(loops: (asked: number) => Sizes) {
  planner.loops = loops;
  planner.searches = 0;
  planner.own = 0;
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
  act(() => root.render(createElement(Probe)));
  await settle();
  expect(model.stage).toBe('plans');
}

beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); planner.climb = false; walk = undefined; forgetSearches(); });
afterEach(() => { act(() => root.unmount()); vi.unstubAllGlobals(); });

describe('Langer and Korter in the route sheet', () => {
  it('go up and come back to the time of the training', async () => {
    await open((a) => ({ adventure: a, simple: undefined }));
    expect(shown()).toBe(1);
    await longer();
    const up = shown()!;
    expect(up).toBeGreaterThan(1.05);
    expect(model.adjustLine).toMatch(/^Bijgestuurd: gezocht op \d+ minuten\.$/);
    await shorter();
    expect(shown()).toBe(1);
    // Your step is a choice for a loop outside: the advice to stay home does not take it away.
    expect(model.chosenByYou).toBe('adventure');
  });

  it('a loop turned the other way round still goes on', async () => {
    planner.climb = true;
    await open((a) => ({ adventure: a === 1 ? 1.1 : a, simple: undefined }));
    await tap(() => model.reverse());
    await shorter();
    expect(planner.searches).toBe(2);
    expect(shown()).toBeLessThan(1);
  });

  it('coming back to a length does not bring the old "Andere route" with it', async () => {
    planner.other = 1.09;
    await open((a) => ({ adventure: a === 1 ? 1 : a, simple: undefined }));
    await tap(() => model.other.pick('north'));
    expect(shown()).toBe(1.09);
    await longer();
    const up = shown()!;
    expect(up).toBeGreaterThan(1.09);
    await shorter();
    const down = shown();
    if (model.adjustFail) expect(down).toBe(up);
    else expect(down).toBeLessThan(up);
    await shorter();
    if (!model.adjustFail) expect(shown()).toBeLessThan(down!);
  });

  it('a refused step keeps the loop on the screen, and its line goes when the loop changes', async () => {
    planner.other = 1.03;
    await open((a) => ({ adventure: 1, simple: a === 1 ? 1.09 : undefined }));
    await tap(() => model.other.pick('north'));
    await shorter();
    expect(model.adjustFail).toContain('Geen kortere route gevonden');
    expect(shown()).toBe(1.03);
    planner.other = 1.04;
    await tap(() => model.other.pick('west'));
    expect(model.adjustFail).toBe('');
    expect(shown()).toBe(1.04);
    await shorter();
    expect(model.adjustFail).toContain('Geen kortere route gevonden');
    await tap(() => model.setChosen('simple'));
    expect(model.adjustFail).toBe('');
    expect(shown()).toBe(1.09);
    await shorter();
    expect(shown()).toBeLessThan(1.09);
    expect(model.adjustFail).toBe('');
  });

  it('back to the advice forgets the step', async () => {
    await open((a) => ({ adventure: a, simple: undefined }));
    await longer();
    await tap(() => model.setChosen(undefined));
    expect(model.chosenByYou).toBeUndefined();
    expect(shown()).toBe(1);
  });

  it('Korter never leaves a loop that is hardly shorter: the old one stays with a line', async () => {
    await open((a) => ({ adventure: a === 1 ? 1 : 0.97, simple: undefined }));
    await shorter();
    expect(shown()).toBe(1);
    expect(model.adjustFail).toContain('Geen kortere route gevonden');
  });

  it('a walk steps as it always did: Korter keeps what is found, also when it is further from the length asked', async () => {
    walk = { distanceKm: 8, ascentM: 0, plannedWalk: true };
    // 9,0 km found for 8; asked 7 after Korter and 8,5 comes back.
    await open((a) => ({ adventure: a === 1 ? 9 / 8 : 8.5 / 8, simple: undefined }));
    expect(shown()).toBe(1.13);
    await shorter();
    expect(model.target.distanceKm).toBe(7);
    expect(model.adjustFail).toBe('');
    expect(shown()).toBe(1.06);
  });
});
