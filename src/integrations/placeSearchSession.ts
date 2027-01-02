// Searching a place or an address by name: after a pause in typing the search goes out, with one time limit and a visible
// outcome. PDOK knows the Netherlands to the house number, Photon the rest of the world, summits and nature. A new word
// or closing stops the running request, and after closing nothing goes out any more. Without React, so that the tests
// set the clock.

import { searchPdok } from './pdok';
import { searchPhoton } from './photon';
import { PLACE_SEARCH_LIMIT_MS, PLACE_SEARCH_MAX, PLACE_FAILED_LINE, PLACE_SEARCH_PAUSE_MS, answersTerm, hasNumber, placeQuery, rankFound, searchTerm, type FoundPlace, type PlaceSearchView } from '../engine/route/placeSearch';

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

/** One service did not answer and the other found nothing: no results, but no "nothing found" either. */
export class PlaceSearchFailed extends Error {}

/** With hits of the first in hand the second gets this much longer, so a slow service never costs you those hits. */
export const SECOND_EXTRA_MS = 2500;

/**
 * An address (a number in the text) goes to the second service only when no hit of the first holds every word; a name goes to both
 * at once, or a summit named like a street never shows. One failing service leaves the hits of the other.
 */
export async function searchBoth(term: string, signal: AbortSignal, first: Source, second: Source): Promise<FoundPlace[]> {
  const address = hasNumber(term);
  // Caught at once, so a failure while the first still runs is never an unhandled one.
  const ask = (source: Source) => source(term, signal).catch(() => undefined);
  const early = address ? undefined : ask(second);
  const found = await ask(first);
  if (signal.aborted || (address && found && answersTerm(term, found))) return rankFound(term, found ?? []);
  const late = early ?? ask(second);
  const more = found && found.length > 0 ? await Promise.race([late, new Promise<undefined>((done) => { setTimeout(() => done(undefined), SECOND_EXTRA_MS); })]) : await late;
  const all = [...(found ?? []), ...(more ?? [])];
  if (all.length === 0 && (!found || !more) && !signal.aborted) throw new PlaceSearchFailed();
  return rankFound(term, all);
}

const defaultSearch: Source = (term, signal) => searchBoth(term, signal, (t, s) => searchPdok(t, { signal: s }), (t, s) => searchPhoton(t, { signal: s }));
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
      () => {
        if (stop.signal.aborted) return;
        clearTimeout(limit);
        running = undefined;
        show({ kind: 'error', message: PLACE_FAILED_LINE });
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
