// The street at the spot you tapped, for its name only. It never holds anything up: without an answer in time the spot
// goes by "Gekozen punt". With "Ongeveer" an exact point never leaves the phone, so then nothing is asked.

import { useEffect, useState } from 'react';
import type { RoutePoint } from '../../../models/route';
import type { FoundPlace } from '../../../engine/route/placeSearch';
import { inNetherlands } from '../../../engine/route/startSpot';
import { streetAt } from '../../../integrations/pdok';

const STREET_LIMIT_MS = 3000;

export function useSpotStreet(tap: RoutePoint | undefined, on: boolean): FoundPlace | undefined {
  const [street, setStreet] = useState<{ at: RoutePoint; found?: FoundPlace }>();
  useEffect(() => {
    if (!tap || !on || !inNetherlands(tap)) return;
    const stop = new AbortController();
    const limit = setTimeout(() => stop.abort(), STREET_LIMIT_MS);
    streetAt(tap, { signal: stop.signal }).then(
      (found) => { if (!stop.signal.aborted) setStreet({ at: tap, ...(found ? { found } : {}) }); },
      () => undefined,
    ).finally(() => clearTimeout(limit));
    return () => {
      clearTimeout(limit);
      stop.abort();
    };
  }, [tap, on]);
  return tap && street?.at === tap ? street.found : undefined;
}
