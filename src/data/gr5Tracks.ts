// The track of every GR5 stage. It is large, some hundreds of points per stage, so it only loads with a dynamic
// import. Start and end are in data/gr5Stages.ts.
// Route data © OpenStreetMap contributors, ODbL.

import type { GeoPoint, StageCoords } from '../models/geo';

export { GR5_OSM_ATTRIBUTION, GR5_OSM_LICENSE_URL } from './gr5StageEnds';

export interface Gr5Track {
  path: GeoPoint[];
  /** Metres per point of `path`, null where unknown. Absent when the script ran without elevation. */
  ele?: (number | null)[];
}

/** From the flat format of gr5StagePaths.ts to points. An empty or broken row gives no track. */
export function decodeTrack(flat: readonly (number | null)[] | undefined, stride: number): Gr5Track | undefined {
  if (!flat || (stride !== 2 && stride !== 3) || flat.length < 2 * stride || flat.length % stride !== 0) return undefined;
  const path: GeoPoint[] = [];
  const ele: (number | null)[] = [];
  for (let i = 0; i < flat.length; i += stride) {
    const lat = flat[i];
    const lon = flat[i + 1];
    if (typeof lat !== 'number' || typeof lon !== 'number') return undefined;
    path.push({ lat, lon });
    if (stride === 3) ele.push(flat[i + 2] ?? null);
  }
  return stride === 3 ? { path, ele } : { path };
}

let cache: Promise<Record<string, Gr5Track>> | undefined;

/** When loading fails the outcome is empty: the stages then work with start and end only. */
export function loadGr5Tracks(): Promise<Record<string, Gr5Track>> {
  cache ??= import('./gr5StagePaths')
    .then(({ GR5_STAGE_PATHS, GR5_PATH_STRIDE }) => {
      const out: Record<string, Gr5Track> = {};
      for (const [id, flat] of Object.entries(GR5_STAGE_PATHS)) {
        const track = decodeTrack(flat, GR5_PATH_STRIDE);
        if (track) out[id] = track;
      }
      return out;
    })
    .catch(() => {
      cache = undefined;
      return {};
    });
  return cache;
}

/** Adds the track when there is a start, an end and a track; otherwise the stage stays as it was. */
export function withTrack<T extends { id: string; coords?: StageCoords }>(stage: T, tracks: Record<string, Gr5Track>): T {
  const track = tracks[stage.id];
  if (!stage.coords || !track) return stage;
  return { ...stage, coords: { ...stage.coords, path: track.path } };
}
