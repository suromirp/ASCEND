// The other ways at the next two crossings while you run: asked one at a time, only with the screen on and a network.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { TurnAnswer, TurnLine } from '../../../models/turnCue';
import { askOtherWay, crossingsAhead, extraMinutes, otherWay, stillAhead, wayBack, type OtherWay } from '../../../engine/route/turns/otherWays';
import { brouterTurns } from '../../../integrations/brouter';
import type { GuidedState } from '../../../integrations/routeCues';
import { gateFor, noWaysHere } from '../../../integrations/phoneRoutes';

const ANSWER_MS = 8_000;
// A busy service is left alone for a while.
const AGAIN_MS = 60_000;
const REFUSED_MS = 8_000;
const STEP_M = 25;
// A way can leave your route a little before the turn that it was asked for.
const SAME_CROSSING_M = 100;
const SAME_WAY_M = 40;
// As long as your own pace is not known: six minutes a kilometre.
const SEC_PER_M = 0.36;

export interface ShownWay extends OtherWay {
  minutes: number;
}

/** Your own pace over the whole run, from the time that you are back. */
const secPerM = (state: GuidedState, totalM: number): number => {
  const leftM = totalM - (state.alongM ?? 0);
  const leftSec = state.backAtMs === undefined ? 0 : (state.backAtMs - Date.now()) / 1000;
  return leftSec > 0 && leftM > 200 ? leftSec / leftM : SEC_PER_M;
};

export function useOtherWays(line: TurnLine | undefined, totalM: number, state: GuidedState, on: boolean, quiet: boolean, take: (way: OtherWay, inTime: () => boolean) => Promise<boolean | undefined>) {
  const [found, setFound] = useState<{ line?: TurnLine; ways: ShownWay[] }>({ ways: [] });
  const [refused, setRefused] = useState<'stayed' | 'passed'>();
  // Crossings that were asked on this line, also those without another way.
  const asked = useRef<{ line?: TurnLine; done: number[]; busy: boolean; notBefore: number }>({ done: [], busy: false, notBefore: 0 });
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  });
  const alongM = state.alongM ?? 0;
  const step = Math.floor(alongM / STEP_M);
  const follows = on && state.found === true && state.phase === 'on';

  useEffect(() => {
    if (!line || !follows) return;
    const book = asked.current;
    if (book.line !== line) Object.assign(book, { line, done: found.line === line ? found.ways.map((w) => w.sameM) : [] });
    if (book.busy || Date.now() < book.notBefore || document.visibilityState !== 'visible') return;
    const crossingM = crossingsAhead(line, step * STEP_M).find((m) => !book.done.some((d) => Math.abs(d - m) < SAME_CROSSING_M));
    if (crossingM === undefined) return;
    const request = askOtherWay(line, crossingM);
    if (!request) return void book.done.push(crossingM);
    if (noWaysHere(request.vias)) return;
    book.busy = true;
    gateFor(request.vias)(() => brouterTurns(request.vias, { quiet, timeoutMs: ANSWER_MS, avoid: request.avoid }))
      .catch((): TurnAnswer => ({ ok: false, reason: 'busy' }))
      .then((answer) => {
        book.busy = false;
        if (book.line !== line) return;
        if (!answer.ok && answer.reason !== 'none') {
          // Shut out: asking again makes it worse, so not any more in this run.
          book.notBefore = answer.shut ? Infinity : Date.now() + AGAIN_MS;
          return;
        }
        const way = answer.ok ? otherWay(line, request, answer.line) : undefined;
        const shown = way && { ...way, minutes: extraMinutes(way, secPerM(latest.current, totalM)) };
        book.done.push(crossingM);
        // Also without one: the next crossing is asked now.
        setFound((now) => {
          const ways = now.line === line ? now.ways : [];
          // Two crossings can give one and the same way.
          return { line, ways: shown && !ways.some((w) => Math.abs(w.sameM - shown.sameM) < SAME_WAY_M) ? [...ways, shown] : ways };
        });
      });
  }, [line, follows, step, found, quiet, totalM]);

  useEffect(() => {
    if (!refused) return;
    const timer = setTimeout(() => setRefused(undefined), REFUSED_MS);
    return () => clearTimeout(timer);
  }, [refused]);

  const ways = on && line && found.line === line ? found.ways.filter((w) => stillAhead(w, alongM)) : [];

  // The same function for the whole run, so that the labels on the map are not made again under your finger.
  const now = useRef({ line, take, busy: false });
  useEffect(() => {
    now.current.line = line;
    now.current.take = take;
  });
  const choose = useCallback(async (way: ShownWay) => {
    const { line: before, take: go, busy } = now.current;
    if (!before || busy) return;
    now.current.busy = true;
    setRefused(undefined);
    let passed = false;
    // Undefined: you did not unlock the phone, or were past the crossing by then.
    const taken = await go(way, () => {
      passed = !stillAhead(way, latest.current.alongM ?? 0);
      return !passed;
    });
    now.current.busy = false;
    if (taken) setFound({ line: way.line, ways: [{ ...wayBack(before, way), minutes: 0 - way.minutes || 0 }] });
    else if (passed) setRefused('passed');
    else if (taken === false) setRefused('stayed');
  }, []);

  return { ways, refused, choose };
}
