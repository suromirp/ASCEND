// @vitest-environment happy-dom
// The quiet map of the Briefing: a tap on another loop chooses it, everything else opens the large map. Made-up points.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapRoute } from '../../engine/route/routeMap';
import type { RouteStyle } from '../../models/route';
import { RouteMap } from './RouteMap';
import type { MapViewState } from './routeMapView';

const fake = vi.hoisted(() => ({ hit: undefined as RouteStyle | undefined, placed: 0, onState: (() => undefined) as (s: MapViewState) => void, onCover: (() => undefined) as (px: number) => void, onTap: (() => undefined) as (tap: (p: { lat: number; lon: number }) => void) => void }));
vi.mock('./routeMapView', async (original) => ({
  ...(await original<object>()),
  createRouteMapView: (_el: unknown, _base: unknown, _init: unknown, on: { onState: (s: MapViewState) => void; onMapTap: (p: { lat: number; lon: number }) => void }) => (fake.onState = on.onState, fake.onTap(on.onMapTap), { update: () => undefined, fitAll: () => undefined, resize: () => undefined, setPhoto: () => undefined, destroy: () => undefined, look: () => undefined, setCover: (px: number) => fake.onCover(px), project: () => void (fake.placed += 1), otherAt: () => fake.hit }),
}));
vi.mock('../core/motion', () => ({ useMotionMode: () => 'off' }));

const routes: MapRoute[] = [
  { style: 'adventure', points: [{ lat: 0, lon: 0 }, { lat: 0.01, lon: 0 }] },
  { style: 'simple', points: [{ lat: 0, lon: 0 }, { lat: -0.01, lon: 0 }] },
];
const onChoose = vi.fn();
const onOpen = vi.fn();
let root: Root;
const tap = (detail: number) => act(() => {
  document.querySelector('[data-sheet-from]')!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail, clientX: 40, clientY: 40 }));
});

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  document.body.innerHTML = '<div id="root"></div>';
  onChoose.mockReset();
  onOpen.mockReset();
  fake.hit = undefined;
  root = createRoot(document.getElementById('root')!);
  const props = { routes, chosen: 'adventure', onChoose, onOpen, start: { lat: 0, lon: 0 }, base: 'dark', onStart: async () => ({ ok: false, line: '' }), onHome: async () => false } as unknown as Parameters<typeof RouteMap>[0];
  act(() => root.render(createElement(RouteMap, props)));
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

describe('a tap on the quiet map', () => {
  it('on another loop chooses it and stays on the page', () => {
    fake.hit = 'simple';
    tap(1);
    expect(onChoose).toHaveBeenCalledWith('simple');
    expect(onOpen).not.toHaveBeenCalled();
  });
  it('elsewhere opens the large map', () => {
    tap(1);
    expect(onOpen).toHaveBeenCalledOnce();
    expect(onChoose).not.toHaveBeenCalled();
  });
  it('with the keyboard always opens the large map: there is no place under it', () => {
    fake.hit = 'simple';
    tap(0);
    expect(onOpen).toHaveBeenCalledOnce();
    expect(onChoose).not.toHaveBeenCalled();
  });
});

describe('the labels', () => {
  it('look for their place again when the attribution changes without the map moving', () => {
    const before = fake.placed;
    act(() => fake.onState({ kind: 'ready', stage: 'aerial', attribution: 'Made up' }));
    expect(fake.placed).toBeGreaterThan(before);
  });
});

describe('a line on the map above the panel', () => {
  it('counts with the panel, so it never lies over the loop', () => {
    const covered: number[] = [];
    fake.onCover = (px) => covered.push(px);
    const high = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(40);
    const props = { routes, chosen: 'adventure', onChoose, start: { lat: 0, lon: 0 }, base: 'dark', cover: 300, full: true, onStart: async () => ({ ok: false, line: '' }) } as unknown as Parameters<typeof RouteMap>[0];
    act(() => root.unmount());
    root = createRoot(document.getElementById('root')!);
    act(() => root.render(createElement(RouteMap, props)));
    expect(covered.at(-1)).toBe(340);
    high.mockRestore();
  });
});

describe('a tapped spot on the map above the panel', () => {
  it('has "Annuleren", and the credit keeps clear of the round buttons', () => {
    let tapAt: (p: { lat: number; lon: number }) => void = () => undefined;
    fake.onTap = (on) => { tapAt = on; };
    const props = { routes, chosen: 'adventure', onChoose, start: { lat: 0, lon: 0 }, base: 'dark', cover: 300, full: true, onStart: async () => ({ ok: false, line: '' }), tapActions: () => [{ label: 'Hierlangs', run: () => undefined }] } as unknown as Parameters<typeof RouteMap>[0];
    act(() => root.unmount());
    root = createRoot(document.getElementById('root')!);
    act(() => root.render(createElement(RouteMap, props)));
    act(() => fake.onState({ kind: 'ready', stage: 'vector', attribution: 'Made up' }));
    act(() => tapAt({ lat: 0.005, lon: 0 }));
    const names = () => [...document.querySelectorAll('button')].map((b) => b.textContent);
    expect(names()).toContain('Annuleren');
    expect(document.querySelector('[data-on-map].relative')!.parentElement!.className).toContain('mr-[3.25rem]');
    act(() => [...document.querySelectorAll('button')].find((b) => b.textContent === 'Annuleren')!.click());
    expect(names()).not.toContain('Hierlangs');
  });
});
