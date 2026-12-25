import { describe, it, expect } from 'vitest';
import type { LeavePeriod } from '../../models/leave';
import type { MountainForecast, MountainHour } from '../../integrations/openMeteo';
import { mapMountainForecast, mountainForecastUrl } from '../../integrations/openMeteo';
import { MOUNTAIN_WEATHER_LINK, mountainTrekDay, mountainUpdatedLabel, mountainWeatherLine } from './mountainWeather';

// Made-up trips and a made-up place.
const PLACE = { name: 'Bergdorp', lat: 45.12345, lon: 6.98765 };
function trek(start: string, end: string, terrain: 'mountain' | 'snow' | 'uneven_trail', highestM?: number): LeavePeriod {
  return { id: `trek_${start}`, kind: 'trek', startDate: start, endDate: end, trek: { name: 'Bergweek', terrain, tent: false, importance: 'training', ...(highestM ? { highestM } : {}) } };
}

describe('the request to Open-Meteo', () => {
  it('asks for the same rounded spot with the elevation added, and reads what comes back', () => {
    const url = new URL(mountainForecastUrl(PLACE, 2512.4));
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast');
    expect(url.searchParams.get('latitude')).toBe('45.12');
    expect(url.searchParams.get('longitude')).toBe('6.99');
    expect(url.searchParams.get('elevation')).toBe('2512');
    expect(url.searchParams.get('hourly')).toBe('temperature_2m,wind_gusts_10m,cape,freezing_level_height,weather_code');
    const f = mapMountainForecast({ hourly: { time: ['2027-07-02T14:00', 'kapot'], temperature_2m: [4.2, 3], wind_gusts_10m: [48], cape: [1200], freezing_level_height: [3100], weather_code: [95] } }, PLACE, 2500, '2027-07-01T19:00:00.000Z');
    expect(f.hours).toEqual([{ time: '2027-07-02T14:00', tempC: 4.2, gustKmh: 48, capeJkg: 1200, freezingM: 3100, code: 95 }]);
    expect(f.place).toEqual({ name: 'Bergdorp', lat: 45.12, lon: 6.99 });
    expect(() => mapMountainForecast({}, PLACE, 2500, '2027-07-01T19:00:00.000Z')).toThrow();
  });
});

describe('mountainTrekDay: when there is mountain weather', () => {
  it('without a place of its own only on a day of a trek in the mountains or the snow with a highest point, never the day before', () => {
    const t = trek('2027-07-02', '2027-07-05', 'mountain', 2500);
    expect(mountainTrekDay([t], '2027-07-01', true)).toBeUndefined();
    expect(mountainTrekDay([t], '2027-07-02', true)).toMatchObject({ date: '2027-07-02', highestM: 2500 });
    expect(mountainTrekDay([t], '2027-07-05', true)).toMatchObject({ date: '2027-07-05' });
    expect(mountainTrekDay([t], '2027-07-06', true)).toBeUndefined();
    expect(mountainTrekDay([trek('2027-07-02', '2027-07-05', 'uneven_trail', 600)], '2027-07-03', true)).toBeUndefined();
    expect(mountainTrekDay([trek('2027-07-02', '2027-07-05', 'snow')], '2027-07-03', true)).toBeUndefined();
    expect(mountainTrekDay([trek('2027-07-02', '2027-07-05', 'snow', 1800)], '2027-07-03', true)).toMatchObject({ highestM: 1800 });
  });

  it('with a place of its own for the trek the card comes the day before, for that place, also when the weather does not follow your location', () => {
    const own = { name: 'Bergdorp', lat: 45.12, lon: 6.99 };
    const t = { ...trek('2027-07-02', '2027-07-05', 'mountain', 2500) };
    t.trek = { ...t.trek!, place: own };
    expect(mountainTrekDay([t], '2027-07-01', false)).toMatchObject({ date: '2027-07-02', when: 'morgen', place: own, highestM: 2500 });
    expect(mountainTrekDay([t], '2027-06-30', false)).toBeUndefined();
    expect(mountainTrekDay([t], '2027-07-03', false)).toMatchObject({ date: '2027-07-03', when: 'vandaag', place: own });
    expect(mountainTrekDay([t], '2027-07-06', false)).toBeUndefined();
    // Without a highest point there is no mountain weather, even with a place.
    const noHeight = { ...t, trek: { ...t.trek!, highestM: undefined } };
    expect(mountainTrekDay([noHeight], '2027-07-01', false)).toBeUndefined();
  });

  it('a trek in progress goes before one that starts tomorrow', () => {
    const own = { name: 'Bergdorp', lat: 45.12, lon: 6.99 };
    const now = trek('2027-07-01', '2027-07-02', 'mountain', 2000);
    const next = trek('2027-07-03', '2027-07-05', 'mountain', 3000);
    now.trek = { ...now.trek!, place: own };
    next.trek = { ...next.trek!, place: own };
    expect(mountainTrekDay([next, now], '2027-07-02', false)).toMatchObject({ highestM: 2000, when: 'vandaag' });
  });

  it('only when the weather follows your location: a fixed place is usually home', () => {
    expect(mountainTrekDay([trek('2027-07-02', '2027-07-05', 'mountain', 2500)], '2027-07-03', false)).toBeUndefined();
  });
});

function hours(date: string, make: (h: number) => Partial<MountainHour>): MountainHour[] {
  return Array.from({ length: 24 }, (_, h) => ({ time: `${date}T${String(h).padStart(2, '0')}:00`, tempC: 5, ...make(h) }));
}
const forecast = (hs: MountainHour[]): MountainForecast => ({ fetchedAt: '2027-07-01T19:10:00.000Z', place: { name: 'Bergdorp', lat: 45.12, lon: 6.99 }, elevationM: 2500, hours: hs });

describe('mountainWeatherLine: information only, no judgement', () => {
  it('names the temperature at elevation, the gusts, thunder in the afternoon and the freezing level', () => {
    const f = forecast(hours('2027-07-02', (h) => ({ tempC: h < 12 ? 2 : 8, gustKmh: h === 15 ? 52 : 20, capeJkg: h === 15 ? 1400 : 100, freezingM: 3100 })));
    const r = mountainWeatherLine(f, '2027-07-02')!;
    expect(r.line).toBe('Op 2.500 m vandaag tussen 2 en 8 graden, windstoten tot 52 km per uur, kans op onweer in de middag. Het vriespunt ligt rond 3.100 m.');
    expect(r.line).not.toMatch(/ga niet|gevaarlijk|veilig/i);
  });

  it('says about with little difference and names no thunder when there is none', () => {
    const f = forecast(hours('2027-07-02', () => ({ tempC: 4, gustKmh: 25 })));
    expect(mountainWeatherLine(f, '2027-07-02')!.line).toBe('Op 2.500 m vandaag rond 4 graden, windstoten tot 25 km per uur.');
    expect(mountainWeatherLine(f, '2027-07-02', 'morgen')!.line).toBe('Op 2.500 m morgen rond 4 graden, windstoten tot 25 km per uur.');
  });

  it('says nothing without hours for that day', () => {
    expect(mountainWeatherLine(forecast(hours('2027-07-05', () => ({}))), '2027-07-02')).toBeUndefined();
  });

  it('has a fixed reference to the official mountain weather', () => {
    expect(MOUNTAIN_WEATHER_LINK.url).toMatch(/^https:\/\//);
  });
});

describe('mountainUpdatedLabel: from yesterday it stays, with the day added', () => {
  it('says yesterday or the date when it is not from today', () => {
    const at = new Date(2027, 6, 1, 21, 10).toISOString();
    expect(mountainUpdatedLabel(at, '2027-07-01')).toBe('bijgewerkt om 21:10');
    expect(mountainUpdatedLabel(at, '2027-07-02')).toBe('gisteren bijgewerkt om 21:10');
    expect(mountainUpdatedLabel(at, '2027-07-04')).toBe('bijgewerkt om 21:10 op 1 jul');
  });
});
