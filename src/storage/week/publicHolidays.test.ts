import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MetaRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { HOLIDAYS_KEY, readHolidayStore, readPublicHolidays, refreshPublicHolidays } from './publicHolidays';
import { mapPublicHolidays, publicHolidaysUrl } from '../../integrations/publicHolidays';

// Made-up answers in the shape of Nager.Date, so the tests use no network.
const answer = (year: number) => [
  { date: `${year}-04-06`, localName: 'Tweede Paasdag', name: 'Easter Monday', countryCode: 'NL', global: true, types: ['Public'] },
  { date: `${year}-04-27`, localName: 'Koningsdag', name: "King's Day", countryCode: 'NL', global: true, types: ['Public'] },
  { date: `${year}-05-05`, localName: 'Bevrijdingsdag', name: 'Liberation Day', countryCode: 'NL', global: true, types: ['Bank'] },
  { date: `${year}-06-01`, localName: 'Streekdag', name: 'Regional day', countryCode: 'NL', global: false, counties: ['NL-XX'], types: ['Public'] },
];
const yearOf = (url: string) => Number(url.split('/').at(-2));
const ok = () => vi.fn(async (url: string) => new Response(JSON.stringify(answer(yearOf(url))), { status: 200 }));
const as = (f: unknown) => f as typeof fetch;
const base = { enabled: true, country: 'NL', today: '2027-03-06', now: new Date('2027-03-06T08:00:00.000Z') };

beforeEach(async () => {
  await wipeAllData();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the adapter', () => {
  it('asks only a year and a country', () => {
    expect(publicHolidaysUrl(2027, 'nl')).toBe('https://date.nager.at/api/v3/PublicHolidays/2027/NL');
  });

  it('keeps only what applies nationally and is a real day off, with the source in source', () => {
    expect(mapPublicHolidays(answer(2027), 'NL')).toEqual([
      { date: '2027-04-06', name: 'Tweede Paasdag', country: 'NL', source: 'nager-date' },
      { date: '2027-04-27', name: 'Koningsdag', country: 'NL', source: 'nager-date' },
    ]);
    // An older answer with `type` instead of `types`.
    expect(mapPublicHolidays([{ date: '2027-01-01', localName: 'Nieuwjaarsdag', global: true, type: 'Public' }], 'NL')).toHaveLength(1);
    expect(() => mapPublicHolidays({ fout: true }, 'NL')).toThrow();
  });
});

describe('fetching and keeping public holidays', () => {
  it('fetch succeeded: kept, and that year is not asked again', async () => {
    const f = ok();
    const first = await refreshPublicHolidays({ ...base, fetchImpl: as(f) });
    expect(first.status).toBe('fetched');
    expect(first.holidays.map((h) => h.name)).toEqual(['Tweede Paasdag', 'Koningsdag']);
    const again = await refreshPublicHolidays({ ...base, fetchImpl: as(f) });
    expect(again.status).toBe('ready');
    expect(f).toHaveBeenCalledTimes(1);
    expect(await readPublicHolidays('NL')).toHaveLength(2);
  });

  it('fetch failed: a visible outcome, nothing kept as "geen feestdagen", again the next time', async () => {
    const bad = vi.fn(async () => new Response('kapot', { status: 500 }));
    const r = await refreshPublicHolidays({ ...base, fetchImpl: as(bad) });
    expect(r).toEqual({ status: 'failed', failure: 'failed', holidays: [] });
    // The failure is only in the outcome and not in the storage.
    expect(await MetaRepo.get(HOLIDAYS_KEY)).toBeUndefined();
    const f = ok();
    expect((await refreshPublicHolidays({ ...base, fetchImpl: as(f) })).status).toBe('fetched');
    expect(await readHolidayStore()).toEqual({ years: expect.any(Array) });
  });

  it('an old field failure in storage is not read and drops out on writing', async () => {
    await MetaRepo.set(HOLIDAYS_KEY, { years: [], failure: { country: 'NL', kind: 'offline', at: '2027-03-19T08:00:00.000Z' } });
    expect(await readHolidayStore()).toEqual({ years: [] });
    await refreshPublicHolidays({ ...base, fetchImpl: as(ok()) });
    expect(Object.keys((await MetaRepo.get<Record<string, unknown>>(HOLIDAYS_KEY))!)).toEqual(['years']);
  });

  it('fetching goes through the adapter (integrations/types.ts)', async () => {
    const fetchPublicHolidays = vi.fn(async (year: number, country: string) => [{ date: `${year}-12-25`, name: 'Eerste Kerstdag', country, source: 'test' }]);
    const r = await refreshPublicHolidays({ ...base, adapter: { id: 'test', label: 'Test', isConnected: () => true, fetchPublicHolidays } });
    expect(r.status).toBe('fetched');
    expect(fetchPublicHolidays).toHaveBeenCalledWith(2027, 'NL');
    expect(r.holidays.map((h) => h.source)).toEqual(['test']);
    // An adapter without holidays: a visible failure and no empty year.
    await wipeAllData();
    const none = await refreshPublicHolidays({ ...base, adapter: { id: 'leeg', label: 'Leeg', isConnected: () => true } });
    expect(none).toEqual({ status: 'failed', failure: 'failed', holidays: [] });
    expect(await MetaRepo.get(HOLIDAYS_KEY)).toBeUndefined();
  });

  it('time limit: an answer that does not come stops and reports it', async () => {
    const hang = vi.fn((_url: string, init?: RequestInit) => new Promise<Response>((_, reject) => {
      init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('afgebroken'), { name: 'AbortError' })));
    }));
    const r = await refreshPublicHolidays({ ...base, fetchImpl: as(hang), timeoutMs: 20, limitMs: 1000 });
    expect(r.status).toBe('failed');
    expect(r.failure).toBe('timeout');
    // Also the limit over everything together, when a request ignores its own limit.
    const deaf = vi.fn(() => new Promise<Response>(() => {}));
    const r2 = await refreshPublicHolidays({ ...base, fetchImpl: as(deaf), timeoutMs: 10_000, limitMs: 20 });
    expect(r2).toMatchObject({ status: 'failed', failure: 'timeout' });
  });

  it('offline: nothing asked, what was there stays', async () => {
    await refreshPublicHolidays({ ...base, fetchImpl: as(ok()) });
    vi.stubGlobal('navigator', { onLine: false });
    const f = ok();
    // In December the next year is needed, but there is no connection.
    const r = await refreshPublicHolidays({ ...base, today: '2027-12-02', fetchImpl: as(f) });
    expect(f).not.toHaveBeenCalled();
    expect(r.status).toBe('failed');
    expect(r.failure).toBe('offline');
    expect(r.holidays.map((h) => h.date)).toEqual(['2027-04-06', '2027-04-27']);
  });

  it('off: nothing is fetched', async () => {
    const f = ok();
    expect(await refreshPublicHolidays({ ...base, enabled: false, fetchImpl: as(f) })).toEqual({ status: 'off', holidays: [] });
    expect(f).not.toHaveBeenCalled();
    expect(await MetaRepo.get(HOLIDAYS_KEY)).toBeUndefined();
  });

  it('turn of the year: from December the next year too, after that nothing new', async () => {
    const f = ok();
    await refreshPublicHolidays({ ...base, fetchImpl: as(f) });
    const dec = await refreshPublicHolidays({ ...base, today: '2027-12-01', fetchImpl: as(f) });
    expect(f).toHaveBeenCalledTimes(2);
    expect(yearOf(String(f.mock.calls[1][0]))).toBe(2028);
    expect(dec.holidays.map((h) => h.date)).toEqual(['2027-04-06', '2027-04-27', '2028-04-06', '2028-04-27']);
    await refreshPublicHolidays({ ...base, today: '2028-01-01', fetchImpl: as(f) });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('per country: another country is asked separately', async () => {
    const f = ok();
    await refreshPublicHolidays({ ...base, fetchImpl: as(f) });
    await refreshPublicHolidays({ ...base, country: 'BE', fetchImpl: as(f) });
    expect(f).toHaveBeenCalledTimes(2);
    expect(String(f.mock.calls[1][0])).toContain('/2027/BE');
  });

  it('is not in the backup', async () => {
    await refreshPublicHolidays({ ...base, fetchImpl: as(ok()) });
    expect(JSON.stringify(await buildBackupEnvelope())).not.toContain('Koningsdag');
  });
});
