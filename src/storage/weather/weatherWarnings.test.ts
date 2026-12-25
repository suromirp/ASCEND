import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsRepo, wipeAllData } from '../core/database';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { getWarningForecast, refreshWarningForecast } from './weatherWarnings';
import { refreshAvalancheLevel } from '../route/avalanche';
import { regionFilesAt } from '../../engine/route/avalanche';
import { buildBackupEnvelope } from '../integrations/backupExport';

// Made-up places and answers: no network.
const place = { name: 'Bergdorp', lat: 45.1, lon: 6.9 };
const answer = { utc_offset_seconds: 7200, hourly: { time: ['2027-07-02T14:00'], temperature_2m: [31], wind_gusts_10m: [40], weather_code: [95] } };
const ok = () => vi.fn(async () => new Response(JSON.stringify(answer), { status: 200 }));
const asFetch = (f: unknown) => f as typeof fetch;

beforeEach(async () => {
  await wipeAllData();
});

describe('weather warnings in the storage', () => {
  it('fetches, keeps per place, and does not ask again within the hour', async () => {
    const f = ok();
    const first = await refreshWarningForecast(place, { fetchImpl: asFetch(f), now: new Date('2027-07-01T18:00:00Z') });
    expect(first?.utcOffsetSec).toBe(7200);
    expect(first?.hours[0]).toEqual({ time: '2027-07-02T14:00', tempC: 31, gustKmh: 40, code: 95 });
    await refreshWarningForecast(place, { fetchImpl: asFetch(f), now: new Date('2027-07-01T18:30:00Z') });
    expect(f).toHaveBeenCalledTimes(1);
    // A second place gets its own request and the first stays saved.
    await refreshWarningForecast({ name: 'Elders', lat: 46, lon: 7 }, { fetchImpl: asFetch(f), now: new Date('2027-07-01T18:31:00Z') });
    expect(f).toHaveBeenCalledTimes(2);
    expect(await getWarningForecast(place)).toBeDefined();
  });

  it('keeps the previous one on an error, gives nothing for a new place, and never goes along in the backup', async () => {
    await refreshWarningForecast(place, { fetchImpl: asFetch(ok()), now: new Date('2027-07-01T18:00:00Z') });
    const fail = vi.fn(async () => new Response('', { status: 500 }));
    expect(await refreshWarningForecast(place, { fetchImpl: asFetch(fail), now: new Date('2027-07-01T21:00:00Z') })).toBeDefined();
    expect(await refreshWarningForecast({ name: 'Elders', lat: 46, lon: 7 }, { fetchImpl: asFetch(fail), now: new Date('2027-07-01T21:00:00Z') })).toBeUndefined();
    const backup = JSON.stringify(await buildBackupEnvelope());
    expect(backup).not.toContain('Bergdorp');
    expect(backup).not.toContain('weatherWarningCache');
  });

  it('stops after the time limit without an error', async () => {
    const never = vi.fn(() => new Promise<Response>(() => {}));
    expect(await refreshWarningForecast(place, { fetchImpl: asFetch(never), limitMs: 20, now: new Date('2027-07-01T18:00:00Z') })).toBeUndefined();
  });
});

describe('the settings in a backup', () => {
  it('go along, and a broken value drops out and means the advice', async () => {
    await SettingsRepo.set({ weatherWarnings: false, avalancheBulletin: false });
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    expect(normalizeBackupToCurrentModel(envelope).settings).toMatchObject({ weatherWarnings: false, avalancheBulletin: false });
    envelope.payload.settings = { ...envelope.payload.settings, weatherWarnings: 'ja', avalancheBulletin: 1 };
    const s = normalizeBackupToCurrentModel(envelope).settings ?? {};
    expect('weatherWarnings' in s).toBe(false);
    expect('avalancheBulletin' in s).toBe(false);
  });
});

// A square area around the place, with a bulletin of level 3 for it.
const square = [[6.5, 44.5], [7.5, 44.5], [7.5, 45.5], [6.5, 45.5], [6.5, 44.5]];
const regions = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { id: 'XX-01' }, geometry: { type: 'Polygon', coordinates: [square] } }] };
const ratings = { maxDangerRatings: { 'XX-01': 3, 'XX-01:pm': 4, 'XX-02': 0 } };
const eaws = () => vi.fn(async (url: string) => new Response(JSON.stringify(url.includes('micro-regions') ? regions : ratings), { status: 200 }));

describe('avalanche danger in the storage', () => {
  it('finds the area on the device, fetches the class and remembers both', async () => {
    const f = eaws();
    expect(await refreshAvalancheLevel(place, '2027-02-10', { fetchImpl: asFetch(f), now: new Date('2027-02-09T18:00:00Z') })).toBe(3);
    // The place itself never leaves: only a file name and a date.
    for (const [url] of f.mock.calls) expect(String(url)).not.toContain('45.1');
    const calls = f.mock.calls.length;
    expect(await refreshAvalancheLevel(place, '2027-02-10', { fetchImpl: asFetch(f), now: new Date('2027-02-09T19:00:00Z') })).toBe(3);
    expect(f.mock.calls.length).toBe(calls);
    const backup = JSON.stringify(await buildBackupEnvelope());
    expect(backup).not.toContain('XX-01');
  });

  it('without a bulletin, outside the known areas or without a network: nothing, without an error', async () => {
    const none = vi.fn(async (url: string) => new Response(JSON.stringify(url.includes('micro-regions') ? regions : { maxDangerRatings: { 'XX-01': 0 } }), { status: 200 }));
    expect(await refreshAvalancheLevel(place, '2027-02-10', { fetchImpl: asFetch(none), now: new Date('2027-02-09T18:00:00Z') })).toBeUndefined();
    const f = eaws();
    expect(await refreshAvalancheLevel({ name: 'Polder', lat: 52.1, lon: 5.1 }, '2027-02-10', { fetchImpl: asFetch(f) })).toBeUndefined();
    expect(f).not.toHaveBeenCalled();
    const offline = vi.fn(async () => { throw new TypeError('offline'); });
    expect(await refreshAvalancheLevel({ name: 'Ander dorp', lat: 45.3, lon: 6.8 }, '2027-02-10', { fetchImpl: asFetch(offline) })).toBeUndefined();
  });

  it('does not remember a "no area" when another file did not answer', async () => {
    const spot = { name: 'Grensplek', lat: 45.3, lon: 6.8 };
    expect(regionFilesAt(spot.lat, spot.lon).length).toBeGreaterThan(1);
    let n = 0;
    const flaky = vi.fn(async () => { n += 1; if (n === 1) return new Response(JSON.stringify({ type: 'FeatureCollection', features: [] }), { status: 200 }); throw new TypeError('time-out'); });
    expect(await refreshAvalancheLevel(spot, '2027-02-10', { fetchImpl: asFetch(flaky), now: new Date('2027-02-09T18:00:00Z') })).toBeUndefined();
    // A failure is not a no: the area is looked up again next time.
    expect(await refreshAvalancheLevel(spot, '2027-02-10', { fetchImpl: asFetch(eaws()), now: new Date('2027-02-09T19:00:00Z') })).toBe(3);
  });
});
