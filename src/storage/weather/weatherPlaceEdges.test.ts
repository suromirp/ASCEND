// Edge tests for the weather of a chosen place and the evening before. Made-up places. Also run
// with TZ=Europe/Lisbon and TZ=Pacific/Auckland.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MetaRepo, wipeAllData } from '../core/database';
import { MAX_CACHED_PLACES, PLACE_WEATHER_KEY, loadPlaceWeather, readPlaceCache } from './placeWeather';
import { START_PLACE_CHOICE_KEY, readStartPlaceChoices, resetStartPlaceChoiceCache, saveStartPlaceChoice } from '../route/startPlaceChoice';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { choiceFor, cleanChoices, eveningPlaceTarget, restoredStart, withChoice, type EveningPlaceInput, type StartPlaceChoice } from '../../engine/route/startPlaceChoice';
import { rawOpenMeteo } from '../../test/fixtures/weatherFixture';
import { addDays, toISODate } from '../../utils/dates';

const HOME = { lat: 50.01, lon: 4.01 };
const DAY = '2026-11-16';
const FAR: StartPlaceChoice = { date: DAY, name: 'Verwegdal', lat: 50.72345, lon: 4.10987, placeId: 'pl-1' };
const okFetch = () => vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(rawOpenMeteo()), { status: 200 }));
const asFetch = (f: unknown) => f as typeof fetch;
const T0 = new Date('2026-10-22T10:00:00Z');
const later = (min: number) => new Date(T0.getTime() + min * 60_000);
const spot = (n: number) => ({ name: `Plek ${n}`, lat: 50 + n, lon: 4.01 });

const evening = (over: Partial<EveningPlaceInput> = {}): EveningPlaceInput => ({
  placeWeatherOn: true,
  rememberOn: true,
  routeOn: true,
  sessions: [{ id: 's1', date: DAY, routeShown: true }],
  choices: { s1: FAR },
  today: addDays(DAY, -1),
  home: HOME,
  places: [{ id: 'pl-1', name: 'Verwegdal', lat: FAR.lat, lon: FAR.lon }],
  ...over,
});

describe('the chosen place per planned training: the day, midnight and the clock of the phone', () => {
  it('counts the whole day of the training on the clock of the phone, and is gone at 00:00 the day after', () => {
    const lateOnDay = toISODate(new Date(2026, 10, 16, 23, 59, 30));
    const justAfter = toISODate(new Date(2026, 10, 17, 0, 0, 0));
    expect(choiceFor({ s1: FAR }, 's1', DAY, lateOnDay)).toEqual(FAR);
    expect(choiceFor({ s1: FAR }, 's1', DAY, justAfter)).toBeUndefined();
  });
  it('the evening before at 23:59 still yes, after midnight tomorrow is another day and the place is silent', () => {
    expect(eveningPlaceTarget(evening({ today: toISODate(new Date(2026, 10, 15, 23, 59)) }))?.target.name).toBe('Verwegdal');
    // After midnight the card asks for the trainings of the 17th; the one of the 16th is gone.
    expect(eveningPlaceTarget(evening({ today: DAY, sessions: [{ id: 's2', date: addDays(DAY, 1), routeShown: true }] }))).toBeUndefined();
  });
  it('a moved training starts without a place; skipping removes it from the list of De avond ervoor', () => {
    expect(choiceFor({ s1: FAR }, 's1', addDays(DAY, 2), addDays(DAY, -1))).toBeUndefined();
    expect(eveningPlaceTarget(evening({ sessions: [{ id: 's1', date: addDays(DAY, 2), routeShown: true }] }))).toBeUndefined();
    expect(eveningPlaceTarget(evening({ sessions: [] }))).toBeUndefined();
  });
  it('recording (allowed): moved back to the old day the old place is there again, without a new tap', () => {
    expect(choiceFor({ s1: FAR }, 's1', DAY, addDays(DAY, -1))).toEqual(FAR);
  });
  it('cleaning up: yesterday stays (a day of slack for a clock that goes back), the day before yesterday goes; at most sixty, the closest stay', () => {
    const today = '2026-11-20';
    const map = { a: { ...FAR, date: '2026-11-19' }, b: { ...FAR, date: '2026-11-18' } };
    expect(Object.keys(withChoice(map, 'c', { ...FAR, date: today }, today)).sort()).toEqual(['a', 'c']);
    const many = Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`s${i}`, { ...FAR, date: addDays(today, i) }]));
    const kept = withChoice(many, 'new', { ...FAR, date: today }, today);
    expect(Object.keys(kept)).toHaveLength(60);
    // The cap drops the furthest days; the newest choice stays.
    expect(kept.new).toBeDefined();
  });
  it('a broken choice (no number, off the earth, no day) reads as no choice', () => {
    expect(cleanChoices({ a: { ...FAR, lat: Number.NaN }, b: { ...FAR, lon: 181 }, c: { ...FAR, date: '16-11-2026' }, d: { ...FAR, name: 3 } })).toEqual({});
  });
});

describe('privacy of the place', () => {
  it('the weather target is to two decimals, also when the place is kept more precisely; id and hit do not go along', () => {
    const found = eveningPlaceTarget(evening());
    expect(found?.target).toEqual({ name: 'Verwegdal', lat: 50.72, lon: 4.11 });
  });
  it('the call to the weather carries only two decimals and no name', async () => {
    await wipeAllData();
    const f = okFetch();
    await loadPlaceWeather({ name: 'Verwegdal', lat: 50.72345, lon: 4.10987 }, { fetchImpl: asFetch(f), now: T0 });
    const url = String(f.mock.calls[0][0]);
    expect(url).toContain('latitude=50.72&');
    expect(url).toContain('longitude=4.11&');
    expect(url).not.toContain('Verwegdal');
    expect(url).not.toContain('72345');
  });
  it('within 10 km of home: no target, so no call; setting off: neither', () => {
    expect(eveningPlaceTarget(evening({ choices: { s1: { ...FAR, lat: 50.03, lon: 4.02 } }, places: [{ id: 'pl-1', name: 'Dichtbij', lat: 50.03, lon: 4.02 }] }))).toBeUndefined();
    expect(eveningPlaceTarget(evening({ rememberOn: false }))).toBeUndefined();
    expect(eveningPlaceTarget(evening({ placeWeatherOn: false }))).toBeUndefined();
    expect(eveningPlaceTarget(evening({ routeOn: false }))).toBeUndefined();
    expect(eveningPlaceTarget(evening({ sessions: [{ id: 's1', date: DAY, routeShown: false }] }))).toBeUndefined();
  });
  it('the choice and the weather of the place are not in the backup', async () => {
    await wipeAllData();
    resetStartPlaceChoiceCache();
    await saveStartPlaceChoice('s1', FAR, addDays(DAY, -1));
    await loadPlaceWeather({ name: 'Verwegdal', lat: 50.72, lon: 4.11 }, { fetchImpl: asFetch(okFetch()), now: T0 });
    const text = JSON.stringify(await buildBackupEnvelope());
    for (const word of [START_PLACE_CHOICE_KEY, PLACE_WEATHER_KEY, 'Verwegdal', '50.72']) expect(text).not.toContain(word);
  });
  it('must 1: a kept place that was deleted gets no weather in De avond ervoor anymore, just like in the Briefing', () => {
    // The Briefing does not put it back: restoredStart reads the list of places.
    expect(restoredStart(FAR, [])).toBeUndefined();
    // The evening before reads the list too: no weather and no call for a deleted place.
    expect(eveningPlaceTarget(evening({ places: [] }))).toBeUndefined();
    expect(eveningPlaceTarget(evening({ places: undefined }))).toBeUndefined();
  });
  it('must 1: a renamed place is called in De avond ervoor as in the Briefing', () => {
    const places = [{ id: 'pl-1', name: 'Nieuwe naam', lat: FAR.lat, lon: FAR.lon }];
    expect(restoredStart(FAR, places)?.name).toBe('Nieuwe naam');
    expect(eveningPlaceTarget(evening({ places }))?.target.name).toBe('Nieuwe naam');
  });
});

describe('weather cache per place', () => {
  beforeEach(async () => {
    await wipeAllData();
  });
  it('six places stay, the seventh pushes the oldest out; the six newest cost no call within the hour', async () => {
    const f = okFetch();
    for (let n = 0; n < MAX_CACHED_PLACES + 1; n++) await loadPlaceWeather(spot(n), { fetchImpl: asFetch(f), now: later(n) });
    const stored = readPlaceCache(await MetaRepo.get<unknown>(PLACE_WEATHER_KEY));
    expect(Object.keys(stored)).toHaveLength(MAX_CACHED_PLACES);
    expect(stored['50,4.01']).toBeUndefined();
    for (let n = 1; n <= MAX_CACHED_PLACES; n++) await loadPlaceWeather(spot(n), { fetchImpl: asFetch(f), now: later(20) });
    expect(f).toHaveBeenCalledTimes(MAX_CACHED_PLACES + 1);
    await loadPlaceWeather(spot(0), { fetchImpl: asFetch(f), now: later(21) });
    expect(f).toHaveBeenCalledTimes(MAX_CACHED_PLACES + 2);
  });
  it('the old form (one forecast) still reads, costs no call, and stays when a place is added', async () => {
    const f = okFetch();
    const first = await loadPlaceWeather(spot(1), { fetchImpl: asFetch(f), now: T0 });
    if (first.status !== 'ok') throw new Error('geen voorspelling');
    await MetaRepo.set(PLACE_WEATHER_KEY, { forecast: first.forecast });
    expect((await loadPlaceWeather(spot(1), { fetchImpl: asFetch(f), now: later(30) })).status).toBe('ok');
    expect(f).toHaveBeenCalledTimes(1);
    await loadPlaceWeather(spot(2), { fetchImpl: asFetch(f), now: later(31) });
    const raw = await MetaRepo.get<{ forecast?: unknown; places?: Record<string, unknown> }>(PLACE_WEATHER_KEY);
    expect(raw?.forecast).toBeUndefined();
    expect(Object.keys(raw?.places ?? {}).sort()).toEqual(['51,4.01', '52,4.01']);
  });
  it('junk in the key (text, list, half a forecast) is an empty cache and never an error', async () => {
    for (const junk of ['x', [1, 2], { places: [{ fetchedAt: 'x' }] }, { places: { a: { fetchedAt: 3 } } }, { forecast: { hours: [] } }, null]) {
      expect(readPlaceCache(junk)).toEqual({});
      await MetaRepo.set(PLACE_WEATHER_KEY, junk);
      expect((await loadPlaceWeather(spot(1), { fetchImpl: asFetch(okFetch()), now: T0 })).status).toBe('ok');
    }
  });
  it('two places at once: both are in it afterwards', async () => {
    const f = okFetch();
    await Promise.all([loadPlaceWeather(spot(1), { fetchImpl: asFetch(f), now: T0 }), loadPlaceWeather(spot(2), { fetchImpl: asFetch(f), now: T0 })]);
    expect(Object.keys(readPlaceCache(await MetaRepo.get<unknown>(PLACE_WEATHER_KEY))).sort()).toEqual(['51,4.01', '52,4.01']);
  });
  it('Nu verversen always fetches, tapping twice is one call, and a failed refresh leaves the old weather', async () => {
    const f = okFetch();
    await loadPlaceWeather(spot(1), { fetchImpl: asFetch(f), now: T0 });
    await Promise.all([
      loadPlaceWeather(spot(1), { fetchImpl: asFetch(f), now: later(1), force: true }),
      loadPlaceWeather(spot(1), { fetchImpl: asFetch(f), now: later(1), force: true }),
    ]);
    expect(f).toHaveBeenCalledTimes(2);
    const down = vi.fn(async () => { throw new TypeError('offline'); });
    expect((await loadPlaceWeather(spot(1), { fetchImpl: asFetch(down), now: later(2), force: true })).status).toBe('failed');
    const still = await loadPlaceWeather(spot(1), { fetchImpl: asFetch(down), now: later(3) });
    expect(still.status).toBe('ok');
  });
});

describe('storage of the choice', () => {
  beforeEach(async () => {
    await wipeAllData();
    resetStartPlaceChoiceCache();
  });
  it('two trainings saved at once: both are there', async () => {
    const today = addDays(DAY, -1);
    await Promise.all([saveStartPlaceChoice('s1', FAR, today), saveStartPlaceChoice('s2', { ...FAR, name: 'Andersdorp' }, today)]);
    expect(Object.keys(await readStartPlaceChoices()).sort()).toEqual(['s1', 's2']);
  });
  it('clearing a training without a choice writes nothing and leaves the rest', async () => {
    const today = addDays(DAY, -1);
    await saveStartPlaceChoice('s1', FAR, today);
    expect(await saveStartPlaceChoice('s9', undefined, today)).toBe(true);
    expect(await readStartPlaceChoices()).toEqual({ s1: FAR });
  });
  it('may 6: after Alles wissen the memory does not know the place anymore either', async () => {
    const { peekStartPlaceChoices } = await import('../route/startPlaceChoice');
    await saveStartPlaceChoice('s1', FAR, addDays(DAY, -1));
    await wipeAllData();
    expect(peekStartPlaceChoices()?.s1).toBeUndefined();
  });
});

describe('deleting a place also clears the choices that point to it (must 1)', () => {
  beforeEach(async () => {
    await wipeAllData();
    resetStartPlaceChoiceCache();
  });
  it('removePlace removes the choice with that placeId and leaves the rest', async () => {
    const { savePlace, removePlace } = await import('../route/places');
    expect(await savePlace({ id: 'pl-1', name: 'Verwegdal', lat: FAR.lat, lon: FAR.lon, createdAt: '2026-11-15', source: 'search' })).toBe(true);
    const today = addDays(DAY, -1);
    await saveStartPlaceChoice('s1', FAR, today);
    await saveStartPlaceChoice('s2', { ...FAR, placeId: undefined, name: 'Andersdorp' }, today);
    expect(await removePlace('pl-1')).toBe(true);
    expect(Object.keys(await readStartPlaceChoices())).toEqual(['s2']);
  });
  it('the setting off clears all remembered places', async () => {
    const { clearStartPlaceChoices } = await import('../route/startPlaceChoice');
    await saveStartPlaceChoice('s1', FAR, addDays(DAY, -1));
    expect(await clearStartPlaceChoices()).toBe(true);
    expect(await readStartPlaceChoices()).toEqual({});
  });
});
