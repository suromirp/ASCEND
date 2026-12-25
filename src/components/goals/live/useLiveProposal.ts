import { useCallback, useEffect, useRef, useState } from 'react';
import { withTimeout } from '../../../utils/withTimeout';

export interface LiveProposal<T> {
  /** The last one that was worked out; it stays on screen while the next one is made. */
  value: T | undefined;
  /** `value` belongs to what is chosen now. Only then may it be accepted. */
  fresh: boolean;
  /** What went wrong with the choices of now. */
  problem: string | undefined;
  again: () => void;
}

/**
 * Works a proposal out again whenever `key` changes. One at a time: while one runs only the last choice waits, and an
 * outcome that is no longer asked for is dropped. Without a key there is nothing to work out.
 */
export function useLiveProposal<T>(key: string | undefined, make: () => Promise<T>, limit: { ms: number; note: string }): LiveProposal<T> {
  const [done, setDone] = useState<{ key: string; value: T } | undefined>();
  const [failed, setFailed] = useState<{ key: string; problem: string } | undefined>();
  const [round, setRound] = useState(0);
  const wanted = useRef({ key, make });
  const running = useRef(false);
  const alive = useRef(true);
  const { ms, note } = limit;
  const asked = key === undefined ? undefined : `${round} ${key}`;
  useEffect(() => { wanted.current = { key: asked, make }; });
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (asked === undefined || running.current) return;
    running.current = true;
    void (async () => {
      let last: string | undefined;
      while (alive.current && wanted.current.key !== undefined && wanted.current.key !== last) {
        const now = wanted.current.key;
        last = now;
        try {
          const value = await withTimeout(wanted.current.make(), ms, note);
          if (alive.current && wanted.current.key === now) { setDone({ key: now, value }); setFailed(undefined); }
        } catch (err) {
          if (alive.current && wanted.current.key === now) setFailed({ key: now, problem: err instanceof Error ? err.message : note });
        }
      }
      running.current = false;
    })();
  }, [asked, ms, note]);
  const again = useCallback(() => setRound((n) => n + 1), []);
  return { value: done?.value, fresh: asked !== undefined && done?.key === asked, problem: failed && failed.key === asked ? failed.problem : undefined, again };
}
