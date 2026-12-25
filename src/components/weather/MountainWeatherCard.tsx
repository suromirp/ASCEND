// Mountain weather at the height of the next trip. Information and a fixed link to the official
// mountain forecast only, no verdict and no button that changes the plan.

import { useEffect, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { MOUNTAIN_WEATHER_LINK, mountainTrekDay, mountainUpdatedLabel, mountainWeatherLine, type MountainWeatherLine } from '../../engine/weather/mountainWeather';
import { signalOn } from '../../engine/settings/signalSettings';
import { showMoonLine } from '../../engine/settings/overviewSettings';
import { eveningMoonNote } from '../../engine/route/moon';
import { weatherFollowsLocation } from '../../engine/settings/locationSetting';
import { refreshMountainWeather } from '../../storage/weather/mountainWeather';
import { todayISO } from '../../utils/dates';
import { Card, Eyebrow } from '../core/ui';
import { Icon } from '../core/icons';
import { weatherText } from '../../text/weather';

export function MountainWeatherCard() {
  const { leavePeriods, settings } = useAppData();
  const today = todayISO();
  const day = signalOn(settings, 'mountainWeather') ? mountainTrekDay(leavePeriods, today, weatherFollowsLocation(settings)) : undefined;
  // The trip's own place, otherwise the place of the ordinary weather.
  const place = day?.place ?? settings.homeLocation;
  const [shown, setShown] = useState<MountainWeatherLine | undefined>();
  const lat = place?.lat;
  const lon = place?.lon;
  const name = place?.name ?? '';
  const date = day?.date;
  const height = day?.highestM;
  const when = day?.when ?? 'vandaag';
  useEffect(() => {
    if (lat === undefined || lon === undefined || !date || !height) return;
    let alive = true;
    void refreshMountainWeather({ name, lat, lon }, height).then((f) => {
      if (alive) setShown(f ? mountainWeatherLine(f, date, when) : undefined);
    });
    return () => {
      alive = false;
    };
  }, [lat, lon, name, date, height, when]);
  if (!day || !place || !shown) return null;
  // For a night outside the moon says whether the path is lit.
  const moon = showMoonLine(settings.overviews) && day.trek.tent ? eveningMoonNote(day.date, { endsAfterSunset: false, overnight: true }) : undefined;
  return (
    <Card className="flex flex-col gap-2">
      <Eyebrow>{day.when === 'morgen' ? weatherText.mountain.titleTomorrow : weatherText.mountain.title}, {day.trek.name}</Eyebrow>
      <p className="text-sm leading-relaxed tabular-nums" style={{ color: 'var(--color-ink)' }}>{shown.line}</p>
      {moon && <p className="text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{moon.text}</p>}
      <p className="text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>
        {weatherText.mountain.source(shown.place, mountainUpdatedLabel(shown.fetchedAt, today))}
      </p>
      <a href={MOUNTAIN_WEATHER_LINK.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center self-start text-xs underline underline-offset-2" style={{ color: 'var(--color-action)' }}>
        {MOUNTAIN_WEATHER_LINK.label}<Icon name="buiten" size={14} className="ml-1 inline align-[-2px]" />
      </a>
    </Card>
  );
}
