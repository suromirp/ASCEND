import { describe, expect, it } from 'vitest';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { makeForecast } from '../../test/fixtures/weatherFixture';
import { sessionWeather } from './weather';
import { dayCourse, skyOver, startHours, verdictLabel, weatherAtHour, weatherFacts, weekOutdoor, weekRowWord } from './weatherCourse';

const run: SessionTemplate = { id: 'run', name: 'Easy Run', type: 'cardio', durationVariants: { full: 45 } };
const hike: SessionTemplate = { id: 'hike', name: 'Bergtocht', type: 'hiking', durationVariants: { full: 180 } };
const lower: SessionTemplate = { id: 'lower', name: 'Benen A', type: 'strength', durationVariants: { full: 50 } };

// Wednesday.
const D = '2026-10-21';
const forecast = (tweak?: Parameters<typeof makeForecast>[1], options?: Parameters<typeof makeForecast>[2]) => makeForecast('2026-10-20', tweak, options);
const morning = new Date(2026, 9, 21, 7, 30);
const at = (hour: number, minutes: number, tweak?: Parameters<typeof makeForecast>[1]) => {
  const f = forecast(tweak);
  return { f, w: sessionWeather({ forecast: f, date: D, startHour: hour, durationMinutes: minutes })! };
};

describe('dayCourse', () => {
  it('gives one point per hour from 6 up to and including 22, with sunrise and sunset', () => {
    const c = dayCourse(forecast((_d, h) => ({ tempC: h + 0.4, precipProb: h === 14 ? 70 : 5 })), D)!;
    expect(c.hours).toHaveLength(17);
    expect(c.hours[0]).toEqual({ hour: 6, tempC: 6, precipProb: 5 });
    expect(c.hours.find((h) => h.hour === 14)?.precipProb).toBe(70);
    expect(c.hours[16].hour).toBe(22);
    expect(c.sunriseAt).toBeCloseTo(8 + 5 / 60);
    expect(c.sunsetAt).toBeCloseTo(18.2);
    expect(c.sunset).toBe('18:12');
  });

  it('leaves the chance out when the forecast gives none, and is nothing without two hours', () => {
    const f = forecast();
    for (const h of f.hours) delete h.precipProb;
    expect(dayCourse(f, D)!.hours[3]).toEqual({ hour: 9, tempC: 14 });
    expect(dayCourse(f, '2026-11-30')).toBeUndefined();
    expect(dayCourse(undefined, D)).toBeUndefined();
    expect(dayCourse({ ...f, hours: f.hours.filter((h) => h.time === `${D}T10:00`) }, D)).toBeUndefined();
  });
});

describe('startHours', () => {
  const c = dayCourse(forecast(), D)!;
  it('keeps the whole training inside the graph', () => {
    expect(startHours(c, 45, new Date(2026, 9, 20, 12))).toEqual([6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]);
    expect(startHours(c, 180, new Date(2026, 9, 20, 12)).at(-1)).toBe(19);
    // Longer than the graph: no hour to pick.
    expect(startHours(c, 17 * 60, new Date(2026, 9, 20, 12))).toEqual([]);
  });
  it('offers no hour that is over today, and every hour on a later day', () => {
    expect(startHours(c, 60, new Date(2026, 9, 21, 15, 40))[0]).toBe(15);
    expect(startHours(c, 60, new Date(2026, 9, 21, 22, 5))).toEqual([]);
    expect(startHours(c, 60, new Date(2026, 9, 20, 23))[0]).toBe(6);
  });
});

describe('weatherAtHour', () => {
  it('takes the usual hour, or the hour picked on the page, and stores nothing', () => {
    const logs: SessionLog[] = [];
    const usual = weatherAtHour({ forecast: forecast(), template: run, logs, date: D, durationMinutes: 45, now: morning })!;
    expect(usual.usualHour).toBe(18);
    expect(usual.weather.startHour).toBe(18);
    const picked = weatherAtHour({ forecast: forecast(), template: run, logs, date: D, durationMinutes: 45, pickedHour: 12, now: morning })!;
    expect(picked.usualHour).toBe(18);
    expect(picked.weather.startHour).toBe(12);
    expect(logs).toEqual([]);
  });
  it('goes back to the hour of now when the usual hour is over today', () => {
    const late = new Date(2026, 9, 21, 20, 10);
    const plain = weatherAtHour({ forecast: forecast(), template: run, logs: [], date: D, durationMinutes: 45, now: late })!;
    const picked = weatherAtHour({ forecast: forecast(), template: run, logs: [], date: D, durationMinutes: 45, pickedHour: 21, now: late })!;
    expect(plain.weather.startHour).toBe(20);
    expect(plain.usualHour).toBe(20);
    expect(picked.weather.startHour).toBe(21);
    expect(picked.usualHour).toBe(20);
  });
  it('is nothing for a training indoors or without a forecast', () => {
    expect(weatherAtHour({ forecast: forecast(), template: lower, logs: [], date: D, durationMinutes: 50 })).toBeUndefined();
    expect(weatherAtHour({ forecast: undefined, template: run, logs: [], date: D, durationMinutes: 45 })).toBeUndefined();
  });
});

describe('weatherFacts', () => {
  it('says the chance as the forecast gives it and no amount under a tenth of a millimetre', () => {
    const { f, w } = at(12, 45);
    const facts = weatherFacts(w, f);
    expect(facts.rain).toEqual({ value: '5%', warn: false, snow: false });
    expect(facts.wind).toEqual({ value: '12 km/u', warn: false });
    expect(facts.light).toEqual({ value: 'Licht', note: 'tot 18:12', warn: false, dark: false });
  });

  it('says rain under one millimetre as such and from one millimetre in whole millimetres', () => {
    const little = at(12, 45, (d, h) => (d === D && h === 12 ? { precipMm: 0.4, precipProb: 60 } : undefined));
    expect(weatherFacts(little.w, little.f).rain).toEqual({ value: '60%', note: 'tot 1 mm', warn: false, snow: false });
    const wet = at(12, 120, (d, h) => (d === D && (h === 12 || h === 13) ? { precipMm: 1.3, precipProb: h === 12 ? 80 : 90, code: 61 } : undefined));
    expect(weatherFacts(wet.w, wet.f).rain).toEqual({ value: '90%', note: 'rond 3 mm', warn: true, snow: false });
  });

  it('says that it is snow when snow is what the verdict minds', () => {
    const white = at(12, 60, (d, h) => (d === D && h === 12 ? { precipMm: 2, precipProb: 90, code: 73, tempC: -1, feelsC: -4 } : undefined));
    expect(weatherFacts(white.w, white.f).rain).toMatchObject({ value: '90%', snow: true, warn: true });
  });

  it('falls back on the amount when the forecast gives no chance', () => {
    const f = forecast();
    for (const h of f.hours) delete h.precipProb;
    const w = sessionWeather({ forecast: f, date: D, startHour: 12, durationMinutes: 45 })!;
    expect(weatherFacts(w, f).rain).toEqual({ value: 'Droog', warn: false, snow: false });
  });

  it('names the gusts when the wind is part of the verdict, and else where it comes from', () => {
    const hard = at(12, 45, (d, h) => (d === D && h === 12 ? { windKmh: 40, gustKmh: 58, windDirDeg: 270 } : undefined));
    expect(weatherFacts(hard.w, hard.f).wind).toEqual({ value: '40 km/u', note: 'vlagen 58', warn: true });
    const soft = at(12, 45, (d, h) => (d === D && h === 12 ? { windDirDeg: 270 } : undefined));
    expect(weatherFacts(soft.w, soft.f).wind).toEqual({ value: '12 km/u', note: 'west', warn: false });
  });

  it('says dark with the hour it starts or ends, and is silent about light without sunrise and sunset', () => {
    const evening = at(18, 60);
    expect(weatherFacts(evening.w, evening.f).light).toEqual({ value: 'Donker', note: 'na 18:12', warn: true, dark: true });
    const early = at(7, 45);
    expect(weatherFacts(early.w, early.f).light).toEqual({ value: 'Donker', note: 'tot 08:05', warn: true, dark: true });
    const f = { ...forecast(), days: [] };
    const w = sessionWeather({ forecast: f, date: D, startHour: 12, durationMinutes: 45 })!;
    expect(weatherFacts(w, f).light).toBeUndefined();
  });
});

describe('skyOver', () => {
  it('is the heaviest sky of the hours of the training', () => {
    const f = forecast((d, h) => (d === D && h === 13 ? { code: 61 } : d === D && h === 12 ? { code: 0 } : undefined));
    expect(skyOver(f, { date: D, startHour: 12, endHour: 14 })).toBe('regen');
    expect(skyOver(f, { date: D, startHour: 12, endHour: 13 })).toBe('zon');
    expect(skyOver(f, { date: D, startHour: 15, endHour: 16 })).toBe('bewolkt');
    expect(skyOver(undefined, { date: D, startHour: 12, endHour: 13 })).toBeUndefined();
  });
});

describe('verdictLabel', () => {
  it('is fine for the sport when nothing is the matter, also in the dark', () => {
    const { w } = at(18, 60);
    expect(w.verdict).toBe('prima');
    expect(verdictLabel(w, run)).toBe('Goed te lopen');
    expect(verdictLabel(w, hike)).toBe('Goed te wandelen');
  });
  it('names what to mind, once and without a sentence', () => {
    const { w } = at(12, 45, (d, h) => (d === D && h === 12 ? { precipMm: 1.4, precipProb: 80, windKmh: 40, gustKmh: 58, code: 61 } : undefined));
    expect(w.verdict).not.toBe('prima');
    const label = verdictLabel(w, run);
    expect(label[0]).toBe(label[0].toUpperCase());
    expect(label).toBe('Harde wind en regen');
    expect(label).not.toMatch(/[.!]/);
  });
});

describe('weekOutdoor', () => {
  const planned = (id: string, templateId: string, date: string, order = 0): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: '2026-10-19', status: 'planned', order });
  const templateById = new Map([run, hike, lower].map((t) => [t.id, t]));
  const durationFor = (t: SessionTemplate) => t.durationVariants.full ?? 45;
  const sessions = [planned('a', 'run', D), planned('b', 'lower', D, 1), planned('c', 'run', '2026-10-23'), planned('d', 'hike', '2026-10-26'), planned('e', 'run', '2026-10-28')];

  it('lists the open outdoor trainings of seven days, with an hour only up to three days ahead', () => {
    const rows = weekOutdoor({ forecast: forecast(), planned: sessions, logs: [], templateById, today: D, durationFor, now: morning });
    expect(rows.map((r) => r.session.id)).toEqual(['a', 'c', 'd']);
    expect(rows[0].weather?.startHour).toBe(18);
    expect(rows[0].sky).toBe('bewolkt');
    expect(rows[1].weather).toBeDefined();
    expect(rows[2].weather).toBeUndefined();
    expect(rows[2]).toMatchObject({ minC: 14, maxC: 14 });
    expect(rows.map(weekRowWord)).toEqual(['goed', 'goed', 'nog globaal']);
  });

  it('leaves out a training that is done and keeps a row without numbers when there is no forecast', () => {
    const log: SessionLog = { id: 'l', templateId: 'run', plannedSessionId: 'a', type: 'cardio', completedDate: D, completedAt: `${D}T09:00:00.000Z`, variant: 'full', durationMinutes: 45, source: 'manual' };
    const rows = weekOutdoor({ forecast: undefined, planned: sessions, logs: [log], templateById, today: D, durationFor, now: morning });
    expect(rows.map((r) => r.session.id)).toEqual(['c', 'd']);
    expect(rows.every((r) => !r.weather && r.minC === undefined)).toBe(true);
    expect(weekRowWord(rows[0])).toBeUndefined();
  });

  it('says what to mind in the row of a bad day', () => {
    const f = forecast((d, h) => (d === '2026-10-23' && h === 18 ? { windKmh: 45, gustKmh: 70 } : undefined));
    const rows = weekOutdoor({ forecast: f, planned: sessions, logs: [], templateById, today: D, durationFor, now: morning });
    expect(weekRowWord(rows[1])).toContain('wind');
  });
});
