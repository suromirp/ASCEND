// ASCEND: de kaart van de omgeving vooraf ophalen bij je bewaarde plekken (I-219, besluit
// docs/beslissingen/2026-11-29-kaart-van-de-omgeving-bewaren.md), buiten de route-zoektocht, zodat die hem in de cache
// vindt. Een voor een, hoogstens PREFETCH_MAX_PER_RUN plekken per keer, alleen de afgeronde plek (twee decimalen),
// zoals de heuvelregel. Alle regels per plek (toestemming, instelling, netwerk, vers, eens per dag na een fout, niets
// na een 429) staan in storage/nearbyTerrain.ts#prefetchPlaceTerrain. Gooit nooit.

import { loadPlaces } from './places';
import { prefetchPlaceTerrain } from './nearbyTerrain';
import type { OverpassOptions } from '../integrations/overpass';

export const PREFETCH_MAX_PER_RUN = 3;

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
      // Kwam er niets, dan is de server nu druk of weigert hij: de rest kan wachten.
      else break;
    }
  } catch {
    // Zonder plekken niets te doen.
  }
  return fetched;
}
