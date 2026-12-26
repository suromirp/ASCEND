// @vitest-environment happy-dom
import { act, createElement, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setLiveUpdatePort } from '../../integrations/liveUpdate';
import { LOOK_AGAIN_MS, SETTLE_MS } from '../../utils/liveUpdateRun';

const app = vi.hoisted(() => ({ settings: {} as { autoUpdate?: boolean } }));
vi.mock('../../state/AppDataContext', () => ({ useAppData: () => app }));

const { LiveUpdateHost } = await import('./LiveUpdateHost');
const check = vi.fn();
const switchNow = vi.fn(async () => true);
let root: Root;
let visibility = 'visible';

const render = () => act(async () => root.render(createElement(StrictMode, null, createElement(LiveUpdateHost, { ready: true }))));
const turn = (to: string) => act(async () => {
  visibility = to;
  document.dispatchEvent(new Event('visibilitychange'));
});
async function away(ms: number) {
  await turn('hidden');
  vi.setSystemTime(Date.now() + ms);
  await turn('visible');
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
  localStorage.clear();
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility as DocumentVisibilityState);
  app.settings = {};
  check.mockReset().mockResolvedValue('none');
  switchNow.mockClear();
  setLiveUpdatePort({ available: true, releasesUrl: '', ready: async () => ({ rolledBack: false }), check, search: async () => ({ kind: 'latest' }), switchNow });
  root = createRoot(document.body.appendChild(document.createElement('div')));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
  setLiveUpdatePort(undefined);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('looks once at the start and again on a return after an hour, and switches just after that', async () => {
  await render();
  expect(check).toHaveBeenCalledTimes(1);
  check.mockResolvedValue('download');
  await away(LOOK_AGAIN_MS);
  expect(check).toHaveBeenCalledTimes(2);
  expect(switchNow).not.toHaveBeenCalled();
  await act(async () => vi.advanceTimersByTimeAsync(SETTLE_MS));
  expect(switchNow).toHaveBeenCalledOnce();
});

it('follows the setting: off does nothing, on looks at once', async () => {
  app.settings = { autoUpdate: false };
  await render();
  await away(LOOK_AGAIN_MS);
  expect(check).not.toHaveBeenCalled();
  app.settings = { autoUpdate: true };
  await render();
  expect(check).toHaveBeenCalledOnce();
});

it('says once per run that another app is needed', async () => {
  check.mockResolvedValue('needs-app');
  await render();
  expect(document.body.textContent).toContain('Er staat een nieuwe versie van de app klaar.');
  await act(async () => vi.advanceTimersByTimeAsync(11 * 60_000));
  expect(document.body.textContent).toBe('');
  await away(LOOK_AGAIN_MS);
  expect(check).toHaveBeenCalledTimes(2);
  expect(document.body.textContent).toBe('');
});

it('stops when the host goes away', async () => {
  await render();
  await act(async () => root.render(null));
  await away(LOOK_AGAIN_MS);
  expect(check).toHaveBeenCalledTimes(1);
});
