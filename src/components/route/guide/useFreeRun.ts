// A run without a route: the way you went, as the phone keeps it, and the two ways back to your start. The run goes on
// while you choose, so the choice is worked out again when you have moved on.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RoutePoint } from '../../../models/route';
import type { TurnLine } from '../../../models/turnCue';
import { bearing, lineLength, metersBetween } from '../../../engine/route/routeGeometry';
import { endsAtStart, lineHome, wayYouCame } from '../../../engine/route/turns/wayHome';
import { brouterTurns } from '../../../integrations/brouter';
import { phoneCovers } from '../../../integrations/phoneRoutes';
import { routeCues, type GuidedState } from '../../../integrations/routeCues';

const ANSWER_MS = 10_000;
// An answer is for the place it was asked from.
const MOVED_M = 40;
// Nearer than this you see your start, or the gps cannot say which way it is.
const AT_START_M = 50;

export type HomeWay = 'short' | 'came';
interface Ways {
  from: RoutePoint;
  came: TurnLine;
  short?: TurnLine;
  searching: boolean;
}

export function useFreeRun({ on, state, quiet, mayAsk, take }: {
  /** The run goes, without a route. */
  on: boolean;
  state: GuidedState;
  quiet: boolean;
  /** False: your exact place may not leave the phone. */
  mayAsk: boolean;
  /** Behind the code of the phone when it is locked. Undefined: you did not give it. */
  take: (home: { line: TurnLine; sameM: number }) => Promise<boolean | undefined>;
}) {
  const [track, setTrack] = useState<RoutePoint[]>([]);
  const [ways, setWays] = useState<Ways>();
  const [busy, setBusy] = useState<HomeWay>();
  const [failed, setFailed] = useState(false);
  const fetching = useRef(false);
  const count = useRef(0);
  // Each time you ask: an answer to an earlier question counts no longer.
  const asked = useRef(0);

  const catchUp = useCallback(async (): Promise<void> => {
    const phone = routeCues();
    if (fetching.current || !phone || phone === 'missing') return;
    fetching.current = true;
    const more = await phone.track(count.current).catch(() => []);
    fetching.current = false;
    if (more.length === 0) return;
    count.current += more.length;
    setTrack((had) => [...had, ...more]);
  }, []);
  const places = state.places ?? 0;
  useEffect(() => {
    if (on && places > count.current) void catchUp();
  }, [on, places, track.length, catchUp]);

  const me = useMemo(() => (state.lat === undefined || state.lon === undefined ? undefined : { lat: state.lat, lon: state.lon }), [state.lat, state.lon]);
  const start = track[0];
  const homeM = me && start ? metersBetween(me, start) : undefined;
  const away = homeM !== undefined && homeM >= AT_START_M;
  const turnDeg = me && start ? bearing(me, start) - (state.bearing ?? bearing(me, start)) : 0;

  const shortFrom = useCallback(async (from: RoutePoint, to: RoutePoint): Promise<TurnLine | undefined> => {
    if (!mayAsk && !phoneCovers([from, to])) return undefined;
    const answer = await brouterTurns([from, to], { quiet, timeoutMs: ANSWER_MS, mayGoOnline: () => mayAsk }).catch(() => undefined);
    return answer?.ok && endsAtStart(answer.line, to) ? answer.line : undefined;
  }, [mayAsk, quiet]);

  const open = useCallback(() => {
    if (!me || !start) return;
    const mine = ++asked.current;
    setFailed(false);
    setWays({ from: me, came: wayYouCame([...track, me]), searching: true });
    void shortFrom(me, start).then((short) => {
      if (asked.current === mine) setWays((had) => had && { ...had, short, searching: false });
    });
  }, [me, start, track, shortFrom]);

  const close = useCallback(() => {
    asked.current++;
    setWays(undefined);
    setBusy(undefined);
  }, []);

  const go = useCallback(async (which: HomeWay) => {
    if (!ways || !me || !start || busy) return;
    const mine = ++asked.current;
    setBusy(which);
    setFailed(false);
    const moved = metersBetween(ways.from, me) > MOVED_M;
    const way = which === 'came' ? wayYouCame([...track, me]) : moved ? await shortFrom(me, start) : ways.short;
    if (asked.current !== mine) return;
    const went = way && way.points.length >= 2 ? await take(lineHome([...track, me], way)).catch(() => false) : false;
    if (asked.current !== mine) return;
    setBusy(undefined);
    if (went) setWays(undefined);
    // Undefined: you did not unlock the phone.
    else {
      setWays((had) => had && { ...had, searching: false });
      setFailed(went === false);
    }
  }, [ways, me, start, busy, track, shortFrom, take]);

  const lengths = useMemo(() => ways && { came: lineLength(ways.came.points), short: ways.short && lineLength(ways.short.points) }, [ways]);
  return { track, homeM, away, turnDeg, ways, lengths, busy, failed, open, close, go };
}
