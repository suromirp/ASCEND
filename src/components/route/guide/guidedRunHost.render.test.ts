// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => { const phone = { status: vi.fn(), stop: vi.fn(), broken: false, send: (() => undefined) as (s: { phase: string }) => void, onState: (l: (s: { phase: string }) => void) => { phone.send = l; return () => undefined; } }; return phone; });
vi.mock('../../../integrations/routeCues', () => ({ routeCues: () => phone }));
vi.mock('./GuideScreen', () => ({
  GuideScreen: () => {
    if (phone.broken) throw new Error('map');
    return 'the map';
  },
}));

const { GuidedRunHost } = await import('./GuidedRunHost');
const { closeGuidedRun, keepRunningLine, runningLine } = await import('../../../state/guidedRun');
const { appHold } = await import('../../../utils/appBusy');

const LINE = { points: [{ lat: 52, lon: 5 }, { lat: 52.01, lon: 5 }], hints: [] };
let root: Root;
const text = () => document.body.textContent ?? '';
const tapStop = () => act(async () => document.querySelector('button')!.click());
const render = () => act(async () => root.render(createElement(GuidedRunHost)));

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  localStorage.clear();
  phone.broken = false;
  phone.status.mockReset().mockResolvedValue({ phase: 'on' });
  phone.stop.mockReset().mockResolvedValue(undefined);
  root = createRoot(document.body.appendChild(document.createElement('div')));
});
afterEach(() => {
  act(() => root.unmount());
  act(() => closeGuidedRun());
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('brings the map back while the phone still guides', async () => {
  keepRunningLine(LINE);
  await render();
  await vi.waitFor(() => expect(text()).toContain('the map'));
});

it('shows nothing and forgets the line when the run is over', async () => {
  keepRunningLine(LINE);
  phone.status.mockResolvedValue({ phase: 'done' });
  await render();
  expect(text()).toBe('');
  expect(runningLine()).toBeUndefined();
});

it('without a kept line there is still a way to stop', async () => {
  await render();
  expect(text()).toContain('De seintjes gaan door');
  // The app does not reload itself during the run.
  expect(appHold()).toBe('work');
  await tapStop();
  expect(phone.stop).toHaveBeenCalledOnce();
  expect(text()).toBe('');
  expect(appHold()).toBeNull();
});

it('without a map the line goes away when the run ends by itself', async () => {
  await render();
  await act(async () => phone.send({ phase: 'done' }));
  expect(text()).toBe('');
});

it('a crash of the map leaves Stoppen, and a phone that does not stop is said', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  phone.broken = true;
  phone.stop.mockRejectedValue(new Error('no'));
  keepRunningLine(LINE);
  await render();
  await vi.waitFor(() => expect(text()).toContain('De seintjes gaan door'));
  await tapStop();
  expect(text()).toContain('Stoppen lukte niet');
  expect(runningLine()).toBeDefined();
});
