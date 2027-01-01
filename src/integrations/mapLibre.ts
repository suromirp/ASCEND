// Loads MapLibre GL JS only when the map opens, so that starting the app does not pay for more than a megabyte of map
// code. The worker comes from the app's own build (setWorkerUrl), not from a CDN.

import type { MapLib } from '../components/route/routeMapView';
import { wakeKeptMap, withKeptMap } from './keptMap';

let keptLib: MapLib | undefined;

export async function loadMapLibre(): Promise<MapLib> {
  const [lib, worker] = await Promise.all([
    import('maplibre-gl'),
    import('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'),
    import('maplibre-gl/dist/maplibre-gl.css'),
    wakeKeptMap(),
  ]);
  lib.setWorkerUrl(worker.default);
  return (keptLib ??= withKeptMap(lib as unknown as MapLib));
}

/** MapLibre 6 needs WebGL2. Without it there is a line of text instead of the map. */
export function hasWebGL2(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}
