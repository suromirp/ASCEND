// Off your route a new one is asked by itself and the run goes on on it, also with the screen off. Your old route and
// the way to the start stay one tap away for a while. Asks one thing at a time and leaves a busy service alone.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TurnAnswer, TurnLine } from '../../../models/turnCue';
import { cumulative, metersBetween } from '../../../engine/route/routeGeometry';
import { better, isLong, newRoute, pieceAhead, placesToCompare, placesToJoin, type LeftAt, type NewRoute } from '../../../engine/route/turns/newRoute';
import { onLine } from '../../../engine/route/turns/otherWays';
import { pointAt } from '../../../engine/route/turns/terrain';
import { brouterTurns } from '../../../integrations/brouter';
import type { GuidedState } from '../../../integrations/routeCues';
import { isOffline, routeGate } from '../../../integrations/routing';

const ANSWER_MS = 8_000;
// Nearer than this you are beside your route, and the arrow to it says enough.
const OFF_M = 35;
// A place less sure than this is no place to ask a way from.
const SURE_M = 50;
// After an answer without a way, and after a busy service.
const AGAIN_MS = 30_000;
// A service that shuts you out often answers again soon, and without it you have no route: ask later, each time twice as late.
const SHUT_MS = 120_000;
// You may still turn onto the new route: only when that did not happen another one is asked.
const SETTLE_MS = 25_000;
// Each time in a row that did not bring you back on a route the wait doubles, up to eight times; and a run asks no more than this.
const MOST_WAITS = 8;
const MOST_REQUESTS = 60;
// An answer is for the place it was asked from.
const MOVED_M = 60;
const OLD_MS = 30_000;
// You run on while it looks for a shorter one than a long way round.
const COMPARE_MS = 9_000;
// So long the two buttons stay.
const CHOICE_MS = 120_000;
const FAILED_MS = 8_000;

type Take = (route: Pick<NewRoute, 'line' | 'sameM'> & { /** Much longer than your route, so say it aloud. */ long?: boolean }) => Promise<boolean | undefined>;
export interface TakenRoute {
  before: TurnLine;
  sameM: number;
  /** Longer than what was left; unknown on the way to the start. */
  extraM?: number;
  home?: true;
}

const leftAt = (state: GuidedState): LeftAt | undefined =>
  state.lat === undefined || state.lon === undefined || !((state.accuracyM ?? 0) <= SURE_M)
    ? undefined
    : { me: { lat: state.lat, lon: state.lon }, heading: state.bearing, alongM: state.alongM ?? 0, found: state.found === true };

export function useNewRoute(line: TurnLine | undefined, state: GuidedState, { can, wanted, quiet, take, takeByHand }: {
  /** The run goes, and the app on this phone can go on on another line. */
  can: boolean;
  /** The setting: by itself. */
  wanted: boolean;
  quiet: boolean;
  take: Take;
  /** The same after a tap: behind the lock that asks for the code first. */
  takeByHand: Take;
}) {
  const [busy, setBusy] = useState(false);
  const [taken, setTaken] = useState<TakenRoute>();
  // The new route is there and you still have to turn onto it.
  const [turning, setTurning] = useState(false);
  if (turning && state.phase === 'on') setTurning(false);
  const [failed, setFailed] = useState(false);
  // You chose your old route: leave you to it until you are on it.
  const book = useRef({ asking: false, notBefore: 0, serviceFrom: 0, shutMs: SHUT_MS, left: false, waits: 1, requests: 0, own: undefined as Pick<TakenRoute, 'before' | 'sameM'> | undefined });
  const latest = useRef({ line, state, taken, take, takeByHand });
  useEffect(() => {
    latest.current = { line, state, taken, take, takeByHand };
  });
  const along = useMemo(() => (line ? cumulative(line.points) : []), [line]);

  /** The first place with a good way there; when that is a long one, the best of a few. Undefined: none now. */
  const search = useCallback(async (on: TurnLine, at: LeftAt, places: readonly number[], goOn: () => boolean, compare = true): Promise<NewRoute | undefined> => {
    const queue = [...places];
    const askedMs = Date.now();
    let best: NewRoute | undefined;
    for (let placeM = queue.shift(); placeM !== undefined; placeM = queue.shift()) {
      const leftMs = COMPARE_MS - (Date.now() - askedMs);
      if (!goOn()) return undefined;
      if (book.current.requests >= MOST_REQUESTS || (best && leftMs < 1000)) return best;
      // The end is the way home: only when there is no other way at all.
      if (best && placeM === places[places.length - 1] && at.found) return best;
      const target = placeToGo(on, placeM);
      book.current.requests += 1;
      const answer = await routeGate(() => brouterTurns([at.me, target], { quiet, timeoutMs: best ? Math.min(ANSWER_MS, leftMs) : ANSWER_MS })).catch((): TurnAnswer => ({ ok: false, reason: 'busy' }));
      if (!answer.ok) {
        if (answer.reason === 'none') continue;
        // Lasts, also when you are back on the route.
        const b = book.current;
        // Too short a time to answer is no fault of the service.
        if (best && !answer.shut) return best;
        // A tap may ask during the wait: that makes it neither shorter nor longer.
        if (Date.now() < b.serviceFrom) return best;
        b.serviceFrom = Date.now() + (answer.shut ? b.shutMs : AGAIN_MS);
        if (answer.shut) b.shutMs *= 2;
        return best;
      }
      const route = newRoute(on, at, placeM, answer.line);
      if (!route) continue;
      const first = best === undefined;
      best = better(best, route);
      if (!isLong(best) || !compare) return best;
      // Before the end of the route, which is the way home.
      if (first) queue.splice(Math.max(0, queue.length - 1), 0, ...placesToCompare(on, at, places));
    }
    return best;
  }, [quiet]);

  // Every place the phone sends counts, also with the screen off.
  useEffect(() => {
    const b = book.current;
    const at = leftAt(state);
    // The wrong way round you are on the line itself, and hear that.
    const far = !line || !at ? Infinity : state.backwards ? onLine(line.points, along, at.me, 0, along[along.length - 1]).far : pieceAhead(line, along, at).far;
    const beside = far <= OFF_M;
    if (state.phase === 'on') {
      // Just after you chose your old route the phone still waits and says nothing.
      if (beside) b.left = false;
      b.notBefore = 0;
      b.waits = 1;
      b.own = undefined;
      return;
    }
    if (!can || !wanted || !line || state.phase !== 'off' || b.left || b.asking || Date.now() < Math.max(b.notBefore, b.serviceFrom) || b.requests >= MOST_REQUESTS || !at) return;
    if (beside || isOffline()) return;
    b.asking = true;
    const askedMs = Date.now();
    void (async () => {
      setBusy(true);
      // Back on the route, or on another line by a tap: nothing to take any more.
      const still = () => latest.current.line === line && latest.current.state.phase === 'off' && !b.left;
      const route = await search(line, at, placesToJoin(line, at), still);
      // You ran on meanwhile, left the route somewhere else, or the phone let the page sleep.
      const now = leftAt(latest.current.state);
      const old = Date.now() - askedMs > OLD_MS || !now || Math.abs(now.alongM - at.alongM) > 1 || metersBetween(now.me, at.me) > MOVED_M;
      const went = route !== undefined && !old && still() && (await latest.current.take({ ...route, long: isLong(route) })) === true;
      if (went) {
        // Two in a row: your own route is still the one before the first.
        const was = b.own ?? latest.current.taken;
        b.own = { before: was?.before ?? line, sameM: Math.min(was?.sameM ?? Infinity, route.sameM) };
        setTaken({ ...b.own, extraM: route.extraM });
        setTurning(true);
      }
      if (route === undefined || !old) {
        b.notBefore = Date.now() + (went ? SETTLE_MS : AGAIN_MS) * b.waits;
        b.waits = Math.min(MOST_WAITS, b.waits * 2);
      }
      b.asking = false;
      setBusy(false);
    })();
  }, [state, line, along, can, wanted, search]);

  useEffect(() => {
    if (!taken) return;
    const timer = setTimeout(() => setTaken(undefined), CHOICE_MS);
    return () => clearTimeout(timer);
  }, [taken]);
  useEffect(() => {
    if (!turning) return;
    const timer = setTimeout(() => setTurning(false), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [turning, taken]);
  useEffect(() => {
    if (!failed) return;
    const timer = setTimeout(() => setFailed(false), FAILED_MS);
    return () => clearTimeout(timer);
  }, [failed]);

  const byHand = useCallback(async (job: () => Promise<boolean | undefined>) => {
    const b = book.current;
    if (b.asking) return;
    b.asking = true;
    setBusy(true);
    setFailed(false);
    const went = await job().catch(() => false);
    b.asking = false;
    setBusy(false);
    // Undefined: you did not unlock the phone.
    if (went === false) setFailed(true);
  }, []);

  /** Your route from before the new one. It stays yours until you are on it again. */
  const toOld = useCallback(() => byHand(async () => {
    if (!taken) return undefined;
    const went = await latest.current.takeByHand({ line: taken.before, sameM: taken.sameM });
    if (went) {
      book.current.own = undefined;
      book.current.left = true;
      setTaken(undefined);
      setTurning(false);
    }
    return went;
  }), [byHand, taken]);

  /** The shortest way to the end of the route, which is where you began. */
  const toStart = useCallback(() => byHand(async () => {
    const { line: on, state: now } = latest.current;
    const at = leftAt(now);
    if (!on || !at) return false;
    const steps = cumulative(on.points);
    const route = await search(on, at, [steps[steps.length - 1]], () => true, false);
    if (!route) return false;
    const went = await latest.current.takeByHand(route);
    if (went) {
      book.current.notBefore = Date.now() + SETTLE_MS;
      setTaken((was) => ({ before: was?.before ?? on, sameM: Math.min(was?.sameM ?? Infinity, route.sameM), home: true }));
      setTurning(true);
    }
    return went;
  }), [byHand, search]);

  return { busy, taken, turning, failed, toOld, toStart };
}

function placeToGo(line: TurnLine, m: number) {
  return pointAt(line.points, cumulative(line.points), m);
}
