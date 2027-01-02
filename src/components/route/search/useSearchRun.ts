// Runs the search for one key: from the loops kept for this place without a call, else at the services. While it runs it
// holds what is already known: the step, the first loop and what the map can show in the meantime.

import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type RefObject } from 'react';
import { findRoutes, type RouteSearchDeps, type RouteSearchStep, type RouteSketch } from '../../../storage/route/routeProposal';
import { dropSearch, keepSearch, rememberedPlans, searchesAwake, wakeSearches } from '../../../storage/route/searchMemory';
import type { SearchEvent } from '../../../engine/route/routeSearchState';
import { takeBetter } from '../../../engine/route/earlyLoop';
import type { RoutePlans } from '../../../engine/route/planner/planInput';
import type { RoutePoint, RouteStyle, RouteTarget } from '../../../models/route';
import { loadMapLibre } from '../../../integrations/mapLibre';
import { withTimeout } from '../../../utils/withTimeout';

// Reading the kept loops may not hold up a search.
const WAKE_LIMIT_MS = 1_500;

export interface SearchRunInput {
  // Whether this key may be searched now.
  may: boolean;
  key: string;
  keyNow: RefObject<string>;
  dispatch: Dispatch<SearchEvent>;
  // A new attempt is a tap on "Opnieuw": then nothing earlier counts.
  attempt: number;
  // Which start you chose. A retry belongs to it: another choice is a normal search again.
  choice: string;
  // Everything about the question but the start point.
  question: string;
  lat: number | undefined;
  lon: number | undefined;
  exactLat: number | undefined;
  exactLon: number | undefined;
  terrainLat: number | undefined;
  terrainLon: number | undefined;
  target: RouteTarget;
  named: RouteStyle;
  // You did something with the loop on the screen: it stays, and a better one is only offered.
  held: boolean;
  options: Pick<RouteSearchDeps, 'loop' | 'avoid' | 'avoidBigRoads' | 'accept' | 'ownKind' | 'hillKind'>;
}

interface Running {
  key: string;
  step?: RouteSearchStep;
  plans?: RoutePlans;
  sketch?: RouteSketch;
  // The better loop took the place of the first one.
  swapped?: true;
}

export function useSearchRun(i: SearchRunInput) {
  const { key, attempt, choice, question, lat, lon, exactLat, exactLon, terrainLat, terrainLon, target } = i;
  // The loops kept from earlier days are read first, so a place you know opens without a call. It has a time limit.
  const [awake, setAwake] = useState(searchesAwake);
  useEffect(() => {
    let here = true;
    if (!awake) void withTimeout(wakeSearches(), WAKE_LIMIT_MS).catch(() => undefined).then(() => here && setAwake(true));
    return () => {
      here = false;
    };
  }, [awake]);
  const may = i.may && awake;
  const [running, setRunning] = useState<Running>({ key: '' });
  // What may change without a new search.
  const latest = useRef(i);
  useEffect(() => {
    latest.current = i;
  });
  const exact = exactLat !== undefined && exactLon !== undefined ? { lat: exactLat, lon: exactLon } : undefined;
  const at: RoutePoint | undefined = exact ?? (lat !== undefined && lon !== undefined ? { lat, lon } : undefined);
  // "Opnieuw" skips the memory for the search it asks again, and only for that one.
  const [retried, setRetried] = useState<{ attempt: number; choice: string; key?: string }>({ attempt: 0, choice });
  if (retried.attempt !== attempt) setRetried({ attempt, choice });
  // Another choice before the retried search started, for example after the position did not come: the retry is spent.
  else if (attempt > 0 && retried.key === undefined && retried.choice !== choice) setRetried({ ...retried, key: '' });
  else if (attempt > 0 && may && retried.key === undefined) setRetried({ ...retried, key });
  const again = attempt > 0 && (retried.attempt !== attempt || (retried.key === undefined ? retried.choice === choice : retried.key === key));
  const known = may && !again && at ? rememberedPlans(question, at) : undefined;
  // For the search effect, which starts on the key alone.
  const anew = useRef<RoutePoint | undefined>(undefined);
  // Once per search: coming back to it must not drop the fresh answer.
  const dropped = useRef('');
  useEffect(() => {
    anew.current = again ? at : undefined;
  });

  // Before the paint, so loops you have seen are there at once.
  useLayoutEffect(() => {
    if (known) latest.current.dispatch({ type: 'answer', key, answer: { kind: 'plans', plans: known }, currentKey: key });
  }, [known, key]);

  const search = may && !known;
  useEffect(() => {
    if (!search || lat === undefined || lon === undefined) return;
    const stop = new AbortController();
    let answered = false;
    // A search asked anew replaces what was kept for this place, also when its answer is not worth keeping.
    if (anew.current && dropped.current !== key) {
      dropped.current = key;
      dropSearch(latest.current.question, anew.current);
    }
    // Preload the map code so the map is there with the loops. The map reports errors itself.
    void loadMapLibre().catch(() => undefined);
    const tell = (news: Omit<Running, 'key'>) => {
      if (!stop.signal.aborted) setRunning((now) => (now.key === key ? { ...now, ...news, sketch: { ...now.sketch, ...news.sketch } } : { key, ...news }));
    };
    const { options, named } = latest.current;
    const from = exactLat !== undefined && exactLon !== undefined ? { lat: exactLat, lon: exactLon } : undefined;
    const terrainAt = terrainLat !== undefined && terrainLon !== undefined ? { lat: terrainLat, lon: terrainLon } : undefined;
    // findRoutes has its own time limit and never throws, so the searching state cannot get stuck.
    void findRoutes({ lat, lon }, target, { ...options, signal: stop.signal, terrainAt, named, onStep: (step) => tell({ step }), onPartial: (plans) => tell({ plans }), onSketch: (sketch) => tell({ sketch }) }, from).then((result) => {
      if (stop.signal.aborted) return;
      answered = true;
      let answer = result;
      if (result.kind === 'plans') {
        // A next visit has nothing on the screen yet, so it opens on the best one.
        const best = takeBetter(result.plans);
        keepSearch(latest.current.question, from ?? { lat, lon }, best);
        if (best !== result.plans && !latest.current.held) {
          answer = { kind: 'plans', plans: best };
          tell({ swapped: true });
        }
      }
      latest.current.dispatch({ type: 'answer', key, answer, currentKey: latest.current.keyNow.current ?? key });
    });
    // Closing the panel or starting a new search sends no more calls for this one.
    return () => {
      stop.abort();
      // What an abandoned search had shown is not kept for a later one with the same key.
      if (!answered) setRunning((now) => (now.key === key ? { key: '' } : now));
    };
    // The key contains the point, the training and the options.
  }, [search, lat, lon, exactLat, exactLon, terrainLat, terrainLon, target, key]);

  return running.key === key ? running : { key };
}
