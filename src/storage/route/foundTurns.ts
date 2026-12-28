// The turns found for a route, kept on the phone: starting the same route again needs no route planner and no network.
// Only the last few, because a route holds hundreds of points.

import type { RoutePoint } from '../../models/route';
import type { TurnLine } from '../../models/turnCue';

const KEY = 'ascend.foundTurns';
const KEPT = 8;

// Goes up when the way the turns are found changes, so that an old line is not followed any longer.
const VERSION = 4;
// Paths change.
const KEPT_MS = 30 * 24 * 3_600_000;

interface Found {
  version: number;
  at: number;
  route: string;
  line: TurnLine;
  /** The roundabouts did not answer: good enough without a network, asked again with one. */
  noRings?: boolean;
}

// About a metre: the same route read back from storage is the same.
const c5 = (v: number) => Math.round(v * 100_000);

/** Short and the same for the same points in the same order. */
export function routeKey(loop: readonly RoutePoint[]): string {
  let a = 0;
  let b = 7;
  for (const p of loop) {
    a = (Math.imul(a, 31) + c5(p.lat)) | 0;
    b = (Math.imul(b, 37) + c5(p.lon)) | 0;
  }
  return `${loop.length}.${a}.${b}`;
}

const whole = (line: TurnLine | undefined): boolean =>
  !!line && Array.isArray(line.points) && line.points.length >= 2 && line.points.every((p) => Number.isFinite(p?.lat) && Number.isFinite(p.lon)) &&
  Array.isArray(line.hints) && line.hints.every((h) => !!h && !!line.points[h.at] && typeof h.kind === 'string');

function read(): Found[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(raw) ? (raw as (Found | null)[]).filter((f): f is Found => f?.version === VERSION && Date.now() - f.at < KEPT_MS && whole(f.line)) : [];
  } catch {
    return [];
  }
}

export function foundTurns(loop: readonly RoutePoint[]): { line: TurnLine; whole: boolean } | undefined {
  const route = routeKey(loop);
  const found = read().find((f) => f.route === route);
  return found && { line: found.line, whole: !found.noRings };
}

export function keepFoundTurns(loop: readonly RoutePoint[], line: TurnLine, withRings = true): void {
  const route = routeKey(loop);
  try {
    localStorage.setItem(KEY, JSON.stringify([{ version: VERSION, at: Date.now(), route, line, ...(withRings ? {} : { noRings: true }) }, ...read().filter((f) => f.route !== route)].slice(0, KEPT)));
  } catch {
    // Without it the route planner is asked again the next time.
  }
}

/** With the start point: a kept loop can begin at your door. */
export function forgetFoundTurns(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was kept either.
  }
}
