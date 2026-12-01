import { describe, expect, it } from 'vitest';
import { makeForecast, rawOpenMeteo } from './fixtures/weatherFixture';
import { dayClothing, dayForecastUrl, dayHoursFromOpenMeteo, dayNoticeText, dayFrostText, dayRainText, daySpanText, dayTempText, noticeWeatherFor, summarizeDay, DAY_WEATHER_RULES, NOTICE_WEATHER_MAX_AGE_HOURS } from './dayWeather';

const D = '2026-12-02';

describe('summarizeDay (public/day-weather.js)', () => {
  it('reads a dry, mild, cloudy day from 7 to 22', () => {
    const s = summarizeDay(makeForecast(D).hours, D)!;
    expect(s).toMatchObject({ fromHour: DAY_WEATHER_RULES.DAY_FROM_HOUR, toHour: DAY_WEATHER_RULES.DAY_TO_HOUR, minC: 14, maxC: 14, sky: 'bewolkt' });
    expect(s.rain).toBeUndefined();
    expect(s.frost).toBeUndefined();
  });

  it('finds the rain, its hours and its millimetres, and the frost of the morning', () => {
    const f = makeForecast(D, (_d, h) => ({
      tempC: h < 9 ? -2 : 6 + (h > 12 ? 4 : 0),
      feelsC: h < 9 ? -5 : 4,
      code: h >= 14 && h < 17 ? 61 : 1,
      precipMm: h >= 14 && h < 17 ? 1.2 : 0,
    }));
    const s = summarizeDay(f.hours, D)!;
    expect(s.minC).toBe(-2);
    expect(s.maxC).toBe(10);
    expect(s.rain).toMatchObject({ from: 14, to: 17, mm: 4, snow: false });
    expect(s.frost).toMatchObject({ from: 7, to: 9, parts: [{ from: 7, to: 9 }] });
    expect(s.sky).toBe('zon');
    // Meer dan de helft van de uren nat: dan is de dag regen.
    expect(summarizeDay(makeForecast(D, (_d, h) => (h >= 10 ? { code: 61, precipMm: 1 } : {})).hours, D)!.sky).toBe('regen');
    // Precies de helft (8 van de 16 uren) is niet meer dan de helft: dan blijft de lucht de lucht.
    const half = summarizeDay(makeForecast(D, (_d, h) => (h >= 15 ? { code: 61, precipMm: 1 } : { code: 0 })).hours, D)!;
    expect(half.rain).toMatchObject({ from: 15, to: 23 });
    expect(half.sky).toBe('zon');
  });

  it('keeps a gap in the frost or the rain as separate pieces, never as the whole day', () => {
    // Vorst 7 tot 9 en weer om 21 en 22 uur: twee stukken, niet "de hele dag".
    const frost = summarizeDay(makeForecast(D, (_d, h) => ({ tempC: h < 9 || h >= 21 ? -3 : 4 })).hours, D)!;
    expect(frost.frost?.parts).toEqual([{ from: 7, to: 9 }, { from: 21, to: 23 }]);
    expect(dayFrostText(frost)).toBe('Vorst tot 9, vanaf 21 uur');
    // Een bui om 8 en een om 20 uur: twee losse uren.
    const showers = summarizeDay(makeForecast(D, (_d, h) => (h === 8 || h === 20 ? { code: 80, precipMm: 1 } : { code: 2 })).hours, D)!;
    expect(dayRainText(showers)).toBe('Regen 8, 20 uur, 2 mm');
    // Midden op de dag, twee stukken: "10 tot 12, 15 tot 17 uur".
    const two = summarizeDay(makeForecast(D, (_d, h) => ((h >= 10 && h < 12) || (h >= 15 && h < 17) ? { code: 61, precipMm: 1 } : {})).hours, D)!;
    expect(daySpanText(two.rain!, two)).toBe('10 tot 12, 15 tot 17 uur');
    // Meer dan twee stukken: het eerste en het laatste uur, en dat het wisselt.
    const many = summarizeDay(makeForecast(D, (_d, h) => (h === 9 || h === 13 || h === 18 ? { code: 80, precipMm: 0.5 } : {})).hours, D)!;
    expect(dayRainText(many)).toBe('Regen 9 tot 19 uur, wisselend, 2 mm');
    // Zonder gat blijft het zoals het was.
    const whole = summarizeDay(makeForecast(D, () => ({ tempC: -2 })).hours, D)!;
    expect(dayFrostText(whole)).toBe('Vorst de hele dag');
  });

  it('keeps only the rest of the day when it is later than 7', () => {
    const f = makeForecast(D, (_d, h) => ({ tempC: h < 10 ? -1 : 5 }));
    const s = summarizeDay(f.hours, D, new Date(2026, 11, 2, 15, 20))!;
    expect(s.fromHour).toBe(15);
    expect(s.frost).toBeUndefined();
    expect(summarizeDay(f.hours, D, new Date(2026, 11, 2, 23, 10))).toBeUndefined();
  });

  it('calls a day with thunder thunder, and snow snow', () => {
    expect(summarizeDay(makeForecast(D, (_d, h) => (h === 16 ? { code: 95, precipMm: 3 } : { code: 0 })).hours, D)!.sky).toBe('onweer');
    const snow = summarizeDay(makeForecast(D, () => ({ code: 73, precipMm: 0.6, tempC: -1 })).hours, D)!;
    expect(snow.sky).toBe('sneeuw');
    expect(snow.rain?.snow).toBe(true);
  });

  it('says nothing without hours for that day', () => {
    expect(summarizeDay(makeForecast(D).hours, '2027-01-01')).toBeUndefined();
    expect(summarizeDay([], D)).toBeUndefined();
  });
});

describe('the words', () => {
  it('writes the notice short, the dry fact first, with the time of the fetch', () => {
    const f = makeForecast(D, (_d, h) => ({ tempC: h < 9 ? -1 : 8, code: h >= 14 && h < 17 ? 61 : 2, precipMm: h >= 14 && h < 17 ? 1 : 0 }));
    const s = summarizeDay(f.hours, D)!;
    const fetchedAt = new Date(2026, 11, 2, 6, 40).toISOString();
    expect(dayNoticeText(s, fetchedAt)).toBe('Half bewolkt, \u22121 tot 8°. Regen 14 tot 17 uur, 3 mm. Vorst tot 9 uur. Weer van 06:40.');
    // Een hele dag regen: het woord regen één keer.
    const wet = summarizeDay(makeForecast(D, () => ({ code: 63, precipMm: 1 })).hours, D)!;
    expect(dayNoticeText(wet, fetchedAt)).toBe('14°. Regen de hele dag, 16 mm. Weer van 06:40.');
  });

  it('puts the frost in the notice in pieces too', () => {
    const f = makeForecast(D, (_d, h) => ({ tempC: h < 9 || h === 21 ? -1 : 6, code: 0 }));
    const s = summarizeDay(f.hours, D)!;
    expect(dayNoticeText(s, new Date(2026, 11, 2, 6, 40).toISOString())).toBe('Zonnig, \u22121 tot 6°. Vorst tot 9, 21 uur. Weer van 06:40.');
  });

  it('writes below zero with a real minus sign, not a hyphen', () => {
    const s = summarizeDay(makeForecast(D, (_d, h) => ({ tempC: h < 12 ? -3 : -1 })).hours, D)!;
    expect(dayTempText(s)).toBe('\u22123 tot \u22121°');
    expect(dayTempText(s)).not.toContain('-');
    expect(dayTempText(summarizeDay(makeForecast(D, () => ({ tempC: -0.3 })).hours, D)!)).toBe('0°');
  });

  it('has no dashes', () => {
    const s = summarizeDay(makeForecast(D, (_d, h) => ({ tempC: h, precipMm: h > 18 ? 1 : 0 })).hours, D)!;
    expect(dayNoticeText(s, new Date().toISOString())).not.toMatch(/[–—]/);
    expect(dayClothing(s)).not.toMatch(/[–—]/);
  });

  it('gives one clothing line for the day from the felt temperature', () => {
    const at = (feels: number, extra: Record<string, number> = {}) => dayClothing(summarizeDay(makeForecast(D, () => ({ tempC: feels, feelsC: feels, ...extra })).hours, D)!);
    expect(at(-3)).toBe('Winterjas, muts en handschoenen. Let op gladheid.');
    expect(at(5)).toBe('Dikke jas.');
    expect(at(11)).toBe('Jas of dikke trui.');
    expect(at(16)).toBe('Trui of licht jack.');
    expect(at(21)).toBe('T-shirt.');
    expect(at(21, { precipMm: 1 })).toBe('T-shirt. Regenjas mee.');
    expect(at(27, { uvIndex: 7 })).toBe('Luchtig, en drink genoeg. Zonnebrand.');
  });
});

describe('fetching for one day', () => {
  it('asks only for one day, with the place rounded to about a kilometre', () => {
    const url = dayForecastUrl({ lat: 50.12345, lon: 4.98765 });
    expect(url).toContain('latitude=50.12&longitude=4.99');
    expect(url).toContain('forecast_days=1');
  });

  it('turns the Open-Meteo answer into hours, and nonsense into none', () => {
    const hours = dayHoursFromOpenMeteo(rawOpenMeteo('2026-10-22'));
    expect(hours).toHaveLength(48);
    expect(hours[0]).toMatchObject({ time: '2026-10-22T00:00', tempC: 9.3, feelsC: 5.6, precipMm: 0, code: 3 });
    expect(dayHoursFromOpenMeteo(null)).toEqual([]);
    expect(dayHoursFromOpenMeteo({ hourly: { time: 'x' } })).toEqual([]);
  });

  it('reads half an answer: hours without a temperature drop out, missing columns stay empty', () => {
    const time = ['2026-10-22T07:00', '2026-10-22T08:00', '2026-10-22T09:00'];
    expect(dayHoursFromOpenMeteo({ hourly: { time } })).toEqual([]);
    const short = dayHoursFromOpenMeteo({ hourly: { time, temperature_2m: [3, 4], precipitation: [0.5], weather_code: [61] } });
    expect(short).toEqual([
      { time: time[0], tempC: 3, feelsC: 3, precipMm: 0.5, precipProb: undefined, code: 61, uvIndex: undefined },
      { time: time[1], tempC: 4, feelsC: 4, precipMm: 0, precipProb: undefined, code: 0, uvIndex: undefined },
    ]);
    expect(summarizeDay(short, '2026-10-22')).toMatchObject({ fromHour: 7, toHour: 8, minC: 3, maxC: 4 });
  });
});

describe('the weather in a notice planned ahead (Android)', () => {
  it('uses the stored forecast while it is fresh enough, otherwise nothing', () => {
    const f = { ...makeForecast(D, () => ({ code: 0 })), fetchedAt: new Date(2026, 11, 1, 21, 10).toISOString() };
    const at = new Date(2026, 11, 2, 8, 0);
    expect(noticeWeatherFor(f, D, at)).toBe('Zonnig, 14°. Weer van di 21:10.');
    expect(noticeWeatherFor(f, D, new Date(2026, 11, 3, 10, 0))).toBeUndefined();
    expect(noticeWeatherFor(undefined, D, at)).toBeUndefined();
    expect(noticeWeatherFor({ ...f, fetchedAt: 'x' }, D, at)).toBeUndefined();
  });

  it('uses the same age limit as the service worker, from the shared script', () => {
    expect(NOTICE_WEATHER_MAX_AGE_HOURS).toBe(36);
    expect(NOTICE_WEATHER_MAX_AGE_HOURS).toBe(DAY_WEATHER_RULES.NOTICE_MAX_AGE_HOURS);
  });
});
