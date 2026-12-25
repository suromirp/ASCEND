import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPlaceSearch, PlaceSearchFailed, searchInTurn } from './placeSearchSession';
import { OpenMeteoError } from './openMeteo';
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
  it('a network error counts as offline, another error says its own line', async () => {
    const t = setup(async () => { throw new OpenMeteoError('network', 'x'); });
    t.s.type('Heuvelrug');
    await vi.advanceTimersByTimeAsync(PLACE_SEARCH_PAUSE_MS);
    expect(t.last()).toEqual({ kind: 'offline' });
    const u = setup(async () => { throw new OpenMeteoError('server', 'Open-Meteo heeft een storing.'); });
    u.s.type('Heuvelrug');
    await vi.advanceTimersByTimeAsync(PLACE_SEARCH_PAUSE_MS);
    expect(u.last()).toEqual({ kind: 'error', message: 'Open-Meteo heeft een storing.' });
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

describe('searchInTurn: first Open-Meteo, then Photon', () => {
  const top: FoundPlace = { name: 'Verzonnen Kop', lat: 47.1, lon: 9.5, kind: 'peak', country: 'Fantasia' };
  const live = () => new AbortController().signal;
  it('the first finds three or more: the second is not asked', async () => {
    const second = vi.fn(async () => [top]);
    const three = [hit('Plek 1'), hit('Plek 2'), hit('Plek 3')];
    expect(await searchInTurn('Plek', live(), async () => three, second)).toEqual(three);
    expect(second).not.toHaveBeenCalled();
  });
  it('a village from the first and a peak with the same name from the second: both, the village first', async () => {
    const village: FoundPlace = { name: 'Verzonnen Kop', lat: 52, lon: 5, kind: 'place', country: 'Nederland' };
    expect(await searchInTurn('Verzonnen Kop', live(), async () => [village], async () => [top])).toEqual([village, top]);
  });
  it('the same place from both sources appears once, the one from the first', async () => {
    const same: FoundPlace = { name: 'Verzonnen Kop', lat: 47.1, lon: 9.5, kind: 'place' };
    expect(await searchInTurn('Verzonnen Kop', live(), async () => [same], async () => [{ ...top, lat: 47.1015 }])).toEqual([same]);
  });
  it('the first empty and the second finds something: the hits of the second, duplicates once', async () => {
    const second = vi.fn(async () => [top, { ...top, name: 'Verzonnen Kop (punt)' }]);
    expect(await searchInTurn('Verzonnen Kop', live(), async () => [], second)).toEqual([top]);
    expect(second).toHaveBeenCalledWith('Verzonnen Kop', expect.anything());
  });
  it('both empty: nothing', async () => {
    expect(await searchInTurn('Xyzzy', live(), async () => [], async () => [])).toEqual([]);
  });
  it('the second fails and the first found nothing: failed, not a no', async () => {
    await expect(searchInTurn('Xyzzy', live(), async () => [], async () => { throw new Error('photon: 503'); })).rejects.toBeInstanceOf(PlaceSearchFailed);
  });
  it('the second fails and the first found something: those hits stay', async () => {
    expect(await searchInTurn('Heuvelrug', live(), async () => [hit('Heuvelrug')], async () => { throw new Error('photon: 503'); })).toEqual([hit('Heuvelrug')]);
  });
  it('the first fails: its error is the outcome and the second is not asked', async () => {
    const second = vi.fn(async () => [top]);
    await expect(searchInTurn('Xyzzy', live(), async () => { throw new OpenMeteoError('server', 'x'); }, second)).rejects.toBeInstanceOf(OpenMeteoError);
    expect(second).not.toHaveBeenCalled();
  });
  it('stopped during the first: no more call to the second', async () => {
    const stop = new AbortController();
    const second = vi.fn(async () => [top]);
    await searchInTurn('Xyzzy', stop.signal, async () => { stop.abort(); return []; }, second);
    expect(second).not.toHaveBeenCalled();
  });
});

describe('createPlaceSearch with two sources', () => {
  const top: FoundPlace = { name: 'Verzonnen Kop', lat: 47.1, lon: 9.5, kind: 'peak', country: 'Fantasia' };
  it('an address with a comma: only the part before it goes to the service, the field keeps the whole text', async () => {
    const t = setup(async () => [top]);
    t.s.type('Verzonnen Kop, Bergweg 1, 1234 AB Fopdorp');
    await vi.advanceTimersByTimeAsync(PLACE_SEARCH_PAUSE_MS);
    expect(t.search.mock.calls[0][0]).toBe('Verzonnen Kop');
    expect(t.last()).toEqual({ kind: 'results', query: 'Verzonnen Kop, Bergweg 1, 1234 AB Fopdorp', results: [top] });
  });
  it('the second source hangs: after the one limit of 8 s Zoeken duurde te lang, and its query is stopped', async () => {
    let photonSignal: AbortSignal | undefined;
    const t = setup((q, s) => searchInTurn(q, s, async () => [], (_q, s2) => { photonSignal = s2; return new Promise(() => undefined); }));
    t.s.type('Verzonnen Kop');
    await vi.advanceTimersByTimeAsync(PLACE_SEARCH_PAUSE_MS + PLACE_SEARCH_LIMIT_MS - 1);
    expect(t.last()).toEqual({ kind: 'busy', query: 'Verzonnen Kop' });
    await vi.advanceTimersByTimeAsync(1);
    expect(t.last()).toEqual({ kind: 'timeout' });
    expect(photonSignal?.aborted).toBe(true);
  });
  it('the second source gives an error and the first found nothing: Zoeken lukte niet', async () => {
    const t = setup((q, s) => searchInTurn(q, s, async () => [], async () => { throw new TypeError('Failed to fetch'); }));
    t.s.type('Verzonnen Kop');
    await vi.advanceTimersByTimeAsync(PLACE_SEARCH_PAUSE_MS);
    expect(t.last()).toEqual({ kind: 'error', message: PLACE_FAILED_LINE });
  });
});
