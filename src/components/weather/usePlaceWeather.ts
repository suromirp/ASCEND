// Fetches the forecast for the chosen place; engine/weather/placeWeather.ts decides what the row
// shows.

import { useEffect, useState } from 'react';
import type { WeatherPlace } from '../../models/weather';
import type { PlaceWeatherState } from '../../engine/weather/placeWeather';
import { loadPlaceWeather } from '../../storage/weather/placeWeather';

// `version` counts up after a manual refresh, so the cache is read again. Until the answer is
// in, the previous weather of the same place stays.
export function usePlaceWeather(target: WeatherPlace | undefined, version = 0): PlaceWeatherState | undefined {
  const lat = target?.lat;
  const lon = target?.lon;
  const key = lat === undefined || lon === undefined ? undefined : `${lat},${lon}`;
  const [found, setFound] = useState<{ key: string; state: PlaceWeatherState } | undefined>();

  useEffect(() => {
    if (key === undefined || lat === undefined || lon === undefined) return;
    let alive = true;
    void loadPlaceWeather({ name: '', lat, lon }).then(
      (result) => alive && setFound({ key, state: result.status === 'ok' ? { status: 'ok', forecast: result.forecast } : { status: 'failed' } }),
      () => alive && setFound({ key, state: { status: 'failed' } }),
    );
    return () => {
      alive = false;
    };
  }, [key, lat, lon, version]);

  if (key === undefined) return undefined;
  return found?.key === key ? found.state : { status: 'loading' };
}
