// The routes per planned training for a screen: what is known at once, plus a fresh read on opening. Week, Vandaag
// and the Briefing hear the same change.

import { useEffect, useSyncExternalStore } from 'react';
import { loadSessionRoutes, peekSessionRoutes, subscribeSessionRoutes } from '../storage/route/sessionRoutes';
import type { SessionRoute } from '../models/sessionRoute';

const EMPTY: SessionRoute[] = [];

export function useSessionRoutes(): SessionRoute[] {
  const snapshot = () => peekSessionRoutes() ?? EMPTY;
  const routes = useSyncExternalStore(subscribeSessionRoutes, snapshot, snapshot);
  useEffect(() => {
    void loadSessionRoutes();
  }, []);
  return routes;
}
