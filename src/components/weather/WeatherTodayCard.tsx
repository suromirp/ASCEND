// Top of the Weather page: weather and clothing for today's outdoor training, otherwise the next
// one this week, or for the place chosen in the Briefing. Hour, verdict and clothing come from
// the engine.

import { useAppData } from '../../state/AppDataContext';
import { resolveEffectiveFullDuration } from '../../engine/planning/substitutions';
import { isForecastStale, nextOutdoorTraining, updatedLabel, verdictLine, weatherForTraining } from '../../engine/weather/weather';
import { clothingForTraining, weatherLineForTraining } from '../../engine/weather/clothing';
import { adjustFor } from '../../engine/weather/clothingFeedback';
import { showBestMoment, showClothingAdvice, showUvAltitude } from '../../engine/settings/overviewSettings';
import { outdoorSunSentence } from '../../engine/route/outdoorSun';
import { placeIsOutdoor, resolvePlace } from '../../engine/route/trainingPlace';
import { useTrainingPlaces } from '../route/useTrainingPlaces';
import { bestMomentForTraining } from '../../engine/today/bestMoment';
import { templateSport } from '../../engine/history/sports';
import { addDays, todayISO, weekdayLongNL } from '../../utils/dates';
import { SettingsLinkRow } from '../settings/SettingsLink';
import { Card, Eyebrow } from '../core/ui';
import { usePlaceWeather } from './usePlaceWeather';
import { weatherCardMinutes, weatherPageView, type WeatherPageLink } from '../../engine/weather/weatherPageLink';
import { capitalize } from '../../utils/capitalize';
import { weatherText } from '../../text/weather';

const TONE = { prima: 'var(--color-ink)', let_op: 'var(--color-warning)', slecht: 'var(--color-danger-text)' } as const;


function dayLabel(date: string, today: string): string {
  if (date === today) return weatherText.card.today;
  if (date === addDays(today, 1)) return weatherText.card.tomorrow;
  return capitalize(weekdayLongNL(date));
}

// `refreshed` counts up after a manual refresh, so the card reads the new forecast of the place.
export function WeatherTodayCard({ link: given, refreshed = 0 }: { link?: WeatherPageLink; refreshed?: number }) {
  const { plannedSessions, sessionLogs, templateById, weather, settings, program } = useAppData();
  // If the training from the Briefing no longer exists the card shows the next one with the
  // weather of home.
  const linked = given ? templateById.get(given.templateId) : undefined;
  const link = linked ? given : undefined;
  const view = weatherPageView(link, usePlaceWeather(link?.place, refreshed), weather.forecast);
  const storedPlaces = useTrainingPlaces();
  if (!settings.homeLocation && !link?.place) return null;

  const now = new Date();
  const today = todayISO();
  const next = link && linked ? { template: linked, date: link.date } : nextOutdoorTraining(plannedSessions, sessionLogs, templateById, today);
  const forecast = view.forecast;

  if (!next) {
    return (
      <Card className="flex flex-col gap-1">
        <Eyebrow>{weatherText.card.title}</Eyebrow>
        <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
          {weatherText.card.noTraining}
        </p>
      </Card>
    );
  }

  const { template, date } = next;
  // The same duration as the weather row in the Briefing: an adjusted duration wins.
  const durationMinutes = weatherCardMinutes(link, 'session' in next ? next.session.plannedMinutes : undefined, resolveEffectiveFullDuration(template, date, program));
  const w = weatherForTraining({ forecast, template, logs: sessionLogs, date, durationMinutes, now });
  const clothingOn = showClothingAdvice(settings.overviews);
  const adjustC = adjustFor(settings.clothingAdjust, templateSport(template));
  const advice = w && clothingOn ? clothingForTraining({ forecast, template, logs: sessionLogs, date, durationMinutes, adjustC, now }) : undefined;
  const clothingLines = advice ? (advice.packLine ? [...advice.lines, advice.packLine] : advice.lines) : [];
  const line = w
    ? weatherLineForTraining({ forecast, template, logs: sessionLogs, date, durationMinutes, now, adjustC, clothingOn }) ?? w.line
    : undefined;
  const best = w && showBestMoment(settings.overviews)
    ? bestMomentForTraining({ forecast, template, logs: sessionLogs, date, durationMinutes, now })
    : undefined;
  // From the Briefing only an outdoor place gets here; otherwise the saved choice of where you
  // train counts. The height only counts when this is the weather of the place itself.
  const outdoor = link ? true : placeIsOutdoor(template.id, resolvePlace(template, 'session' in next ? storedPlaces?.[next.session.id] : undefined));
  const sun = w
    ? outdoorSunSentence({
      on: showUvAltitude(settings.overviews),
      outdoor,
      uvIndex: w.uvIndex,
      elevationM: link?.place && !view.place ? undefined : forecast?.elevationM,
      sunscreenSaid: !!advice?.sunscreenShown,
      minutes: durationMinutes,
      full: true,
    })
    : undefined;
  const stale = !!forecast && (navigator.onLine === false || isForecastStale(forecast.fetchedAt, now));

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <Eyebrow>{weatherText.card.dayTitle(dayLabel(date, today))}</Eyebrow>
        <p className="font-display text-xl leading-tight" style={{ color: 'var(--color-ink)' }}>{template.name}</p>
      </div>

      {view.note && <p role="status" className="text-sm leading-snug" style={{ color: view.place ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}>{view.note}</p>}

      {view.loading ? null : w ? (
        <div className="flex flex-col gap-1">
          <p className="text-base font-medium leading-snug" style={{ color: TONE[w.verdict] }}>{verdictLine(w)}</p>
          <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
            {line}
            {stale && forecast ? ` · ${updatedLabel(forecast.fetchedAt)}` : ''}
          </p>
          {sun && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{sun}</p>}
          {best && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{best.text}</p>}
        </div>
      ) : (
        <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
          {forecast ? weatherText.card.noForecast : weatherText.card.notFetched}
        </p>
      )}

      {w && clothingOn && clothingLines.length > 0 && (
        <div className="flex flex-col gap-1.5 border-t pt-3" style={{ borderColor: 'var(--color-card-border)' }}>
          <p className="text-sm font-medium" style={{ color: 'var(--color-ink)' }}>{weatherText.card.wear}</p>
          {clothingLines.map((l) => <p key={l} className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{l}</p>)}
        </div>
      )}
      {w && !clothingOn && (
        <SettingsLinkRow page="laat-zien" row="kledingadvies" label={weatherText.card.clothingOff} />
      )}
    </Card>
  );
}
