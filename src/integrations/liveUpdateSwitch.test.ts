// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const BUILT_AT = '2026-11-01T10:00:00.000Z';
const native = vi.hoisted(() => ({ downloaded: [] as string[], blocked: [] as string[], next: undefined as string | undefined, reloads: 0, reloadFails: false, downloads: 0, onProgress: undefined as undefined | ((e: { bundleId: string; progress: number }) => void), slowDownload: undefined as undefined | Promise<void> }));

vi.mock('@capacitor/core', async (original) => ({ ...(await original<typeof import('@capacitor/core')>()), Capacitor: { getPlatform: () => 'android' } }));
vi.mock('@capawesome/capacitor-live-update', async () => {
  const { fakeCapacitorPlugin } = await import('../test/capacitorProxy');
  return {
    LiveUpdate: fakeCapacitorPlugin({
      getVersionName: () => ({ versionName: '9.1' }),
      getBlockedBundles: () => ({ bundleIds: native.blocked }),
      getDownloadedBundles: () => ({ bundleIds: native.downloaded }),
      downloadBundle: async (o) => {
        native.downloads++;
        // The phone answers later, never within the call itself.
        await Promise.resolve();
        for (const progress of [0.101, 0.102, 0.5, Number.NaN, -1]) native.onProgress?.({ bundleId: (o as { bundleId: string }).bundleId, progress });
        native.onProgress?.({ bundleId: 'older', progress: 0.9 });
        await native.slowDownload;
        native.downloaded.push((o as { bundleId: string }).bundleId);
      },
      addListener: (_name, fn) => {
        native.onProgress = fn as typeof native.onProgress;
        return { remove: async () => void (native.onProgress = undefined) };
      },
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
  Object.assign(native, { downloaded: [], blocked: [], next: undefined, reloads: 0, reloadFails: false, downloads: 0, onProgress: undefined, slowDownload: undefined });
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

describe('a search by hand', () => {
  const manifest = (builtAt: string, minNative = 9) => vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ version: 'abc1234', builtAt, minNative, bundle: 'app/ascend-web-abc1234.zip', sha256: 'a'.repeat(64) })));

  it('fetches the new version, tells how far it is and leaves no listener behind', async () => {
    const { port } = await page();
    const seen: number[] = [];
    expect(await port.search((share) => seen.push(share))).toEqual({ kind: 'ready', builtAt: BUILT_AT });
    expect(seen).toEqual([0, 0.101, 0.5]);
    expect(native.next).toBe('abc1234');
    await vi.waitFor(() => expect(native.onProgress).toBeUndefined());
  });

  it('says what stands in the way', async () => {
    const { port } = await page();
    const kind = async () => (await port.search(() => undefined)).kind;
    manifest('2026-10-30T08:00:00.000Z');
    expect(await kind()).toBe('latest');
    manifest(BUILT_AT, 10);
    expect(await kind()).toBe('needs-app');
    native.blocked = ['abc1234'];
    manifest(BUILT_AT);
    expect(await kind()).toBe('rejected');
    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch'); });
    expect(await kind()).toBe('offline');
    vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
    expect(await kind()).toBe('failed');
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(await kind()).toBe('offline');
    vi.restoreAllMocks();
    expect(native.downloads).toBe(0);
  });

  it('shares the look that is already running', async () => {
    const { port } = await page();
    const both = await Promise.all([port.check(true), port.search(() => undefined)]);
    expect(both).toEqual(['download', { kind: 'ready', builtAt: BUILT_AT }]);
    expect(native.downloads).toBe(1);
  });

  it('after a slow download a next search waits for the same one', async () => {
    const { port } = await page();
    let finish = () => {};
    native.slowDownload = new Promise<void>((resolve) => (finish = resolve));
    vi.useFakeTimers();
    const first = port.search(() => undefined);
    await vi.advanceTimersByTimeAsync(121_000);
    vi.useRealTimers();
    expect((await first).kind).toBe('slow');
    const second = port.search(() => undefined);
    await vi.waitFor(() => expect(native.onProgress).toBeDefined());
    finish();
    expect((await second).kind).toBe('ready');
    expect(native.downloads).toBe(1);
  });

  it('what was fetched stays ready without a connection, and a tap switches again', async () => {
    const { port } = await page();
    await port.search(() => undefined);
    expect(await port.switchNow()).toBe(true);
    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch'); });
    expect((await port.search(() => undefined)).kind).toBe('ready');
    manifest('2026-10-30T08:00:00.000Z');
    expect((await port.search(() => undefined)).kind).toBe('ready');
    expect(await port.switchNow()).toBe(false);
    expect(await port.switchNow(true)).toBe(true);
    expect(native.reloads).toBe(2);
  });
});
