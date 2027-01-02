// @vitest-environment happy-dom
// The start you chose for one training, through the real hook: Thuis comes back after a reload as well. Made-up points.
import { act, createElement, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { StartPlaceChoice, StartPlaceChoices } from '../../../engine/route/startPlaceChoice';

const { templates, program } = buildDefaultProgramData();
const template = templates.find((t) => t.id === 'tpl_easy_run')!;
const app = { settings: { homeLocation: { name: '', lat: 50, lon: 5 }, routeStart: 'here' as string | undefined }, program, sessionLogs: [], plannedSessions: [], updateSettings: async () => undefined, weather: {}, templates };
const HOME = { id: 'place_home', name: 'Thuis', lat: 50.12345, lon: 5.12345, home: true, source: 'map', createdAt: '2026-11-01' };
const store = vi.hoisted(() => ({ choices: {} as Record<string, unknown>, places: [] as unknown[], home: undefined as unknown }));

vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => app }));
vi.mock('../useGuideSpots', () => ({ useGuideSpots: () => ({ status: 'ready', spots: [], own: [] }) }));
vi.mock('../../running/useAscentAsks', () => ({ useAscentAsks: () => ({}) }));
vi.mock('../../../integrations/mapLibre', () => ({ loadMapLibre: async () => undefined }));
vi.mock('../../../storage/route/places', () => ({ readPlaceStore: async () => ({ ok: true, places: store.places, routes: [] }) }));
vi.mock('../../../storage/route/routeStart', () => ({ getRouteStartPoint: async () => store.home, locateStartHere: () => new Promise(() => undefined), START_LOCATE_LIMIT_MS: 1 }));
vi.mock('../../../storage/route/startPlaceChoice', () => ({
  readStartPlaceChoices: async () => store.choices as StartPlaceChoices,
  saveStartPlaceChoice: async (id: string, choice: StartPlaceChoice | undefined) => { if (choice) store.choices[id] = choice; else delete store.choices[id]; return true; },
}));
// Not answered yet: nothing is searched, the choice of the start comes first.
vi.mock('../../../storage/route/routeProposal', () => ({ PROPOSAL_LIMIT_MS: 1000, hasRouteConsent: async () => false, grantRouteConsent: async () => undefined, findRoutes: async () => ({ kind: 'offline' }), findOtherLoop: async () => ({ ok: false, line: '' }) }));

import { useRouteSearch } from './useRouteSearch';

let model: ReturnType<typeof useRouteSearch>;
function Probe() {
  const hook = useRouteSearch({ template, date: '2999-12-28', sessionId: 's1' });
  useEffect(() => { model = hook; });
  return null;
}
const settle = () => act(async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); });
async function open() {
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  act(() => root.render(createElement(Probe)));
  await settle();
  return () => act(() => root.unmount());
}
beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); store.choices = {}; store.places = [HOME]; store.home = { lat: HOME.lat, lon: HOME.lon }; app.settings.routeStart = 'here'; });
afterEach(() => vi.unstubAllGlobals());

it('Thuis, chosen before the first yes, is still the start after a reload, and its exact point is not kept twice', async () => {
  const close = await open();
  expect(model.startChip).toBe('here');
  await act(async () => model.pickStart({ kind: 'home', label: 'Thuis', placeId: HOME.id }));
  expect(model.startChip).toBe('home');
  expect(store.choices.s1).toMatchObject({ placeId: 'place_home', lat: 50.123, lon: 5.123 });
  close();
  const again = await open();
  expect(model.startChip).toBe('home');
  await act(async () => model.pickStart({ kind: 'here', label: '' }));
  expect(store.choices).toEqual({});
  again();
});

it('a Thuis that is gone is no start', async () => {
  store.choices = { s1: { date: '2999-12-28', name: 'Thuis', lat: 50.123, lon: 5.123, placeId: 'place_home' } };
  store.places = [];
  store.home = undefined;
  const close = await open();
  expect(model.startChip).toBe('here');
  close();
});
