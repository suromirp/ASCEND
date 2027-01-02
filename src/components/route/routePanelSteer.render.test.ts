// @vitest-environment happy-dom
// The Route sheet: the better loop is offered beside a loop you used, and after Langer or Korter the sheet comes back to
// those buttons. Made-up loop.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { RouteProposal } from '../../models/route';
import type { RouteSearchModel } from './search/routeSearchModel';
import { routeStartText } from '../../text/routeStart';

vi.mock('../../state/AppDataContext', () => ({ useAppData: () => ({ settings: {}, updateSettings: async () => undefined, weather: {} }) }));
vi.mock('../integrations/useWatchBrand', () => ({ useWatchBrand: () => 'garmin' }));
vi.mock('./RouteSearching', () => ({ RouteSearching: () => null }));
import { RoutePanelView } from './RoutePanel';

const proposal: RouteProposal = { style: 'simple', source: 'brouter', points: [{ lat: 54, lon: 4 }, { lat: 54.01, lon: 4 }], distanceM: 7_000, ascentM: 0, repeatedShare: 1 };
const stepLength = vi.fn();
const takeBetter = vi.fn();
const plans = { simple: { ok: true, proposal }, adventure: { ok: false, reason: 'nothing' } };
const model = (over: object = {}) => ({
  stage: 'plans', target: { distanceKm: 7, ascentM: 0 }, trainingTarget: { distanceKm: 7, ascentM: 0 }, plans, order: ['simple'], okStyles: ['simple'], picked: 'simple', pickedOutcome: plans.simple,
  sender: null, startLine: '', pieces: [], parts: ['chosen', 'adjust'], adjustLine: '', adjustFail: '', other: { available: false, busy: false }, stepLength, resetAdjust: () => undefined, ...over,
}) as unknown as RouteSearchModel;
let root: Root;
const show = (m: RouteSearchModel) => act(() => root.render(createElement(RoutePanelView, { model: m, date: '2026-12-28', onDecline: () => undefined, startAbove: true })));
const tap = (name: string) => act(() => [...document.querySelectorAll('button')].find((b) => b.textContent === name)!.click());
const scrolled = vi.fn();

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  scrolled.mockReset();
  Element.prototype.scrollIntoView = scrolled;
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
});
afterEach(() => { act(() => root.unmount()); vi.unstubAllGlobals(); });

it('offers the better loop, and a tap takes it', () => {
  show(model());
  expect(document.body.textContent).not.toContain(routeStartText.better);
  show(model({ takeBetter }));
  expect(document.body.textContent).toContain(routeStartText.better);
  tap(routeStartText.see);
  expect(takeBetter).toHaveBeenCalled();
});

it('a tap that gives a line, or a loop at once, never makes a later search scroll', () => {
  vi.useFakeTimers({ toFake: ['performance'] });
  show(model());
  tap('Korter');
  show(model({ adjustFail: 'Korter kan niet.' }));
  scrolled.mockReset();
  vi.advanceTimersByTime(5_000);
  show(model({ stage: 'searching', parts: ['searching'] }));
  show(model());
  expect(scrolled).not.toHaveBeenCalled();
  vi.useRealTimers();
});

it('comes back to Langer and Korter once the new loop is there, and never on opening', () => {
  show(model());
  expect(scrolled).not.toHaveBeenCalled();
  tap('Langer');
  expect(stepLength).toHaveBeenCalledWith('longer');
  show(model({ stage: 'searching', parts: ['searching'] }));
  show(model());
  expect(scrolled).toHaveBeenCalledTimes(1);
  show(model({ stage: 'searching', parts: ['searching'] }));
  show(model());
  expect(scrolled).toHaveBeenCalledTimes(1);
});
