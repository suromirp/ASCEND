// Where you are on today's stage. Pure: no track, no stored positions. With points along the
// route it measures along the line, else in a straight line to the end (shorter than what you
// walk, and the text says so). Without coordinates: undefined. On a merged day the next place is
// the end of the first stage until you pass it.

import type { GeoPoint, StageCoords } from '../../models/geo';
import { formatNumberNL } from '../../utils/number';

export type { GeoPoint };

export interface StageLike {
  to: string;
  coords?: StageCoords;
}

const EARTH_KM = 6371;
const rad = (d: number) => (d * Math.PI) / 180;
// Closer than this is "you are there".
const ARRIVED_KM = 0.5;
// Further than this from the stage you are not on it.
const MAX_OFF_STAGE_KM = 15;
// A position coarser than this is not GPS and the text says so.
export const COARSE_M = 500;

const valid = (p: GeoPoint | undefined): p is GeoPoint => !!p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;

export function distanceKm(a: GeoPoint, b: GeoPoint): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function pathLengthKm(path: readonly GeoPoint[]): number {
  let km = 0;
  for (let i = 1; i < path.length; i++) km += distanceKm(path[i - 1], path[i]);
  return km;
}

// A stage has coordinates when start and end are valid.
export function stageHasCoords(stage: StageLike): boolean {
  return valid(stage.coords?.start) && valid(stage.coords?.end);
}

const geometry = (c: StageCoords): GeoPoint[] => (c.path && c.path.length >= 2 && c.path.every(valid) ? c.path : [c.start, c.end]);

interface OnPath {
  // Kilometres from the projection to the end of the line.
  remainingKm: number;
  // How far the position is from the line.
  offKm: number;
}

// Project on the nearest segment in a flat approximation around the position, good enough for
// tens of kilometres.
function projectOnPath(path: readonly GeoPoint[], pos: GeoPoint): OnPath {
  const kmLat = (Math.PI / 180) * EARTH_KM;
  const kmLon = kmLat * Math.cos(rad(pos.lat));
  const xy = (p: GeoPoint) => ({ x: (p.lon - pos.lon) * kmLon, y: (p.lat - pos.lat) * kmLat });
  let best: OnPath = { remainingKm: pathLengthKm(path), offKm: Infinity };
  for (let i = 0; i < path.length - 1; i++) {
    const p = xy(path[i]);
    const q = xy(path[i + 1]);
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(p.x * dx + p.y * dy) / len2));
    const off = Math.hypot(p.x + t * dx, p.y + t * dy);
    if (off < best.offKm) {
      const rest = pathLengthKm(path.slice(i + 1));
      best = { remainingKm: (1 - t) * distanceKm(path[i], path[i + 1]) + rest, offKm: off };
    }
  }
  return best;
}

export function remainingAlongPath(path: readonly GeoPoint[], pos: GeoPoint): number {
  return projectOnPath(path, pos).remainingKm;
}

export interface StagePosition {
  method: 'path' | 'straight';
  // To the end of the day.
  kmToEnd: number;
  endName: string;
  // To the next place: the end of the current stage.
  kmToNext: number;
  nextName: string;
  arrived: boolean;
  // Past the end of the last stage.
  pastEnd: boolean;
  // Position accuracy in metres, when known.
  accuracyM?: number;
}

// Undefined when a stage lacks coordinates or the position does not fit.
export function stagePosition(stages: readonly StageLike[], pos: GeoPoint, accuracyM?: number): StagePosition | undefined {
  if (stages.length === 0 || !valid(pos) || !stages.every(stageHasCoords)) return undefined;
  const coords = stages.map((s) => s.coords as StageCoords);
  const last = stages.length - 1;
  const offKm = Math.min(...coords.map((c) => projectOnPath(geometry(c), pos).offKm));
  if (offKm > MAX_OFF_STAGE_KM) return undefined;

  // With a path per stage the nearest stage is current (a route bending back would confuse the
  // other rule); first wins a tie. Without paths: the end of the day getting closer.
  const hasPath = (c: StageCoords) => !!c.path && c.path.length >= 2 && c.path.every(valid);
  let current = 0;
  if (coords.every(hasPath)) {
    const offs = coords.map((c) => projectOnPath(geometry(c), pos).offKm);
    offs.forEach((o, k) => { if (o < offs[current] - 0.05) current = k; });
  } else {
    while (current < last && distanceKm(pos, coords[last].end) < distanceKm(coords[current].end, coords[last].end)) current++;
  }

  const usesPath = coords.slice(current).every(hasPath);
  const inStage = (c: StageCoords) => (usesPath ? projectOnPath(geometry(c), pos).remainingKm : distanceKm(pos, c.end));
  const whole = (c: StageCoords) => (usesPath ? pathLengthKm(geometry(c)) : distanceKm(c.start, c.end));
  const kmToNext = inStage(coords[current]);
  let kmToEnd = kmToNext;
  for (let k = current + 1; k <= last; k++) kmToEnd += whole(coords[k]);
  // Past the end: on the last stage the position projects on the end point and lies further than
  // arrival.
  const final = projectOnPath(geometry(coords[last]), pos);
  const pastEnd = current === last && final.remainingKm < 1e-6 && final.offKm > ARRIVED_KM;
  return {
    method: usesPath ? 'path' : 'straight',
    kmToEnd,
    endName: stages[last].to,
    kmToNext,
    nextName: stages[current].to,
    arrived: !pastEnd && kmToEnd < ARRIVED_KM,
    pastEnd,
    ...(accuracyM !== undefined && Number.isFinite(accuracyM) ? { accuracyM } : {}),
  };
}

const km = (value: number) => formatNumberNL(value, value < 10 ? 1 : 0);

// The fact first, then how it was measured.
export function stagePositionText(p: StagePosition): string {
  if (p.pastEnd) return `Je bent voorbij ${p.endName}, het eind van deze etappe.`;
  if (p.arrived) return `Je bent bij ${p.endName}.`;
  const how = p.method === 'path' ? 'langs de route' : 'in een rechte lijn';
  let text = p.nextName === p.endName
    ? `Nog ongeveer ${km(p.kmToEnd)} km ${how} tot ${p.endName}.`
    : `Nog ongeveer ${km(p.kmToNext)} km ${how} tot ${p.nextName}. Het eind van de dag, ${p.endName}, is nog ongeveer ${km(p.kmToEnd)} km ver.`;
  // A coarse position (the Android app asks for coarse location) says it is approximate.
  if (p.accuracyM !== undefined && p.accuracyM > COARSE_M) text += ` Je plek is op ongeveer ${km(p.accuracyM / 1000)} km na bekend.`;
  return text;
}
