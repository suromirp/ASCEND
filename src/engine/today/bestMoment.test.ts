import { describe, it, expect } from 'vitest';
import { BEST_MOMENT_RULES, bestMomentForTraining, hourNL } from './bestMoment';
import { weatherForTraining } from '../weather/weather';
import type { SessionLog, SessionTemplate } from '../../models/training';
import type { WeatherHour } from '../../models/weather';
import { makeForecast } from '../../test/fixtures/weatherFixture';

// An hour and a half, so two hours of forecast count.
const run: SessionTemplate = { id: 'run', name: 'Easy Run', type: 'cardio', durationVariants: { full: 90 } };
const lower: SessionTemplate = { id: 'lower', name: 'Benen A', type: 'strength', durationVariants: { full: 50 } };

// A Wednesday; without logs a training starts at 18:00.
const DAY = '2026-10-21';
const MORNING = new Date(2026, 9, 21, 9, 0);
const at = (hour: number, minute = 0) => new Date(2026, 9, 21, hour, minute);

// Rain per hour: 1.5 mm by default, which is "regen" over two hours (3 mm).
const rain = (mm = 1.5): Partial<WeatherHour> => ({ precipMm: mm, precipProb: 90, code: 61 });
const SUN = { sunrise: '07:30', sunset: '19:30' };

type Pick = (hour: number) => Partial<WeatherHour> | undefined;
// Only DAY changes; the weather on the other days is fine.
const forecast = (pick: Pick, options: Parameters<typeof makeForecast>[2] = SUN) =>
  makeForecast('2026-10-20', (date, h) => (date === DAY ? pick(h) : undefined), options);

interface Opts { template?: SessionTemplate; logs?: SessionLog[]; date?: string; minutes?: number; now?: Date }
const best = (f: ReturnType<typeof forecast> | undefined, o: Opts = {}) =>
  bestMomentForTraining({ forecast: f, template: o.template ?? run, logs: o.logs ?? [], date: o.date ?? DAY, durationMinutes: o.minutes ?? 90, now: o.now ?? MORNING });

const rainFromEvening: Pick = (h) => (h >= 18 && h < 22 ? rain() : undefined);

describe('bestMomentForTraining: a better block', () => {
  it('rain at 18 o\'clock but dry at 16 o\'clock: the block from 16 to 17.30', () => {
    const f = forecast(rainFromEvening);
    // It rains at the usual hour, which is also what the weather line says.
    expect(weatherForTraining({ forecast: f, template: run, logs: [], date: DAY, durationMinutes: 90, now: MORNING })?.verdict).toBe('let_op');
    const m = best(f);
    expect(m).toMatchObject({ date: DAY, startHour: 16, startMinutes: 960, endMinutes: 1050, verdict: 'prima', reason: 'droog' });
    expect(m?.text).toBe('Beste moment: 16:00 tot 17:30, droog');
  });

  it('of equal blocks chooses the one closest to the usual hour', () => {
    // Dry from 15:00 to 18:00: 15:00 and 16:00 fit, 17:00 touches the rain.
    const f = forecast((h) => (h < 15 || h >= 18 ? rain() : undefined));
    expect(best(f)?.startHour).toBe(16);
  });

  it('a block later in the day is allowed too', () => {
    // An early runner (07:00, before sunrise) with rain at 07:00 and 08:00 gets the block of 09:00.
    const logs = ['2026-10-12', '2026-10-13', '2026-10-14'].map((d, i): SessionLog => ({
      id: `l${i}`, templateId: 'run', type: 'cardio', completedDate: d, completedAt: new Date(`${d}T07:30:00`).toISOString(), variant: 'full', durationMinutes: 30, source: 'manual',
    }));
    const f = forecast((h) => (h >= 7 && h < 9 ? rain() : undefined));
    expect(best(f, { logs, minutes: 45, now: at(5, 30) })?.text).toBe('Beste moment: 09:00 tot 09:45, droog en licht');
  });

  it('from bad to Let op counts too, with the reason in words', () => {
    // Thunder at 18:00 and 19:00, light rain during the day: still rain, but no thunder.
    const f = forecast((h) => (h >= 18 && h < 20 ? { code: 95, precipMm: 0.2 } : h >= 7 && h < 18 ? rain() : undefined));
    expect(weatherForTraining({ forecast: f, template: run, logs: [], date: DAY, durationMinutes: 90, now: MORNING })?.verdict).toBe('slecht');
    expect(best(f)).toMatchObject({ startHour: 16, verdict: 'let_op', reason: 'geen onweer' });
  });

  it('same class, fewer reasons: the rain is gone, the wind stays', () => {
    const windy: Partial<WeatherHour> = { windKmh: 45, gustKmh: 55 };
    const f = forecast((h) => (h >= 18 && h < 22 ? { ...windy, ...rain() } : windy));
    expect(best(f)).toMatchObject({ startHour: 16, verdict: 'let_op', reason: 'droog' });
  });

  it('same reason, only less: no reason to say anything', () => {
    // By the thresholds 1.5 mm is rain just like 6 mm, and wind of 42 km/h is strong just like 60.
    expect(best(forecast((h) => (h >= 18 && h < 22 ? rain(3) : rain(0.75))))).toBeUndefined();
    expect(best(forecast((h) => (h >= 18 ? { windKmh: 60, gustKmh: 70 } : { windKmh: 42, gustKmh: 50 })))).toBeUndefined();
  });

  it('from storm to strong wind and from heavy rain to rain is one class better', () => {
    const storm = forecast((h) => (h >= 18 ? { windKmh: 70, gustKmh: 80 } : { windKmh: 42, gustKmh: 50 }));
    expect(best(storm)).toMatchObject({ startHour: 16, verdict: 'let_op', reason: 'minder wind' });
    const downpour = forecast((h) => (h >= 18 && h < 22 ? rain(5) : rain(0.75)));
    expect(best(downpour)).toMatchObject({ startHour: 16, verdict: 'let_op', reason: 'minder regen' });
  });

  it('names at most two things, and "licht" if the usual hour was in the dark', () => {
    // The default sunset is 18:12, so the usual hour (18:00 to 19:30) is dark.
    const stormy = forecast((h) => (h >= 18 ? { ...rain(), windKmh: 45, gustKmh: 55 } : undefined), {});
    expect(best(stormy)).toMatchObject({ startHour: 16, verdict: 'prima', reason: 'droog en minder wind' });
    const wet = forecast((h) => (h >= 18 ? rain() : undefined), {});
    expect(best(wet)?.reason).toBe('droog en licht');
  });

  it('rounds the end to five minutes', () => {
    // One hour of forecast counts, so the block of 17:00 is dry.
    const f = forecast((h) => (h >= 18 ? rain() : undefined));
    expect(best(f, { minutes: 47 })?.text).toBe('Beste moment: 17:00 tot 17:50, droog');
    expect(best(f, { minutes: 60 })?.text).toBe('Beste moment: 17:00 tot 18:00, droog');
  });

  it('also looks at the coming days, up to three days ahead', () => {
    const f = makeForecast('2026-10-20', (_d, h) => ((h >= 10 && h < 12) || (h >= 18 && h < 22) ? rain() : undefined), SUN);
    // Thursday, usual hour 18:00: the block of 16:00.
    expect(best(f, { date: '2026-10-22' })?.startHour).toBe(16);
    // Saturday is three days ahead, usual hour 10:00 with rain: 08:00 and 12:00 are equally far, so the first wins.
    expect(best(f, { date: '2026-10-24' })?.text).toBe('Beste moment: 08:00 tot 09:30, droog');
    // Sunday is four days ahead, and such a forecast changes too often.
    expect(best(f, { date: '2026-10-25' })).toBeUndefined();
  });
});

describe('bestMomentForTraining: nothing extra', () => {
  it('the usual hour is already fine: nothing', () => {
    expect(best(forecast(() => undefined))).toBeUndefined();
  });

  it('the whole day the same bad weather: nothing', () => {
    expect(best(forecast(() => rain()))).toBeUndefined();
    expect(best(forecast(() => ({ code: 95 })))).toBeUndefined();
  });

  it('a block that itself has bad weather is never recommended', () => {
    // Rain at 18:00 ("let op"), thunder the rest of the day.
    const f = forecast((h) => (h >= 18 && h < 22 ? rain() : { code: 95 }));
    expect(best(f)).toBeUndefined();
  });

  it('today after the best hour: nothing, before it something', () => {
    const f = forecast(rainFromEvening);
    expect(best(f, { now: at(15, 10) })?.startHour).toBe(16);
    expect(best(f, { now: at(16, 0) })?.startHour).toBe(16);
    // At 16:40 the block of 16:00 has started and the next whole hour touches the rain.
    // 17:00 to 18:30 still has rain.
    expect(best(f, { now: at(16, 40) })).toBeUndefined();
    expect(best(f, { now: at(17, 30) })).toBeUndefined();
    // After the usual hour everything that is left is dark.
    expect(best(f, { now: at(20, 30) })).toBeUndefined();
  });

  it('a training that is already done: nothing', () => {
    const f = forecast(rainFromEvening);
    const done: SessionLog = { id: 'x', templateId: 'run', type: 'cardio', completedDate: DAY, completedAt: at(7, 30).toISOString(), variant: 'full', durationMinutes: 30, source: 'manual' };
    expect(best(f, { logs: [done] })).toBeUndefined();
    // Another day or another training does not count.
    expect(best(f, { logs: [{ ...done, completedDate: '2026-10-20' }] })?.startHour).toBe(16);
    expect(best(f, { logs: [{ ...done, templateId: 'lower' }] })?.startHour).toBe(16);
  });

  it('a dry block in the dark or before sunrise: nothing', () => {
    // Rain from 07:00 to 19:00 and dry after that, but the sun sets at 19:30.
    expect(best(forecast((h) => (h >= 7 && h < 19 ? rain() : undefined)))).toBeUndefined();
    // Rain by day and dry at night; the sun rises at 07:30.
    expect(best(forecast((h) => (h >= 7 ? rain() : undefined)), { now: at(0, 0) })).toBeUndefined();
  });

  it('without sunrise in the forecast: a reasonable window from 7 to 21 o\'clock', () => {
    const noSun = (pick: Pick) => ({ ...forecast(pick), days: [] });
    expect(best(noSun((h) => (h >= 7 ? rain() : undefined)), { now: at(0, 0) })).toBeUndefined();
    expect(best(noSun((h) => ((h >= 7 && h < 12) || (h >= 18 && h < 22) ? rain() : undefined)))?.startHour).toBe(16);
    // A block that ends after 21:00 falls outside the window.
    expect(best(noSun((h) => (h < 21 ? rain() : undefined)))).toBeUndefined();
    expect(BEST_MOMENT_RULES.fallbackFromHour).toBe(7);
    expect(BEST_MOMENT_RULES.fallbackToHour).toBe(21);
  });

  it('a day in the past: nothing', () => {
    const f = makeForecast('2026-10-20', (_d, h) => (h >= 18 && h < 22 ? rain() : undefined), SUN);
    expect(best(f, { date: '2026-10-20' })).toBeUndefined();
  });

  it('strength, no forecast or a forecast that does not reach that day: nothing', () => {
    const f = forecast(rainFromEvening);
    expect(best(f, { template: lower })).toBeUndefined();
    expect(best(undefined)).toBeUndefined();
    expect(best(f, { date: '2026-11-30', now: new Date(2026, 10, 30, 9) })).toBeUndefined();
  });
});

describe('hourNL', () => {
  it('writes a whole hour without minutes, as people say it', () => {
    expect(hourNL(960)).toBe('16:00');
    expect(hourNL(1050)).toBe('17:30');
    expect(hourNL(485)).toBe('08:05');
  });
});
