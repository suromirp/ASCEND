import { useEffect, useLayoutEffect, useState } from 'react';
import { clock } from './forgeWorkoutHelpers';

/** The time, refreshed. Only the part that uses it draws again, so never call it for the whole table. */
export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(clock);
  useEffect(() => {
    const id = window.setInterval(() => setNow(clock()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** The whole seconds left, changing exactly on the second. Looks every second, because a sleeping phone stops timers. */
export function useSecondsLeft(endsAt: number): number {
  const [left, setLeft] = useState(() => secondsTo(endsAt));
  useLayoutEffect(() => {
    let id: number | undefined;
    const tick = () => {
      setLeft(secondsTo(endsAt));
      const ms = endsAt - clock();
      if (ms > 0) id = window.setTimeout(tick, ms % 1000 || 1000);
    };
    tick();
    return () => window.clearTimeout(id);
  }, [endsAt]);
  return left;
}
const secondsTo = (endsAt: number) => Math.max(0, Math.ceil((endsAt - clock()) / 1000));

/** Whether this moment still has to come. Draws again only when it comes. */
export function useStillToCome(endsAt: number | undefined): boolean {
  const [over, setOver] = useState(() => (endsAt !== undefined && endsAt <= clock() ? endsAt : undefined));
  useEffect(() => {
    if (endsAt === undefined) return;
    let id: number | undefined;
    const look = () => {
      const ms = endsAt - clock();
      if (ms <= 0) setOver(endsAt);
      else id = window.setTimeout(look, Math.min(ms, 1000));
    };
    look();
    return () => window.clearTimeout(id);
  }, [endsAt]);
  return endsAt !== undefined && over !== endsAt;
}

/** When the last rest ran out, until you do a set, rest again or skip one. */
export function useRestOver(endsAt: number | undefined, setsDone: number): number | undefined {
  const [over, setOver] = useState<{ endsAt: number; setsDone: number }>();
  useEffect(() => {
    if (endsAt === undefined) return;
    let id: number | undefined;
    const look = () => {
      const ms = endsAt - clock();
      setOver(ms <= 0 ? { endsAt, setsDone } : undefined);
      if (ms > 0) id = window.setTimeout(look, Math.min(ms, 1000));
    };
    look();
    return () => window.clearTimeout(id);
  }, [endsAt, setsDone]);
  return over && over.setsDone === setsDone && (endsAt === undefined || endsAt === over.endsAt) ? over.endsAt : undefined;
}

/** The whole seconds since a moment, changing exactly on the second. */
export function useSecondsSince(from: number): number {
  const [gone, setGone] = useState(() => secondsSince(from));
  useLayoutEffect(() => {
    let id: number | undefined;
    const tick = () => {
      setGone(secondsSince(from));
      id = window.setTimeout(tick, 1000 - ((((clock() - from) % 1000) + 1000) % 1000));
    };
    tick();
    return () => window.clearTimeout(id);
  }, [from]);
  return gone;
}
const secondsSince = (from: number) => Math.max(0, Math.floor((clock() - from) / 1000));
