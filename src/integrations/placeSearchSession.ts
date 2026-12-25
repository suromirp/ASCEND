// Searching a place by name in the sheet Nieuwe plek: after a pause in typing one request goes out, with a time limit
// and a visible outcome. Open-Meteo first; when it finds too few places, Photon too, within the same limit. A new word
// or closing stops the running request, and after closing nothing goes out any more. Without React, so that the tests
// set the clock.

import { OpenMeteoError, openMeteoErrorMessage, searchPlaces } from './openMeteo';
import { searchPhoton } from './photon';
import { PLACE_SEARCH_LIMIT_MS, PLACE_SEARCH_MAX, PLACE_FAILED_LINE, PLACE_SEARCH_PAUSE_MS, SECOND_SOURCE_BELOW, mergeFound, placeQuery, searchTerm, type FoundPlace, type PlaceSearchView } from '../engine/route/placeSearch';

export interface PlaceSearchDeps {
  search?: (query: string, signal: AbortSignal) => Promise<FoundPlace[]>;
  online?: () => boolean;
  pauseMs?: number;
  limitMs?: number;
}

export interface PlaceSearchSession {
  /** Every keystroke; searches only after the pause. */
  type: (raw: string) => void;
  /** The search key of the keyboard: at once, without the pause. */
  submit: () => void;
  /** The sheet closes: no request any more. */
  close: () => void;
}

type Source = (term: string, signal: AbortSignal) => Promise<FoundPlace[]>;

/** The first service found nothing and the second failed: no results, but no "nothing found" either. */
export class PlaceSearchFailed extends Error {}

/**
 * An error of the first source is the outcome. When it gives too few results, those of the second come after them, the
 * same place once. When the second fails, the results of the first stay; if there were none, the search failed. After
 * stopping no request goes out.
 */
export async function searchInTurn(term: string, signal: AbortSignal, first: Source, second: Source): Promise<FoundPlace[]> {
  const found = await first(term, signal);
  if (found.length >= SECOND_SOURCE_BELOW || signal.aborted) return found;
  let more: FoundPlace[];
  try {
    more = await second(term, signal);
  } catch {
    if (found.length > 0 || signal.aborted) return found;
    throw new PlaceSearchFailed();
  }
  return mergeFound(found, more);
}

// Open-Meteo does not give the kind; its results are called Plaats, so that a mixed list is right.
const defaultSearch: Source = (term, signal) =>
  searchInTurn(
    term,
    signal,
    async (t, s) => (await searchPlaces(t, { signal: s })).map((p): FoundPlace => ({ ...p, kind: 'place' })),
    (t, s) => searchPhoton(t, { signal: s }),
  );
const defaultOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;

export function createPlaceSearch(onView: (view: PlaceSearchView) => void, deps: PlaceSearchDeps = {}): PlaceSearchSession {
  const search = deps.search ?? defaultSearch;
  const online = deps.online ?? defaultOnline;
  const pauseMs = deps.pauseMs ?? PLACE_SEARCH_PAUSE_MS;
  const limitMs = deps.limitMs ?? PLACE_SEARCH_LIMIT_MS;
  let closed = false;
  let text = '';
  let pause: ReturnType<typeof setTimeout> | undefined;
  let running: { stop: AbortController; limit: ReturnType<typeof setTimeout> } | undefined;

  const show = (view: PlaceSearchView) => {
    if (!closed) onView(view);
  };

  function stopRunning() {
    if (pause !== undefined) clearTimeout(pause);
    pause = undefined;
    if (running) {
      clearTimeout(running.limit);
      running.stop.abort();
      running = undefined;
    }
  }

  function run() {
    pause = undefined;
    if (closed) return;
    const query = text.trim();
    if (placeQuery(query) !== 'ok') return;
    if (!online()) {
      show({ kind: 'offline' });
      return;
    }
    const stop = new AbortController();
    const limit = setTimeout(() => {
      stop.abort();
      if (running?.stop === stop) running = undefined;
      show({ kind: 'timeout' });
    }, limitMs);
    running = { stop, limit };
    show({ kind: 'busy', query });
    search(searchTerm(query), stop.signal).then(
      (found) => {
        if (stop.signal.aborted) return;
        clearTimeout(limit);
        running = undefined;
        show(found.length === 0 ? { kind: 'none', query } : { kind: 'results', query, results: found.slice(0, PLACE_SEARCH_MAX) });
      },
      (err: unknown) => {
        if (stop.signal.aborted) return;
        clearTimeout(limit);
        running = undefined;
        if (err instanceof PlaceSearchFailed) show({ kind: 'error', message: PLACE_FAILED_LINE });
        else if (err instanceof OpenMeteoError && err.kind === 'network') show({ kind: 'offline' });
        else show({ kind: 'error', message: openMeteoErrorMessage(err) });
      },
    );
  }

  return {
    type(raw) {
      if (closed) return;
      text = raw;
      stopRunning();
      const q = placeQuery(raw);
      if (q === 'empty') return show({ kind: 'idle' });
      if (q === 'short') return show({ kind: 'short' });
      pause = setTimeout(run, pauseMs);
    },
    submit() {
      if (closed) return;
      stopRunning();
      run();
    },
    close() {
      closed = true;
      stopRunning();
    },
  };
}
