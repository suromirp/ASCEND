// Prefetches the area map of saved places outside the route search, one at a time, at most
// PREFETCH_MAX_PER_RUN per run, rounded to two decimals. The rules per place are in
// prefetchPlaceTerrain. Never throws.

import { loadPlaces } from './places';
import { prefetchPlaceTerrain } from './nearbyTerrain';
import type { OverpassOptions } from '../../integrations/overpass';

const PREFETCH_MAX_PER_RUN = 3;

export async function prefetchSavedPlaces(stopped: () => boolean = () => false, options: OverpassOptions = {}): Promise<number> {
  let fetched = 0;
  let asked = 0;
  try {
    for (const place of await loadPlaces()) {
      if (stopped() || asked >= PREFETCH_MAX_PER_RUN) break;
      const outcome = await prefetchPlaceTerrain({ name: '', lat: place.lat, lon: place.lon }, options);
      if (outcome === 'skipped') continue;
      asked++;
      if (outcome === 'fetched') fetched++;
      // Nothing arrived, so the server is busy or refusing: the rest can wait.
      else break;
    }
  } catch {
    // Without places there is nothing to do.
  }
  return fetched;
}
