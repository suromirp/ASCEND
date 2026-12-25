import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MetaRepo, wipeAllData } from '../core/database';
import { MAX_CACHED_PLACES, PLACE_WEATHER_KEY, loadPlaceWeather } from './placeWeather';
import { getWeatherState, syncWeather } from './weather';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { rawOpenMeteo } from '../../test/fixtures/weatherFixture';

// Made-up places.
const HOME = { name: 'Teststad', lat: 50.01, lon: 4.01 };
const AWAY = { name: 'Verwegdal', lat: 50.72, lon: 4.01 };
const OTHER = { name: 'Andersdorp', lat: 51.52, lon: 5.03 };
const T0 = new Date('2026-10-22T10:00:00Z');
const minutesLater = (n: number) => new Date(T0.getTime() + n * 60_000);

const okFetch = () => vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(rawOpenMeteo()), { status: 200 }));
const asFetch = (f: unknown) => f as typeof fetch;

describe('loadPlaceWeather', () => {
  beforeEach(async () => {
    await wipeAllData();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('fetches the forecast of the place, rounded to two decimals', async () => {
    const f = okFetch();
    const result = await loadPlaceWeather(AWAY, { fetchImpl: asFetch(f), now: T0 });
    expect(result.status).toBe('ok');
    expect(f).toHaveBeenCalledTimes(1);
    expect(String(f.mock.calls[0][0])).toContain('latitude=50.72');
    expect(String(f.mock.calls[0][0])).toContain('longitude=4.01');
  });

  it('asks at most once an hour for the same place: opening again is no call', async () => {
    const f = okFetch();
    await loadPlaceWeather(AWAY, { fetchImpl: asFetch(f), now: T0 });
    const again = await loadPlaceWeather(AWAY, { fetchImpl: asFetch(f), now: minutesLater(59) });
    expect(again.status).toBe('ok');
    expect(f).toHaveBeenCalledTimes(1);
    await loadPlaceWeather(AWAY, { fetchImpl: asFetch(f), now: minutesLater(61) });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('another place asks again at once', async () => {
    const f = okFetch();
    await loadPlaceWeather(AWAY, { fetchImpl: asFetch(f), now: T0 });
    await loadPlaceWeather(OTHER, { fetchImpl: asFetch(f), now: minutesLater(5) });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('one cache per place: back to the first place within the hour is no call', async () => {
    const f = okFetch();
    await loadPlaceWeather(AWAY, { fetchImpl: asFetch(f), now: T0 });
    await loadPlaceWeather(OTHER, { fetchImpl: asFetch(f), now: minutesLater(5) });
    const back = await loadPlaceWeather(AWAY, { fetchImpl: asFetch(f), now: minutesLater(10) });
    expect(back.status).toBe('ok');
    expect(back.status === 'ok' && back.forecast.place.lat).toBe(50.72);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('remembers at most six places; the oldest falls off', async () => {
    const f = okFetch();
    for (let i = 0; i <= MAX_CACHED_PLACES; i++) await loadPlaceWeather({ name: '', lat: 40 + i, lon: 4 }, { fetchImpl: asFetch(f), now: minutesLater(i) });
    const stored = await MetaRepo.get<{ places: Record<string, unknown> }>(PLACE_WEATHER_KEY);
    expect(Object.keys(stored!.places)).toHaveLength(MAX_CACHED_PLACES);
    expect(Object.keys(stored!.places)).not.toContain('40,4');
    await loadPlaceWeather({ name: '', lat: 40, lon: 4 }, { fetchImpl: asFetch(f), now: minutesLater(10) });
    expect(f).toHaveBeenCalledTimes(MAX_CACHED_PLACES + 2);
  });

  it('the old form (one forecast) still counts as a kept place', async () => {
    const f = okFetch();
    const first = await loadPlaceWeather(AWAY, { fetchImpl: asFetch(f), now: T0 });
    await MetaRepo.set(PLACE_WEATHER_KEY, { forecast: first.status === 'ok' ? first.forecast : undefined });
    expect((await loadPlaceWeather(AWAY, { fetchImpl: asFetch(f), now: minutesLater(5) })).status).toBe('ok');
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('two places at once: both kept, one does not write away the other', async () => {
    const f = okFetch();
    await Promise.all([loadPlaceWeather(AWAY, { fetchImpl: asFetch(f), now: T0 }), loadPlaceWeather(OTHER, { fetchImpl: asFetch(f), now: T0 })]);
    const stored = await MetaRepo.get<{ places: Record<string, unknown> }>(PLACE_WEATHER_KEY);
    expect(Object.keys(stored!.places).sort()).toEqual(['50.72,4.01', '51.52,5.03']);
  });

  it('force does not share an ordinary call already running: a new one really goes out', async () => {
    const f = okFetch();
    await Promise.all([
      loadPlaceWeather(AWAY, { fetchImpl: asFetch(f), now: T0 }),
      loadPlaceWeather(AWAY, { fetchImpl: asFetch(f), now: T0, force: true }),
    ]);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('force fetches, also within the hour (Nu verversen)', async () => {
    const f = okFetch();
    await loadPlaceWeather(AWAY, { fetchImpl: asFetch(f), now: T0 });
    expect((await loadPlaceWeather(AWAY, { fetchImpl: asFetch(f), now: minutesLater(5), force: true })).status).toBe('ok');
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('two askers at once share one call', async () => {
    const f = okFetch();
    const [a, b] = await Promise.all([loadPlaceWeather(AWAY, { fetchImpl: asFetch(f), now: T0 }), loadPlaceWeather(AWAY, { fetchImpl: asFetch(f), now: T0 })]);
    expect(a.status).toBe('ok');
    expect(b.status).toBe('ok');
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('a network error is an outcome, not a throw', async () => {
    const f = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await loadPlaceWeather(AWAY, { fetchImpl: asFetch(f), now: T0 })).toEqual({ status: 'failed' });
  });

  it('an answer that cannot be read or a fault at the source: failed', async () => {
    const broken = vi.fn(async () => new Response('geen json', { status: 200 }));
    expect(await loadPlaceWeather(AWAY, { fetchImpl: asFetch(broken), now: T0 })).toEqual({ status: 'failed' });
    const down = vi.fn(async () => new Response('', { status: 503 }));
    expect(await loadPlaceWeather(AWAY, { fetchImpl: asFetch(down), now: T0 })).toEqual({ status: 'failed' });
  });

  it('a source that does not answer stops after the time limit of the weather (15 seconds)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const hanging = vi.fn((_url: string, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    }));
    const pending = loadPlaceWeather(AWAY, { fetchImpl: asFetch(hanging), now: T0 });
    let settled = false;
    void pending.then(() => { settled = true; });
    await vi.advanceTimersByTimeAsync(14_000);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1_500);
    expect(await pending).toEqual({ status: 'failed' });
  });

  it('after a failed attempt the next one simply keeps working', async () => {
    const bad = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    await loadPlaceWeather(AWAY, { fetchImpl: asFetch(bad), now: T0 });
    const f = okFetch();
    expect((await loadPlaceWeather(AWAY, { fetchImpl: asFetch(f), now: minutesLater(1) })).status).toBe('ok');
  });

  it('a damaged kept forecast counts as none', async () => {
    await MetaRepo.set(PLACE_WEATHER_KEY, { forecast: { fetchedAt: 5 } });
    const f = okFetch();
    expect((await loadPlaceWeather(AWAY, { fetchImpl: asFetch(f), now: T0 })).status).toBe('ok');
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('leaves the weather of home alone', async () => {
    await syncWeather(HOME, { fetchImpl: asFetch(okFetch()), now: T0 });
    const before = await getWeatherState();
    await loadPlaceWeather(AWAY, { fetchImpl: asFetch(okFetch()), now: minutesLater(5) });
    expect(await getWeatherState()).toEqual(before);
    expect(before.forecast?.place.name).toBe('Teststad');
  });

  it('is not in the export', async () => {
    await loadPlaceWeather(AWAY, { fetchImpl: asFetch(okFetch()), now: T0 });
    const text = JSON.stringify(await buildBackupEnvelope());
    expect(text).not.toContain(PLACE_WEATHER_KEY);
    expect(text).not.toContain('Verwegdal');
    expect(text).not.toContain('precipMm');
  });
});
