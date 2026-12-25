import { describe, it, expect } from 'vitest';
import { weatherText } from '../../text/weather';
import { rainSoonNote, type RainSoonInput } from './rainSoon';
import type { RainSoonForecast } from '../../integrations/openMeteo';
import { mapRainSoon, rainSoonUrl } from '../../integrations/openMeteo';
import { pad } from '../../utils/pad';

// Amsterdam in winter time, UTC+1. The clock of the place is the clock of the slots.
const CET = 3600;
const place = { name: 'Teststad', lat: 52.1, lon: 5.3 };

// A time on the clock of the place as a moment.
const local = (iso: string, offsetSec = CET) => new Date(Date.parse(`${iso}:00Z`) - offsetSec * 1000);

// Quarter-hour slots: `end` is the end of a quarter; `wet` lists the end times with rain.
function forecast(firstEnd: string, wet: string[], opts: { count?: number; offsetSec?: number; fetchedAt?: Date; mm?: number } = {}): RainSoonForecast {
  const start = Date.parse(`${firstEnd}:00Z`);
  const slots = Array.from({ length: opts.count ?? 16 }, (_, i) => {
    const d = new Date(start + i * 15 * 60_000);
    const time = `${d.toISOString().slice(0, 10)}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
    return { time, mm: wet.includes(time.slice(11)) ? (opts.mm ?? 0.6) : 0 };
  });
  const offsetSec = opts.offsetSec ?? CET;
  return { fetchedAt: (opts.fetchedAt ?? local('2026-11-08T17:40', offsetSec)).toISOString(), place, utcOffsetSec: offsetSec, slots };
}

const base = (over: Partial<RainSoonInput> = {}): RainSoonInput => ({
  forecast: forecast('2026-11-08T17:45', ['18:15', '18:30']),
  date: '2026-11-08',
  startMinutes: 18 * 60,
  durationMinutes: 45,
  now: local('2026-11-08T17:40'),
  ...over,
});

describe('rainSoonNote: the rule', () => {
  it('rain in twenty minutes, and when it is dry', () => {
    expect(rainSoonNote(base())).toBe('Over 20 minuten regen; nu gaan of om 18:30.');
    expect(weatherText.rainSoon.until(1, '18:30')).toBe('Over 1 minuut regen; nu gaan of om 18:30.');
  });

  it('rain that starts after the end of the training does not touch you', () => {
    const f = forecast('2026-11-08T17:45', ['18:45', '19:00']);
    expect(rainSoonNote(base({ forecast: f, durationMinutes: 30 }))).toBeUndefined();
  });

  it('rain that is over before the training starts does not touch you', () => {
    // Rain from 17:45 to 18:00, training at 18:30.
    const f = forecast('2026-11-08T17:45', ['18:00']);
    expect(rainSoonNote(base({ forecast: f, startMinutes: 18 * 60 + 30 }))).toBeUndefined();
  });

  it('it is raining now and turns dry: says when', () => {
    const f = forecast('2026-11-08T17:45', ['17:45', '18:00', '18:15']);
    expect(rainSoonNote(base({ forecast: f }))).toBe('Het regent nu; om 18:15 is het droog.');
  });

  it('it is raining now and keeps raining to the end of the data: nothing (the weather line says rain already)', () => {
    const f = forecast('2026-11-08T17:45', Array.from({ length: 16 }, (_, i) => { const t = 17 * 60 + 45 + i * 15; return `${pad(Math.floor(t / 60) % 24)}:${pad(t % 60)}`; }));
    expect(rainSoonNote(base({ forecast: f }))).toBeUndefined();
  });

  it('rain that stays says so without inventing an end time', () => {
    const wet = Array.from({ length: 14 }, (_, i) => { const t = 18 * 60 + 15 + i * 15; return `${pad(Math.floor(t / 60) % 24)}:${pad(t % 60)}`; });
    const f = forecast('2026-11-08T17:45', wet);
    expect(rainSoonNote(base({ forecast: f }))).toBe('Over 20 minuten regen die blijft; nu gaan of een ander moment.');
  });

  it('a drizzle under 0,1 mm does not count', () => {
    const f = forecast('2026-11-08T17:45', ['18:15', '18:30'], { mm: 0.05 });
    expect(rainSoonNote(base({ forecast: f }))).toBeUndefined();
  });

  it('rain later than an hour from now is not the coming hour', () => {
    const f = forecast('2026-11-08T17:45', ['19:00', '19:15']);
    expect(rainSoonNote(base({ forecast: f, startMinutes: 19 * 60, durationMinutes: 60 }))).toBeUndefined();
  });
});

describe('rainSoonNote: when nothing', () => {
  it('only on the day itself', () => {
    expect(rainSoonNote(base({ date: '2026-11-09', startMinutes: 8 * 60 }))).toBeUndefined();
    expect(rainSoonNote(base({ date: '2026-11-07' }))).toBeUndefined();
  });

  it('a training in two hours or more gets no line', () => {
    // Now 17:40, rain from 18:00 that stays. A training exactly two hours away gives nothing,
    // one minute closer a line.
    const wet = Array.from({ length: 14 }, (_, i) => { const t = 18 * 60 + 15 + i * 15; return `${pad(Math.floor(t / 60) % 24)}:${pad(t % 60)}`; });
    const f = forecast('2026-11-08T17:45', wet);
    expect(rainSoonNote(base({ forecast: f, startMinutes: 19 * 60 + 40 }))).toBeUndefined();
    expect(rainSoonNote(base({ forecast: f, startMinutes: 19 * 60 + 39, durationMinutes: 120 }))).toBeTypeOf('string');
  });

  it('a training that started long ago gives no line', () => {
    expect(rainSoonNote(base({ startMinutes: 16 * 60 }))).toBeUndefined();
  });

  it('no forecast, no slots or nonsense gives nothing', () => {
    expect(rainSoonNote(base({ forecast: undefined }))).toBeUndefined();
    expect(rainSoonNote(base({ forecast: { ...forecast('2026-11-08T17:45', []), slots: [] } }))).toBeUndefined();
    expect(rainSoonNote(base({ forecast: { ...forecast('2026-11-08T17:45', ['18:15']), utcOffsetSec: Number.NaN } }))).toBeUndefined();
    expect(rainSoonNote(base({ forecast: { ...forecast('2026-11-08T17:45', ['18:15']), fetchedAt: 'gisteren' } }))).toBeUndefined();
  });

  it('a quarter-hour picture that is an hour old is too old', () => {
    const f = forecast('2026-11-08T17:45', ['18:15'], { fetchedAt: local('2026-11-08T16:30') });
    expect(rainSoonNote(base({ forecast: f }))).toBeUndefined();
  });

  it('slots that do not start at now give nothing', () => {
    // The first quarter only ends at 18:15, so what is falling now is unknown.
    const f = forecast('2026-11-08T18:15', ['18:30', '18:45']);
    expect(rainSoonNote(base({ forecast: f }))).toBeUndefined();
  });
});

describe('rainSoonNote: midnight and time zone', () => {
  it('calculates across midnight', () => {
    // 23:40, training at 23:50; rain from 23:45 to 00:15.
    const now = local('2026-11-08T23:40');
    const f = forecast('2026-11-08T23:45', ['00:00', '00:15'], { count: 8, fetchedAt: now });
    expect(rainSoonNote(base({ forecast: f, now, startMinutes: 23 * 60 + 50, durationMinutes: 60 }))).toBe('Over 5 minuten regen; nu gaan of om 00:15.');
  });

  it('just after midnight it is already the new day', () => {
    const f = forecast('2026-11-09T00:15', ['00:30', '00:45'], { fetchedAt: local('2026-11-09T00:05') });
    expect(rainSoonNote(base({ forecast: f, now: local('2026-11-09T00:05'), date: '2026-11-08', startMinutes: 23 * 60 }))).toBeUndefined();
    expect(rainSoonNote(base({ forecast: f, now: local('2026-11-09T00:05'), date: '2026-11-09', startMinutes: 30 }))).toBe('Over 10 minuten regen; nu gaan of om 00:45.');
  });

  it('summer time (UTC+2) and winter time give the same line at the same clock time', () => {
    const summer = 7200;
    const f = forecast('2026-07-08T17:45', ['18:15', '18:30'], { offsetSec: summer, fetchedAt: local('2026-07-08T17:40', summer) });
    expect(rainSoonNote(base({ forecast: f, date: '2026-07-08', now: local('2026-07-08T17:40', summer) }))).toBe('Over 20 minuten regen; nu gaan of om 18:30.');
  });

  it('the clock of the place goes before that of the phone: 23:50 in the place is already the next day elsewhere', () => {
    // A place on UTC+1: it is 23:50 there, even when the phone says 22:50.
    const now = new Date('2026-11-08T22:50:00Z');
    const f = forecast('2026-11-08T23:55', ['00:10'], { fetchedAt: now });
    expect(rainSoonNote({ forecast: f, date: '2026-11-08', startMinutes: 23 * 60 + 55, durationMinutes: 30, now })).toBe('Over 5 minuten regen; nu gaan of om 00:10.');
  });
});

describe('the adapter: minutely_15', () => {
  it('the request asks for quarter hours with the rounded spot', () => {
    const url = rainSoonUrl({ name: 'x', lat: 52.1234, lon: 5.6789 });
    expect(url).toContain('minutely_15=precipitation');
    expect(url).toContain('forecast_minutely_15=16');
    expect(url).toContain('latitude=52.12');
    expect(url).toContain('longitude=5.68');
  });

  it('reads the quarter hours and the clock of the place', () => {
    const raw = { utc_offset_seconds: 3600, minutely_15: { time: ['2026-11-08T17:45', '2026-11-08T18:00', 'kapot'], precipitation: [0, 0.4, 1] } };
    const f = mapRainSoon(raw, place, '2026-11-08T16:40:00.000Z');
    expect(f.utcOffsetSec).toBe(3600);
    expect(f.slots).toEqual([{ time: '2026-11-08T17:45', mm: 0 }, { time: '2026-11-08T18:00', mm: 0.4 }]);
  });

  it('an empty or damaged series is an error, so that nothing is shown', () => {
    expect(() => mapRainSoon({ utc_offset_seconds: 3600, minutely_15: { time: [], precipitation: [] } }, place, 'x')).toThrow();
    expect(() => mapRainSoon({ minutely_15: { time: ['2026-11-08T17:45'], precipitation: [0] } }, place, 'x')).toThrow();
    expect(() => mapRainSoon(null, place, 'x')).toThrow();
  });
});
