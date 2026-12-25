// Your places and saved routes for a screen, with a one second limit. On failure or timeout the
// last good state stays, and without one there is nothing. Reads again after each successful
// write.

import { useEffect, useState } from 'react';
import { readPlaceStore, subscribePlaceStore } from '../../storage/route/places';
import type { Place, SavedRoute } from '../../models/place';
import { withTimeout } from '../../utils/withTimeout';

const PLACE_STORE_LIMIT_MS = 1000;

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
        .then((r) => { if (alive && mine === round && r.ok) setStore({ places: r.places, routes: r.routes }); })
        .catch(() => undefined);
    };
    read();
    const stop = subscribePlaceStore(read);
    return () => { alive = false; stop(); };
  }, [on]);
  return on ? store : undefined;
}
