// The other loops beside the chosen one on the map: which ones, and a short label with only the difference. The label
// stands where that loop is farthest from the chosen line. No DOM; components/route/RouteLabels.tsx draws them.

import type { RoutePoint, RouteProposal, RouteStyle } from '../../models/route';
import { routeStartText } from '../../text/routeStart';
import { runRouteText as text } from '../../text/runRoute';
import { formatNumberNL } from '../../utils/number';
import { isNearlyFlat } from './elevation';
import { round10 } from './planner/proposalText';
import { metersBetween } from './routeGeometry';
import type { MapRoute } from './routeMap';

/** More lines than this beside the chosen one and the map answers no question any more. */
const MAX_ALTERNATIVES = 2;
// Two loops that never get farther apart than this are one line on the map, so a label would point at nothing.
const MIN_APART_M = 60;
// Comparing about this many points per line places a label well enough.
const SAMPLES = 120;

export interface RouteLabel {
  style: RouteStyle;
  hill?: true;
  // One or two short lines, such as "+0,8 km" and "−40 m klimmen".
  lines: string[];
  at: RoutePoint;
  // The middle of that loop: the label stands on the far side of `at`, so it does not cover the loop.
  middle: RoutePoint;
  // The loop itself, thinned: a label stands only while all of it is on the map.
  points: readonly RoutePoint[];
}

const signed = (value: number, decimals: number) => `${value < 0 ? '\u2212' : '+'}${formatNumberNL(Math.abs(value), decimals)}`;

/** Length and climb as `proposalFacts` shows them, so a label is the difference between two numbers on the screen. */
export function routeFigures(p: Pick<RouteProposal, 'distanceM' | 'ascentM' | 'points' | 'targetAscentM'>): Pick<MapRoute, 'km' | 'ascentM'> {
  const km = Math.round(p.distanceM / 100) / 10;
  if (!p.points.some((q) => q.ele !== undefined)) return { km };
  // "Vrijwel vlak" is not a number, so it counts as none.
  return { km, ascentM: p.targetAscentM === undefined && isNearlyFlat(p.ascentM) ? 0 : round10(p.ascentM) };
}

/** Only what differs from the chosen loop: minutes for a run on time, else the length. Climb counts only when both loops have measured heights. */
export function differenceLines(chosen: Pick<MapRoute, 'km' | 'ascentM' | 'minutes'>, other: Pick<MapRoute, 'km' | 'ascentM' | 'minutes'>): string[] {
  const minutes = chosen.minutes !== undefined && other.minutes !== undefined ? other.minutes - chosen.minutes : undefined;
  const km = chosen.km !== undefined && other.km !== undefined ? Math.round((other.km - chosen.km) * 10) / 10 : 0;
  const climb = chosen.ascentM !== undefined && other.ascentM !== undefined ? other.ascentM - chosen.ascentM : 0;
  const lines = [
    ...(minutes ? [`${signed(minutes, 0)} ${routeStartText.minutes}`] : []),
    ...(minutes === undefined && km !== 0 ? [`${signed(km, 1)} km`] : []),
    ...(climb !== 0 ? [text.climbDifference(signed(climb, 0))] : []),
  ];
  return lines.length > 0 ? lines : [text.sameSize];
}

const middleOf = (points: readonly RoutePoint[]): RoutePoint => {
  const lats = points.map((p) => p.lat);
  const lons = points.map((p) => p.lon);
  return { lat: (Math.min(...lats) + Math.max(...lats)) / 2, lon: (Math.min(...lons) + Math.max(...lons)) / 2 };
};

const sample = (points: readonly RoutePoint[]): readonly RoutePoint[] => {
  const step = Math.max(1, Math.floor(points.length / SAMPLES));
  return step === 1 ? points : points.filter((_, i) => i % step === 0);
};

// The point of `other` farthest from `chosen`, and how far that is.
function farthestApart(other: readonly RoutePoint[], chosen: readonly RoutePoint[]): { at: RoutePoint; meters: number } | undefined {
  const line = sample(chosen);
  let best: { at: RoutePoint; meters: number } | undefined;
  for (const p of sample(other)) {
    const meters = Math.min(...line.map((q) => metersBetween(p, q)));
    if (!best || meters > best.meters) best = { at: p, meters };
  }
  return best;
}

/**
 * The chosen loop and at most two others. Without a choice every loop is equal, so nothing drops out. A route over a
 * hill stays alone: beside a round loop of kilometres its ways up would be too small to tell apart.
 */
export function shownRoutes(routes: MapRoute[], chosen: RouteStyle | undefined): MapRoute[] {
  if (!routes.some((r) => r.style === chosen)) return routes;
  const hill = routes.find((r) => r.style === chosen && r.hill);
  if (hill) return [hill];
  const others = routes.filter((r) => r.style !== chosen).slice(0, MAX_ALTERNATIVES);
  return routes.filter((r) => r.style === chosen || others.includes(r));
}

/** One label per other loop, and none without a chosen loop to compare with. */
export function routeLabels(routes: readonly MapRoute[], chosen: RouteStyle | undefined): RouteLabel[] {
  const mine = routes.find((r) => r.style === chosen);
  if (!mine || mine.points.length < 2) return [];
  return routes.filter((r) => r !== mine && r.points.length >= 2).slice(0, MAX_ALTERNATIVES).flatMap((r) => {
    const spot = farthestApart(r.points, mine.points);
    return spot && spot.meters >= MIN_APART_M ? [{ style: r.style, ...(r.hill ? { hill: true as const } : {}), lines: differenceLines(mine, r), at: spot.at, middle: middleOf(sample(r.points)), points: sample(r.points) }] : [];
  });
}

// Distance to the edge of the map and to what stands on it, in pixels.
const EDGE = 4;
// Where to look for room around the point, in degrees from the direction out of the loop.
const TURNS = [0, 45, -45, 90, -90, 135, -135, 180];
// What a turn counts for, in pixels per degree: the further it turns, the more the label covers its own loop.
const TURN_COST = 0.7;

interface Spot { x: number; y: number }
export interface Zone { x: number; y: number; w: number; h: number }

const overlap = (a: Zone, b: Zone): number =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w + EDGE) - Math.max(a.x, b.x - EDGE)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h + EDGE) - Math.max(a.y, b.y - EDGE));

/**
 * Where the label goes on the screen (its top left corner): against its point, outside its loop. Buttons, attribution and
 * other labels (`taken`) lie in the way: then it turns around its point or stands just beside them. Never over the edge.
 */
export function labelSpot({ at, middle, box, label, taken = [] }: { at: Spot; middle: Spot; box: { w: number; h: number }; label: { w: number; h: number }; taken?: readonly Zone[] }): Spot {
  const dx = at.x - middle.x;
  const dy = at.y - middle.y;
  const out = dx === 0 && dy === 0 ? -Math.PI / 2 : Math.atan2(dy, dx);
  let best: { spot: Spot; cost: number } = { spot: { x: EDGE, y: EDGE }, cost: Infinity };
  for (const turn of TURNS) {
    const angle = out + (turn * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    // From the point outwards, until the label just touches it.
    const reach = Math.min(label.w / 2 / Math.max(Math.abs(cos), 1e-9), label.h / 2 / Math.max(Math.abs(sin), 1e-9));
    const free = { x: at.x + cos * reach - label.w / 2, y: at.y + sin * reach - label.h / 2 };
    const inside = (p: Spot): Spot => ({ x: Math.max(EDGE, Math.min(box.w - label.w - EDGE, p.x)), y: Math.max(EDGE, Math.min(box.h - label.h - EDGE, p.y)) });
    const first = inside(free);
    // Where something lies in the way, just beside it as well: left, right, above and below.
    const beside = taken.filter((z) => overlap({ ...first, ...label }, z) > 0).flatMap((z) => [
      { x: z.x - EDGE - label.w, y: first.y }, { x: z.x + z.w + EDGE, y: first.y }, { x: first.x, y: z.y - EDGE - label.h }, { x: first.x, y: z.y + z.h + EDGE },
    ]);
    for (const spot of [first, ...beside.map(inside)]) {
      // Moved from its place it may cover its own loop; under a button it cannot be read or tapped, which is worse.
      const hidden = taken.reduce((sum, z) => sum + overlap({ ...spot, ...label }, z), 0);
      const cost = Math.hypot(spot.x - free.x, spot.y - free.y) + Math.abs(turn) * TURN_COST + (hidden > 0 ? 1000 + hidden : 0);
      if (cost < 1) return spot;
      if (cost < best.cost) best = { spot, cost };
    }
  }
  return best.spot;
}

// The ring of a start or an end, with its halo.
const RING_PX = 28;
// Points of the other loop tried after the farthest one.
const ANCHORS = 8;

/**
 * The label's spot clear of every start and end ring (`ends`): at its own point, else further along the other loop away
 * from the start, else nowhere. Buttons and other labels (`taken`) weigh as in `labelSpot`.
 */
export function clearLabelSpot(i: { at: Spot; along: readonly Spot[]; middle: Spot; box: { w: number; h: number }; label: { w: number; h: number }; taken?: readonly Zone[]; ends: readonly Spot[] }): Spot | undefined {
  const rings = i.ends.map((e) => ({ x: e.x - RING_PX / 2, y: e.y - RING_PX / 2, w: RING_PX, h: RING_PX }));
  const taken = [...(i.taken ?? []), ...rings];
  const clear = (s: Spot) => !rings.some((r) => s.x < r.x + r.w && r.x < s.x + i.label.w && s.y < r.y + r.h && r.y < s.y + i.label.h);
  const away = (p: Spot) => Math.min(...i.ends.map((e) => Math.hypot(p.x - e.x, p.y - e.y)));
  const inside = i.along.filter((p) => p.x >= 0 && p.y >= 0 && p.x <= i.box.w && p.y <= i.box.h);
  const step = Math.max(1, Math.floor(inside.length / (ANCHORS * 3)));
  const further = inside.filter((_, n) => n % step === 0).sort((a, b) => away(b) - away(a)).slice(0, ANCHORS);
  for (const at of [i.at, ...further]) {
    const spot = labelSpot({ at, middle: i.middle, box: i.box, label: i.label, taken });
    if (clear(spot)) return spot;
  }
  return undefined;
}

/** A label that only says the other loop is as long is left out rather than laid over a button of the map. */
export const dropsLabel = (label: Pick<RouteLabel, 'lines'>, spot: Zone, taken: readonly Zone[]): boolean =>
  label.lines.length === 1 && label.lines[0] === text.sameSize && taken.some((t) => spot.x < t.x + t.w && t.x < spot.x + spot.w && spot.y < t.y + t.h && t.y < spot.y + spot.h);

/**
 * The room at the top of a map with controls, which no label enters.
 */
export const CONTROLS_ROOM_PX = 56;

/** A loop that runs off the map is not the loop you see beside yours, so a number on it would read as yours. */
export const runsOffMap = (points: readonly (Spot | undefined)[], box: { w: number; h: number }): boolean =>
  points.some((p) => !p || p.x < 0 || p.y < 0 || p.x > box.w || p.y > box.h);
