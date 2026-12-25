// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('@capacitor/core', async (original) => ({ ...(await original<typeof import('@capacitor/core')>()), Capacitor: { getPlatform: () => 'android', isNativePlatform: () => true } }));
vi.mock('@capacitor/app', async () => {
  const { fakeCapacitorPlugin } = await import('../test/capacitorProxy');
  return { App: fakeCapacitorPlugin({ getLaunchUrl: () => ({ url: 'app.ascend.training://open/week' }) }) };
});

async function start() {
  vi.resetModules();
  const { deviceShell } = await import('./deviceShell');
  deviceShell().start?.();
  await new Promise((resolve) => setTimeout(resolve, 50));
}

beforeEach(() => {
  sessionStorage.clear();
  window.location.hash = '';
});

it('a start from the widget opens its page', async () => {
  await start();
  expect(window.location.hash).toBe('#/week');
});

it('after an update the old tap on the widget does not count again', async () => {
  sessionStorage.setItem('ascend.justUpdated', '1');
  await start();
  expect(window.location.hash).toBe('');
});
