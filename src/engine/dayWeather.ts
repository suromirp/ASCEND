// ASCEND: het weer van de dag, voor de strook bovenaan Vandaag en de ochtendmelding
// (docs/beslissingen/2026-12-01-dagweer.md).
//
// Het rekenwerk staat in public/day-weather.js: één gewoon script dat ook de service worker
// laadt (en later een native achtergrondtaak), zodat de app en de melding hetzelfde zeggen.
// Dit bestand laadt dat script en geeft het types; daarnaast de tweede kledingregel op een
// trainingsdag, die het bestaande advies van de training gebruikt (engine/clothing.ts).

import '../../public/day-weather.js';
import type { WeatherForecast, WeatherHour, WeatherPlace } from '../models/weather';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { nextOutdoorTraining } from './weather';
import { clothingForTraining } from './clothing';

export type DaySky = 'zon' | 'halfbewolkt' | 'bewolkt' | 'mist' | 'regen' | 'sneeuw' | 'onweer';

export interface DaySpan {
  // Van dit uur tot dit uur (het laatste uur telt tot het volgende hele uur).
  from: number;
  to: number;
  // De aaneengesloten stukken, als er een gat in zit (vorst 7 tot 9 en weer om 21 uur).
  parts?: { from: number; to: number }[];
}

export interface DayWeatherSummary {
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

interface DayWeatherApi {
  RULES: { DAY_FROM_HOUR: number; DAY_TO_HOUR: number; WET_MM: number; WET_SHARE_SKY: number; FROST_C: number; CLOTHING: Record<string, number>; NOTICE_MAX_AGE_HOURS: number; WEATHER_PARTS: string[] };
  usesWeather(overviews: unknown): boolean;
  localDate(now: Date): string;
  summarizeDay(hours: readonly DayHour[], date: string, now?: Date): DayWeatherSummary | undefined;
  skyWord(sky: DaySky): string;
  spanText(span: DaySpan, s: DayWeatherSummary): string;
  tempText(s: DayWeatherSummary): string;
  rainText(s: DayWeatherSummary): string | undefined;
  frostText(s: DayWeatherSummary): string | undefined;
  noticeText(s: DayWeatherSummary, fetchedAt: string): string;
  dayClothing(s: DayWeatherSummary): string;
  dayForecastUrl(place: Pick<WeatherPlace, 'lat' | 'lon'>): string;
  hoursFromOpenMeteo(raw: unknown): DayHour[];
}

const api = (globalThis as unknown as { ascendDayWeather: DayWeatherApi }).ascendDayWeather;

export const DAY_WEATHER_RULES = api.RULES;
// Staat er iets van Vandaag aan dat het weer gebruikt? Gelijk aan needsWeather (overviewSettings.ts).
export const dayUsesWeather = api.usesWeather;
export const summarizeDay = api.summarizeDay;
export const daySkyWord = api.skyWord;
// Uren van de dag als tekst: "tot 9 uur", "vanaf 20 uur", "de hele dag", "14 tot 17 uur", met een
// gat "7 tot 9, 21 uur", en met meer dan twee stukken "7 tot 22 uur, wisselend".
export const daySpanText = api.spanText;
export const dayTempText = api.tempText;
export const dayRainText = api.rainText;
export const dayFrostText = api.frostText;
export const dayNoticeText = api.noticeText;
export const dayClothing = api.dayClothing;
export const dayForecastUrl = api.dayForecastUrl;
export const dayHoursFromOpenMeteo = api.hoursFromOpenMeteo;

// Wat de strook op Vandaag toont: het weer van (de rest van) vandaag, één kledingregel voor de
// dag en op een dag met een open buitentraining een tweede voor die training.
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

// Een voorspelling ouder dan dit (gerekend tot het moment van de melding) gaat niet meer in een
// vooraf geplande melding: dan liever de gewone vraag dan een weerbericht van dagen terug. De grens
// staat in public/day-weather.js, zodat de service worker dezelfde gebruikt.
export const NOTICE_WEATHER_MAX_AGE_HOURS = api.RULES.NOTICE_MAX_AGE_HOURS;

// De weerzin voor een ochtendmelding die de Android-app vooraf plant (engine/deviceNotices.ts),
// uit het bewaarde weer. Niets zonder voorspelling, met een te oude, of zonder uren voor die dag.
export function noticeWeatherFor(forecast: WeatherForecast | undefined, date: string, at: Date): string | undefined {
  if (!forecast) return undefined;
  const fetched = Date.parse(forecast.fetchedAt);
  if (!Number.isFinite(fetched) || at.getTime() - fetched > NOTICE_WEATHER_MAX_AGE_HOURS * 3_600_000) return undefined;
  const summary = summarizeDay(forecast.hours, date, at);
  return summary ? dayNoticeText(summary, forecast.fetchedAt) : undefined;
}
