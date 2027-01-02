// @vitest-environment happy-dom
// The marks of a route over a hill: a mark that had to move aside keeps a line to its own way up. Made-up points.
import { act, createElement, createRef } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { HillMarks } from './HillMarks';
import type { RouteMapView } from './routeMapView';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('only a mark that moved aside has a line, from its way up to the mark', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(40);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(20);
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  // One degree is one pixel: the first way up lies under the triangle, the second far from it.
  const view = { current: { project: (p: { lat: number; lon: number }) => ({ x: p.lon, y: p.lat }) } as unknown as RouteMapView };
  const hill = { top: { lat: 50, lon: 50 }, sides: [{ at: { lat: 55, lon: 50 }, times: 2 }, { at: { lat: 55, lon: 150 }, times: 3 }] };
  act(() => root.render(createElement(HillMarks, { hill, view, onMoveRef: createRef() as { current: undefined } })));
  const lines = [...document.querySelectorAll<SVGElement>('[data-hill-lines] path')];
  expect(lines.map((l) => l.style.visibility)).toEqual(['hidden', 'visible', 'hidden']);
  expect(lines[1].getAttribute('d')).toMatch(/^M50 55L/);
  act(() => root.unmount());
});
