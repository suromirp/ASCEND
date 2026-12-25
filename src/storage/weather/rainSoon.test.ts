import { describe, it, expect, beforeEach, vi } from 'vitest';
import { clearRainSoonCache, refreshRainSoon } from './rainSoon';

const place = { name: 'Teststad', lat: 52.1, lon: 5.3 };
const body = { utc_offset_seconds: 3600, minutely_15: { time: ['2026-11-08T17:45'], precipitation: [0.4] } };
const ok = () => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));

beforeEach(() => clearRainSoonCache());

describe('refreshRainSoon', () => {
  it('fetches and uses the memory within ten minutes', async () => {
    const fetchImpl = vi.fn(ok) as unknown as typeof fetch;
    const now = new Date('2026-11-08T16:40:00Z');
    expect((await refreshRainSoon(place, { fetchImpl, now }))?.slots).toHaveLength(1);
    await refreshRainSoon(place, { fetchImpl, now: new Date(now.getTime() + 5 * 60_000) });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    await refreshRainSoon(place, { fetchImpl, now: new Date(now.getTime() + 11 * 60_000) });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('no network gives nothing and does not throw', async () => {
    const fetchImpl = (() => Promise.reject(new Error('offline'))) as unknown as typeof fetch;
    expect(await refreshRainSoon(place, { fetchImpl })).toBeUndefined();
  });

  it('a server that does not answer is let go after the limit', async () => {
    const fetchImpl = (() => new Promise(() => {})) as unknown as typeof fetch;
    expect(await refreshRainSoon(place, { fetchImpl, limitMs: 20 })).toBeUndefined();
  });

  it('an answer without quarter hours gives nothing', async () => {
    const fetchImpl = (() => Promise.resolve(new Response(JSON.stringify({ utc_offset_seconds: 0, minutely_15: { time: [], precipitation: [] } })))) as unknown as typeof fetch;
    expect(await refreshRainSoon(place, { fetchImpl })).toBeUndefined();
  });

  it('two places at once each fetch their own answer', async () => {
    const other = { name: 'Andere stad', lat: 47.4, lon: 8.5 };
    const fetchImpl = vi.fn(ok) as unknown as typeof fetch;
    const now = new Date('2026-11-08T16:40:00Z');
    const [a, b] = await Promise.all([refreshRainSoon(place, { fetchImpl, now }), refreshRainSoon(other, { fetchImpl, now })]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(a?.place.name).toBe('Teststad');
    expect(b?.place.name).toBe('Andere stad');
  });

  it('the same place at once is only fetched once', async () => {
    const fetchImpl = vi.fn(ok) as unknown as typeof fetch;
    const now = new Date('2026-11-08T16:40:00Z');
    await Promise.all([refreshRainSoon(place, { fetchImpl, now }), refreshRainSoon({ ...place, lat: 52.1004 }, { fetchImpl, now })]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
