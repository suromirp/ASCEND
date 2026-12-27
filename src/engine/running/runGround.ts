// What a run went over, for pace at zone 2 and the bar in the log. The ways come from the vector tiles of the map
// (integrations/groundTiles.ts); laying the track along them happens here, on the phone. Pure, stores no place.

import { GROUND_ANSWERS, type GroundAnswer, type GroundKind, type RunGround } from '../../models/runGround';
import type { RoutePoint } from '../../models/route';
import type { SessionLog } from '../../models/training';
import { isIndoorLog } from '../history/sports';
import { tileCoord, tileKeyText, tilesFor, type TileKey } from '../route/tileHeights';
import { testTotals } from './racePrediction';
import { isNum } from '../../utils/guards';

/** At this zoom every path is in the tile; a tile is about 1.5 km wide in the Netherlands. */
export const GROUND_ZOOM = 14;
/** A point of the track every this many metres. */
export const GROUND_STEP_M = 20;
/** A long trail run crosses about this many tiles; more is left alone. */
export const MAX_GROUND_TILES = 40;

// Own estimates (2026-12-27-pace-apart-from-trail.md), to be checked on real runs.
const GROUND_RULES = {
  // Further from any way than this is unknown: the error of a watch, with room for a wide road.
  nearM: 25,
  // From this share of the run known, the surface says something.
  minKnown: 0.4,
  // From this share of the known part unpaved it is no road run. A soft surface costs about 5 percent, so below a
  // quarter it stays under what the pace moves by itself from day to day.
  trailShare: 0.25,
  // From this climb per km it is a hill run.
  hillsPerKm: 10,
} as const;

/** A way in tile coordinates at GROUND_ZOOM, with the fraction. */
export interface GroundWay {
  paved: boolean;
  line: readonly { x: number; y: number }[];
}

const EARTH_M = 40_075_016;

/** The tiles the track runs through, without those with the start or the finish: those stay on the phone. */
export function groundTilesFor(points: readonly RoutePoint[]): TileKey[] {
  if (points.length < 2) return [];
  const home = new Set(tilesFor([points[0], points[points.length - 1]], GROUND_ZOOM).map(tileKeyText));
  return tilesFor(points, GROUND_ZOOM).filter((k) => !home.has(tileKeyText(k)));
}

function distToSegment(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/** The shares along the track: every point takes the surface of the nearest way in its own tile. */
export function groundShares(points: readonly RoutePoint[], waysOf: (key: string) => readonly GroundWay[] | undefined): { paved: number; unpaved: number } {
  let paved = 0;
  let unpaved = 0;
  for (const point of points) {
    const c = tileCoord(point.lat, point.lon, GROUND_ZOOM);
    const ways = waysOf(tileKeyText({ z: GROUND_ZOOM, x: Math.floor(c.x), y: Math.floor(c.y) }));
    if (!ways) continue;
    const tileM = (EARTH_M * Math.cos((point.lat * Math.PI) / 180)) / 2 ** GROUND_ZOOM;
    let best = GROUND_RULES.nearM / tileM;
    let surface: boolean | undefined;
    for (const way of ways) {
      for (let i = 1; i < way.line.length; i++) {
        const d = distToSegment(c, way.line[i - 1], way.line[i]);
        if (d < best) {
          best = d;
          surface = way.paved;
        }
      }
    }
    if (surface === true) paved++;
    else if (surface === false) unpaved++;
  }
  const share = (n: number) => (points.length > 0 ? Math.round((n / points.length) * 100) / 100 : 0);
  return { paved: share(paved), unpaved: share(unpaved) };
}

/** Made for other totals (a correction at the source), so it no longer applies. */
export function isStaleGround(g: Pick<RunGround, 'wholeKm' | 'wholeMinutes'>, km: number, minutes: number): boolean {
  return Math.abs(g.wholeKm - km) > 0.05 || Math.abs(g.wholeMinutes - minutes) > 0.5;
}

const isShare = (v: unknown): v is number => isNum(v) && v >= 0 && v <= 1;

/** Reads it from storage or a backup. A damaged one drops whole. */
export function readRunGround(raw: unknown): RunGround | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const r = raw as Record<string, unknown>;
  if (r.version !== 1 || !isNum(r.wholeKm) || !isNum(r.wholeMinutes) || typeof r.builtAt !== 'string' || r.builtAt.length > 40) return undefined;
  if (!isShare(r.paved) || !isShare(r.unpaved) || r.paved + r.unpaved > 1.02) return undefined;
  return { version: 1, wholeKm: r.wholeKm, wholeMinutes: r.wholeMinutes, builtAt: r.builtAt, paved: r.paved, unpaved: r.unpaved };
}

export const isGroundAnswer = (v: unknown): v is GroundAnswer => GROUND_ANSWERS.includes(v as GroundAnswer);

type GroundLog = Pick<SessionLog, 'ground' | 'groundAnswer' | 'trailRun' | 'cardioData' | 'outdoorData' | 'durationMinutes'>;

/** The shares of the known part, in whole percent together 100. Undefined when too little of the run is known. */
export function groundBar(log: Pick<GroundLog, 'ground' | 'cardioData' | 'outdoorData' | 'durationMinutes'>): { pavedPct: number; unpavedPct: number } | undefined {
  const g = log.ground;
  if (!g) return undefined;
  const { km, minutes } = testTotals(log as SessionLog);
  const known = g.paved + g.unpaved;
  if (isStaleGround(g, km, minutes) || known < GROUND_RULES.minKnown) return undefined;
  const pavedPct = Math.round((g.paved / known) * 100);
  return { pavedPct, unpavedPct: 100 - pavedPct };
}

/** Your answer goes before the kind of the source, and that before the map. Climb always makes it a hill run. */
export function groundKindOf(log: SessionLog, climbPerKm: number): GroundKind {
  // The climb of a treadmill is an estimate.
  if (isIndoorLog(log)) return 'road';
  if (isHilly(climbPerKm)) return 'hills';
  if (log.groundAnswer) return log.groundAnswer === 'road' ? 'road' : 'hills';
  if (log.trailRun) return 'hills';
  const bar = groundBar(log);
  if (!bar) return 'unknown';
  return bar.unpavedPct >= GROUND_RULES.trailShare * 100 ? 'hills' : 'road';
}

/** The climb says enough by itself to call it a hill run. */
export const isHilly = (climbPerKm: number): boolean => climbPerKm >= GROUND_RULES.hillsPerKm;

/** The question "Waar liep je?" fits: a run outside whose surface the app does not know, and where the answer changes
 * something. Stays there once answered, also when the map comes later, so that you can take it back. */
export function asksGround(log: SessionLog): boolean {
  if (isIndoorLog(log)) return false;
  if (log.groundAnswer) return true;
  const { km } = testTotals(log);
  const gainM = (log.cardioData ?? log.outdoorData)?.elevationGainM ?? 0;
  return !groundBar(log) && !log.trailRun && !(km > 0 && isHilly(gainM / km));
}

/** "Vragen waar je liep" (setting). Absent = on. */
export const asksWhereYouRan = (s: { askGround?: boolean }): boolean => s.askGround !== false;
