import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MetaRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import type { RoutePlans } from '../../engine/route/planner/planInput';

// A made-up spot in the IJsselmeer; the marker in the notice proves what a backup holds.
const AT = { lat: 52.5, lon: 5.5 };
const loop = { ok: true as const, proposal: { style: 'adventure' as const, source: 'brouter' as const, points: [AT, { lat: 52.51, lon: 5.5 }, AT], distanceM: 6000, ascentM: 0, repeatedShare: 0 } };
const OTHER = { lat: 52.6, lon: 5.6 };
const plans: RoutePlans = { simple: loop, adventure: loop, notice: 'kept-loop-marker' };
const KEY = 'routeSearchMemory';
const DAY = 86_400_000;
const NOW = new Date('2026-11-11T08:00:00.000Z');
const later = (days: number) => new Date(NOW.getTime() + days * DAY);
const written = () => vi.waitFor(async () => expect(await MetaRepo.get(KEY)).toBeDefined());

// A fresh copy of the module is the app opened again.
const open = async () => {
  vi.resetModules();
  return import('./searchMemory');
};

beforeEach(async () => {
  await wipeAllData();
});

describe('loops kept per place', () => {
  it('are there again after the app was closed, for the same place and question', async () => {
    const first = await open();
    first.keepSearch('6 km', AT, plans, NOW);
    await written();
    const second = await open();
    expect(second.searchesAwake()).toBe(false);
    expect(second.rememberedPlans('6 km', AT, later(1))).toBeUndefined();
    await second.wakeSearches(later(1));
    expect(second.searchesAwake()).toBe(true);
    expect(second.rememberedPlans('6 km', AT, later(1))).toEqual(plans);
    expect(second.rememberedPlans('8 km', AT, later(1))).toBeUndefined();
    expect(second.rememberedPlans('6 km', { lat: 52.6, lon: 5.5 }, later(1))).toBeUndefined();
  });
  it('end after three days, also in an app that stayed open, and the next answer writes them away', async () => {
    const first = await open();
    first.keepSearch('6 km', AT, plans, NOW);
    await written();
    expect(first.rememberedPlans('6 km', AT, later(2.9))).toEqual(plans);
    expect(first.rememberedPlans('6 km', AT, later(3.1))).toBeUndefined();
    const second = await open();
    await second.wakeSearches(later(3.1));
    expect(second.rememberedPlans('6 km', AT, later(3.1))).toBeUndefined();
    second.keepSearch('8 km', AT, plans, later(3.1));
    await vi.waitFor(async () => expect(JSON.stringify(await MetaRepo.get(KEY))).toContain('8 km'));
    expect(JSON.stringify(await MetaRepo.get(KEY))).not.toContain('6 km');
  });
  it('kept by an earlier version with a better one beside it, open on the better one', async () => {
    const first = await open();
    const best = { ...loop.proposal, distanceM: 5000 };
    first.keepSearch('6 km', AT, { ...plans, better: { style: 'adventure', proposal: best } }, NOW);
    await written();
    const second = await open();
    await second.wakeSearches(later(1));
    const back = second.rememberedPlans('6 km', AT, later(1));
    expect(back?.adventure).toEqual({ ok: true, proposal: best });
    expect(back?.better).toBeUndefined();
  });
  it('are not in the backup', async () => {
    const m = await open();
    m.keepSearch('6 km', AT, plans, NOW);
    await written();
    expect(JSON.stringify(await buildBackupEnvelope())).not.toContain('kept-loop-marker');
  });
  it('are gone from the phone when they are forgotten, and a read under way does not bring them back', async () => {
    const first = await open();
    first.keepSearch('6 km', AT, plans, NOW);
    await written();
    const second = await open();
    const waking = second.wakeSearches(NOW);
    expect(await second.forgetSearches()).toBe(true);
    await waking;
    expect(second.rememberedPlans('6 km', AT, NOW)).toBeUndefined();
    expect(await MetaRepo.get(KEY)).toBeUndefined();
  });
  it('a half answer is not kept, and a broken stored value gives nothing', async () => {
    const first = await open();
    first.keepSearch('6 km', AT, { ...plans, more: true }, NOW);
    await new Promise((r) => setTimeout(r, 20));
    expect(await MetaRepo.get(KEY)).toBeUndefined();
    await MetaRepo.set(KEY, [{ question: '6 km' }, 7, null, { question: '6 km', at: AT, plans, keptAt: 'yesterday' }]);
    const second = await open();
    await second.wakeSearches(NOW);
    expect(second.rememberedPlans('6 km', AT, NOW)).toBeUndefined();
  });
  it('are removed from the phone after three days, without a new search', async () => {
    const first = await open();
    first.keepSearch('6 km', AT, plans, NOW);
    first.keepSearch('6 km', OTHER, plans, later(2));
    await vi.waitFor(async () => expect((await MetaRepo.get<unknown[]>(KEY))?.length).toBe(2));
    const second = await open();
    await second.wakeSearches(later(3.5));
    expect((await MetaRepo.get<{ at: unknown }[]>(KEY))?.map((e) => e.at)).toEqual([OTHER]);
    const third = await open();
    await third.wakeSearches(later(6));
    expect(await MetaRepo.get(KEY)).toBeUndefined();
  });
  it('do not come back after everything was wiped in an app that stays open', async () => {
    const m = await open();
    const { wipeAllData: wipe } = await import('../core/database');
    m.keepSearch('6 km', AT, plans, NOW);
    await written();
    await wipe();
    expect(m.rememberedPlans('6 km', AT, NOW)).toBeUndefined();
    m.keepSearch('8 km', OTHER, plans, NOW);
    await written();
    expect(JSON.stringify(await MetaRepo.get(KEY))).not.toContain('6 km');
  });
  it('made in another language or app version are dropped, and removed from the phone', async () => {
    const first = await open();
    first.keepSearch('6 km', AT, plans, NOW);
    await written();
    const stored = (await MetaRepo.get<{ stamp: string }[]>(KEY))!;
    await MetaRepo.set(KEY, stored.map((e) => ({ ...e, stamp: e.stamp.replace('|', '|older') })));
    const second = await open();
    await second.wakeSearches(NOW);
    expect(second.rememberedPlans('6 km', AT, NOW)).toBeUndefined();
    expect(await MetaRepo.get(KEY)).toBeUndefined();
    await MetaRepo.set(KEY, stored);
    const third = await open();
    const text = await import('../../text/language');
    text.setTexts('en', {});
    await third.wakeSearches(NOW);
    expect(third.rememberedPlans('6 km', AT, NOW)).toBeUndefined();
  });
  it('an answer with broken loops is not read, so the route screen never opens on it', async () => {
    const first = await open();
    first.keepSearch('6 km', AT, plans, NOW);
    await written();
    const stored = (await MetaRepo.get<object[]>(KEY))!;
    await MetaRepo.set(KEY, stored.map((e) => ({ ...e, plans: {} })));
    const second = await open();
    await second.wakeSearches(NOW);
    expect(second.rememberedPlans('6 km', AT, NOW)).toBeUndefined();
  });
  it('made with an old area map stay for this visit only', async () => {
    const m = await open();
    m.keepSearch('6 km', AT, { ...plans, map: 'old' }, NOW);
    expect(m.rememberedPlans('6 km', AT, NOW)).toBeDefined();
    await new Promise((r) => setTimeout(r, 20));
    expect(await MetaRepo.get(KEY)).toBeUndefined();
  });
  it('"Opnieuw" drops the kept answer of that place, also from the phone', async () => {
    const m = await open();
    m.keepSearch('6 km', AT, plans, NOW);
    m.keepSearch('6 km', OTHER, plans, NOW);
    await vi.waitFor(async () => expect((await MetaRepo.get<unknown[]>(KEY))?.length).toBe(2));
    m.dropSearch('6 km', AT, NOW);
    expect(m.rememberedPlans('6 km', AT, NOW)).toBeUndefined();
    await vi.waitFor(async () => expect((await MetaRepo.get<unknown[]>(KEY))?.length).toBe(1));
  });
  it('removing a place, and moving or removing "Thuis", removes them from the phone', async () => {
    const m = await open();
    const places = await import('./places');
    const start = await import('./routeStart');
    expect(await start.saveRouteStartPoint(AT)).toBe(true);
    m.keepSearch('6 km', AT, plans, NOW);
    await written();
    expect(await start.saveRouteStartPoint(OTHER)).toBe(true);
    expect(await MetaRepo.get(KEY)).toBeUndefined();
    m.keepSearch('6 km', OTHER, plans, NOW);
    await written();
    expect(await start.clearRouteStartPoint()).toBe(true);
    expect(await MetaRepo.get(KEY)).toBeUndefined();
    expect(await places.savePlace({ id: 'p1', name: 'Bos', lat: OTHER.lat, lon: OTHER.lon, source: 'here', createdAt: '2026-11-11' })).toBe(true);
    m.keepSearch('6 km', OTHER, plans, NOW);
    await written();
    expect(await places.removePlace('p1')).toBe(true);
    expect(await MetaRepo.get(KEY)).toBeUndefined();
  });
  it('what this visit found stays in front of what was kept', async () => {
    const first = await open();
    first.keepSearch('6 km', AT, plans, NOW);
    await written();
    const second = await open();
    const newer: RoutePlans = { ...plans, notice: 'newer' };
    second.keepSearch('6 km', AT, newer, later(1));
    await second.wakeSearches(later(1));
    expect(second.rememberedPlans('6 km', AT, later(1))).toEqual(newer);
  });
});
