// Your own places, with the places for the whole country behind them, for the page and the place advice.
// Local, and once per page load until your own places change.

import { useEffect, useState } from 'react';
import { loadOpenHomes, loadOpenPlaces, type OpenHomesFile, type OpenPlacesFile } from '../../data/openPlaces/load';
import type { TrainingSpot } from '../../data/trainingSpots';
import { loadOwnSpots, subscribeOwnSpots, type OwnSpots } from '../../storage/route/ownSpots';
import { openSpots, withOpenSpots } from '../../engine/route/openPlaces';

// After this the advice goes on with what there is, so nothing waits for the file.
const LIMIT_MS = 5_000;

export interface GuideSpots {
  spots: readonly TrainingSpot[];
  /** Undefined as long as they have not been read. */
  own?: readonly TrainingSpot[];
  /** Stored places of your own that this version cannot show. */
  ownUnreadable: number;
  status: 'loading' | 'ready' | 'failed';
}

const LOADING: GuideSpots = { spots: [], ownUnreadable: 0, status: 'loading' };
let ready: GuideSpots | undefined;
// Goes up with every change, so that a read that started before it is never kept.
let version = 0;
subscribeOwnSpots(() => { ready = undefined; version++; });

// Your own places first.
function guideOf(mine: OwnSpots | undefined, open?: OpenPlacesFile): GuideSpots {
  const own = mine?.spots;
  return { ...(own ? { own } : {}), ownUnreadable: mine?.unreadable ?? 0, spots: withOpenSpots(own ?? [], open ? openSpots(open) : []), status: own && open ? 'ready' : 'failed' };
}

export function useGuideSpots(on = true): GuideSpots {
  const [state, setState] = useState<GuideSpots>(ready ?? LOADING);
  useEffect(() => {
    if (!on) return;
    let stopRead: (() => void) | undefined;
    const read = () => {
      stopRead?.();
      if (ready) return setState(ready);
      const started = version;
      let own: OwnSpots | undefined;
      let open: OpenPlacesFile | undefined;
      let live = true;
      // Shows what is there; whatever still comes in later is added then.
      const timer = setTimeout(() => { if (live) setState(guideOf(own, open)); }, LIMIT_MS);
      stopRead = () => { live = false; clearTimeout(timer); };
      void Promise.allSettled([
        loadOwnSpots().then((x) => { own = x; }),
        loadOpenPlaces().then((x) => { open = x; }),
      ]).then(() => {
        clearTimeout(timer);
        const next = guideOf(own, open);
        if (next.status === 'ready' && started === version) ready = next;
        if (live) setState(next);
      });
    };
    read();
    const stop = subscribeOwnSpots(read);
    return () => { stopRead?.(); stop(); };
  }, [on]);
  return state;
}

/** The towns to search for a home, only for the page. */
export function useOpenHomes(): { homes?: OpenHomesFile; failed: boolean } {
  const [state, setState] = useState<{ homes?: OpenHomesFile; failed: boolean }>({ failed: false });
  useEffect(() => {
    let mounted = true;
    const fail = () => { if (mounted) setState({ failed: true }); };
    const timer = setTimeout(fail, LIMIT_MS);
    loadOpenHomes()
      .then((homes) => { if (mounted) setState({ homes, failed: false }); }, fail)
      .finally(() => clearTimeout(timer));
    return () => { mounted = false; clearTimeout(timer); };
  }, []);
  return state;
}
