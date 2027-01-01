// @vitest-environment happy-dom
// Every button that sends, saves or runs the route on the screen holds it first, so a better one that the search still
// finds does not take its place. A tap just after that change does nothing. The route is made up.
import { act, createElement, type MouseEvent } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteProposal, RouteTarget } from '../../models/route';

const calls = vi.hoisted(() => [] as string[]);
vi.mock('../integrations/useWatchBrand', () => ({ useWatchBrand: () => 'garmin' }));
vi.mock('../../integrations/routeCues', () => ({ routeCues: () => ({}) }));
vi.mock('../../state/guidedRun', () => ({ openGuidedRun: () => calls.push('run') }));
vi.mock('../../storage/route/routeSend', () => ({ sendRouteGpx: async () => { calls.push('send'); return 'failed'; } }));
vi.mock('../../storage/route/routeFile', () => ({ saveRouteGpx: async () => { calls.push('file'); return 'failed'; } }));

import { ChosenLoop } from './RoutePanel';
import { GpxFallback } from './start/GpxFallback';
import { useHoldTap } from './useHoldTap';
import { guideText } from '../../text/guide';
import { watchText } from '../../text/watch';
import { routeWayText } from '../../text/routeWay';
import { routeStartText } from '../../text/routeStart';

const points = [{ lat: 0, lon: 0 }, { lat: 0.01, lon: 0 }];
const proposal: RouteProposal = { style: 'adventure', source: 'brouter', points, distanceM: 7_000, ascentM: 0, repeatedShare: 0 };
const target: RouteTarget = { distanceKm: 7, ascentM: 0 };
const hold = () => { calls.push('hold'); };
let root: Root;
const tap = (name: string) => act(async () => [...document.querySelectorAll('button')].find((b) => b.textContent === name)!.click());

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  calls.length = 0;
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
});
afterEach(() => { act(() => root.unmount()); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('a route you use is held first', () => {
  it.each([['run', guideText.open], ['send', watchText.route.label], ['file', routeWayText.panel.gpx]])('the Route sheet: %s', async (what, name) => {
    act(() => root.render(createElement(ChosenLoop, { style: 'adventure', proposal, date: '2026-11-12', target, sender: {} as never, hold })));
    await tap(name);
    expect(calls).toEqual(['hold', what]);
  });
  it('the GPX file under the details of the start screen', async () => {
    act(() => root.render(createElement(GpxFallback, { points, style: 'adventure', distanceM: 7_000, date: '2026-11-12', hold })));
    await tap(routeStartText.gpx);
    expect(calls).toEqual(['hold', 'file']);
  });
});

describe('a tap that was already on its way', () => {
  function Screen({ brought, swapped }: { brought: string; swapped: boolean }) {
    const holdTap = useHoldTap(brought, swapped);
    return createElement('div', { onClickCapture: (e: MouseEvent) => holdTap(e) }, createElement('button', { onClick: () => calls.push('tap') }, 'Kies'));
  }
  const show = (brought: string, swapped: boolean) => act(() => root.render(createElement(Screen, { brought, swapped })));
  it('does nothing for 600 ms after the better route came, and works after that', async () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1_000);
    show('', false);
    show('', true);
    now.mockReturnValue(1_599);
    await tap('Kies');
    expect(calls).toEqual([]);
    now.mockReturnValue(1_600);
    await tap('Kies');
    expect(calls).toEqual(['tap']);
  });
  it('a new search of your own, which ends the change, holds nothing', async () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1_000);
    show('', true);
    show('', false);
    now.mockReturnValue(1_010);
    await tap('Kies');
    expect(calls).toEqual(['tap']);
  });
});
