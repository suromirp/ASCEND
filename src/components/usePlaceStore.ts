// ASCEND: je plekken en bewaarde routes voor een scherm (storage/places.ts#readPlaceStore). Een grens van een
// seconde: wat later komt telt niet, en bij een fout of time-out is er niets (geen voorstel, het scherm werkt zoals
// het werkte). Leest opnieuw na elke geslaagde schrijfactie. Rekent niets.

import { useEffect, useState } from 'react';
import { readPlaceStore, subscribePlaceStore } from '../storage/places';
import type { Place, SavedRoute } from '../models/place';
import { withTimeout } from '../utils/withTimeout';

export const PLACE_STORE_LIMIT_MS = 1000;

export interface PlaceStoreView {
  places: Place[];
  routes: SavedRoute[];
}

export function usePlaceStore(on = true): PlaceStoreView | undefined {
  const [store, setStore] = useState<PlaceStoreView | undefined>();
  useEffect(() => {
    if (!on) return;
    let alive = true;
    let round = 0;
    const read = () => {
      const mine = ++round;
      void withTimeout(readPlaceStore(), PLACE_STORE_LIMIT_MS)
        .then((r) => { if (alive && mine === round) setStore(r.ok ? { places: r.places, routes: r.routes } : undefined); })
        .catch(() => { if (alive && mine === round) setStore(undefined); });
    };
    read();
    const stop = subscribePlaceStore(read);
    return () => { alive = false; stop(); };
  }, [on]);
  return on ? store : undefined;
}
