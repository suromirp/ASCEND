import { useState } from 'react';
import type { RouteStyle, RouteTarget } from '../../../models/route';
import { mapMissing, mapMissingCalm, mapRetryLine, type MapRetryState } from '../../../engine/route/routeSheet';
import { retryRouteMap } from '../../../storage/route/routeMapRetry';
import type { TerrainFailure } from '../../../models/nearbyTerrain';
import type { Dispatch, RefObject, SetStateAction } from 'react';

interface MapRetryInput {
  searchKeyNow: string;
  lat: number | undefined;
  lon: number | undefined;
  exactLat: number | undefined;
  exactLon: number | undefined;
  terrainLat: number | undefined;
  terrainLon: number | undefined;
  mounted: RefObject<boolean>;
  setAttempt: Dispatch<SetStateAction<number>>;
  plans: { map?: 'none' | 'old'; mapFailure?: TerrainFailure } | undefined;
  okStyles: RouteStyle[];
  target: RouteTarget | undefined;
}

// The area map was missing: fetch only the map again, then search again.
export function useMapRetry({ searchKeyNow: key, lat, lon, exactLat, exactLon, terrainLat, terrainLon, mounted, setAttempt, plans, okStyles, target }: MapRetryInput) {
  // Retry for a missing map belongs to this search; a new one starts clean.
  const [mapTry, setMapTry] = useState<{ key: string; state: MapRetryState; tries: number; failure?: TerrainFailure } | undefined>();
  const mapState: MapRetryState = mapTry?.key === key ? mapTry.state : 'idle';
  const runMapRetry = () => {
    if (lat === undefined || lon === undefined || mapState === 'busy') return;
    const forKey = key;
    const tries = (mapTry?.key === forKey ? mapTry.tries : 0) + 1;
    setMapTry({ key: forKey, state: 'busy', tries });
    const exact = exactLat !== undefined && exactLon !== undefined ? { lat: exactLat, lon: exactLon } : undefined;
    const at = terrainLat !== undefined && terrainLon !== undefined ? { lat: terrainLat, lon: terrainLon } : undefined;
    void retryRouteMap({ lat, lon }, exact, at).then((outcome) => {
      if (!mounted.current) return;
      if (outcome.ok) {
        setMapTry(undefined);
        setAttempt((n) => n + 1);
      } else setMapTry({ key: forKey, state: 'failed', tries, ...(outcome.failure ? { failure: outcome.failure } : {}) });
    });
  };
  const showMapRetry = mapMissing(plans) && okStyles.length > 0;
  const failure = mapState === 'failed' ? mapTry?.failure : plans?.mapFailure;
  const mapRetry = showMapRetry ? { line: mapRetryLine(mapState, mapTry?.key === key ? mapTry.tries : 1, failure), calm: mapMissingCalm(mapState, failure, target), busy: mapState === 'busy', run: runMapRetry } : undefined;

  return { showMapRetry, mapRetry };
}
