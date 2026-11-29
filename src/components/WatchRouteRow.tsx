// ASCEND: Bewaar deze route in het blad van een gedane loop buiten (I-210, besluit
// docs/beslissingen/2026-11-29-route-uit-horlogeloop.md). Pas na een tik haalt storage/watchRoute.ts het spoor van
// deze ene loop bij de bron en bewaart alleen de route bij de plek waar hij begint. Zonder tik geen aanroep; een
// loop waarvan het toestel weet dat hij geen spoor heeft, krijgt geen rij. Elke tik heeft een grens en een regel.

import { useEffect, useRef, useState } from 'react';
import type { SessionLog } from '../models/training';
import { keepWatchRoute, watchRouteOffered, WATCH_TRACK_LIMIT_MS } from '../storage/watchRoute';
import { watchRouteLine, type WatchRouteOutcome } from '../engine/placeRoutes';
import { withTimeout } from '../utils/withTimeout';
import { TextButton } from './TextButton';

// Het spoor (15 s) plus het bewaren op dit toestel.
const KEEP_LIMIT_MS = WATCH_TRACK_LIMIT_MS + 5_000;
export const WATCH_ROUTE_BUSY = 'Je spoor ophalen…';

export function WatchRouteRow({ log }: { log: SessionLog }) {
  const [offered, setOffered] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<WatchRouteOutcome | undefined>();
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    let live = true;
    void watchRouteOffered(log).then((ok) => {
      if (live) setOffered(ok);
    });
    return () => {
      live = false;
      mounted.current = false;
    };
  }, [log]);

  if (!offered) return null;

  async function keep(asPlace: boolean) {
    if (busy) return;
    setBusy(true);
    setOutcome(undefined);
    const result = await withTimeout(keepWatchRoute(log, { asPlace }), KEEP_LIMIT_MS).catch((): WatchRouteOutcome => ({ kind: 'failed' }));
    if (!mounted.current) return;
    setOutcome(result);
    setBusy(false);
  }

  const done = outcome && (outcome.kind === 'new' || outcome.kind === 'same' || outcome.kind === 'placed');
  const line = busy ? WATCH_ROUTE_BUSY : watchRouteLine(outcome);
  return (
    <div className="mt-3 flex flex-col gap-1">
      {!done && (
        <div className="flex flex-wrap gap-x-5">
          {outcome?.kind === 'none'
            ? <TextButton disabled={busy} onClick={() => void keep(true)}>Bewaar als plek</TextButton>
            : outcome?.kind !== 'noTrack' && <TextButton disabled={busy} onClick={() => void keep(false)}>Bewaar deze route</TextButton>}
        </div>
      )}
      {line && <p role="status" className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{line}</p>}
    </div>
  );
}
