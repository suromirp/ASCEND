import { beforeEach, describe, expect, it, vi } from 'vitest';
import { wipeAllData } from './database';
import { buildBackupEnvelope } from './backupExport';
import { grantTerrainConsent } from './nearbyTerrain';

const TERRAIN_FETCH_DAYS = 30;
import { adventurePlacesNear } from './adventurePlaces';
import type { TileDecoder } from '../integrations/elevationTiles';
import { tileRgba } from '../engine/fixtures/hillTiles';
import { resetOverpassCooldown } from '../integrations/overpass';

// Nagemaakte plekken en antwoorden, rond de nagemaakte heuvel van de fixture: geen netwerk, geen echte plaats.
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

describe('avontuurlijke plekken in de opslag (I-216)', () => {
  it('zonder ja op heuvels zoeken: niets gevraagd, geen lijst', async () => {
    const f = fake();
    expect(await adventurePlacesNear(start, 25, opts(f))).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });

  it('de heuvel bovenaan met reliëf, bewaarde namen weg; binnen dertig dagen niet opnieuw', async () => {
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
    // Alleen de afgeronde start ging naar Overpass.
    const body = decodeURIComponent(String((f.mock.calls.find(([u]) => !/\.webp$/.test(String(u))) as unknown as [string, RequestInit])[1].body));
    expect(body).not.toContain('50.123456');
    expect(body).not.toContain('Ergens');
  });

  it('hoogte uit: geen tegels, de lijst op soort en afstand', async () => {
    await grantTerrainConsent();
    const f = fake();
    const list = await adventurePlacesNear(start, 75, opts(f, { relief: false }));
    expect(list[0].reliefM).toBeUndefined();
    expect(f.mock.calls.some(([u]) => /\.webp$/.test(String(u)))).toBe(false);
  });

  it('een fout geeft een lege lijst en gaat nooit mee in de back-up', async () => {
    await grantTerrainConsent();
    expect(await adventurePlacesNear(start, 25, opts(fake(), { fetchImpl: as(vi.fn(async () => new Response('{}', { status: 504 }))) }))).toEqual([]);
    await adventurePlacesNear(start, 75, opts(fake()));
    const backup = JSON.stringify(await buildBackupEnvelope());
    expect(backup).not.toContain('adventurePlaces');
    expect(backup).not.toContain('Nagemaakte Top');
  });
});

// Elke test begint zonder 429 van een eerdere test (I-219).
beforeEach(() => resetOverpassCooldown());
