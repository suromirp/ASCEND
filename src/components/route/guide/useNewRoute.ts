// Off your route a new one is asked by itself and the run goes on on it, also with the screen off. Your old route and
// the way to the start stay one tap away for a while. Asks one thing at a time and leaves a busy service alone.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RoutePoint } from '../../../models/route';
import type { TurnAnswer, TurnLine } from '../../../models/turnCue';
import { cumulative, metersBetween } from '../../../engine/route/routeGeometry';
import { backM, better, isLong, newRoute, pieceAhead, placeBack, placesToCompare, placesToJoin, type LeftAt, type NewRoute } from '../../../engine/route/turns/newRoute';
import { onLine } from '../../../engine/route/turns/otherWays';
import { pointAt } from '../../../engine/route/turns/terrain';
import { brouterTurns } from '../../../integrations/brouter';
import type { GuidedState } from '../../../integrations/routeCues';
import { noWaysHere, phoneCovers } from '../../../integrations/phoneRoutes';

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

/** `backM`: it turns back, so far to where you left your route. */
type Found = NewRoute & { backM?: number };
type Take = (route: Pick<NewRoute, 'line' | 'sameM'> & { /** Much longer than your route, so say it aloud. */ longM?: number; backM?: number }) => Promise<boolean | undefined>;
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
  // You chose the way home from a run without a route, and still have to turn onto it.
  const [home, setHome] = useState(false);
  const [failed, setFailed] = useState(false);
  // You chose your old route: leave you to it until you are on it.
  const book = useRef({ asking: false, notBefore: 0, serviceFrom: 0, shutMs: SHUT_MS, left: false, waits: 1, requests: 0, own: undefined as Pick<TakenRoute, 'before' | 'sameM'> | undefined });
  const latest = useRef({ line, state, taken, take, takeByHand });
  useEffect(() => {
    latest.current = { line, state, taken, take, takeByHand };
  });
  const along = useMemo(() => (line ? cumulative(line.points) : []), [line]);

  /** One question to the service. Undefined: ask no more now. */
  const ask = useCallback(async (at: LeftAt, target: RoutePoint, inMs: number | undefined): Promise<TurnAnswer | undefined> => {
    const b = book.current;
    const vias = [at.me, target];
    // The phone itself may be asked as often as it takes.
    const mayGoOnline = () => b.requests < MOST_REQUESTS;
    if (!phoneCovers(vias) && !mayGoOnline()) return undefined;
    const answer = await brouterTurns(vias, { quiet, timeoutMs: inMs ?? ANSWER_MS, mayGoOnline, goesOut: () => void b.requests++ }).catch((): TurnAnswer => ({ ok: false, reason: 'busy' }));
    if (answer.ok || answer.reason === 'none') return answer;
    // Too short a time to answer is no fault of the service. A tap may ask during the wait: that makes it neither shorter nor longer.
    if ((inMs !== undefined && !answer.shut) || Date.now() < b.serviceFrom) return undefined;
    // Lasts, also when you are back on the route.
    b.serviceFrom = Date.now() + (answer.shut ? b.shutMs : AGAIN_MS);
    if (answer.shut) b.shutMs *= 2;
    return undefined;
  }, [quiet]);

  /** The first place with a good way there. When that is a long one, turning back and a few places further on count too, and
   * the best is taken. Home is for when there is no other way at all. Undefined: none now. */
  const search = useCallback(async (on: TurnLine, at: LeftAt, goOn: () => boolean): Promise<Found | undefined> => {
    const joins = placesToJoin(on, at);
    const home = at.found ? joins.splice(-1) : [];
    const back = placeBack(on, at);
    const isBack = (m: number) => back !== undefined && Math.abs(m - back) < 1;
    const askedMs = Date.now();
    let best: Found | undefined;
    let over = false;
    const visit = async (places: readonly number[]) => {
      for (const placeM of places) {
        const leftMs = COMPARE_MS - (Date.now() - askedMs);
        over ||= !goOn() || (best !== undefined && (!isLong(best) || leftMs < 1000));
        if (over) return;
        const answer = await ask(at, placeToGo(on, placeM), best && Math.min(ANSWER_MS, leftMs));
        over = !answer;
        const route = answer?.ok ? newRoute(on, at, placeM, answer.line) : undefined;
        if (route && better(best, route, at.heading) === route) best = isBack(placeM) ? { ...route, backM: backM(on, at, route, placeM) } : route;
      }
    };
    const near = back === undefined || joins.some(isBack) ? joins : [...joins, back];
    await visit(near);
    await visit(best ? placesToCompare(on, at, [...near, ...home]) : home);
    return best;
  }, [ask]);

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
    if (!can || !wanted || !line || state.phase !== 'off' || b.left || b.asking || Date.now() < Math.max(b.notBefore, b.serviceFrom) || !at) return;
    if (beside || noWaysHere([at.me]) || (b.requests >= MOST_REQUESTS && !phoneCovers([at.me]))) return;
    b.asking = true;
    const askedMs = Date.now();
    void (async () => {
      setBusy(true);
      // Back on the route, or on another line by a tap: nothing to take any more.
      const still = () => latest.current.line === line && latest.current.state.phase === 'off' && !b.left;
      const route = await search(line, at, still);
      // You ran on meanwhile, left the route somewhere else, or the phone let the page sleep.
      const now = leftAt(latest.current.state);
      const old = Date.now() - askedMs > OLD_MS || !now || Math.abs(now.alongM - at.alongM) > 1 || metersBetween(now.me, at.me) > MOVED_M;
      const went = route !== undefined && !old && still() && (await latest.current.take(isLong(route) ? { ...route, longM: route.extraM } : route)) === true;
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
  }, [turning, taken, home]);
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
    const homeM = steps[steps.length - 1];
    const answer = await ask(at, placeToGo(on, homeM), undefined);
    const route = answer?.ok ? newRoute(on, at, homeM, answer.line) : undefined;
    if (!route) return false;
    const went = await latest.current.takeByHand(route);
    if (went) {
      book.current.notBefore = Date.now() + SETTLE_MS;
      setTaken((was) => ({ before: was?.before ?? on, sameM: Math.min(was?.sameM ?? Infinity, route.sameM), home: true }));
      setTurning(true);
    }
    return went;
  }), [byHand, ask]);

  /** The run without a route goes home on a line of its own: leave time to turn onto it. */
  const goesHome = useCallback(() => {
    book.current.notBefore = Date.now() + SETTLE_MS;
    setHome(true);
    setTurning(true);
  }, []);

  return { busy, taken, turning, home: home && !taken, failed, toOld, toStart, goesHome };
}

function placeToGo(line: TurnLine, m: number) {
  return pointAt(line.points, cumulative(line.points), m);
}
