import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MetaRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { grantTerrainConsent } from './nearbyTerrain';

const TERRAIN_FETCH_DAYS = 30;
import { adventurePlacesNear } from './adventurePlaces';
import type { TileDecoder } from '../../integrations/elevationTiles';
import { tileRgba } from '../../test/fixtures/hillTiles';
import { resetOverpassCooldown } from '../../integrations/overpass';

// Made-up places and answers around the made-up hill of the fixture: no network, no real place.
const start = { name: 'Ergens', lat: 50.123456, lon: 10.354321 };
const found = { elements: [
  { type: 'node', id: 1, lat: 50.2, lon: 10.4, tags: { natural: 'peak', name: 'Nagemaakte Top' } },
  { type: 'way', id: 2, center: { lat: 50.15, lon: 11.0 }, tags: { leisure: 'nature_reserve', name: 'Vlak Veld' } },
  { type: 'node', id: 3, lat: 50.13, lon: 10.36, tags: { tourism: 'viewpoint', name: 'Bewaard Punt' } },
] };
const decode: TileDecoder = async (blob) => {
  const [z, x, y] = (await blob.text()).split('/').map(Number);
  return { rgba: tileRgba({ z, x, y }, 128), width: 128, height: 128 };
};
const fake = () => vi.fn(async (url: string | URL | Request) => {
  const u = String(url);
  const k = u.match(/(\d+)\/(\d+)\/(\d+)\.webp$/);
  if (k) return new Response(k.slice(1).join('/'));
  return new Response(JSON.stringify(found));
});
const as = (f: unknown) => f as typeof fetch;
const opts = (f: ReturnType<typeof fake>, extra: Partial<Parameters<typeof adventurePlacesNear>[2]> = {}) => ({ relief: true, exclude: ['bewaard punt'], needsClimb: true, fetchImpl: as(f), decode, ...extra });

beforeEach(async () => {
  await wipeAllData();
});

describe('adventurous places in the storage', () => {
  it('without yes to searching for hills: nothing asked, no list', async () => {
    const f = fake();
    expect(await adventurePlacesNear(start, 25, opts(f))).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });

  it('the hill at the top with relief, kept names gone; not again within thirty days', async () => {
    await grantTerrainConsent();
    const f = fake();
    const now = new Date('2026-11-29T10:00:00.000Z');
    const list = await adventurePlacesNear(start, 75, opts(f, { now }));
    expect(list.map((p) => p.name)).toEqual(['Nagemaakte Top', 'Vlak Veld']);
    expect(list[0].reliefM).toBeGreaterThanOrEqual(30);
    expect(list[1].flat).toBe(true);
    const calls = f.mock.calls.length;
    await adventurePlacesNear(start, 75, opts(f, { now: new Date(now.getTime() + (TERRAIN_FETCH_DAYS - 1) * 86_400_000) }));
    expect(f.mock.calls.length).toBe(calls);
    // Only the rounded start went to Overpass.
    const body = decodeURIComponent(String((f.mock.calls.find(([u]) => !/\.webp$/.test(String(u))) as unknown as [string, RequestInit])[1].body));
    expect(body).not.toContain('50.123456');
    expect(body).not.toContain('Ergens');
  });

  it('elevation off: no tiles, the list by kind and distance', async () => {
    await grantTerrainConsent();
    const f = fake();
    const list = await adventurePlacesNear(start, 75, opts(f, { relief: false }));
    expect(list[0].reliefM).toBeUndefined();
    expect(f.mock.calls.some(([u]) => /\.webp$/.test(String(u)))).toBe(false);
  });

  it('an error gives an empty list and never goes along in the backup', async () => {
    await grantTerrainConsent();
    expect(await adventurePlacesNear(start, 25, opts(fake(), { fetchImpl: as(vi.fn(async () => new Response('{}', { status: 504 }))) }))).toEqual([]);
    await adventurePlacesNear(start, 75, opts(fake()));
    const backup = JSON.stringify(await buildBackupEnvelope());
    expect(backup).not.toContain('adventurePlaces');
    expect(backup).not.toContain('Nagemaakte Top');
  });

  it('in the Netherlands the ground answers: no tile, also over an older number from a tile', async () => {
    await grantTerrainConsent();
    const forest = { elements: [{ type: 'way', id: 9, center: { lat: 52.91, lon: 6.47 }, tags: { leisure: 'nature_reserve', name: 'Nagemaakt Bos' } }] };
    const f = vi.fn(async (_url: string | URL | Request) => new Response(JSON.stringify(forest)));
    const near = { name: 'Ergens', lat: 52.9, lon: 6.4 };
    const list = await adventurePlacesNear(near, 25, { relief: true, exclude: [], needsClimb: true, fetchImpl: as(f), decode });
    expect(list).toMatchObject([{ name: 'Nagemaakt Bos', flat: true }]);
    expect(f.mock.calls.some(([u]) => /\.webp$/.test(String(u)))).toBe(false);
    const all = await MetaRepo.get<Record<string, { reliefs: Record<string, number> }>>('adventurePlaces');
    for (const one of Object.values(all ?? {})) for (const key of Object.keys(one.reliefs)) one.reliefs[key] = 40;
    await MetaRepo.set('adventurePlaces', all);
    expect(await adventurePlacesNear(near, 25, { relief: true, exclude: [], needsClimb: true, fetchImpl: as(f), decode })).toMatchObject([{ flat: true }]);
  });
});

// Each test starts without a 429 from an earlier test.
beforeEach(() => resetOverpassCooldown());
