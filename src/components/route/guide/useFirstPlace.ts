// Without a route the map has no line to open on: until the phone follows you it opens on the place you are now.

import { useEffect, useState } from 'react';
import type { RoutePoint } from '../../../models/route';
import type { GuidedState } from '../../../integrations/routeCues';
import { locateMe } from '../../../utils/geolocation';

const NOWHERE: RoutePoint[] = [];
// A line without length: the map wants two points.
const spot = (lat: number, lon: number): RoutePoint[] => [{ lat, lon }, { lat, lon }];

export function useFirstPlace(on: boolean, state: GuidedState): readonly RoutePoint[] {
  const [place, setPlace] = useState(NOWHERE);
  const known = place.length > 0;
  if (on && !known && state.lat !== undefined && state.lon !== undefined) setPlace(spot(state.lat, state.lon));
  useEffect(() => {
    if (!on || known) return;
    let gone = false;
    // Without it the map simply comes with the first place of the run.
    locateMe({ precise: true }).then(({ lat, lon }) => !gone && setPlace((had) => (had.length > 0 ? had : spot(lat, lon))), () => undefined);
    return () => {
      gone = true;
    };
  }, [on, known]);
  return place;
}
