// Reads the routes per planned training, from a backup and from the device itself. No key means "not in this backup",
// so the device keeps its own. What is damaged is dropped and counted, and it never throws. A route with one bad
// point goes as a whole, because a line with a gap is no route. An unknown source goes too: the source says which map
// chose the loop. Of two routes for one training the first stays.

import { ROUTE_MAX_POINTS } from '../../models/place';
import type { RoutePoint } from '../../models/route';
import type { SessionRoute } from '../../models/sessionRoute';
import { readPoint } from './migrationsPlaces';
import { fin, isObj, ISO_DAY } from './migrationsShared';

const isId = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 200;

// Only the marks on the map hang on it, so a damaged one costs the marks and not the route.
function readHill(raw: unknown): SessionRoute['hill'] {
  if (!isObj(raw) || (raw.kind !== 'varied' && raw.kind !== 'steepest') || !Array.isArray(raw.sides) || raw.sides.length > 3) return undefined;
  const top = readPoint(raw.top);
  const sides = raw.sides.flatMap((s: unknown) => {
    const at = isObj(s) ? readPoint(s.at) : undefined;
    return at && isObj(s) && fin(s.times) && s.times >= 1 && s.times <= 100 ? [{ at, times: Math.round(s.times) }] : [];
  });
  return top && sides.length === raw.sides.length ? { kind: raw.kind, top, sides } : undefined;
}

export function readSessionRoute(raw: unknown): SessionRoute | undefined {
  if (!isObj(raw)) return undefined;
  if (!isId(raw.plannedSessionId) || typeof raw.chosenAt !== 'string' || !ISO_DAY.test(raw.chosenAt)) return undefined;
  if (raw.style !== 'simple' && raw.style !== 'adventure') return undefined;
  if (raw.source !== 'brouter' && raw.source !== 'valhalla') return undefined;
  if (!fin(raw.distanceM) || raw.distanceM <= 0 || !fin(raw.ascentM) || raw.ascentM < 0) return undefined;
  if (!Array.isArray(raw.points) || raw.points.length < 2 || raw.points.length > ROUTE_MAX_POINTS) return undefined;
  const points: RoutePoint[] = [];
  for (const p of raw.points) {
    const point = readPoint(p);
    if (!point) return undefined;
    points.push(point);
  }
  const repeats = fin(raw.repeats) && raw.repeats > 1 && raw.repeats <= 100 ? Math.round(raw.repeats) : undefined;
  const footStartM = fin(raw.footStartM) && raw.footStartM > 0 && raw.footStartM <= 200000 ? Math.round(raw.footStartM) : undefined;
  const hill = readHill(raw.hill);
  return {
    plannedSessionId: raw.plannedSessionId,
    style: raw.style,
    source: raw.source,
    distanceM: Math.round(raw.distanceM),
    ascentM: Math.round(raw.ascentM),
    ...(repeats !== undefined ? { repeats } : {}),
    ...(hill ? { hill } : {}),
    ...(footStartM !== undefined ? { footStartM } : {}),
    points,
    chosenAt: raw.chosenAt,
  };
}

export interface SessionRoutesRead {
  // Undefined when there was nothing: the device keeps its own.
  list: SessionRoute[] | undefined;
  skipped: number;
}

export function migrateSessionRoutes(raw: unknown): SessionRoutesRead {
  if (raw === undefined || raw === null) return { list: undefined, skipped: 0 };
  if (!Array.isArray(raw)) return { list: undefined, skipped: 1 };
  let skipped = 0;
  const list: SessionRoute[] = [];
  const ids = new Set<string>();
  for (const item of raw) {
    const read = readSessionRoute(item);
    if (!read || ids.has(read.plannedSessionId)) { skipped++; continue; }
    ids.add(read.plannedSessionId);
    list.push(read);
  }
  return { list, skipped };
}

// For the device itself: always a list, also when nothing or something damaged is stored.
export const readSessionRouteList = (raw: unknown): SessionRoute[] => migrateSessionRoutes(raw).list ?? [];
