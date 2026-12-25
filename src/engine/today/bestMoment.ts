// Better means what weather.ts means: the same function (sessionWeather) judges every block, so "Vandaag", "Weer" and the
// swap proposal agree. A block has to cross a threshold of WEATHER_RULES: a window that slides one hour into the end
// of a shower always halves the rain, and that is noise. Dark does not make the usual hour worse, or an evening
// runner would get a noon suggestion all winter; it only limits where a block may be.

import type { SessionLog, SessionTemplate } from '../../models/training';
import type { WeatherForecast } from '../../models/weather';
import { daysBetween, toISODate } from '../../utils/dates';
import { VERDICT_RANK, sessionWeather, weatherForTraining, type SessionWeather, type WeatherReason, type WeatherVerdict } from '../weather/weather';
import { pad } from '../../utils/pad';
import { joinNL } from '../../utils/joinNL';
import { weatherText } from '../../text/weather';

export const BEST_MOMENT_RULES = {
  // Days ahead. A forecast further out changes too often to point at an hour; the swap proposal uses the same limit.
  horizonDays: 3,
  // Whole hours, used when the forecast has no sunrise and sunset.
  fallbackFromHour: 7,
  fallbackToHour: 21,
  // The end of the block rounds up.
  roundEndToMinutes: 5,
} as const;

export interface BestMoment {
  date: string;
  // A whole hour.
  startHour: number;
  // Since midnight.
  startMinutes: number;
  // Since midnight, rounded up.
  endMinutes: number;
  // Of the block: 'prima' or 'let_op'.
  verdict: WeatherVerdict;
  // At most two parts: "droog", "droog en minder wind".
  reason: string;
  // For example "Beste moment: 16:00 tot 17:30, droog".
  text: string;
  weather: SessionWeather;
}

export interface BestMomentInput {
  forecast: WeatherForecast | undefined;
  template: SessionTemplate;
  logs: SessionLog[];
  date: string;
  durationMinutes: number;
  now: Date;
}

// 990 gives "16:30".
export function hourNL(minutes: number): string {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

const has = (w: SessionWeather, ...reasons: WeatherReason[]) => reasons.some((r) => w.reasons.includes(r));

// A class higher, or the same class with a reason gone and no new one.
function isClearlyBetter(usual: SessionWeather, cand: SessionWeather): boolean {
  const gap = VERDICT_RANK[usual.verdict] - VERDICT_RANK[cand.verdict];
  if (gap > 0) return true;
  if (gap < 0) return false;
  if (cand.reasons.some((r) => !usual.reasons.includes(r))) return false;
  return cand.reasons.length < usual.reasons.length;
}

// Names only what was wrong at the usual hour and is gone or a class lighter now. The weather goes first, then
// "licht".
function reasonWords(usual: SessionWeather, cand: SessionWeather): string {
  const T = weatherText.better;
  const words: string[] = [];
  const rain = has(usual, 'regen', 'zware regen');
  if (rain && (!has(cand, 'regen', 'zware regen') || usual.bad.includes('zware regen'))) {
    words.push(cand.precipMm < 0.1 ? T.dry : T.lessRain);
  }
  const wind = has(usual, 'harde wind', 'storm');
  if (wind && (!has(cand, 'harde wind', 'storm') || usual.bad.includes('storm'))) words.push(T.lessWind);
  if (has(usual, 'onweer') && !has(cand, 'onweer')) words.push(T.noThunder);
  if (has(usual, 'ijzel') && !has(cand, 'ijzel')) words.push(T.noIce);
  if (has(usual, 'sneeuw', 'zware sneeuw') && !has(cand, 'sneeuw', 'zware sneeuw')) words.push(T.noSnow);
  if (has(usual, 'mist') && !has(cand, 'mist')) words.push(T.noFog);
  if (has(usual, 'warm', 'extreme hitte') && !has(cand, 'warm', 'extreme hitte')) words.push(T.cooler);
  if (has(usual, 'koud', 'strenge kou') && !has(cand, 'koud', 'strenge kou')) words.push(T.milder);
  if (usual.daylight?.lampNeeded) words.push(T.light);
  return joinNL(words.length ? words.slice(0, 2) : [T.weather]);
}

export function bestMomentForTraining({ forecast, template, logs, date, durationMinutes, now }: BestMomentInput): BestMoment | undefined {
  const R = BEST_MOMENT_RULES;
  if (!forecast || durationMinutes <= 0) return undefined;
  const ahead = daysBetween(toISODate(now), date);
  if (ahead < 0 || ahead > R.horizonDays) return undefined;
  // Already done, so there is no moment left to choose.
  if (logs.some((l) => l.templateId === template.id && l.completedDate === date)) return undefined;

  // The same weather as the weather line: at the usual hour, or from now on when that hour has passed today.
  const usual = weatherForTraining({ forecast, template, logs, date, durationMinutes, now });
  if (!usual) return undefined;
  if (usual.verdict === 'prima') return undefined;

  const length = Math.max(1, Math.ceil(durationMinutes / 60));
  const nowMinutes = ahead === 0 ? now.getHours() * 60 + now.getMinutes() : 0;
  const found: SessionWeather[] = [];
  for (let hour = 0; hour < 24; hour++) {
    const startMinutes = hour * 60;
    if (startMinutes < nowMinutes || hour === usual.startHour) continue;
    const w = sessionWeather({ forecast, date, startHour: hour, durationMinutes });
    if (!w || w.hours !== length) continue;
    if (w.daylight) {
      if (w.daylight.lampNeeded) continue;
    } else if (hour < R.fallbackFromHour || startMinutes + durationMinutes > R.fallbackToHour * 60) continue;
    if (w.verdict === 'slecht' || !isClearlyBetter(usual, w)) continue;
    found.push(w);
  }
  if (found.length === 0) return undefined;

  // The best class and the fewest reasons first; among equals the block nearest to the usual hour.
  found.sort((a, b) =>
    VERDICT_RANK[a.verdict] - VERDICT_RANK[b.verdict]
    || a.reasons.length - b.reasons.length
    || Math.abs(a.startHour - usual.startHour) - Math.abs(b.startHour - usual.startHour)
    || a.startHour - b.startHour);
  const best = found[0];
  const startMinutes = best.startHour * 60;
  const endMinutes = Math.ceil((startMinutes + durationMinutes) / R.roundEndToMinutes) * R.roundEndToMinutes;
  const reason = reasonWords(usual, best);
  return {
    date,
    startHour: best.startHour,
    startMinutes,
    endMinutes,
    verdict: best.verdict,
    reason,
    text: weatherText.bestMoment(hourNL(startMinutes), hourNL(endMinutes), reason),
    weather: best,
  };
}
