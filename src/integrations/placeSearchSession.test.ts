import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPlaceSearch, PlaceSearchFailed, FIRST_LIMIT_MS, SECOND_EXTRA_MS, searchBoth } from './placeSearchSession';
import { PLACE_FAILED_LINE, PLACE_SEARCH_LIMIT_MS, PLACE_SEARCH_MAX, PLACE_SEARCH_PAUSE_MS, type FoundPlace, type PlaceSearchView } from '../engine/route/placeSearch';

const hit = (name: string): FoundPlace => ({ name, lat: 52, lon: 5, region: 'Gelderland', country: 'Nederland' });

function setup(answer: (q: string, signal: AbortSignal) => Promise<FoundPlace[]>, online = true) {
  const views: PlaceSearchView[] = [];
  const search = vi.fn(answer);
  const s = createPlaceSearch((v) => views.push(v), { search, online: () => online });
  return { s, views, search, last: () => views[views.length - 1] };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('createPlaceSearch', () => {
  it('empty search word: no call, nothing to report', async () => {
    const t = setup(async () => [hit('Heuvelrug')]);
    t.s.type('');
    t.s.type('   ');
    t.s.submit();
    await vi.advanceTimersByTimeAsync(PLACE_SEARCH_PAUSE_MS * 3);
    expect(t.search).not.toHaveBeenCalled();
    expect(t.last()).toEqual({ kind: 'idle' });
  });
  it('one letter: no call, but the line', async () => {
    const t = setup(async () => [hit('Heuvelrug')]);
    t.s.type('H');
    await vi.advanceTimersByTimeAsync(PLACE_SEARCH_PAUSE_MS * 3);
    expect(t.search).not.toHaveBeenCalled();
    expect(t.last()).toEqual({ kind: 'short' });
  });
  it('searches after a pause in typing, not per letter', async () => {
    const t = setup(async () => [hit('Heuvelrug')]);
    for (const q of ['He', 'Heu', 'Heuv', 'Heuve']) {
      t.s.type(q);
      await vi.advanceTimersByTimeAsync(PLACE_SEARCH_PAUSE_MS - 100);
    }
    expect(t.search).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(100);
    expect(t.search).toHaveBeenCalledTimes(1);
    expect(t.search.mock.calls[0][0]).toBe('Heuve');
    expect(t.last()).toEqual({ kind: 'results', query: 'Heuve', results: [hit('Heuvelrug')] });
  });
  it('Zoek on the keyboard searches at once; at most eight hits', async () => {
    const t = setup(async () => Array.from({ length: 12 }, (_, i) => hit(`Plek ${i}`)));
    t.s.type('Plek');
    t.s.submit();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.search).toHaveBeenCalledTimes(1);
    const v = t.last();
    expect(v.kind === 'results' && v.results.length).toBe(PLACE_SEARCH_MAX);
  });
  it('no results', async () => {
    const t = setup(async () => []);
    t.s.type('Xyzzy');
    await vi.advanceTimersByTimeAsync(PLACE_SEARCH_PAUSE_MS);
    expect(t.last()).toEqual({ kind: 'none', query: 'Xyzzy' });
  });
  it('offline: no call, the line without network', async () => {
    const t = setup(async () => [hit('Heuvelrug')], false);
    t.s.type('Heuvelrug');
    await vi.advanceTimersByTimeAsync(PLACE_SEARCH_PAUSE_MS);
    expect(t.search).not.toHaveBeenCalled();
    expect(t.last()).toEqual({ kind: 'offline' });
  });
  it('a service that fails: Zoeken lukte niet, never nothing found', async () => {
    const t = setup(async () => { throw new TypeError('Failed to fetch'); });
    t.s.type('Heuvelrug');
    await vi.advanceTimersByTimeAsync(PLACE_SEARCH_PAUSE_MS);
    expect(t.last()).toEqual({ kind: 'error', message: PLACE_FAILED_LINE });
  });
  it('slow service: after the limit Zoeken duurde te lang, the query is stopped and a late answer does not count', async () => {
    let resolve: (r: FoundPlace[]) => void = () => undefined;
    let signal: AbortSignal | undefined;
    const t = setup((_q, s) => { signal = s; return new Promise((r) => { resolve = r; }); });
    t.s.type('Heuvelrug');
    await vi.advanceTimersByTimeAsync(PLACE_SEARCH_PAUSE_MS);
    expect(t.last()).toEqual({ kind: 'busy', query: 'Heuvelrug' });
    await vi.advanceTimersByTimeAsync(PLACE_SEARCH_LIMIT_MS);
    expect(t.last()).toEqual({ kind: 'timeout' });
    expect(signal?.aborted).toBe(true);
    resolve([hit('Heuvelrug')]);
    await vi.advanceTimersByTimeAsync(0);
    expect(t.last()).toEqual({ kind: 'timeout' });
  });
  it('a new word stops the query that was running', async () => {
    const signals: AbortSignal[] = [];
    const t = setup((_q, s) => { signals.push(s); return new Promise(() => undefined); });
    t.s.type('Heuvel');
    await vi.advanceTimersByTimeAsync(PLACE_SEARCH_PAUSE_MS);
    t.s.type('Heuvelrug');
    expect(signals[0].aborted).toBe(true);
  });
  it('closing during the pause: no more calls', async () => {
    const t = setup(async () => [hit('Heuvelrug')]);
    t.s.type('Heuvelrug');
    t.s.close();
    await vi.advanceTimersByTimeAsync(PLACE_SEARCH_LIMIT_MS * 2);
    expect(t.search).not.toHaveBeenCalled();
    t.s.type('Andere');
    t.s.submit();
    await vi.advanceTimersByTimeAsync(PLACE_SEARCH_LIMIT_MS);
    expect(t.search).not.toHaveBeenCalled();
  });
  it('closing while searching: the query stops and no outcome arrives anymore', async () => {
    let signal: AbortSignal | undefined;
    let resolve: (r: FoundPlace[]) => void = () => undefined;
    const t = setup((_q, s) => { signal = s; return new Promise((r) => { resolve = r; }); });
    t.s.type('Heuvelrug');
    await vi.advanceTimersByTimeAsync(PLACE_SEARCH_PAUSE_MS);
    const before = t.views.length;
    t.s.close();
    expect(signal?.aborted).toBe(true);
    resolve([hit('Heuvelrug')]);
    await vi.advanceTimersByTimeAsync(PLACE_SEARCH_LIMIT_MS);
    expect(t.views.length).toBe(before);
    expect(t.search).toHaveBeenCalledTimes(1);
  });
});

describe('searchBoth: PDOK for the Netherlands, Photon for the rest', () => {
  const top: FoundPlace = { name: 'Verzonnen Kop', lat: 47.1, lon: 9.5, kind: 'peak', country: 'Fantasia' };
  const house: FoundPlace = { name: 'Bergweg 1', lat: 52, lon: 5, kind: 'address', region: '1234 AB Fopdorp' };
  const live = () => new AbortController().signal;
  const fails = async () => { throw new Error('503'); };
  it('an address the first knows: the second is not asked', async () => {
    const second = vi.fn(async () => [top]);
    expect(await searchBoth('Bergweg 1, Fopdorp', live(), async () => [house], second)).toEqual([house]);
    expect(second).not.toHaveBeenCalled();
  });
  it('an address the first does not know, or only something like it: the second is asked with the whole text', async () => {
    const abroad: FoundPlace = { name: 'Rue Inventée 1', lat: 50, lon: 4, kind: 'address', region: '1000 Fopville' };
    for (const first of [[], [house]]) {
      const second = vi.fn(async () => [abroad]);
      expect((await searchBoth('Rue Inventée 1, Fopville', live(), async () => first, second))[0]).toEqual(abroad);
      expect(second).toHaveBeenCalledWith('Rue Inventée 1, Fopville', expect.anything());
    }
  });
  it('a name goes to both: a summit named like a street is there', async () => {
    const streets = Array.from({ length: 8 }, (_, i): FoundPlace => ({ name: 'Verzonnen Kop', lat: 51 + i / 10, lon: 5, kind: 'street', region: `Dorp ${i}` }));
    expect((await searchBoth('Verzonnen Kop', live(), async () => streets, async () => [top]))[0]).toEqual(top);
  });
  it('one fails: the hits of the other stay', async () => {
    expect(await searchBoth('Fopdorp', live(), async () => [hit('Fopdorp')], fails)).toEqual([hit('Fopdorp')]);
    expect(await searchBoth('Verzonnen Kop', live(), fails, async () => [top])).toEqual([top]);
    expect(await searchBoth('Bergweg 1', live(), fails, async () => [house])).toEqual([house]);
  });
  it('both empty is nothing; empty beside a failure is failed, not a no', async () => {
    expect(await searchBoth('Xyzzy', live(), async () => [], async () => [])).toEqual([]);
    await expect(searchBoth('Xyzzy', live(), async () => [], fails)).rejects.toBeInstanceOf(PlaceSearchFailed);
    await expect(searchBoth('Xyzzy', live(), fails, async () => [])).rejects.toBeInstanceOf(PlaceSearchFailed);
    await expect(searchBoth('Xyzzy 1', live(), fails, fails)).rejects.toBeInstanceOf(PlaceSearchFailed);
  });
  it('a slow second never costs the hits of the first', async () => {
    const done = vi.fn();
    void searchBoth('Fopdorp', live(), async () => [hit('Fopdorp')], () => new Promise(() => undefined)).then(done);
    await vi.advanceTimersByTimeAsync(SECOND_EXTRA_MS - 1);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenCalledWith([hit('Fopdorp')]);
  });
  it('a first that hangs never costs the hits of the second', async () => {
    const hangs = () => new Promise<FoundPlace[]>(() => undefined);
    for (const term of ['Verzonnen Kop', 'Bergweg 1, Fopdorp']) {
      const done = vi.fn();
      void searchBoth(term, live(), hangs, async () => [top]).then(done);
      await vi.advanceTimersByTimeAsync(FIRST_LIMIT_MS);
      expect(done).toHaveBeenCalledWith([top]);
    }
  });
  it('a late first still counts while the second hangs, within the limit of the whole search', async () => {
    const done = vi.fn();
    const late = () => new Promise<FoundPlace[]>((answer) => { setTimeout(() => answer([house]), FIRST_LIMIT_MS + 2000); });
    void searchBoth('Bergweg 1', live(), late, () => new Promise(() => undefined)).then(done);
    await vi.advanceTimersByTimeAsync(FIRST_LIMIT_MS + 2000);
    expect(done).toHaveBeenCalledWith([house]);
    expect(FIRST_LIMIT_MS + SECOND_EXTRA_MS).toBeLessThan(PLACE_SEARCH_LIMIT_MS);
  });
  it('stopped during the first: no more call to the second', async () => {
    const stop = new AbortController();
    const second = vi.fn(async () => [top]);
    await searchBoth('Bergweg 1', stop.signal, async () => { stop.abort(); return []; }, second);
    expect(second).not.toHaveBeenCalled();
  });
  it('both hang: after the one limit of 8 s Zoeken duurde te lang, and both are stopped', async () => {
    const signals: AbortSignal[] = [];
    const hang = (_q: string, s: AbortSignal) => { signals.push(s); return new Promise<FoundPlace[]>(() => undefined); };
    const t = setup((q, s) => searchBoth(q, s, hang, hang));
    t.s.type('Verzonnen Kop');
    await vi.advanceTimersByTimeAsync(PLACE_SEARCH_PAUSE_MS + PLACE_SEARCH_LIMIT_MS - 1);
    expect(t.last()).toEqual({ kind: 'busy', query: 'Verzonnen Kop' });
    await vi.advanceTimersByTimeAsync(1);
    expect(t.last()).toEqual({ kind: 'timeout' });
    expect(signals.map((s) => s.aborted)).toEqual([true, true]);
  });
});
