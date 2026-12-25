// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const BUILT_AT = '2026-11-01T10:00:00.000Z';
const native = vi.hoisted(() => ({ downloaded: [] as string[], blocked: [] as string[], next: undefined as string | undefined, reloads: 0, reloadFails: false }));

vi.mock('@capacitor/core', async (original) => ({ ...(await original<typeof import('@capacitor/core')>()), Capacitor: { getPlatform: () => 'android' } }));
vi.mock('@capawesome/capacitor-live-update', async () => {
  const { fakeCapacitorPlugin } = await import('../test/capacitorProxy');
  return {
    LiveUpdate: fakeCapacitorPlugin({
      getVersionName: () => ({ versionName: '9.1' }),
      getBlockedBundles: () => ({ bundleIds: native.blocked }),
      getDownloadedBundles: () => ({ bundleIds: native.downloaded }),
      downloadBundle: (o) => void native.downloaded.push((o as { bundleId: string }).bundleId),
      setNextBundle: (o) => void (native.next = (o as { bundleId: string }).bundleId),
      reload: () => {
        native.reloads++;
        if (native.reloadFails) throw new Error('no reload');
      },
    }),
  };
});

/** A fresh page: the modules load again and sessionStorage stays, as with a real reload. */
async function page(runningBuild = '2026-10-30T08:00:00.000Z') {
  vi.resetModules();
  vi.stubGlobal('__UPDATE_URL__', 'https://voorbeeld.github.io/ascend/');
  vi.stubGlobal('__BUILD_TIME__', runningBuild);
  const { JUST_UPDATED } = await import('../utils/updateFlag');
  const { liveUpdatePort } = await import('./liveUpdate');
  return { port: liveUpdatePort(), justUpdated: JUST_UPDATED };
}

beforeEach(() => {
  Object.assign(native, { downloaded: [], blocked: [], next: undefined, reloads: 0, reloadFails: false });
  sessionStorage.clear();
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ version: 'abc1234', builtAt: BUILT_AT, minNative: 9, bundle: 'app/ascend-web-abc1234.zip', sha256: 'a'.repeat(64) })));
});
afterEach(() => vi.unstubAllGlobals());

it('a look ends when the answer never finishes', async () => {
  const { port } = await page();
  vi.useFakeTimers();
  vi.stubGlobal('fetch', async () => ({ ok: true, json: () => new Promise(() => undefined) }));
  const look = port.check(true);
  await vi.advanceTimersByTimeAsync(10_000);
  vi.useRealTimers();
  expect(await look).toBe('failed');
});

describe('switching to a fetched version without a new start', () => {
  it('does nothing as long as nothing stands ready', async () => {
    const { port } = await page();
    await port.switchNow();
    expect(native.reloads).toBe(0);
  });

  it('loads the fetched version, which then says that it is new', async () => {
    const { port } = await page();
    expect(await port.check(true)).toBe('download');
    expect(native.next).toBe('abc1234');
    await port.switchNow();
    expect(native.reloads).toBe(1);
    expect((await page(BUILT_AT)).justUpdated).toBe(true);
    expect((await page(BUILT_AT)).justUpdated).toBe(false);
  });

  it('does not go round in circles when the old version still loads, and does not claim to be new', async () => {
    const first = await page();
    await first.port.check(true);
    await first.port.switchNow();
    const second = await page();
    expect(second.justUpdated).toBe(false);
    expect(await second.port.check(true)).toBe('ready');
    await second.port.switchNow();
    expect(native.reloads).toBe(1);
  });

  it('leaves no mark behind when switching fails', async () => {
    native.reloadFails = true;
    const { port } = await page();
    await port.check(true);
    await port.switchNow();
    expect((await page(BUILT_AT)).justUpdated).toBe(false);
  });
});
