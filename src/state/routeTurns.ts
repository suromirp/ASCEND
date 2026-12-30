// Finding the turns of a route, once for everyone who waits for it: the Briefing and the route screen begin while you
// look at the route, and the start of the run goes on with the same search.

import { useEffect, useRef } from 'react';
import { withRoundabouts } from '../engine/route/turns/roundabouts';
import { findTurns, guidedLine, type TurnSource } from '../engine/route/turns/turnRequest';
import { tracedLine } from '../engine/route/turns/turnTrace';
import { brouterTurns } from '../integrations/brouter';
import { fetchRoundabouts } from '../integrations/overpass';
import { phoneCovers } from '../integrations/phoneRoutes';
import { isOffline, routeGate } from '../integrations/routing';
import { valhallaPaths, valhallaTurns } from '../integrations/valhalla';
import type { RoutePoint } from '../models/route';
import type { TurnAnswer, TurnLine } from '../models/turnCue';
import { foundTurns, keepFoundTurns, routeKey } from '../storage/route/foundTurns';
import { withTimeout } from '../utils/withTimeout';

/** `again`: the route planner was busy and is asked once more. */
export type TurnStep = 'turns' | 'again' | 'roundabouts';
type Listener = (step: TurnStep, answer?: TurnAnswer) => void;

const READ_MS = 75_000;
// Per request, so that a silent service leaves time for the other one.
const ANSWER_MS = 8_000;
// Turns kept without the roundabouts are good enough to start with when the map service is slow.
const KEPT_AFTER_MS = 6_000;
// Someone else takes the search over within this time, as when the start of the run opens over the Briefing.
const TAKE_OVER_MS = 1_500;
// You are looking at this route, not on your way to the next one.
const LOOKING_MS = 2_000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface Search {
  step: TurnStep;
  listeners: Set<Listener>;
  /** Nobody waits any longer: no request goes out after this, and nothing is kept. */
  left: boolean;
  /** The answer is there, also when that is the time limit: no request goes out after this. */
  over: boolean;
}

const searches = new Map<string, Search>();
// After a refusal nothing is fetched ahead for a while; the start of the run still asks.
const REFUSED_MS = 60_000;
let refusedAt = -Infinity;

async function find(loop: readonly RoutePoint[], quiet: boolean, ahead: boolean, search: Search, tell: (step: TurnStep) => void): Promise<TurnAnswer> {
  const kept = foundTurns(loop)?.line;
  const keep = (line: TurnLine, rings: Awaited<ReturnType<typeof fetchRoundabouts>>): TurnAnswer => {
    const whole = rings ? withRoundabouts(line, rings) : line;
    // Without the roundabouts it is good enough for now; the next time asks again.
    if (!search.left) keepFoundTurns(loop, whole, !!rings);
    return { ok: true, line: whole };
  };
  const rings = fetchRoundabouts(loop, { automatic: ahead });
  if (kept) {
    tell('roundabouts');
    return Promise.race([rings.then((found): TurnAnswer => (found ? keep(kept, found) : { ok: true, line: kept })), wait(KEPT_AFTER_MS).then((): TurnAnswer => ({ ok: true, line: kept }))]);
  }
  // The phone itself needs no waiting between two questions.
  const own = phoneCovers(loop);
  const ask = (vias: RoutePoint[]) => brouterTurns(vias, { quiet, timeoutMs: ANSWER_MS });
  // The gate of the whole app: one request per second.
  const gated = <T,>(job: () => Promise<T>) => routeGate<T | { ok: false; reason: 'none' }>(job, () => (search.left || search.over ? { ok: false, reason: 'none' } : undefined));
  const sources: TurnSource[] = [
    (route) => guidedLine(route, (vias) => (own ? ask(vias) : gated(() => ask(vias)))),
    (route) => tracedLine(route, (line) => gated(() => valhallaTurns(line, { timeoutMs: ANSWER_MS })), (line) => gated(() => valhallaPaths(line, { timeoutMs: ANSWER_MS }))),
  ];
  const answer = await withTimeout(findTurns(loop, sources, wait, () => tell('again')), READ_MS).catch((): TurnAnswer => ({ ok: false, reason: 'busy' }));
  if (!answer.ok) return answer;
  tell('roundabouts');
  return keep(answer.line, await rings);
}

/** Tells every step, and at the end the answer. The returned function stops waiting. `ahead`: nobody asked for it yet. */
export function followTurns(loop: readonly RoutePoint[], quiet: boolean, listener: Listener, ahead = false): () => void {
  const key = `${routeKey(loop)}.${quiet}`;
  let search = searches.get(key);
  if (!search) {
    const mine: Search = { step: 'turns', listeners: new Set(), left: false, over: false };
    search = mine;
    searches.set(key, mine);
    const tell = (step: TurnStep, answer?: TurnAnswer) => {
      mine.step = step;
      [...mine.listeners].forEach((l) => l(step, answer));
    };
    void find(loop, quiet, ahead, mine, tell)
      .catch((): TurnAnswer => ({ ok: false, reason: 'busy' }))
      .then((answer) => {
        mine.over = true;
        if (!answer.ok && answer.reason === 'busy') refusedAt = Date.now();
        if (searches.get(key) === mine) searches.delete(key);
        tell(mine.step, answer);
      });
  }
  const joined = search;
  joined.listeners.add(listener);
  listener(joined.step);
  return () => {
    joined.listeners.delete(listener);
    setTimeout(() => {
      if (joined.listeners.size > 0) return;
      joined.left = true;
      if (searches.get(key) === joined) searches.delete(key);
    }, TAKE_OVER_MS);
  };
}

/** Finds the turns while you look at the route, so that the run can start at once. Undefined: not now. */
export function useTurnsAhead(points: readonly RoutePoint[] | undefined, quiet: boolean): void {
  const key = points && routeKey(points);
  const loop = useRef(points);
  useEffect(() => {
    loop.current = points;
  });
  useEffect(() => {
    if (key === undefined) return;
    let leave: (() => void) | undefined;
    const timer = setTimeout(() => {
      const now = loop.current;
      if (now && (!isOffline() || phoneCovers(now)) && Date.now() - refusedAt > REFUSED_MS && !foundTurns(now)?.whole) leave = followTurns(now, quiet, () => undefined, true);
    }, LOOKING_MS);
    return () => {
      clearTimeout(timer);
      leave?.();
    };
  }, [key, quiet]);
}
