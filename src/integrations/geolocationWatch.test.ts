// A made-up plugin and made-up points. The plugin behaves as the Android source of @capacitor/geolocation 8.2.4
// (GeolocationPlugin.kt): watchPosition gives its id at once, but watching begins only after Android's dialog;
// clearWatch on an id that does not watch yet gives "WatchId not found."
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Cb = (pos: { coords: { latitude: number; longitude: number; accuracy: number }; timestamp: number } | null, err?: unknown) => void;

const plugin = vi.hoisted(() => ({
  watches: new Map<string, { cb: Cb; options: Record<string, unknown>; native: boolean }>(),
  cleared: [] as string[],
  seq: 0,
  // Watching begins at once (access was given) or only after Android's dialog.
  startsAtOnce: true,
  // What checkPermissions says; undefined: the plugin throws.
  check: undefined as undefined | { location: string; coarseLocation: string },
}));

vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'android' } }));
vi.mock('@capacitor/geolocation', () => ({
  Geolocation: {
    async watchPosition(options: Record<string, unknown>, cb: Cb) {
      const id = `w${++plugin.seq}`;
      plugin.watches.set(id, { cb, options, native: plugin.startsAtOnce });
      return id;
    },
    async checkPermissions() {
      if (!plugin.check) throw new Error('Location services are not enabled.');
      return plugin.check;
    },
    async clearWatch({ id }: { id: string }) {
      plugin.cleared.push(id);
      const w = plugin.watches.get(id);
      if (!w || !w.native) throw new Error('WatchId not found.');
      w.native = false;
    },
  },
}));

import { appGeolocationOrUndefined, errorCode } from './geolocation';
import { watchFine } from '../utils/geolocation';
import { locateStartHere, getRouteStartPoint } from '../storage/route/routeStart';
import { wipeAllData } from '../storage/core/database';

const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
  await new Promise((r) => setTimeout(r, 25));
};
const fixAt = (accuracy: number) => ({ coords: { latitude: 52.123456, longitude: 5.654321, accuracy }, timestamp: 1 });
const running = () => [...plugin.watches.values()].filter((w) => w.native).length;
const only = () => [...plugin.watches.values()][plugin.watches.size - 1]!;

beforeEach(async () => {
  plugin.watches.clear();
  plugin.cleared.length = 0;
  plugin.seq = 0;
  plugin.startsAtOnce = true;
  plugin.check = undefined;
  await wipeAllData();
});

describe('the shell around the plugin: watching and stopping', () => {
  it('asks fine, every second, and passes on every position', async () => {
    const geo = appGeolocationOrUndefined()!;
    const seen: number[] = [];
    geo.watchPosition((p) => seen.push(p.coords.accuracy), undefined, { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 });
    await flush();
    expect(only().options).toMatchObject({ enableHighAccuracy: true, interval: 1000, minimumUpdateInterval: 1000, timeout: 15_000 });
    only().cb(fixAt(900) as never);
    only().cb(fixAt(20) as never);
    expect(seen).toEqual([900, 20]);
  });

  it('stopping before the plugin gave its id: watching still stops, exactly once', async () => {
    const geo = appGeolocationOrUndefined()!;
    const seen: number[] = [];
    const handle = geo.watchPosition((p) => seen.push(p.coords.accuracy));
    geo.clearWatch(handle);
    geo.clearWatch(handle);
    await flush();
    expect(plugin.cleared).toHaveLength(1);
    expect(running()).toBe(0);
    only().cb(fixAt(10) as never);
    expect(seen).toEqual([]);
  });

  it('stopping twice after the id: one clearWatch at the plugin, and a late position or error does not count', async () => {
    const geo = appGeolocationOrUndefined()!;
    const seen: string[] = [];
    const handle = geo.watchPosition(() => seen.push('fix'), () => seen.push('fail'));
    await flush();
    geo.clearWatch(handle);
    geo.clearWatch(handle);
    await flush();
    expect(plugin.cleared).toHaveLength(1);
    only().cb(fixAt(10) as never);
    only().cb(null, new Error('Location permission request was denied.'));
    expect(seen).toEqual([]);
  });

  it('watching twice at once (second attempt): each its own id, stopping does not touch the other', async () => {
    const geo = appGeolocationOrUndefined()!;
    const a = geo.watchPosition(() => undefined);
    // One after another: with two imports in the same tick the mocked module of vitest gives the second one empty.
    await flush();
    const b = geo.watchPosition(() => undefined);
    await flush();
    geo.clearWatch(a);
    await flush();
    expect(plugin.cleared).toEqual(['w1']);
    expect(running()).toBe(1);
    geo.clearWatch(b);
    await flush();
    expect(running()).toBe(0);
  });

  // Android's dialog is still open when the limit or Sluiten stops the watch, and the plugin does not know the id yet.
  // When the user then says yes, watching only begins, and without the second stop the gps would run until the app
  // closes.
  it('stopping while the Android window is still open: if watching starts afterwards anyway, the first late position stops it', async () => {
    plugin.startsAtOnce = false;
    const geo = appGeolocationOrUndefined()!;
    const seen: number[] = [];
    const handle = geo.watchPosition((p) => seen.push(p.coords.accuracy), undefined, { enableHighAccuracy: true });
    await flush();
    geo.clearWatch(handle);
    await flush();
    expect(plugin.cleared).toEqual(['w1']);
    // The user says yes: Android begins to watch and gives places.
    only().native = true;
    only().cb(fixAt(12) as never);
    only().cb(fixAt(11) as never);
    await flush();
    expect(seen).toEqual([]);
    expect(running()).toBe(0);
  });
});

describe('locateStartHere through the real shell', () => {
  it('after the limit watching at the plugin has stopped, and a late sharp position saves nothing', async () => {
    const pending = locateStartHere({ askPermission: async () => 'granted', limitMs: 40 });
    await flush();
    only().cb(fixAt(600) as never);
    const out = await pending;
    expect(out).toMatchObject({ ok: false, reason: 'coarse' });
    await flush();
    expect(running()).toBe(0);
    expect(plugin.cleared).toHaveLength(1);
    only().cb(fixAt(5) as never);
    await flush();
    expect(await getRouteStartPoint()).toBeUndefined();
  });

  it('Sluiten before the plugin is loaded: stopped, and a late sharp position saves nothing', async () => {
    const stop = new AbortController();
    const pending = locateStartHere({ askPermission: async () => 'granted', signal: stop.signal, limitMs: 5_000 });
    await Promise.resolve();
    await Promise.resolve();
    stop.abort();
    expect((await pending).ok).toBe(false);
    await flush();
    expect(running()).toBe(0);
    if (plugin.watches.size > 0) only().cb(fixAt(5) as never);
    await flush();
    expect(await getRouteStartPoint()).toBeUndefined();
  });

  it('Sluiten during the access window: no watching starts anymore', async () => {
    const stop = new AbortController();
    let answer: (v: string) => void = () => undefined;
    const pending = locateStartHere({ askPermission: () => new Promise<string>((r) => (answer = r)), signal: stop.signal });
    await flush();
    stop.abort();
    answer('granted');
    expect((await pending).ok).toBe(false);
    await flush();
    expect(plugin.watches.size).toBe(0);
  });

  it('a sharp position stops watching and becomes Thuis; after that no position counts', async () => {
    const pending = locateStartHere({ askPermission: async () => 'granted', limitMs: 5_000 });
    await flush();
    only().cb(fixAt(400) as never);
    only().cb(fixAt(15) as never);
    only().cb(fixAt(3) as never);
    expect(await pending).toEqual({ ok: true, point: { lat: 52.12346, lon: 5.65432 } });
    await flush();
    expect(running()).toBe(0);
    expect(plugin.cleared).toHaveLength(1);
  });

  it('the plugin refuses during watching: denied and stopped', async () => {
    const pending = locateStartHere({ persist: false, askPermission: async () => 'unknown', limitMs: 5_000 });
    await flush();
    only().cb(null, new Error('Location permission request was denied.'));
    expect(await pending).toEqual({ ok: false, reason: 'denied' });
    await flush();
    expect(running()).toBe(0);
  });

  // The plugin's own time-out is no end: ASCEND's own limit decides.
  it('the plugin\'s own time-out does not stop watching before the limit', async () => {
    const pending = locateStartHere({ persist: false, askPermission: async () => 'granted', limitMs: 5_000 });
    await flush();
    only().cb(null, new Error('Could not obtain location in time. Try with a higher timeout.'));
    only().cb(fixAt(20) as never);
    expect((await pending).ok).toBe(true);
  });
});

describe('watchFine with a fake browser', () => {
  it('an error that already comes during watchPosition: stopped anyway, once', async () => {
    const cleared: number[] = [];
    const geo = {
      watchPosition: (_ok: PositionCallback, fail?: PositionErrorCallback | null) => {
        fail?.({ code: 2, message: '' } as GeolocationPositionError);
        return 7;
      },
      clearWatch: (id: number) => void cleared.push(id),
    };
    const out = await locateStartHere({ persist: false, askPermission: async () => undefined, watch: watchFine({ geolocation: geo }), limitMs: 5_000 });
    expect(out).toEqual({ ok: false, reason: 'unavailable' });
    expect(cleared).toEqual([7]);
  });

  it('a sharp position that already comes during watchPosition: counts, and watching stops', async () => {
    const cleared: number[] = [];
    const geo = {
      watchPosition: (ok: PositionCallback) => {
        ok({ coords: { latitude: 52.123456, longitude: 5.654321, accuracy: 9 }, timestamp: 1 } as GeolocationPosition);
        return 3;
      },
      clearWatch: (id: number) => void cleared.push(id),
    };
    const out = await locateStartHere({ persist: false, askPermission: async () => undefined, watch: watchFine({ geolocation: geo }), limitMs: 5_000 });
    expect(out.ok).toBe(true);
    expect(cleared).toEqual([3]);
  });

  it('a clearWatch that throws breaks nothing, and stop works only once', () => {
    let calls = 0;
    const geo = { watchPosition: () => 4, clearWatch: () => { calls++; throw new Error('stuk'); } };
    const stop = watchFine({ geolocation: geo })(() => undefined, () => undefined);
    stop();
    stop();
    expect(calls).toBe(1);
  });
});

describe('no yes or no to the access question: look once at what Android knows', () => {
  it("'prompt' and Android gives only approximate: approximate at once, no watching", async () => {
    plugin.check = { location: 'denied', coarseLocation: 'granted' };
    expect(await locateStartHere({ persist: false, askPermission: async () => 'prompt' })).toEqual({ ok: false, reason: 'approximate' });
    await flush();
    expect(plugin.watches.size).toBe(0);
  });

  it("'unknown' and precise allowed: just watch", async () => {
    plugin.check = { location: 'granted', coarseLocation: 'granted' };
    const pending = locateStartHere({ persist: false, askPermission: async () => 'unknown', limitMs: 5_000 });
    await flush();
    only().cb(fixAt(14) as never);
    expect((await pending).ok).toBe(true);
  });

  it('the question throws and checkPermissions throws too: watch anyway, Android decides', async () => {
    const pending = locateStartHere({ persist: false, askPermission: async () => { throw new Error('stuk'); }, limitMs: 5_000 });
    await flush();
    expect(plugin.watches.size).toBe(1);
    only().cb(fixAt(30) as never);
    expect((await pending).ok).toBe(true);
  });

  it('granted or denied: do not look again', async () => {
    plugin.check = { location: 'denied', coarseLocation: 'granted' };
    expect(await locateStartHere({ persist: false, askPermission: async () => 'denied' })).toEqual({ ok: false, reason: 'denied' });
    const pending = locateStartHere({ persist: false, askPermission: async () => 'granted', limitMs: 5_000 });
    await flush();
    only().cb(fixAt(10) as never);
    expect((await pending).ok).toBe(true);
  });
});

describe('the plugin\'s error: first the code, the text as fallback', () => {
  it('codes of the plugin', () => {
    expect(errorCode({ code: 'OS-PLUG-GLOC-0003', message: 'iets anders' })).toBe(1);
    expect(errorCode({ code: 'OS-PLUG-GLOC-0010', message: 'iets anders' })).toBe(3);
    expect(errorCode({ code: 'OS-PLUG-GLOC-0007', message: 'Location services are not enabled.' })).toBe(2);
  });
  it('without a code: the text', () => {
    expect(errorCode(new Error('Location permission request was denied.'))).toBe(1);
    expect(errorCode(new Error('Could not obtain location in time. Try with a higher timeout.'))).toBe(3);
    expect(errorCode(new Error('Could not obtain location in time.'))).toBe(3);
    expect(errorCode('onbekend')).toBe(2);
  });
});
