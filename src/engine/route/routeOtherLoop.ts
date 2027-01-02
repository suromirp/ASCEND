// "Andere route", the pure part. Every choice except "Andersom" is one search through
// proposeAdventure, within MAX_ROUTE_CALLS. Deterministic; plans and stores nothing, the loop
// lives while the sheet is open.

import type { RoutePoint, RouteFn, RouteProposal } from '../../models/route';
import { routeWayText } from '../../text/routeWay';
import { runRouteText } from '../../text/runRoute';
import { formatNumberNL } from '../../utils/number';
import { insideAny, reverseProposal } from './routeAdjust';
import { bearing, loopRepeatedShare, metersBetween } from './routeGeometry';
import type { StartPlan } from './routeStart';
import { LOOP_HALF } from './planner/loopBand';
import { adventureVias, type Arc, type LoopKind } from './planner/loopVias';
import { notedOutcome, terrainFound } from './planner/outcomeNotes';
import { proposeAdventure } from './planner/roundLoop';
import type { PlanInput } from './planner/planInput';

const words = routeWayText.other;

export type OtherLoopChoice = 'reverse' | 'otherSide' | 'north' | 'east' | 'south' | 'west' | LoopKind | 'via';

// The choices in the sheet, one explanation line per row; the four directions share
// `DIRECTION_LINE`.
export const OTHER_LOOP_CHOICES: { choice: OtherLoopChoice; label: string; line: string }[] = [
  { choice: 'reverse', ...words.reverse },
  { choice: 'otherSide', ...words.otherSide },
  { choice: 'north', label: words.north, line: words.directionLine },
  { choice: 'east', label: words.east, line: words.directionLine },
  { choice: 'south', label: words.south, line: words.directionLine },
  { choice: 'west', label: words.west, line: words.directionLine },
  { choice: 'water', ...words.water },
  { choice: 'wood', ...words.wood },
  { choice: 'unpaved', ...words.unpaved },
  { choice: 'via', ...words.via },
];

export const LOOP_KINDS: LoopKind[] = ['water', 'wood', 'unpaved'];
const isLoopKind = (c: OtherLoopChoice): c is LoopKind => c === 'water' || c === 'wood' || c === 'unpaved';

// Picking mode for "Via een punt": the line above the map and the buttons.
export const VIA_PICK_LINE = words.viaPick;
const VIA_NOTE = words.viaNote;
const NOTHING_OF_KIND: Record<LoopKind, string> = words.none;

// What a new search sends, per start. The precision follows `findRoutes`: the route planner gets a precise start as it
// is and OpenStreetMap, with Open-Meteo for the hills, about 100 m for your current place; "Ongeveer" stays rounded for all.
const START_SENT: Record<StartPlan['kind'], string> = { ...words.sent, locate: '', ask: '' };

export const otherLoopSourcesLine = (start: StartPlan['kind'] | undefined): string =>
  [words.sourcesStart, start ? START_SENT[start] : '', words.sourcesVia].filter(Boolean).join(' ');

const DIRECTION: Record<'north' | 'east' | 'south' | 'west', { deg: number; where: string }> = {
  north: { deg: 0, where: words.where.north },
  east: { deg: 90, where: words.where.east },
  south: { deg: 180, where: words.where.south },
  west: { deg: 270, where: words.where.west },
};

// A direction keeps points within this many degrees of it.
export const DIRECTION_HALF_WIDTH = 90;
// "Een andere kant op" skips this many degrees on each side of the previous loop's farthest
// point.
export const SKIP_HALF_WIDTH = 60;
// The circle lies in the direction itself, and otherwise this many degrees beside it: its points stay on that side.
const DIRECTION_TURN = 40;
const OTHER_SIDE_TURN = 60;
// Search reach of the planner's first round, as a share of the distance (as in adventureVias).
const FIRST_REACH = 0.25;

export const isDirection = (c: OtherLoopChoice): c is 'north' | 'east' | 'south' | 'west' => c === 'north' || c === 'east' || c === 'south' || c === 'west';

// Same distance; the ascent is counted again because up becomes down.
export const reverseLoop = (p: RouteProposal): RouteProposal => reverseProposal(p);

// The heading of a loop: that of its farthest point from the start.
export function loopHeading(points: readonly RoutePoint[], start: RoutePoint): number | undefined {
  let far: RoutePoint | undefined;
  let farM = 0;
  for (const p of points) {
    const m = metersBetween(start, p);
    if (m > farM) {
      farM = m;
      far = p;
    }
  }
  return far ? bearing(start, far) : undefined;
}

const COMPASS = words.compass;
const compassWord = (deg: number): string => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

const km = (m: number) => {
  const r = Math.round(m / 100) / 10;
  return `${formatNumberNL(r, Number.isInteger(r) ? 0 : 1)} km`;
};

// `sides`: the headings that are done in this search, to pass on with the next tap. Absent when nothing was learned.
export type OtherLoopResult = ({ ok: true; proposal: RouteProposal; note?: string }
  // `final`: the same question gives the same answer, so there is nothing to try again.
  | { ok: false; line: string; final?: true }) & { sides?: number[] };

const STAYS = words.stays;

export function otherLoopFailLine(reason: string): string {
  if (reason === 'offline') return `${words.offline} ${STAYS}`;
  if (reason === 'timeout') return `${words.slow} ${STAYS}`;
  // No answer says nothing about the paths here.
  if (reason === 'error') return `${words.noAnswer} ${STAYS}`;
  return `${words.notFound} ${STAYS}`;
}

// Closer than this to a loop you had, another side looks the same: then it starts over.
const NEW_SIDE_MIN = 40;

/** Where the next loop goes: into the middle of the widest gap between the sides that are done. `over`: no gap is left, so
 * it starts again opposite this one. */
export function nextHeading(now: number, seen: readonly number[]): { deg: number; turn: number; over?: true } {
  const all = [...new Set([now, ...seen].map((d) => Math.round((d + 360) % 360)))].sort((a, b) => a - b);
  const gaps = all.map((from, i) => ({ from, size: ((all[(i + 1) % all.length] - from + 359) % 360) + 1 }));
  const widest = Math.max(...gaps.map((g) => g.size));
  // The widest gap nearest to the opposite side.
  const off = (g: { from: number; size: number }) => Math.abs(((g.from + g.size / 2 - now + 360) % 360) - 180);
  const gap = gaps.filter((g) => g.size > widest - 1).reduce((a, b) => (off(b) < off(a) ? b : a));
  if (all.length === 1) return { deg: (now + 180) % 360, turn: OTHER_SIDE_TURN };
  if (gap.size / 2 < NEW_SIDE_MIN) return { deg: (now + 180) % 360, turn: OTHER_SIDE_TURN, over: true };
  return { deg: (gap.from + gap.size / 2) % 360, turn: Math.min(OTHER_SIDE_TURN, gap.size / 6) };
}

const apart = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180);

const around = (deg: number, turn: number): number[] => [deg, deg + turn, deg - turn].map((d) => (d + 360) % 360);

// `seen`: the `sides` of the tap before. A new loop with one planner search (at most MAX_ROUTE_CALLS calls, MAX_TIMED_LOOP_CALLS for a run on time). `previous` is read by "Een
// andere kant op". "Andersom" uses reverseLoop and does not come here.
export async function proposeOtherLoop(input: PlanInput, route: RouteFn, choice: Exclude<OtherLoopChoice, 'reverse'>, previous: RouteProposal, via?: RoutePoint, seen: readonly number[] = []): Promise<OtherLoopResult> {
  const out = await searchOther(input, route, choice, previous, via, seen);
  // After a direction, a kind or a point the loop you left is a side you saw as well.
  const left = out.ok && choice !== 'otherSide' ? loopHeading(previous.points, input.start) : undefined;
  return left === undefined ? out : { ...out, sides: [...seen, left] };
}

async function searchOther(input: PlanInput, route: RouteFn, choice: Exclude<OtherLoopChoice, 'reverse'>, previous: RouteProposal, via: RoutePoint | undefined, seen: readonly number[]): Promise<OtherLoopResult> {
  const found = terrainFound(input.terrain);
  const finish = (o: Awaited<ReturnType<typeof proposeAdventure>>, note?: string): OtherLoopResult => {
    const noted = notedOutcome(o, input.target, found);
    if (!noted.ok) return { ok: false, line: otherLoopFailLine(noted.reason) };
    return { ok: true, proposal: noted.proposal, ...(note ? { note } : {}) };
  };
  // A direction promises a loop: one that mostly comes back over its own way is not shown in place of a better one.
  // Nor is one that ended up on another side.
  const round = (o: Awaited<ReturnType<typeof proposeAdventure>>, side?: keyof typeof DIRECTION): OtherLoopResult => {
    if (!o.ok) return finish(o);
    const heading = loopHeading(o.proposal.points, input.start);
    const aside = side !== undefined && heading !== undefined && apart(heading, DIRECTION[side].deg) > DIRECTION_HALF_WIDTH;
    const double = (o.proposal.deadEnds ?? 0) > 0 || loopRepeatedShare(o.proposal.points) > LOOP_HALF;
    // A direction you chose gets an answer: the loop goes that way.
    return aside || double ? { ok: false, line: runRouteText.noGoodLoop[side ?? 'other'], final: true } : finish(o, side && words.heads(DIRECTION[side].where));
  };

  if (choice === 'via') {
    if (!via) return { ok: false, line: otherLoopFailLine('error') };
    if (insideAny(via, input.avoid)) return { ok: false, line: `${words.avoided} ${STAYS}` };
    const out = await proposeAdventure(input, route, { via });
    if (!out.ok && (out.reason === 'unmapped' || out.reason === 'nothing')) return { ok: false, line: `${words.noPath} ${STAYS}` };
    return finish(out, VIA_NOTE);
  }

  if (isLoopKind(choice)) {
    // A saved place from before water and forest does not know them: say they are unknown, not
    // that there are none.
    if (!input.terrain || (choice !== 'unpaved' && input.terrain.scenery !== true)) return { ok: false, line: `${words.unfetched} ${STAYS}` };
    const radius = km(input.target.distanceKm * 1000 * FIRST_REACH);
    if (adventureVias(input, FIRST_REACH, undefined, choice).every((v) => v.pad)) return { ok: false, line: `${words.nothing(radius, NOTHING_OF_KIND[choice])} ${STAYS}` };
    return finish(await proposeAdventure(input, route, { kind: choice }));
  }

  if (choice === 'otherSide') {
    const heading = loopHeading(previous.points, input.start);
    if (heading === undefined) return round(await proposeAdventure(input, route, {}));
    const next = nextHeading(heading, seen);
    const found = await proposeAdventure(input, route, { headings: around(next.deg, next.turn) });
    const out = round(found);
    if (!found.ok && (found.reason === 'offline' || found.reason === 'timeout' || found.reason === 'error')) return out;
    // A side that gave nothing, or a loop somewhere else, is done as well: or every next tap asks that side again.
    const got = out.ok ? loopHeading(out.proposal.points, input.start) : undefined;
    const missed = got === undefined || apart(got, next.deg) > NEW_SIDE_MIN;
    const sides = [...(next.over ? [] : seen), heading, ...(missed ? [next.deg] : [])];
    if (out.ok) return { ...out, sides };
    if (nextHeading(heading, sides).over) return { ok: false, line: runRouteText.noGoodLoop.other, final: true, sides };
    // Other sides are still open, so this says nothing about them and another tap is worth it.
    return { ok: false, line: otherLoopFailLine('nothing'), sides };
  }

  const { deg, where } = DIRECTION[choice];
  const arc: Arc = { from: (deg - DIRECTION_HALF_WIDTH + 360) % 360, span: 2 * DIRECTION_HALF_WIDTH };
  const real = adventureVias(input, FIRST_REACH, arc).filter((v) => !v.pad);
  // Without the map of the area nothing is known about it, so the route planner is asked.
  if (input.terrain && real.length === 0) {
    // Nothing to walk around in that direction: state the fact with the current loop. A search
    // without a direction would give the same loop, so nothing leaves the phone.
    const radius = km(input.target.distanceKm * 1000 * FIRST_REACH);
    const heading = loopHeading(previous.points, input.start);
    const differs = heading === undefined ? '' : ` ${words.goes(compassWord(heading))}`;
    return finish({ ok: true, proposal: previous }, `${words.nothingThere(where, radius)}${differs}`);
  }
  // A circle and not a fan of points: a fan comes back over the road it went out on.
  return round(await proposeAdventure(input, route, { headings: around(deg, DIRECTION_TURN) }), choice);
}
