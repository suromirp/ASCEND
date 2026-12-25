// The planner builds a loop from pieces and can turn it around, so its hints do not fit the loop
// you run. For a guided run the route planner is asked once more, along the loop in the
// direction you run it, and the answer counts only when it is the same loop.

import type { RoutePoint } from '../../../models/route';
import type { TurnAnswer, TurnLine } from '../../../models/turnCue';
import { bearing, cumulative, lineLength, metersBetween } from '../routeGeometry';

// Close enough together that there is only one sensible way between two points.
const VIA_STEP_M = 150;
// The address of the request stays below what a server accepts.
export const MAX_VIAS = 80;
// The answer is the line you follow and see, so it may cut a corner or take the other side of a canal (about
// 100 m), but not run another round: this far from the loop at most, and this much longer or shorter.
const SAME_LINE_M = 120;
const SAME_LENGTH = 0.05;
// On a very short loop a few per cent is less than the width of a junction.
const SHORT_LINE_M = 60;
// Turning back: the direction flips by more than this.
const FLIP_DEG = 150;

/** From a to b in degrees, left is negative. */
export const signedAngle = (a: number, b: number): number => ((b - a + 540) % 360) - 180;
const angleBetween = (a: number, b: number): number => Math.abs(signedAngle(a, b));

/**
 * Points on the loop itself. Each lies halfway a long piece and not on a corner: a point that rounding puts just past a
 * junction makes the route planner go there and back, and that would sound as "Keer om". Only where the loop really
 * turns back the corner itself is needed, or the end is cut off.
 */
export function viasAlong(points: readonly RoutePoint[]): RoutePoint[] {
  const line = points.filter((p, i) => i === 0 || metersBetween(points[i - 1], p) > 0).map(({ lat, lon }) => ({ lat, lon }));
  if (line.length < 2) return line;
  const step = Math.max(VIA_STEP_M, lineLength(line) / (MAX_VIAS / 2));
  const along = cumulative(line);
  const last = line.length - 1;
  const out = [line[0]];
  let from = 0;
  // The longest piece since `from`, chosen once the step is full.
  let best = 0;
  for (let i = 1; i <= last; i++) {
    const middle = (along[i - 1] + along[i]) / 2;
    if (middle - from > step / 2 && (best === 0 || along[i] - along[i - 1] > along[best] - along[best - 1])) best = i;
    const flips = i < last && angleBetween(bearing(line[i - 1], line[i]), bearing(line[i], line[i + 1])) > FLIP_DEG;
    if (flips) {
      if (best > 0 && best < i) out.push(halfway(line[best - 1], line[best]));
      out.push(line[i]);
      from = along[i];
      best = 0;
    } else if (best > 0 && along[i] - from >= step * 1.5) {
      out.push(halfway(line[best - 1], line[best]));
      from = (along[best - 1] + along[best]) / 2;
      best = 0;
    }
  }
  out.push(line[last]);
  return out.length <= MAX_VIAS ? out : [];
}

type Place = Pick<RoutePoint, 'lat' | 'lon'>;

const halfway = (a: RoutePoint, b: RoutePoint): RoutePoint => ({ lat: (a.lat + b.lat) / 2, lon: (a.lon + b.lon) / 2 });

/** Metres from a point to a piece of the line, on a flat plane. */
export function toSegment(p: Place, a: Place, b: Place): number {
  const kx = 111_195 * Math.cos((p.lat * Math.PI) / 180);
  const ax = (a.lon - p.lon) * kx;
  const ay = (a.lat - p.lat) * 111_195;
  const dx = (b.lon - a.lon) * kx;
  const dy = (b.lat - a.lat) * 111_195;
  const span = dx * dx + dy * dy;
  const t = span > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / span)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}

const near = (points: readonly RoutePoint[], line: readonly RoutePoint[]): boolean =>
  points.every((p) => line.some((q, i) => i > 0 && toSegment(p, line[i - 1], q) <= SAME_LINE_M));

/** Whether both lines are the same way, so that a hint of one holds for the other. */
export function sameLine(a: readonly RoutePoint[], b: readonly RoutePoint[]): boolean {
  if (a.length < 2 || b.length < 2) return false;
  const lengthA = lineLength([...a]);
  if (Math.abs(lineLength([...b]) - lengthA) > Math.max(SHORT_LINE_M, lengthA * SAME_LENGTH)) return false;
  return near(a, b) && near(b, a) && sameWay(a, b);
}

// The other way round lies on the same streets, so a few places along the way must match as well.
function sameWay(a: readonly RoutePoint[], b: readonly RoutePoint[]): boolean {
  const slack = SAME_LINE_M + lineLength([...a]) * SAME_LENGTH;
  return [0.2, 0.4, 0.6, 0.8].every((share) => metersBetween(pointAtShare(a, share), pointAtShare(b, share)) <= slack);
}

function pointAtShare(line: readonly RoutePoint[], share: number): RoutePoint {
  const along = cumulative([...line]);
  const target = along[along.length - 1] * share;
  const i = Math.max(1, along.findIndex((m) => m >= target));
  const part = (target - along[i - 1]) / Math.max(1, along[i] - along[i - 1]);
  return { lat: line[i - 1].lat + (line[i].lat - line[i - 1].lat) * part, lon: line[i - 1].lon + (line[i].lon - line[i - 1].lon) * part };
}

// Around a real turning point the loop runs back over itself: this far before and after it, it is in the same place.
const BACK_M = 25;
const BACK_WIDTH_M = 15;
const TIP_M = 30;
// A point can lie on the wrong side of a dual path, so the way back starts a little away from it.
const VIA_REACH_M = 40;
const MAX_TRIES = 3;

function turnsBackAt(loop: readonly RoutePoint[], along: readonly number[], tip: RoutePoint): boolean {
  return loop.some((p, i) => {
    if (metersBetween(p, tip) > TIP_M) return false;
    const before = loop.findLast((_, j) => j <= i && along[i] - along[j] >= BACK_M);
    const after = loop.find((_, j) => j >= i && along[j] - along[i] >= BACK_M);
    return before !== undefined && after !== undefined && toLine(before, loop.slice(i)) <= BACK_WIDTH_M && toLine(after, loop.slice(0, i + 1)) <= BACK_WIDTH_M;
  });
}

const toLine = (p: RoutePoint, line: readonly RoutePoint[]): number =>
  line.reduce((min, q, i) => (i === 0 ? min : Math.min(min, toSegment(p, line[i - 1], q))), Infinity);

/** The points that made the route planner go there and back where the loop simply goes on. Undefined: not one of ours. */
function wrongVias(vias: readonly RoutePoint[], loop: readonly RoutePoint[], line: TurnLine): Set<RoutePoint> | undefined {
  const along = cumulative([...loop]);
  const wrong = new Set<RoutePoint>();
  for (const hint of line.hints) {
    if (hint.kind !== 'around') continue;
    const tip = line.points[hint.at];
    if (turnsBackAt(loop, along, tip)) continue;
    const nearest = vias.slice(1, -1).reduce<RoutePoint | undefined>((best, v) => (!best || metersBetween(v, tip) < metersBetween(best, tip) ? v : best), undefined);
    if (!nearest || metersBetween(nearest, tip) > VIA_REACH_M) return undefined;
    wrong.add(nearest);
  }
  return wrong;
}

const NONE: TurnAnswer = { ok: false, reason: 'none' };

/**
 * The loop with its turns, in the direction of `loop`. `ask` is a route planner that goes from point to point. No
 * answer when it cannot be told for certain: a guided run with a wrong turn is worse than none.
 */
export async function guidedLine(loop: readonly RoutePoint[], ask: (vias: RoutePoint[]) => Promise<TurnAnswer>): Promise<TurnAnswer> {
  let vias = viasAlong(loop);
  for (let i = 0; i < MAX_TRIES && vias.length >= 2; i++) {
    const answer = await ask(vias);
    if (!answer.ok) return answer;
    const wrong = wrongVias(vias, loop, answer.line);
    if (!wrong) return NONE;
    if (wrong.size === 0) return sameLine(loop, answer.line.points) ? answer : NONE;
    vias = vias.filter((v) => !wrong.has(v));
  }
  return NONE;
}

export type TurnSource = (loop: readonly RoutePoint[]) => Promise<TurnAnswer>;

// The services are free and run by volunteers, so a refusal gets two more tries at most, each after a longer wait.
const WAITS_MS = [4_000, 10_000];

/**
 * The first source that knows the turns. A refusal goes to the next source at once; only when none answers there is a
 * wait and another round, of the ones that were busy and did not shut us out. `onBusy` tells that it is waiting.
 */
export async function findTurns(loop: readonly RoutePoint[], sources: readonly TurnSource[], pause: (ms: number) => Promise<unknown>, onBusy: () => void): Promise<TurnAnswer> {
  let left = sources;
  let busy = false;
  for (let round = 0; ; round++) {
    const again: TurnSource[] = [];
    for (const source of left) {
      const answer = await source(loop);
      if (answer.ok || answer.reason === 'offline') return answer;
      if (answer.reason === 'busy') busy = true;
      if (answer.reason === 'busy' && !answer.shut) again.push(source);
    }
    if (!busy) return NONE;
    if (again.length === 0 || round >= WAITS_MS.length) return { ok: false, reason: 'busy' };
    onBusy();
    await pause(WAITS_MS[round]);
    left = again;
  }
}
