// @vitest-environment happy-dom
// The labels over the map: where they stand, that they move along and that a tap chooses. Made-up points.
import { act, createElement, createRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteLabel } from '../../engine/route/routeAlternatives';
import { RouteLabels } from './RouteLabels';
import type { RouteMapView } from './routeMapView';

const labels: RouteLabel[] = [{ style: 'simple', lines: ['+0,8 km', '\u221240 m klimmen'], at: { lat: 50, lon: 6 }, middle: { lat: 50, lon: 6 }, points: [{ lat: 50, lon: 6 }, { lat: 51, lon: 6 }] }];
let far: { x: number; y: number } | undefined;
let root: Root;
let spot: { x: number; y: number } | undefined;
const onMoveRef = createRef<() => void>() as { current: (() => void) | undefined };
const onChoose = vi.fn();
const button = () => document.querySelector('button')!;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  document.body.innerHTML = '<div id="root"></div>';
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(200);
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(44);
  spot = { x: 150, y: 100 };
  far = undefined;
  onChoose.mockReset();
  root = createRoot(document.getElementById('root')!);
  const view = { current: { project: (q: { lat: number }) => (q.lat === 51 && far ? far : spot) } as unknown as RouteMapView };
  act(() => root.render(createElement(RouteLabels, { labels, view, onChoose, onMoveRef })));
});
afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('a label on the map', () => {
  it('stands on its point and moves with the map, never over the edge', () => {
    expect(button().style.transform).toBe('translate(100px, 56px)');
    spot = { x: 290, y: 5 };
    onMoveRef.current!();
    expect(button().style.transform).toBe('translate(196px, 4px)');
  });
  it('keeps clear of a button on the map', () => {
    const switchOnMap = document.createElement('div');
    switchOnMap.setAttribute('data-on-map', '');
    switchOnMap.getBoundingClientRect = () => ({ left: 90, top: 50, width: 120, height: 44 }) as DOMRect;
    document.getElementById('root')!.append(switchOnMap);
    onMoveRef.current!();
    const [x, y] = button().style.transform.match(/-?\d+/g)!.map(Number);
    expect(y >= 94 || y + 44 <= 50 || x >= 210 || x + 100 <= 90).toBe(true);
  });
  it('is hidden while its point is off the map or there is no map', () => {
    spot = { x: 400, y: 100 };
    onMoveRef.current!();
    expect(button().style.visibility).toBe('hidden');
    spot = undefined;
    onMoveRef.current!();
    expect(button().style.visibility).toBe('hidden');
  });
  it('is left out while the loop it labels runs off the map', () => {
    far = { x: 150, y: -40 };
    onMoveRef.current!();
    expect(button().style.visibility).toBe('hidden');
  });
  it('stays under the room of the controls at the top', () => {
    const view = { current: { project: () => ({ x: 150, y: 10 }) } as unknown as RouteMapView };
    act(() => root.render(createElement(RouteLabels, { labels, view, onChoose, onMoveRef, top: 56 })));
    expect(Number(button().style.transform.match(/-?\d+/g)![1])).toBeGreaterThanOrEqual(56);
  });
  it('chooses its loop and says what it is', () => {
    expect(button().getAttribute('aria-label')).toContain('+0,8 km, \u221240 m klimmen');
    act(() => button().click());
    expect(onChoose).toHaveBeenCalledWith('simple');
  });
  it('stops listening to the map when it goes', () => {
    act(() => root.render(null));
    expect(onMoveRef.current).toBeUndefined();
  });
});
