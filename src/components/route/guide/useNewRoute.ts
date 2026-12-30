// Off your route a new one is asked by itself and the run goes on on it, also with the screen off. Your old route and
// the way to the start stay one tap away for a while. Asks one thing at a time and leaves a busy service alone.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TurnAnswer, TurnLine } from '../../../models/turnCue';
import { cumulative } from '../../../engine/route/routeGeometry';
import { newRoute, pieceAhead, placesToJoin, type LeftAt, type NewRoute } from '../../../engine/route/turns/newRoute';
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
// You may still turn onto the new route: only when that did not happen another one is asked.
const SETTLE_MS = 25_000;
// So long the two buttons stay.
const CHOICE_MS = 120_000;
const FAILED_MS = 8_000;

type Take = (route: Pick<NewRoute, 'line' | 'sameM'>) => Promise<boolean | undefined>;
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
  const [failed, setFailed] = useState(false);
  // You chose your old route: leave you to it until you are on it.
  const book = useRef({ asking: false, notBefore: 0, left: false });
  const latest = useRef({ line, state, take, takeByHand });
  useEffect(() => {
    latest.current = { line, state, take, takeByHand };
  });
  const along = useMemo(() => (line ? cumulative(line.points) : []), [line]);

  /** The first place that gives a good way there. Undefined: none now. */
  const search = useCallback(async (on: TurnLine, at: LeftAt, places: readonly number[], goOn: () => boolean): Promise<NewRoute | undefined> => {
    for (const placeM of places) {
      if (!goOn()) return undefined;
      const target = placeToGo(on, placeM);
      const answer = await routeGate(() => brouterTurns([at.me, target], { quiet, timeoutMs: ANSWER_MS })).catch((): TurnAnswer => ({ ok: false, reason: 'busy' }));
      if (!answer.ok) {
        if (answer.reason === 'none') continue;
        // Shut out: asking again makes it worse, so not any more in this run.
        if (answer.shut) book.current.notBefore = Infinity;
        return undefined;
      }
      const route = newRoute(on, at, placeM, answer.line);
      if (route) return route;
    }
    return undefined;
  }, [quiet]);

  // Every place the phone sends counts, also with the screen off.
  useEffect(() => {
    const b = book.current;
    const at = leftAt(state);
    const beside = line !== undefined && at !== undefined && pieceAhead(line.points, along, { ...at, alongM: 0 }).far <= OFF_M;
    if (state.phase === 'on') {
      // Just after you chose your old route the phone still waits and says nothing.
      if (beside) b.left = false;
      if (b.notBefore !== Infinity) b.notBefore = 0;
      return;
    }
    if (!can || !wanted || !line || state.phase !== 'off' || b.left || b.asking || Date.now() < b.notBefore || !at) return;
    if (beside || isOffline()) return;
    b.asking = true;
    void (async () => {
      setBusy(true);
      // Back on the route, or on another line by a tap: nothing to take any more.
      const still = () => latest.current.line === line && latest.current.state.phase === 'off' && !b.left;
      const route = await search(line, at, placesToJoin(line, at), still);
      const went = route !== undefined && still() && (await latest.current.take(route)) === true;
      if (went) setTaken({ before: line, sameM: route.sameM, extraM: route.extraM });
      if (b.notBefore !== Infinity) b.notBefore = Date.now() + (went ? SETTLE_MS : AGAIN_MS);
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
      book.current.left = true;
      setTaken(undefined);
    }
    return went;
  }), [byHand, taken]);

  /** The shortest way to the end of the route, which is where you began. */
  const toStart = useCallback(() => byHand(async () => {
    const { line: on, state: now } = latest.current;
    const at = leftAt(now);
    if (!on || !at) return false;
    const steps = cumulative(on.points);
    const route = await search(on, at, [steps[steps.length - 1]], () => true);
    if (!route) return false;
    const went = await latest.current.takeByHand(route);
    if (went) {
      if (book.current.notBefore !== Infinity) book.current.notBefore = Date.now() + SETTLE_MS;
      setTaken((was) => ({ before: was?.before ?? on, sameM: was?.sameM ?? route.sameM, home: true }));
    }
    return went;
  }), [byHand, search]);

  return { busy, taken, failed, toOld, toStart };
}

function placeToGo(line: TurnLine, m: number) {
  return pointAt(line.points, cumulative(line.points), m);
}
