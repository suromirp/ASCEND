import { describe, expect, it } from 'vitest';

(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';

import type { PlannedSession, SessionTemplate } from '../../models/training';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { resolveWatchModel } from '../integrations/watchFields';
import { makeForecast } from '../../test/fixtures/weatherFixture';
import { briefing } from '../today/briefing/briefing';
import type { BriefingInput } from '../today/briefing/briefingModel';
import { PLACE_WEATHER_FROM_HOME, WEATHER_AT_HOME, briefingWeather, placeWeatherFailed, placeWeatherTarget, savedRouteWeatherPlace } from './placeWeather';
import { WEATHER_AT_PLACE_KM } from '../route/places';
import { metersBetween } from '../route/routeGeometry';
import { addDays } from '../../utils/dates';

// Made-up points. A degree of latitude is about 111 km.
const HOME = { lat: 50, lon: 4 };
const north = (km: number) => ({ lat: HOME.lat + km / 111.195, lon: HOME.lon });
const place = (km: number, name = 'Verwegdal') => ({ name, point: north(km) });

describe('placeWeatherTarget: for which place a forecast of its own', () => {
  it('around the limit of 10 km: just under not, just over yes', () => {
    expect(metersBetween(north(9.9), HOME)).toBeLessThan(WEATHER_AT_PLACE_KM * 1000);
    expect(metersBetween(north(10.1), HOME)).toBeGreaterThan(WEATHER_AT_PLACE_KM * 1000);
    expect(placeWeatherTarget({ on: true, place: place(9.9), home: HOME })).toBeUndefined();
    expect(placeWeatherTarget({ on: true, place: place(10.1), home: HOME })).toMatchObject({ name: 'Verwegdal' });
  });
  it('rounds the spot to two decimals, like the weather of home', () => {
    const t = placeWeatherTarget({ on: true, place: { name: ' Verwegdal ', point: { lat: 50.87654, lon: 4.12345 } }, home: HOME });
    expect(t).toEqual({ name: 'Verwegdal', lat: 50.88, lon: 4.12 });
  });
  it('a place without coordinates or with broken coordinates: no forecast of its own', () => {
    expect(placeWeatherTarget({ on: true, place: { name: 'Zonder punt', point: undefined }, home: HOME })).toBeUndefined();
    expect(placeWeatherTarget({ on: true, place: { name: 'Kapot', point: { lat: Number.NaN, lon: 4 } }, home: HOME })).toBeUndefined();
    expect(placeWeatherTarget({ on: true, place: { name: 'Buiten de aarde', point: { lat: 95, lon: 4 } }, home: HOME })).toBeUndefined();
  });
  it('no place chosen or the setting off: nothing', () => {
    expect(placeWeatherTarget({ on: true, home: HOME })).toBeUndefined();
    expect(placeWeatherTarget({ on: false, place: place(80), home: HOME })).toBeUndefined();
  });
  it('no Thuis: the distance to the place of the weather counts', () => {
    expect(placeWeatherTarget({ on: true, place: place(80), weatherHome: { name: 'Teststad', ...HOME } })).toBeDefined();
    expect(placeWeatherTarget({ on: true, place: place(3), weatherHome: { name: 'Teststad', ...HOME } })).toBeUndefined();
    // A broken home counts as no home.
    expect(placeWeatherTarget({ on: true, place: place(3), home: { lat: 'x' }, weatherHome: HOME })).toBeUndefined();
  });
  it('no Thuis and no place for the weather: there is no weather of home, so the place counts', () => {
    expect(placeWeatherTarget({ on: true, place: place(3) })).toBeDefined();
  });
  it('close to Thuis but far from the place of the weather (you are travelling): the place counts', () => {
    expect(placeWeatherTarget({ on: true, place: place(3), home: HOME, weatherHome: north(300) })).toBeDefined();
  });
});

const TODAY = '2026-11-11';
const TOMORROW = addDays(TODAY, 1);
const homeForecast = makeForecast(TODAY, () => ({ tempC: 9, feelsC: 8 }));
// At the place it is 3 degrees today and 1 tomorrow.
const awayForecast = makeForecast(TODAY, (date) => (date === TODAY ? { tempC: 3, feelsC: 1 } : { tempC: 1, feelsC: -2 }));
const TARGET = { name: 'Verwegdal', lat: 50.72, lon: 4 };

describe('briefingWeather: which forecast the box reads', () => {
  it('no place far away: the weather of home, without a name', () => {
    expect(briefingWeather(undefined, undefined, homeForecast)).toEqual({ forecast: homeForecast });
  });
  it('while the place loads: the weather of home, never empty', () => {
    expect(briefingWeather(TARGET, { status: 'loading' }, homeForecast)).toEqual({ forecast: homeForecast });
  });
  it('succeeded: the forecast of the place, with the name', () => {
    expect(briefingWeather(TARGET, { status: 'ok', forecast: awayForecast }, homeForecast)).toEqual({ forecast: awayForecast, place: { name: 'Verwegdal', state: 'shown' } });
  });
  it('network error or time-out: the weather of home, and the place is marked as failed', () => {
    expect(briefingWeather(TARGET, { status: 'failed' }, homeForecast)).toEqual({ forecast: homeForecast, place: { name: 'Verwegdal', state: 'failed' } });
  });
});

const { templates } = buildDefaultProgramData();
const EASY = templates.find((t) => t.id === 'tpl_easy_run') as SessionTemplate;
const plan = (date: string): PlannedSession => ({ id: 'p1', templateId: EASY.id, scheduledDate: date, weekStartDate: '2026-11-09', status: 'planned', order: 0 });

function input(over: Partial<BriefingInput> = {}): BriefingInput {
  return {
    template: EASY, session: plan(TODAY), date: TODAY, now: new Date(2026, 10, 11, 8, 0), program: null, logs: [], routeOn: true,
    watchLink: { linked: true, autoTick: true, activities: true },
    watch: { showStatus: true, fieldsShown: true, model: resolveWatchModel(undefined), store: undefined, hasZonesNote: false, brand: 'garmin' },
    forecast: homeForecast, weatherOn: true, clothingOn: true, fuelOn: true, ...over,
  };
}
const weatherLine = (i: BriefingInput) => briefing(i)?.rows.find((r) => r.id === 'weather')?.line;

describe('the row Weer in the Briefing with a place far away', () => {
  it('without a place the line stays as it was', () => {
    expect(weatherLine(input())).toMatch(/^9 graden, /);
  });
  it('shows the weather of the place with the name in front', () => {
    expect(weatherLine(input({ forecast: awayForecast, weatherPlace: { name: 'Verwegdal', state: 'shown' } }))).toMatch(/^In Verwegdal: 3 graden, /);
  });
  it('a place without a name is called your place', () => {
    expect(weatherLine(input({ forecast: awayForecast, weatherPlace: { name: '', state: 'shown' } }))).toMatch(/^In je plek: 3 graden/);
  });
  it('failed: the weather of home with one honest line after it', () => {
    const line = weatherLine(input({ weatherPlace: { name: 'Verwegdal', state: 'failed' } })) ?? '';
    expect(line.startsWith(`${placeWeatherFailed('Verwegdal')} ${PLACE_WEATHER_FROM_HOME} 9 graden, `)).toBe(true);
    expect(line).not.toMatch(/[\u2013\u2014]/);
  });
  it('failed and no weather of home either: never an empty box, the line says what is wrong', () => {
    expect(weatherLine(input({ forecast: undefined, weatherPlace: { name: 'Verwegdal', state: 'failed' } }))).toBe('Weer in Verwegdal laadde niet.');
  });
  it('only clothing on: the name is still there', () => {
    expect(weatherLine(input({ weatherOn: false, forecast: awayForecast, weatherPlace: { name: 'Verwegdal', state: 'shown' } }))).toMatch(/^In Verwegdal: /);
  });
  it('indoors (treadmill) there is no row Weer, also not with a place', () => {
    const view = briefing(input({ storedPlace: 'run_treadmill', forecast: awayForecast, weatherPlace: { name: 'Verwegdal', state: 'shown' } }));
    expect(view?.place).toBe('run_treadmill');
    expect(view?.rows.find((r) => r.id === 'weather')).toBeUndefined();
  });
});

describe('the right day from the forecast of the place', () => {
  const at = { name: 'Verwegdal', state: 'shown' } as const;
  it('the day itself: the weather of today at the place', () => {
    expect(weatherLine(input({ forecast: awayForecast, weatherPlace: at }))).toMatch(/^In Verwegdal: 3 graden/);
  });
  it('the evening before, 23:30 in Amsterdam: the weather of tomorrow at the place', () => {
    const line = weatherLine(input({ session: plan(TOMORROW), date: TOMORROW, now: new Date(2026, 10, 11, 23, 30), forecast: awayForecast, weatherPlace: at }));
    expect(line).toMatch(/^In Verwegdal: 1 graad, /);
  });
  it('just after midnight in Amsterdam tomorrow has become today: the same day from the forecast', () => {
    // 00:15 in Amsterdam is still the day before in UTC; the training day does not shift.
    const now = new Date('2026-11-11T23:15:00Z');
    expect(now.getHours()).toBe(0);
    const line = weatherLine(input({ session: plan(TOMORROW), date: TOMORROW, now, forecast: awayForecast, weatherPlace: at }));
    expect(line).toMatch(/^In Verwegdal: 1 graad, /);
  });
});

// When your start place failed, the row says that it shows the weather of home.
describe('the question where the loop starts: the weather says it is from home', () => {
  it('while the question is there and no place is chosen: the weather of home, with Weer thuis in front', () => {
    const w = briefingWeather(undefined, undefined, homeForecast, true);
    expect(w).toEqual({ forecast: homeForecast, place: { name: '', state: 'home' } });
    expect(weatherLine(input({ weatherPlace: w.place }))).toMatch(new RegExp(`^${WEATHER_AT_HOME} 9 graden, `));
  });
  it('without the question: the line as it was', () => {
    expect(briefingWeather(undefined, undefined, homeForecast, false)).toEqual({ forecast: homeForecast });
  });
  it('a place chosen: the weather follows that place, also if the question would still be there', () => {
    const target = placeWeatherTarget({ on: true, place: place(40), home: HOME });
    const w = briefingWeather(target, { status: 'ok', forecast: awayForecast }, homeForecast, true);
    expect(w.place).toEqual({ name: 'Verwegdal', state: 'shown' });
  });
});

describe('the weather for a stored route of the training', () => {
  const forest = { id: 'p1', name: 'Bos', lat: 51, lon: 6, source: 'search' as const, createdAt: '2026-11-01' };
  it('when it starts at a place, the weather is named after that place', () => {
    expect(savedRouteWeatherPlace([{ lat: 51.001, lon: 6 }, { lat: 51.01, lon: 6 }], [forest])).toEqual({ name: 'Bos', point: { lat: 51, lon: 6 } });
  });
  it('otherwise its first valid point, without a name', () => {
    expect(savedRouteWeatherPlace([{ lat: Number.NaN, lon: 6 }, { lat: 50.5, lon: 5.5 }], [forest])).toEqual({ name: '', point: { lat: 50.5, lon: 5.5 } });
  });
  it('without valid points no place', () => {
    expect(savedRouteWeatherPlace([], [forest])).toBeUndefined();
  });
  it('the rule of 10 km stays: close to home it is the weather of home', () => {
    const from = savedRouteWeatherPlace([{ lat: 51.001, lon: 6 }], [forest]);
    expect(placeWeatherTarget({ on: true, place: from, home: { lat: 51.02, lon: 6 } })).toBeUndefined();
    expect(placeWeatherTarget({ on: true, place: from, home: { lat: 52, lon: 6 } })?.name).toBe('Bos');
  });
});
