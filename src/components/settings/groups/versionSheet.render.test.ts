// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => { (globalThis as Record<string, unknown>).__BUILD_TIME__ = '2026-10-30T08:00:00.000Z'; });
vi.mock('../../../storage/core/bootFailures', () => ({ bootFailureNote: async () => undefined }));

import { setLiveUpdatePort, type LiveUpdatePort } from '../../../integrations/liveUpdate';
import { appUpdateText as t } from '../../../text/appUpdate';
import { holdAppBusy, trackWork } from '../../../utils/appBusy';
import { SWITCH_LIMIT_MS } from './AppUpdateSearch';
import { VersionSheet } from './VersionSheet';

const READY = { kind: 'ready', builtAt: '2026-11-01T10:00:00.000Z' } as const;
const search = vi.fn<LiveUpdatePort['search']>();
const switchNow = vi.fn<LiveUpdatePort['switchNow']>();
let root: Root;
let release: (() => void) | undefined;

const text = () => document.body.textContent ?? '';
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === label);
const tap = (label: string) => act(async () => { button(label)!.click(); });
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const open = (available = true) => {
  setLiveUpdatePort({ available, releasesUrl: 'https://example.com/app', ready: async () => ({ rolledBack: false }), check: async () => 'none', search, switchNow });
  return act(async () => root.render(createElement(MemoryRouter, null, createElement(VersionSheet, { onClose: () => undefined }))));
};

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
  search.mockReset().mockResolvedValue({ kind: 'latest' });
  switchNow.mockReset().mockResolvedValue(true);
  root = createRoot(document.body.appendChild(document.createElement('div')));
});
afterEach(() => {
  release?.();
  release = undefined;
  act(() => root.unmount());
  document.body.innerHTML = '';
  setLiveUpdatePort(undefined);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('in the app the button searches, shows how far it is and offers the new version', async () => {
  let progress: (share: number) => void = () => undefined;
  let finish: (r: typeof READY) => void = () => undefined;
  search.mockImplementation((onProgress) => { progress = onProgress; return new Promise((resolve) => (finish = resolve)); });
  await open();
  await tap(t.search);
  expect(text()).toContain(t.searching);
  expect(button(t.search)!.disabled).toBe(true);
  await act(async () => progress(0.34));
  expect(text()).toContain(t.fetching);
  expect(document.querySelector('[role=meter]')!.getAttribute('aria-valuenow')).toBe('34');
  await act(async () => finish(READY));
  expect(text()).toContain('1 nov');
  await tap(t.use);
  expect(switchNow).toHaveBeenCalledWith(true);
  await wait(SWITCH_LIMIT_MS);
  expect(text()).toContain(t.switchFailed);
});

it.each([['latest', t.latest], ['rejected', t.rejected], ['offline', t.offline], ['slow', t.slow], ['failed', t.failed]] as const)('says %s above the button, which can be tapped again', async (kind, line) => {
  search.mockResolvedValue({ kind });
  await open();
  await tap(t.search);
  expect(document.querySelector('.st-update')!.compareDocumentPosition(button(t.search)!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(text()).toContain(line);
  expect(text()).not.toContain('Herlaad');
  expect(button(t.search)!.disabled).toBe(false);
});

it('says so when the phone never answers the restart', async () => {
  search.mockResolvedValue(READY);
  switchNow.mockReturnValue(new Promise(() => undefined));
  await open();
  await tap(t.search);
  await tap(t.use);
  await wait(SWITCH_LIMIT_MS);
  expect(text()).toContain(t.switchFailed);
});

it('gives the link when another app is needed', async () => {
  search.mockResolvedValue({ kind: 'needs-app' });
  await open();
  await tap(t.search);
  expect(document.querySelector('a')!.getAttribute('href')).toBe('https://example.com/app');
});

it('never restarts during a training, not when it is found and not when it starts after that', async () => {
  search.mockResolvedValue(READY);
  await open();
  release = holdAppBusy();
  await tap(t.search);
  expect(text()).toContain(t.held);
  expect(button(t.use)).toBeUndefined();
  release();
  await tap(t.search);
  release = holdAppBusy();
  await tap(t.use);
  expect(text()).toContain(t.held);
  expect(switchNow).not.toHaveBeenCalled();
});

it('a notice with Ongedaan maken does not block, but it says what you lose', async () => {
  search.mockResolvedValue(READY);
  await open();
  release = holdAppBusy(Date.now() + 60_000);
  await tap(t.search);
  expect(text()).toContain(t.losesUndo);
  await tap(t.use);
  expect(switchNow).toHaveBeenCalledOnce();
});

it('says that something is still being saved when that takes too long', async () => {
  search.mockResolvedValue(READY);
  await open();
  await tap(t.search);
  let end: () => void = () => undefined;
  void trackWork(new Promise<void>((resolve) => (end = resolve)));
  await tap(t.use);
  await wait(SWITCH_LIMIT_MS + 1000);
  expect(text()).toContain(t.saving);
  expect(switchNow).not.toHaveBeenCalled();
  end();
  await wait(0);
});

it('waits for work in the background before it restarts', async () => {
  search.mockResolvedValue(READY);
  await open();
  await tap(t.search);
  let end: () => void = () => undefined;
  void trackWork(new Promise<void>((resolve) => (end = resolve)));
  await tap(t.use);
  await wait(1000);
  expect(switchNow).not.toHaveBeenCalled();
  end();
  await wait(1000);
  expect(switchNow).toHaveBeenCalledOnce();
});

it('in the browser nothing changes: it asks the service worker', async () => {
  await open(false);
  await tap('Zoeken naar update');
  expect(search).not.toHaveBeenCalled();
  expect(text()).toContain('Controleren lukt hier niet.');
});
