import { useEffect } from 'react';
import { subscribePlaceStore } from '../storage/places';
import { prefetchSavedPlaces } from '../storage/terrainPrefetch';

// De kaart van de omgeving bij je plekken alvast ophalen (I-219): een paar seconden na het openen en na het bewaren
// van een plek, op de achtergrond. Niet zonder verbinding en niet als je telefoon data wil sparen. De regels zelf
// staan in storage/terrainPrefetch.ts; dit haakje start het alleen.
const START_AFTER_MS = 6000;

const sparing = () =>
  typeof navigator !== 'undefined' &&
  (navigator.onLine === false || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true);

export function usePlaceTerrainPrefetch(): void {
  useEffect(() => {
    let stop = false;
    let running = false;
    // Een plek bewaard terwijl een ronde liep: na die ronde nog één keer.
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
