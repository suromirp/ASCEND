import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MetaRepo, SettingsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { buildImportPreview } from '../integrations/backupPreview';
import { createImportPlan, createPreImportSnapshot, applyImportPlan } from '../integrations/backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from '../integrations/backupMerge';
import { cleanSettings } from '../integrations/backupClean/cleanSettings';
import { clearRouteStartPoint, getRouteStartPoint, saveRouteStartPoint, locateStartHere, startFromMap } from './routeStart';
import { keepSearch, rememberedPlans } from './searchMemory';
import { askStartLine, resolveRouteStart, startFailureReason } from '../../engine/route/routeStart';
import type { LocateFailure, Position2, WatchFn } from '../../utils/geolocation';
import { getNearbyTerrain, refreshNearbyTerrain } from './nearbyTerrain';

// Made-up point.
const fake = { lat: 52.123456, lon: 5.654321 };
const noAsk = async () => undefined;
// A device that gives one position, an error or never answers.
const once = (pos: Position2): WatchFn => (onFix) => {
  queueMicrotask(() => onFix(pos));
  return () => undefined;
};
const fails = (reason: LocateFailure): WatchFn => (_onFix, onFail) => {
  queueMicrotask(() => onFail(reason));
  return () => undefined;
};
const silent: WatchFn = () => () => undefined;

beforeEach(async () => {
  await wipeAllData();
});

describe('Wis startpunt and the hills around that point', () => {
  const answer = { elements: [{ type: 'way', id: 2, center: { lat: 52.121, lon: 5.651 }, tags: { highway: 'steps' } }] };
  const fetchImpl = (async () => new Response(JSON.stringify(answer), { status: 200 })) as unknown as typeof fetch;
  // Made-up point.
  const point = { name: '', lat: 52.1235, lon: 5.6543 };

  it('wiping also removes the hills kept around the point', async () => {
    await wipeAllData();
    await saveRouteStartPoint(point);
    await refreshNearbyTerrain(point, { fetchImpl, exact: true });
    expect(await getNearbyTerrain(point, true)).toBeDefined();
    expect(await clearRouteStartPoint()).toBe(true);
    expect(await getNearbyTerrain(point, true)).toBeUndefined();
    expect(JSON.stringify(await MetaRepo.get('nearbyTerrain'))).not.toContain('52.1235');
  });

  it('a new starting point does not leave the hills around the old point', async () => {
    await wipeAllData();
    await saveRouteStartPoint(point);
    await refreshNearbyTerrain(point, { fetchImpl, exact: true });
    await saveRouteStartPoint({ lat: 52.2, lon: 5.7 });
    expect(await getNearbyTerrain(point, true)).toBeUndefined();
  });
});

describe('your own starting point on the device', () => {
  it('keeps a point to five decimals and wipes it with one tap', async () => {
    expect(await saveRouteStartPoint(fake)).toBe(true);
    expect(await getRouteStartPoint()).toEqual({ lat: 52.12346, lon: 5.65432 });
    expect(await clearRouteStartPoint()).toBe(true);
    expect(await getRouteStartPoint()).toBeUndefined();
    // Clearing without a point is fine too.
    expect(await clearRouteStartPoint()).toBe(true);
  });

  it('wiping the point forgets the loops of this visit, which start there', async () => {
    const at = { lat: 52.12346, lon: 5.65432 };
    keepSearch('q', at, { simple: { ok: false, reason: 'nothing' }, adventure: { ok: true, proposal: { style: 'adventure', source: 'brouter', points: [at], distanceM: 1, ascentM: 0, repeatedShare: 0 } }, shown: 'adventure' });
    expect(rememberedPlans('q', at)).toBeDefined();
    expect(await clearRouteStartPoint()).toBe(true);
    expect(rememberedPlans('q', at)).toBeUndefined();
  });

  it('keeps no broken point and reads a broken value as no point', async () => {
    expect(await saveRouteStartPoint({ lat: NaN, lon: 1 })).toBe(false);
    await MetaRepo.set('routeStartPoint', { lat: 'x', lon: 5 });
    expect(await getRouteStartPoint()).toBeUndefined();
  });

  // The fixed point is now the place "Thuis" and is in the backup. The old key `routeStartPoint`
  // is never in a backup, and the point is there only as a place, not in the settings.
  it('goes along as the place Thuis in a backup, never under the old key or in the settings', async () => {
    await saveRouteStartPoint(fake);
    const envelope = await buildBackupEnvelope();
    const backup = JSON.stringify(envelope);
    expect(backup).not.toContain('routeStartPoint');
    expect(JSON.stringify(envelope.payload.settings)).not.toContain('52.123');
    expect((envelope.payload as { places?: unknown }).places).toEqual([expect.objectContaining({ name: 'Thuis', home: true, lat: 52.12346, lon: 5.65432 })]);
  });

  it('an import takes no point along and does not wipe your own point', async () => {
    const envelope = await buildBackupEnvelope();
    await saveRouteStartPoint(fake);
    // An old or odd backup carrying a point never brings it in.
    const sneaky = JSON.parse(JSON.stringify(envelope));
    sneaky.payload.settings = { ...(sneaky.payload.settings ?? {}), routeStartPoint: { lat: 1, lon: 2 }, routeStart: 'exact' };
    const backup = normalizeBackupToCurrentModel(sneaky);
    const selections = defaultActionsForMode('full_restore');
    const policy = defaultPlanPolicyForMode('full_restore');
    const preview = await buildImportPreview(backup, selections, policy);
    const snapshot = await createPreImportSnapshot();
    const plan = createImportPlan(backup, 'full_restore', selections, policy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id);
    await applyImportPlan(backup, plan);
    expect(await getRouteStartPoint()).toEqual({ lat: 52.12346, lon: 5.65432 });
    expect(JSON.stringify(await SettingsRepo.get())).not.toContain('routeStartPoint');
    expect(JSON.stringify(await buildBackupEnvelope())).not.toContain('routeStartPoint');
  });

  it('a backup with an unknown value for the starting point drops it', () => {
    const skipped = { n: 0 };
    const cleaned = cleanSettings({ routeStart: 'ergens', routeStartPoint: { lat: 1, lon: 2 } }, skipped) as Record<string, unknown>;
    expect(cleaned.routeStart).toBeUndefined();
    expect(cleaned.routeStartPoint).toBeUndefined();
  });

  it('an old backup keeps its own choice; without a field Waar je nu bent applies', () => {
    const clean = (v: Record<string, unknown>) => cleanSettings(v, { n: 0 }) as Record<string, unknown>;
    expect(clean({ routeStart: 'exact' }).routeStart).toBe('exact');
    expect(clean({ routeStart: 'approx' }).routeStart).toBe('approx');
    expect(clean({ routeStart: 'here' }).routeStart).toBe('here');
    expect(resolveRouteStart(clean({}).routeStart)).toBe('here');
    expect(resolveRouteStart(clean({ routeStart: 'ergens' }).routeStart)).toBe('here');
  });
});

describe('Gebruik waar ik nu ben', () => {
  it('keeps a good place and returns it', async () => {
    const out = await locateStartHere({ limitMs: 50, askPermission: noAsk, watch: once({ ...fake, accuracyM: 20 }) });
    expect(out).toEqual({ ok: true, point: { lat: 52.12346, lon: 5.65432 } });
    expect(await getRouteStartPoint()).toEqual({ lat: 52.12346, lon: 5.65432 });
  });

  it('no permission: a reason and nothing kept', async () => {
    const out = await locateStartHere({ limitMs: 50, askPermission: noAsk, watch: fails('denied') });
    expect(out).toEqual({ ok: false, reason: 'denied' });
    expect(await getRouteStartPoint()).toBeUndefined();
  });

  it('no answer within the time limit: timeout, nothing kept', async () => {
    const out = await locateStartHere({ askPermission: noAsk, watch: silent, limitMs: 20 });
    expect(out).toEqual({ ok: false, reason: 'timeout' });
    expect(await getRouteStartPoint()).toBeUndefined();
  });

  it('if the Android window hangs, the waiting stops after its own wide limit', async () => {
    vi.useFakeTimers();
    try {
      const pending = locateStartHere({ limitMs: 50, askPermission: () => new Promise(() => undefined), watch: once({ ...fake, accuracyM: 5 }) });
      await vi.advanceTimersByTimeAsync(61_000);
      expect((await pending).ok).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a rough place does not count as a starting point', async () => {
    const out = await locateStartHere({ limitMs: 50, askPermission: noAsk, watch: once({ ...fake, accuracyM: 2000 }) });
    expect(out).toMatchObject({ ok: false, reason: 'coarse' });
    expect(await getRouteStartPoint()).toBeUndefined();
  });

  it('a place that can be a few streets beside your door does not count either: the limit is 50 m', async () => {
    expect(await locateStartHere({ limitMs: 50, askPermission: noAsk, watch: once({ ...fake, accuracyM: 51 }) })).toMatchObject({ ok: false, reason: 'coarse' });
    expect(await getRouteStartPoint()).toBeUndefined();
    expect((await locateStartHere({ limitMs: 50, askPermission: noAsk, watch: once({ ...fake, accuracyM: 50 }) })).ok).toBe(true);
  });

  it('a browser without location and a broken answer give a reason', async () => {
    expect(await locateStartHere({ limitMs: 50, askPermission: noAsk, watch: fails('unsupported') })).toEqual({ ok: false, reason: 'unsupported' });
    expect(await locateStartHere({ limitMs: 50, askPermission: noAsk, watch: once({ lat: NaN, lon: 1, accuracyM: 5 }) })).toEqual({ ok: false, reason: 'unavailable' });
  });

  it('an error at the permission is no error of the place', async () => {
    const out = await locateStartHere({ limitMs: 50, askPermission: async () => { throw new Error('plugin stuk'); }, watch: once({ ...fake, accuracyM: 10 }) });
    expect(out.ok).toBe(true);
  });
});

describe('Gebruik waar ik nu ben, stricter', () => {
  it('a place without accuracy counts as rough', async () => {
    expect(await locateStartHere({ limitMs: 50, askPermission: noAsk, watch: once(fake) })).toMatchObject({ ok: false, reason: 'coarse' });
  });
  it('no access in the app: refused, without asking for the place', async () => {
    const watch = vi.fn(once({ ...fake, accuracyM: 5 }));
    expect(await locateStartHere({ limitMs: 50, askPermission: async () => 'denied', watch })).toEqual({ ok: false, reason: 'denied' });
    expect(watch).not.toHaveBeenCalled();
  });
  it('panel closed while determining: nothing kept', async () => {
    const stop = new AbortController();
    const out = await locateStartHere({ limitMs: 50, askPermission: noAsk, watch: (onFix) => { stop.abort(); queueMicrotask(() => onFix({ ...fake, accuracyM: 5 })); return () => undefined; }, signal: stop.signal });
    expect(out.ok).toBe(false);
    expect(await getRouteStartPoint()).toBeUndefined();
  });
});

// A device that follows your position like Android indoors: coarse first, maybe sharper later.
function device() {
  let fix: ((pos: Position2) => void) | undefined;
  let fail: ((reason: LocateFailure) => void) | undefined;
  const state = { started: 0, stopped: 0 };
  const watch: WatchFn = (onFix, onFail) => {
    state.started += 1;
    fix = onFix;
    fail = onFail;
    return () => {
      state.stopped += 1;
    };
  };
  return { watch, state, fix: (accuracyM: number) => fix?.({ ...fake, accuracyM }), fail: (reason: LocateFailure) => fail?.(reason) };
}

describe('Waar je nu bent: follow until your place is sharp', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    return () => vi.useRealTimers();
  });

  it('first rough, then sharp within the limit: the sharp place counts and following stops', async () => {
    const d = device();
    const pending = locateStartHere({ persist: false, askPermission: noAsk, watch: d.watch });
    await vi.advanceTimersByTimeAsync(0);
    d.fix(1200);
    await vi.advanceTimersByTimeAsync(3_000);
    d.fix(400);
    await vi.advanceTimersByTimeAsync(3_000);
    d.fix(18);
    expect(await pending).toEqual({ ok: true, point: { lat: 52.12346, lon: 5.65432 } });
    expect(d.state).toEqual({ started: 1, stopped: 1 });
  });

  it('only rough until the limit: coarse, with the line about outside or a window, and following stops', async () => {
    const d = device();
    const pending = locateStartHere({ persist: false, askPermission: noAsk, watch: d.watch });
    await vi.advanceTimersByTimeAsync(0);
    d.fix(900);
    await vi.advanceTimersByTimeAsync(14_000);
    d.fix(120);
    await vi.advanceTimersByTimeAsync(1_001);
    const out = await pending;
    expect(out).toMatchObject({ ok: false, reason: 'coarse' });
    expect(askStartLine('coarse', false)).toBe('Je plek is nog niet scherp genoeg. Probeer het buiten of bij een raam opnieuw, of kies hierboven Andere plek.');
    expect(d.state.stopped).toBe(1);
  });

  it('not a single place until the limit: timeout', async () => {
    const d = device();
    const pending = locateStartHere({ persist: false, askPermission: noAsk, watch: d.watch });
    await vi.advanceTimersByTimeAsync(15_001);
    expect(await pending).toEqual({ ok: false, reason: 'timeout' });
    expect(d.state.stopped).toBe(1);
  });

  it('access refused: denied, without following', async () => {
    const d = device();
    expect(await locateStartHere({ persist: false, askPermission: async () => 'denied', watch: d.watch })).toEqual({ ok: false, reason: 'denied' });
    expect(d.state.started).toBe(0);
  });

  it('refused by the device while following: denied, and following stops', async () => {
    const d = device();
    const pending = locateStartHere({ persist: false, askPermission: noAsk, watch: d.watch });
    await vi.advanceTimersByTimeAsync(0);
    d.fail('denied');
    expect(await pending).toEqual({ ok: false, reason: 'denied' });
    expect(d.state.stopped).toBe(1);
  });

  it('only approximately allowed: approximate, right away, with the sentence about Precieze locatie', async () => {
    const d = device();
    expect(await locateStartHere({ persist: false, askPermission: async () => 'approximate', watch: d.watch })).toEqual({ ok: false, reason: 'approximate' });
    expect(d.state.started).toBe(0);
    expect(askStartLine('approximate', true)).toBe('Android geeft alleen je plek bij benadering. Zet Precieze locatie aan voor ASCEND in de instellingen van je telefoon. Probeer het opnieuw, of kies hierboven Andere plek of Thuis.');
  });

  it('the request for access throws: no coarse, the place is simply tried', async () => {
    const d = device();
    const pending = locateStartHere({ persist: false, askPermission: async () => { throw new Error('plugin stuk'); }, watch: d.watch });
    await vi.advanceTimersByTimeAsync(0);
    expect(d.state.started).toBe(1);
    d.fix(12);
    expect((await pending).ok).toBe(true);
  });

  it("'unknown' or 'prompt' after the question is no refusal: the place is tried", async () => {
    for (const perm of ['unknown', 'prompt']) {
      const d = device();
      const pending = locateStartHere({ persist: false, askPermission: async () => perm, watch: d.watch });
      await vi.advanceTimersByTimeAsync(0);
      d.fix(12);
      expect((await pending).ok).toBe(true);
    }
  });

  it('Sluiten halfway: following stops at once and nothing counts anymore', async () => {
    const d = device();
    const stop = new AbortController();
    const pending = locateStartHere({ askPermission: noAsk, watch: d.watch, signal: stop.signal });
    await vi.advanceTimersByTimeAsync(0);
    d.fix(800);
    await vi.advanceTimersByTimeAsync(4_000);
    stop.abort();
    expect(d.state.stopped).toBe(1);
    d.fix(10);
    expect((await pending).ok).toBe(false);
    vi.useRealTimers();
    expect(await getRouteStartPoint()).toBeUndefined();
  });

  it('a late answer after the limit does not count', async () => {
    const d = device();
    const pending = locateStartHere({ askPermission: noAsk, watch: d.watch });
    await vi.advanceTimersByTimeAsync(0);
    d.fix(300);
    await vi.advanceTimersByTimeAsync(15_001);
    d.fix(8);
    expect(await pending).toMatchObject({ ok: false, reason: 'coarse' });
    expect(d.state.stopped).toBe(1);
    vi.useRealTimers();
    expect(await getRouteStartPoint()).toBeUndefined();
  });

  it('a timeout of the device itself does not stop: your own limit decides', async () => {
    const d = device();
    const pending = locateStartHere({ persist: false, askPermission: noAsk, watch: d.watch });
    await vi.advanceTimersByTimeAsync(0);
    d.fail('timeout');
    await vi.advanceTimersByTimeAsync(2_000);
    d.fix(30);
    expect((await pending).ok).toBe(true);
  });

  it('not available after a rough place: coarse, without a rough place: unavailable', async () => {
    const a = device();
    const first = locateStartHere({ persist: false, askPermission: noAsk, watch: a.watch });
    await vi.advanceTimersByTimeAsync(0);
    a.fix(700);
    a.fail('unavailable');
    expect(await first).toMatchObject({ ok: false, reason: 'coarse' });
    const b = device();
    const second = locateStartHere({ persist: false, askPermission: noAsk, watch: b.watch });
    await vi.advanceTimersByTimeAsync(0);
    b.fail('unavailable');
    expect(await second).toEqual({ ok: false, reason: 'unavailable' });
  });
});

describe('a starting point from the map', () => {
  it('Start hier: the tapped point applies only now and keeps nothing', async () => {
    const r = await startFromMap({ tap: fake });
    expect(r).toEqual({ ok: true, point: { lat: 52.12346, lon: 5.65432 } });
    expect(await getRouteStartPoint()).toBeUndefined();
  });

  it('Start hier does not move Thuis', async () => {
    expect(await saveRouteStartPoint({ lat: 51.5, lon: 4.5 })).toBe(true);
    const r = await startFromMap({ tap: fake });
    expect(r.ok).toBe(true);
    expect(await getRouteStartPoint()).toEqual({ lat: 51.5, lon: 4.5 });
  });

  it('Maak dit Thuis: deliberate, then Thuis moves to the tapped point', async () => {
    expect(await saveRouteStartPoint({ lat: 51.5, lon: 4.5 })).toBe(true);
    expect(await saveRouteStartPoint(fake, 'map')).toBe(true);
    expect(await getRouteStartPoint()).toEqual({ lat: 52.12346, lon: 5.65432 });
  });

  it('Gebruik waar ik nu ben (setting): a rough place (800 m) does not count and keeps nothing', async () => {
    const r = await locateStartHere({ limitMs: 50, askPermission: noAsk, watch: once({ ...fake, accuracyM: 800 }) });
    expect(r).toMatchObject({ ok: false, reason: 'coarse' });
    expect(r.ok ? '' : startFailureReason(r.reason)).toBe('Je plek is nog niet scherp genoeg. Probeer het buiten of bij een raam opnieuw.');
    expect(await getRouteStartPoint()).toBeUndefined();
  });

  it('Gebruik waar ik nu ben (setting): a fine place becomes the starting point', async () => {
    const r = await locateStartHere({ limitMs: 50, askPermission: noAsk, watch: once({ ...fake, accuracyM: 8 }) });
    expect(r.ok).toBe(true);
    expect(await getRouteStartPoint()).toBeDefined();
  });

  it('fine permission refused in the app: no starting point', async () => {
    expect(await locateStartHere({ limitMs: 50, askPermission: async () => 'denied', watch: once({ ...fake, accuracyM: 8 }) })).toEqual({ ok: false, reason: 'denied' });
  });

  it('a broken point or a closed panel keeps nothing', async () => {
    expect(await startFromMap({ tap: { lat: 99, lon: 0 } })).toEqual({ ok: false, reason: 'unavailable' });
    const stop = new AbortController();
    stop.abort();
    expect(await startFromMap({ tap: fake }, { signal: stop.signal })).toEqual({ ok: false, reason: 'timeout' });
    expect(await getRouteStartPoint()).toBeUndefined();
  });
});

describe('Ondergrond of the map in a backup', () => {
  it('an old or unknown value (like the card that was never built) drops out', () => {
    const skipped = { n: 0 };
    const cleaned = cleanSettings({ routeMapBase: 'kaartje' }, skipped) as Record<string, unknown>;
    expect('routeMapBase' in cleaned).toBe(false);
    expect(skipped.n).toBe(1);
    expect((cleanSettings({ routeMapBase: 'light' }, { n: 0 }) as Record<string, unknown>).routeMapBase).toBe('light');
  });
});

describe('Waar je nu bent: the place of now is not kept', () => {
  it('a good place comes back without touching the fixed point', async () => {
    await saveRouteStartPoint(fake);
    const out = await locateStartHere({ limitMs: 50, persist: false, askPermission: noAsk, watch: once({ lat: 52.2, lon: 5.2, accuracyM: 10 }) });
    expect(out).toEqual({ ok: true, point: { lat: 52.2, lon: 5.2 } });
    expect(await getRouteStartPoint()).toEqual({ lat: 52.12346, lon: 5.65432 });
  });

  it('a place rougher than 50 m does not count, not with Waar je nu bent either', async () => {
    const out = await locateStartHere({ limitMs: 50, persist: false, askPermission: noAsk, watch: once({ lat: 52.2, lon: 5.2, accuracyM: 51 }) });
    expect(out).toMatchObject({ ok: false, reason: 'coarse' });
    expect(await getRouteStartPoint()).toBeUndefined();
  });

  it('location refused: a reason', async () => {
    const out = await locateStartHere({ limitMs: 50, persist: false, askPermission: noAsk, watch: fails('denied') });
    expect(out).toEqual({ ok: false, reason: 'denied' });
  });
});

