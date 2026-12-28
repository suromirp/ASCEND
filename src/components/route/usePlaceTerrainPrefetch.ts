import { useEffect } from 'react';
import { subscribePlaceStore } from '../../storage/route/places';
import { prefetchSavedPlaces } from '../../storage/route/terrainPrefetch';
import { wakeSearches } from '../../storage/route/searchMemory';

// Prefetches the area map of your places a few seconds after opening and after saving a place;
// not offline or in data saver mode. The rules are in storage/route/terrainPrefetch.ts.
const START_AFTER_MS = 6000;

const sparing = () =>
  typeof navigator !== 'undefined' &&
  (navigator.onLine === false || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true);

export function usePlaceTerrainPrefetch(): void {
  // The loops kept per start end after their days, also when no route is opened: this read removes the old ones.
  useEffect(() => {
    void wakeSearches();
  }, []);
  useEffect(() => {
    let stop = false;
    let running = false;
    // A place saved while a round was running: run once more after it.
    let again = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const later = (ms: number) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        if (stop || sparing()) return;
        if (running) {
          again = true;
          return;
        }
        running = true;
        void prefetchSavedPlaces(() => stop).finally(() => {
          running = false;
          if (again && !stop) {
            again = false;
            later(1000);
          }
        });
      }, ms);
    };
    later(START_AFTER_MS);
    const off = subscribePlaceStore(() => later(1000));
    return () => {
      stop = true;
      off();
      if (timer) clearTimeout(timer);
    };
  }, []);
}
