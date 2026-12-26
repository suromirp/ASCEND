// The day's weather for the strip on Today and the morning notification. The sums live in
// public/day-weather.js, which the service worker loads too, so both say the same; this file
// adds the types and the clothing line.

import '../../../public/day-weather.js';
import type { WeatherForecast, WeatherHour, WeatherPlace } from '../../models/weather';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { nextOutdoorTraining } from './weather';
import { clothingForTraining } from './clothing';
import { weatherText } from '../../text/weather';
import type { WeatherText } from '../../text/weather/nl';

export type DaySky = 'zon' | 'halfbewolkt' | 'bewolkt' | 'mist' | 'regen' | 'sneeuw' | 'onweer';

interface DaySpan {
  // From this hour to this hour; the last one runs to the next full hour.
  from: number;
  to: number;
  // The contiguous pieces, when there is a gap.
  parts?: { from: number; to: number }[];
}

interface DayWeatherSummary {
  date: string;
  fromHour: number;
  toHour: number;
  minC: number;
  maxC: number;
  feelsMinC: number;
  feelsMaxC: number;
  sky: DaySky;
  rain?: DaySpan & { mm: number; snow: boolean; prob?: number };
  frost?: DaySpan;
  uvMax: number;
}

type DayHour = Pick<WeatherHour, 'time' | 'tempC' | 'feelsC' | 'precipMm' | 'precipProb' | 'code' | 'uvIndex'>;

type DayWords = WeatherText['day'];

interface DayWeatherApi {
  WORDS: DayWords;
  RULES: { DAY_FROM_HOUR: number; DAY_TO_HOUR: number; WET_MM: number; WET_SHARE_SKY: number; FROST_C: number; CLOTHING: Record<string, number>; NOTICE_MAX_AGE_HOURS: number; WEATHER_PARTS: string[] };
  usesWeather(overviews: unknown): boolean;
  localDate(now: Date): string;
  summarizeDay(hours: readonly DayHour[], date: string, now?: Date, hoursSpan?: { from: number; to: number }): DayWeatherSummary | undefined;
  skyWord(sky: DaySky, words?: DayWords): string;
  spanText(span: DaySpan, s: DayWeatherSummary, words?: DayWords): string;
  tempText(s: DayWeatherSummary, words?: DayWords): string;
  rainText(s: DayWeatherSummary): string | undefined;
  frostText(s: DayWeatherSummary): string | undefined;
  noticeText(s: DayWeatherSummary, fetchedAt: string): string;
  dayClothing(s: DayWeatherSummary, words?: DayWords): string;
  dayForecastUrl(place: Pick<WeatherPlace, 'lat' | 'lon'>): string;
  hoursFromOpenMeteo(raw: unknown): DayHour[];
}

const api = (globalThis as unknown as { ascendDayWeather: DayWeatherApi }).ascendDayWeather;

export const DAY_WEATHER_RULES = api.RULES;
// Equal to needsWeather in overviewSettings.ts.
export const dayUsesWeather = api.usesWeather;
export const summarizeDay = api.summarizeDay;
// The strip is in the language of the app; the notification and its parts below stay Dutch.
export const daySkyWord = (sky: DaySky): string => api.skyWord(sky, weatherText.day);
// Hours of the day as text, with separate pieces when there is a gap.
export const daySpanText = (span: DaySpan, s: DayWeatherSummary): string => api.spanText(span, s, weatherText.day);
export const dayTempText = (s: DayWeatherSummary): string => api.tempText(s, weatherText.day);
export const dayRainText = api.rainText;
export const dayFrostText = api.frostText;
export const dayNoticeText = api.noticeText;
export const dayClothing = (s: DayWeatherSummary): string => api.dayClothing(s, weatherText.day);
export const NOTICE_WORDS = api.WORDS;
export const dayForecastUrl = api.dayForecastUrl;
export const dayHoursFromOpenMeteo = api.hoursFromOpenMeteo;

export interface DayWeatherView {
  summary: DayWeatherSummary;
  clothing?: string;
  training?: string;
}

export function dayWeatherView(input: {
  forecast: WeatherForecast | undefined;
  today: string;
  now: Date;
  clothingOn: boolean;
  planned: PlannedSession[];
  logs: SessionLog[];
  templateById: Map<string, SessionTemplate>;
  durationFor: (template: SessionTemplate, date: string, session: PlannedSession) => number;
  adjustFor: (template: SessionTemplate) => number | undefined;
}): DayWeatherView | undefined {
  if (!input.forecast) return undefined;
  const summary = summarizeDay(input.forecast.hours, input.today, input.now);
  if (!summary) return undefined;
  if (!input.clothingOn) return { summary };
  const next = nextOutdoorTraining(input.planned, input.logs, input.templateById, input.today, 1);
  const advice = next
    ? clothingForTraining({
      forecast: input.forecast,
      template: next.template,
      logs: input.logs,
      date: next.date,
      durationMinutes: input.durationFor(next.template, next.date, next.session),
      adjustC: input.adjustFor(next.template),
      now: input.now,
    })
    : undefined;
  return { summary, clothing: dayClothing(summary), training: advice?.lines[0] };
}

// An older forecast at notification time is dropped: the plain question is better than days-old
// weather. The limit is shared with the service worker.
export const NOTICE_WEATHER_MAX_AGE_HOURS = api.RULES.NOTICE_MAX_AGE_HOURS;

// For a morning notification the Android app schedules ahead. Undefined without a fresh forecast
// with hours for that day.
export function noticeWeatherFor(forecast: WeatherForecast | undefined, date: string, at: Date): string | undefined {
  if (!forecast) return undefined;
  const fetched = Date.parse(forecast.fetchedAt);
  if (!Number.isFinite(fetched) || at.getTime() - fetched > NOTICE_WEATHER_MAX_AGE_HOURS * 3_600_000) return undefined;
  const summary = summarizeDay(forecast.hours, date, at);
  return summary ? dayNoticeText(summary, forecast.fetchedAt) : undefined;
}
