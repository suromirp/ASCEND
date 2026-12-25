import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../models/training';
import { DEFAULT_OVERVIEWS, morningCheckInMode, needsWeather, resolveOverviews, showMorningCheckInCard, reviewWeekToShow, showCompletionQuote, showMorningCheckIn, showMorningCardSetting, showWeatherLine, showWeatherSwap, showDayWeather, showBestMoment, showPlaceWeather, showRainSoon, showHillsNearby, showMoonLine, weekReviewCardShown } from './overviewSettings';
import type { OverviewSettings } from './overviewSettings';
import { DAY_WEATHER_RULES, dayUsesWeather as usesWeather } from '../weather/dayWeather';
import { reviewWeekFor } from '../week/weekReview';

describe('resolveOverviews', () => {
  it('without stored values the usual behaviour applies', () => {
    expect(resolveOverviews(undefined)).toEqual(DEFAULT_OVERVIEWS);
    expect(resolveOverviews({})).toEqual(DEFAULT_OVERVIEWS);
    const { morningCardFrom, ...rest } = DEFAULT_OVERVIEWS;
    expect(Object.values(rest).every((v) => v === true || v === 'both')).toBe(true);
    // The morning starts at 5 by default, not right after midnight.
    expect(morningCardFrom).toBe('05:00');
  });

  it('a partly filled setting fills the rest with the default', () => {
    const r = resolveOverviews({ moonLine: false });
    expect(r.moonLine).toBe(false);
    expect(r.weekReview).toBe(true);
    expect(r.morningCheckIn).toBe(true);
  });

  it('nonsense from an old or damaged backup falls back on the default', () => {
    const r = resolveOverviews({ weekReview: 'nee', weekReviewDay: 'woensdag', weatherLine: 0, morningCardFrom: '3' } as never);
    expect(r).toEqual(DEFAULT_OVERVIEWS);
  });
});

describe('reviewWeekToShow', () => {
  // These are a Sunday, a Monday and a Wednesday.
  it('reads any morning time, and the whole hours of an older copy', () => {
    expect(resolveOverviews({ morningCardFrom: '06:40' }).morningCardFrom).toBe('06:40');
    expect(resolveOverviews({ morningCardFrom: '7' }).morningCardFrom).toBe('07:00');
  });

  it('by default the same as reviewWeekFor', () => {
    for (const [d, wd] of [['2026-10-11', 7], ['2026-10-12', 1], ['2026-10-14', 3]] as const) {
      expect(reviewWeekToShow(d, wd, undefined)).toBe(reviewWeekFor(d, wd));
    }
  });
  it('off: never', () => {
    expect(reviewWeekToShow('2026-10-11', 7, { weekReview: false })).toBeUndefined();
    expect(reviewWeekToShow('2026-10-12', 1, { weekReview: false })).toBeUndefined();
  });
  it('only Sunday', () => {
    expect(reviewWeekToShow('2026-10-11', 7, { weekReviewDay: 'sunday' })).toBe('2026-10-05');
    expect(reviewWeekToShow('2026-10-12', 1, { weekReviewDay: 'sunday' })).toBeUndefined();
  });
  it('only Monday', () => {
    expect(reviewWeekToShow('2026-10-11', 7, { weekReviewDay: 'monday' })).toBeUndefined();
    expect(reviewWeekToShow('2026-10-12', 1, { weekReviewDay: 'monday' })).toBe('2026-10-05');
  });
});

describe('the separate switches', () => {
  it('are on by default and go off if you choose that', () => {
    const fns = [
      ['morningCheckIn', showMorningCheckIn],
      ['weatherLine', showWeatherLine],
      ['weatherSwap', showWeatherSwap],
      ['bestMoment', showBestMoment],
      ['placeWeather', showPlaceWeather],
      ['rainSoon', showRainSoon],
      ['hillsNearby', showHillsNearby],
      ['moonLine', showMoonLine],
      ['completionMoment', showCompletionQuote],
    ] as const;
    for (const [key, fn] of fns) {
      expect(fn(undefined)).toBe(true);
      expect(fn({ [key]: false })).toBe(false);
      expect(fn({ [key]: true })).toBe(true);
    }
  });

  it('a stored switch of the question of the week, which is gone, changes nothing', () => {
    const old = { weeklyQuestion: true, dayWeather: false } as OverviewSettings;
    expect(resolveOverviews(old)).toEqual({ ...DEFAULT_OVERVIEWS, dayWeather: false });
  });
});

const painLog = (date: string, score: number): SessionLog => ({ id: `l-${date}`, templateId: 'tpl_easy_run', type: 'cardio', completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: 40, source: 'manual', painReports: [{ area: 'Knie', score }] });

describe('the morning check and a pain spot', () => {
  it('on: always visible', () => {
    expect(showMorningCheckInCard(undefined, '2026-11-03', [])).toBe(true);
  });
  it('off without a pain spot: gone', () => {
    expect(showMorningCheckInCard({ morningCheckIn: false }, '2026-11-03', [])).toBe(false);
  });
  it('off, but a pain spot of the last 14 days stays followed', () => {
    expect(showMorningCheckInCard({ morningCheckIn: false }, '2026-11-03', [painLog('2026-11-02', 3)])).toBe(true);
    expect(showMorningCheckInCard({ morningCheckIn: false }, '2026-11-14', [painLog('2026-11-01', 3)])).toBe(true);
  });
  it('off, and the pain is older than 14 days: gone', () => {
    expect(showMorningCheckInCard({ morningCheckIn: false }, '2026-11-20', [painLog('2026-11-01', 3)])).toBe(false);
  });
});

describe('the morning check: the whole check or only the pain spot', () => {
  it('on: the whole check, also with a pain spot', () => {
    expect(morningCheckInMode(undefined, '2026-11-03', [])).toBe('full');
    expect(morningCheckInMode({ morningCheckIn: true }, '2026-11-03', [painLog('2026-11-02', 3)])).toBe('full');
  });
  it('off with a pain spot of the last 14 days: only the follow-up of that spot', () => {
    expect(morningCheckInMode({ morningCheckIn: false }, '2026-11-03', [painLog('2026-11-02', 3)])).toBe('pain_only');
  });
  it('off without a pain spot, or with an old one: nothing', () => {
    expect(morningCheckInMode({ morningCheckIn: false }, '2026-11-03', [])).toBe('none');
    expect(morningCheckInMode({ morningCheckIn: false }, '2026-11-20', [painLog('2026-11-01', 3)])).toBe('none');
  });
});

describe('the quote after a training', () => {
  it('off removes only the quote, except at a milestone', () => {
    expect(showCompletionQuote({ completionMoment: false })).toBe(false);
    expect(showCompletionQuote({ completionMoment: false }, true)).toBe(true);
    expect(showCompletionQuote(undefined)).toBe(true);
  });
});

describe('fetching the weather', () => {
  it('only if the weather line or the swap proposals are on', () => {
    expect(needsWeather(undefined)).toBe(true);
    expect(needsWeather({ weatherLine: false })).toBe(true);
    expect(needsWeather({ weatherSwap: false })).toBe(true);
    expect(needsWeather({ weatherLine: false, weatherSwap: false })).toBe(true);
    expect(needsWeather({ weatherLine: false, weatherSwap: false, clothingAdvice: false })).toBe(true);
    expect(needsWeather({ weatherLine: false, weatherSwap: false, clothingAdvice: false, dayWeather: false })).toBe(false);
    expect(needsWeather({ clothingAdvice: false })).toBe(true);
  });

  it('the service worker decides exactly the same (usesWeather in public/day-weather.js)', () => {
    const keys = DAY_WEATHER_RULES.WEATHER_PARTS as (keyof OverviewSettings)[];
    expect([...keys].sort()).toEqual(['clothingAdvice', 'dayWeather', 'weatherLine', 'weatherSwap']);
    for (let mask = 0; mask < 16; mask++) {
      const raw = Object.fromEntries(keys.map((k, i) => [k, (mask & (1 << i)) !== 0])) as OverviewSettings;
      expect(usesWeather(raw)).toBe(needsWeather(raw));
    }
    for (const raw of [undefined, {}, { weatherLine: 'nee' }, { weatherLine: false, dayWeather: false, weatherSwap: false, clothingAdvice: 0 }] as OverviewSettings[]) {
      expect(usesWeather(raw)).toBe(needsWeather(raw));
    }
  });

  it('the weather of the day is on by default', () => {
    expect(showDayWeather(undefined)).toBe(true);
    expect(showDayWeather({ dayWeather: false })).toBe(false);
  });
});

describe('the morning card', () => {
  it('is on by default and belongs to the morning check', () => {
    expect(DEFAULT_OVERVIEWS.morningCard).toBe(true);
    expect(showMorningCardSetting(undefined)).toBe(true);
    expect(showMorningCardSetting({ morningCard: false })).toBe(false);
    expect(showMorningCardSetting({ morningCheckIn: false })).toBe(false);
  });
});

describe('weekReviewCardShown', () => {
  it('always shows a closed week', () => {
    expect(weekReviewCardShown({ running: false, todayLeft: 3 }, undefined)).toBe(true);
  });
  it('on Sunday waits until what is on today is done', () => {
    expect(weekReviewCardShown({ running: true, todayLeft: 2 }, undefined)).toBe(false);
    expect(weekReviewCardShown({ running: true, todayLeft: 2 }, { weekReviewDay: 'both' })).toBe(false);
    expect(weekReviewCardShown({ running: true, todayLeft: 0 }, undefined)).toBe(true);
  });
  it('shows it with only Sunday anyway, because there is no other day', () => {
    expect(weekReviewCardShown({ running: true, todayLeft: 2 }, { weekReviewDay: 'sunday' })).toBe(true);
  });
});
