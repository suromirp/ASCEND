// The day's weather at the top of Today: icons and numbers and a clothing line, a second one on
// a day with an open outdoor training. Nothing without a place, a forecast or the switch.

import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../state/AppDataContext';
import { dayWeatherView, daySkyWord, daySpanText, dayTempText, type DaySky } from '../../engine/weather/dayWeather';
import { showClothingAdvice, showDayWeather } from '../../engine/settings/overviewSettings';
import { isForecastStale, updatedLabel } from '../../engine/weather/weather';
import { resolveEffectiveFullDuration } from '../../engine/planning/substitutions';
import { adjustFor } from '../../engine/weather/clothingFeedback';
import { templateSport } from '../../engine/history/sports';
import { Icon, type IconName } from '../core/icons';
import { weatherText } from '../../text/weather';

const SKY_ICON: Record<DaySky, IconName> = {
  zon: 'weerZon',
  halfbewolkt: 'weerHalf',
  bewolkt: 'weerBewolkt',
  mist: 'weerMist',
  regen: 'weerRegen',
  sneeuw: 'weerSneeuw',
  onweer: 'weerOnweer',
};

export function DayWeatherStrip({ today }: { today: string }) {
  const { weather, settings, plannedSessions, sessionLogs, templateById, program } = useAppData();
  const navigate = useNavigate();
  if (!showDayWeather(settings.overviews) || !settings.homeLocation || !weather.forecast) return null;
  const now = new Date();
  const view = dayWeatherView({
    forecast: weather.forecast,
    today,
    now,
    clothingOn: showClothingAdvice(settings.overviews),
    planned: plannedSessions,
    logs: sessionLogs,
    templateById,
    durationFor: (t, date) => resolveEffectiveFullDuration(t, date, program),
    adjustFor: (t) => adjustFor(settings.clothingAdjust, templateSport(t)),
  });
  if (!view) return null;
  const s = view.summary;
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const stale = offline || isForecastStale(weather.forecast.fetchedAt, now);
  const dim = { color: 'var(--color-ink-dim)' };

  return (
    <button
      type="button"
      onClick={() => navigate('/weer')}
      className="flex min-h-[44px] w-full flex-col gap-1 text-left"
      aria-label={weatherText.dayStrip(daySkyWord(s.sky), dayTempText(s))}
    >
      <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm tabular-nums" style={{ color: 'var(--color-ink)' }}>
        <span className="flex items-center gap-1.5">
          <Icon name={SKY_ICON[s.sky]} size={20} />
          <span className="font-medium">{dayTempText(s)}</span>
        </span>
        {s.rain ? (
          <span className="flex items-center gap-1.5">
            <Icon name={s.rain.snow ? 'weerSneeuw' : 'weerDruppel'} size={18} />
            <span>{daySpanText(s.rain, s)}, {s.rain.mm} mm</span>
          </span>
        ) : (
          <span className="flex items-center gap-1.5" style={dim}>
            <Icon name="weerDruppel" size={18} />
            <span>{weatherText.dry}</span>
          </span>
        )}
        {s.frost && (
          <span className="flex items-center gap-1.5">
            <Icon name="weerVorst" size={18} />
            <span>{daySpanText(s.frost, s)}</span>
          </span>
        )}
      </span>
      {view.clothing && <span className="text-sm" style={dim}>{view.clothing}</span>}
      {view.training && <span className="text-xs" style={dim}>{weatherText.dayTraining(view.training)}</span>}
      {stale && <span className="text-xs" style={dim}>{updatedLabel(weather.forecast.fetchedAt)}</span>}
    </button>
  );
}
