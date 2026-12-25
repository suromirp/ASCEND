// One line with the weather for a training, plus the best moment when another block that day is
// better. Nothing indoors or beyond the forecast. `onOpen` makes it a button, but not a filled
// one: Today already has its accent.

import type { SessionTemplate } from '../../models/training';
import { useAppData } from '../../state/AppDataContext';
import { resolveEffectiveFullDuration } from '../../engine/planning/substitutions';
import { isForecastStale, isWeatherSensitive, updatedLabel, weatherForTraining } from '../../engine/weather/weather';
import { showBestMoment, showClothingAdvice, showMoonLine, showWeatherLine } from '../../engine/settings/overviewSettings';
import { bestMomentForTraining } from '../../engine/today/bestMoment';
import { weatherLineForTraining } from '../../engine/weather/clothing';
import { adjustFor } from '../../engine/weather/clothingFeedback';
import { templateSport } from '../../engine/history/sports';
import { heatPace, heatRunKind } from '../../engine/running/heatPace';
import { useAirQualityNote } from './useAirQualityNote';
import { useRainSoonNote } from './useRainSoonNote';
import { eveningMoonNote } from '../../engine/route/moon';
import { signalOn } from '../../engine/settings/signalSettings';
import { Icon } from '../core/icons';
import { weatherText } from '../../text/weather';

const TONE = { prima: 'var(--color-ink-dim)', let_op: 'var(--color-warning)', slecht: 'var(--color-danger-text)' } as const;

// `onlyWarning` is for the mission card of a training with a Briefing: in ordinary weather only
// the warnings stay (rain within the hour, bad air, heat), because those are never behind a tap.
export function WeatherLine({ template, date, minutes, className = '', onOpen, onlyWarning = false }: { template: SessionTemplate; date: string; minutes?: number; className?: string; onOpen?: () => void; onlyWarning?: boolean }) {
  const { weather, sessionLogs, program, settings } = useAppData();
  const now = new Date();
  const durationMinutes = minutes ?? resolveEffectiveFullDuration(template, date, program);
  const w = weatherForTraining({ forecast: weather.forecast, template, logs: sessionLogs, date, durationMinutes, now });
  // Bad air during a hard outdoor training; the hook decides whether it matters.
  const air = useAirQualityNote({ template, date, startHour: w?.startHour, durationMinutes, settings });

  // Rain within the hour, just before an outdoor training.
  const rain = useRainSoonNote({ template, date, startHour: w?.startHour, durationMinutes, settings });

  // Without a place an outdoor training points the way to the Weather page.
  if (onOpen && !onlyWarning && !settings.homeLocation && isWeatherSensitive(template) && (showWeatherLine(settings.overviews) || showClothingAdvice(settings.overviews))) {
    return (
      <button
        type="button"
        onClick={onOpen}
        className={`flex min-h-[44px] w-full items-center justify-between gap-2 text-left text-sm font-medium ${className}`}
        style={{ color: 'var(--color-action)' }}
      >
        <span className="min-w-0">{weatherText.card.choosePlace}</span>
        <Icon name="verder" size={16} className="shrink-0" />
      </button>
    );
  }

  if (!showWeatherLine(settings.overviews) || !w || !weather.forecast) return null;
  // With `onlyWarning` in ordinary weather only the extra lines that warn by themselves show.
  const quietMain = onlyWarning && w.verdict === 'prima';

  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const stale = offline || isForecastStale(weather.forecast.fetchedAt, now);
  const line = weatherLineForTraining({
    forecast: weather.forecast, template, logs: sessionLogs, date, durationMinutes, now,
    adjustC: adjustFor(settings.clothingAdjust, templateSport(template)),
    clothingOn: showClothingAdvice(settings.overviews),
  }) ?? w.line;
  const lead = w.verdict === 'slecht' ? weatherText.badWeather('') : w.verdict === 'let_op' ? weatherText.watchOut('') : '';
  const best = !quietMain && showBestMoment(settings.overviews)
    ? bestMomentForTraining({ forecast: weather.forecast, template, logs: sessionLogs, date, durationMinutes, now })
    : undefined;
  // Warm or humid on a run: run by heart rate, with a band for the pace.
  const heat = templateSport(template) === 'running' && signalOn(settings, 'heatPace')
    ? heatPace(w, heatRunKind(template))
    : undefined;
  // A walk or hike ending after sunset gets one line at full or new moon.
  const moon = !quietMain && showMoonLine(settings.overviews) && templateSport(template) === 'hiking'
    ? eveningMoonNote(date, { endsAfterSunset: w.daylight?.endsAfterSunset === true, overnight: false })
    : undefined;
  const text = (
    <>
      {!quietMain && <>{lead}{line}</>}
      {!quietMain && stale && <span style={{ color: 'var(--color-ink-dim)' }}> · {updatedLabel(weather.forecast.fetchedAt)}</span>}
      {rain && <span className="mt-0.5 block" style={{ color: 'var(--color-ink)' }}>{rain}</span>}
      {best && <span className="mt-0.5 block" style={{ color: 'var(--color-ink-dim)' }}>{best.text}</span>}
      {heat && <span className="mt-0.5 block" style={{ color: 'var(--color-ink-dim)' }}>{heat.text}</span>}
      {air && <span className="mt-0.5 block" style={{ color: 'var(--color-ink-dim)' }}>{air.text}</span>}
      {moon && <span className="mt-0.5 block" style={{ color: 'var(--color-ink-dim)' }}>{moon.text}</span>}
    </>
  );
  if (quietMain && !rain && !heat && !air) return null;
  if (onOpen) {
    return (
      <button
        type="button"
        onClick={onOpen}
        className={`flex min-h-[44px] w-full items-center justify-between gap-2 text-left text-xs leading-snug ${className}`}
        style={{ color: TONE[w.verdict] }}
      >
        <span className="min-w-0">{text}<span className="sr-only">. {weatherText.card.open}</span></span>
        <Icon name="verder" size={14} className="shrink-0" />
      </button>
    );
  }
  return (
    <p className={`text-xs leading-snug ${className}`} style={{ color: TONE[w.verdict] }}>
      {text}
    </p>
  );
}
