// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { paceBars } from '../../../engine/running/detailView/paceBars';
import { buildRunDetail } from '../../../engine/running/detail/buildRunDetail';
import { segmentRun } from '../../../test/fixtures/testRun';
import { RunGraph } from './RunGraph';

// A finger over the graph reads a spot, a tap picks a block, and a scroll that starts on it does neither.
const rd = buildRunDetail(segmentRun(Array.from({ length: 5 }, () => ({ m: 1000, pace: 360 }))), { logKm: 5, logMinutes: 30, builtAt: '' })!;
const onSpot = vi.fn();
const onPick = vi.fn();
let root: Root;

const box = () => document.querySelector('[role=img]') as HTMLElement;
const send = (type: string, x: number, y = 50) => act(() => { box().dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, clientX: x, clientY: y })); });

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  root = createRoot(document.body.appendChild(document.createElement('div')));
  act(() => root.render(createElement(RunGraph, { rd, bars: paceBars(rd, 'easy'), band: undefined, spot: null, lanes: [], fold: 0, hr: undefined, onSpot, onPick })));
  box().getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 280 }) as DOMRect;
  box().setPointerCapture = vi.fn();
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it('follows a finger and lets go at the end', () => {
  send('pointerdown', 100);
  send('pointermove', 200);
  const at = onSpot.mock.calls[0][0] as number;
  expect(rd.line.distM[at]).toBeGreaterThan(2400);
  expect(rd.line.distM[at]).toBeLessThan(2600);
  send('pointerup', 200);
  expect(onSpot).toHaveBeenLastCalledWith(null);
  expect(onPick).not.toHaveBeenCalled();
});

it('picks the kilometre under a tap', () => {
  send('pointerdown', 210);
  send('pointerup', 211);
  expect(onPick).toHaveBeenCalledWith(3);
});

it('does nothing when the page takes over to scroll', () => {
  send('pointerdown', 210);
  send('pointercancel', 212, 90);
  expect(onPick).not.toHaveBeenCalled();
  expect(onSpot).toHaveBeenLastCalledWith(null);
});
