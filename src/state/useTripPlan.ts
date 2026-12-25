// The stage plan and the arrangement with home as React state: reads both from IndexedDB on opening, applies a
// change on screen at once and then writes it, so typing does not stutter. The rules are in
// engine/route/routePlan.ts.

import { useCallback, useEffect, useRef, useState } from 'react';
import { EMPTY_ROUTE_PLAN, EMPTY_SOLO_PLAN, type RoutePlan, type SoloPlan, type StageChoice } from '../models/routePlan';
import { applyChoice } from '../engine/route/routePlan';
import { RoutePlanRepo, SoloPlanRepo } from '../storage/route/routePlan';

export function useTripPlan() {
  const [plan, setPlan] = useState<RoutePlan>(EMPTY_ROUTE_PLAN);
  const [solo, setSolo] = useState<SoloPlan>(EMPTY_SOLO_PLAN);
  const [loaded, setLoaded] = useState(false);
  // The newest value, so two quick changes build on each other instead of overwriting.
  const planRef = useRef(plan);
  const soloRef = useRef(solo);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([RoutePlanRepo.get(), SoloPlanRepo.get()]).then(([p, s]) => {
      if (cancelled) return;
      planRef.current = p;
      soloRef.current = s;
      setPlan(p);
      setSolo(s);
      setLoaded(true);
    });
    return () => { cancelled = true; };
  }, []);

  const choose = useCallback((stageId: string, patch: Partial<StageChoice>) => {
    const next = applyChoice(planRef.current, stageId, patch);
    planRef.current = next;
    setPlan(next);
    void RoutePlanRepo.set(next);
  }, []);

  const updateSolo = useCallback((patch: Partial<Omit<SoloPlan, 'updatedAt'>>) => {
    const next: SoloPlan = { ...soloRef.current, ...patch, updatedAt: new Date().toISOString() };
    soloRef.current = next;
    setSolo(next);
    void SoloPlanRepo.set(next);
  }, []);

  return { plan, solo, loaded, choose, updateSolo };
}
