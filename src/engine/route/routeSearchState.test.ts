import { describe, expect, it } from 'vitest';
import type { RouteProposal } from '../../models/route';
import type { RoutePlans } from './planner/planInput';
import { NO_ADJUST, type LoopAdjust } from './routeAdjust';
import { INITIAL_SEARCH_STATE, MEMORY_SIZE, answerFor, currentAdjust, failLineFor, needsSearch, pendingStale, searchKey, searchReducer, type SearchEvent, type SearchState } from './routeSearchState';

// Made-up loops: only the shape matters.
const loop = (distanceM: number): RouteProposal => ({ style: 'adventure', source: 'brouter', points: [{ lat: 52.1, lon: 5.9 }, { lat: 52.11, lon: 5.9 }], distanceM, ascentM: 40, repeatedShare: 0 });
const plans = (km: number, adventureOk = true): RoutePlans => ({
  adventure: adventureOk ? { ok: true, proposal: loop(km * 1000) } : { ok: false, reason: 'nothing' },
  simple: { ok: true, proposal: { ...loop(km * 1000), style: 'simple' } },
});

const BASE = '52.1|5.9|10|40';
const KB = '0|52.1|5.9';
const LONGER: LoopAdjust = { ...NO_ADJUST, deltaKm: 1 };
const K0 = searchKey(KB, NO_ADJUST);
const K1 = searchKey(KB, LONGER);

const run = (events: SearchEvent[], from: SearchState = INITIAL_SEARCH_STATE) => events.reduce(searchReducer, from);
// The training's loop is there.
const ready = run([{ type: 'answer', key: K0, answer: { kind: 'plans', plans: plans(10) }, currentKey: K0 }]);
const longer = (s: SearchState) => run([{ type: 'adjust', base: BASE, attempt: 0, keyBase: KB, next: LONGER, action: 'longer', style: 'adventure' }], s);

describe('never search for a key that already exists', () => {
  it('a successful answer is in memory: no new search for that key', () => {
    expect(needsSearch(ready, K0)).toBe(false);
  });
  it('a failed answer (no network) for the current key: not again by itself either', () => {
    const s = run([{ type: 'answer', key: K0, answer: { kind: 'offline' }, currentKey: K0 }]);
    expect(answerFor(s, K0)).toEqual({ kind: 'offline' });
    expect(needsSearch(s, K0)).toBe(false);
    // Searching again is a new attempt, so a new key.
    expect(needsSearch(s, searchKey('1|52.1|5.9', NO_ADJUST))).toBe(true);
  });
});

describe('an adjustment that fails', () => {
  it('offline: back to the loop there was, with the line; the old key does not search again', () => {
    const s = run([{ type: 'answer', key: K1, answer: { kind: 'offline' }, currentKey: K1 }], longer(ready));
    expect(currentAdjust(s, BASE)).toEqual(NO_ADJUST);
    // The line belongs to the loop that is back; another attempt silences it.
    expect(failLineFor(s, searchKey('1|52.1|5.9', NO_ADJUST))).toBe('');
    expect(failLineFor(s, K0)).toBe('Zonder netwerk kan de route niet bijgestuurd worden. De route blijft zoals hij was.');
    expect(needsSearch(s, K0)).toBe(false);
    expect(answerFor(s, K0)).toEqual({ kind: 'plans', plans: plans(10) });
  });

  it('time-out, and the answer that still arrives after it: does not count, the loop stays the old one', () => {
    const back = run([{ type: 'answer', key: K1, answer: { kind: 'timeout' }, currentKey: K1 }], longer(ready));
    expect(back.failLine).toBe('De routeplanner antwoordde niet op tijd. De route blijft zoals hij was.');
    // After the fallback K0 applies again; a late answer changes nothing.
    const late = run([
      { type: 'answer', key: K1, answer: { kind: 'plans', plans: plans(8.4) }, currentKey: K0 },
      { type: 'answer', key: 'oud', answer: { kind: 'timeout' }, currentKey: K0 },
    ], back);
    expect(late).toEqual(back);
    expect(answerFor(late, K0)).toEqual({ kind: 'plans', plans: plans(10) });
  });

  it('the only path: the adjusted loop did not arrive, back with the line', () => {
    const avoid: LoopAdjust = { ...NO_ADJUST, avoid: [{ lat: 52.105, lon: 5.9, radiusM: 100 }] };
    const KA = searchKey(KB, avoid);
    const s = run([
      { type: 'adjust', base: BASE, attempt: 0, keyBase: KB, next: avoid, action: 'avoid', style: 'adventure' },
      { type: 'answer', key: KA, answer: { kind: 'plans', plans: plans(10, false) }, currentKey: KA },
    ], ready);
    expect(currentAdjust(s, BASE)).toEqual(NO_ADJUST);
    expect(s.failLine).toBe('Om dit stuk ligt geen andere weg. De route blijft zoals hij was.');
    // A failed adjustment leaves nothing in memory.
    expect(needsSearch(s, KA)).toBe(true);
  });

  it('a second tap after an error really searches again, and if it succeeds it stays', () => {
    const failed = run([{ type: 'answer', key: K1, answer: { kind: 'offline' }, currentKey: K1 }], longer(ready));
    const again = longer(failed);
    expect(again.failLine).toBe('');
    expect(needsSearch(again, K1)).toBe(true);
    const ok = run([{ type: 'answer', key: K1, answer: { kind: 'plans', plans: plans(11) }, currentKey: K1 }], again);
    expect(currentAdjust(ok, BASE)).toEqual(LONGER);
    expect(ok.pending).toBeUndefined();
    expect(needsSearch(ok, K1)).toBe(false);
  });

  it('an adjustment that succeeded before is there again at once, without a search', () => {
    const ok = run([{ type: 'answer', key: K1, answer: { kind: 'plans', plans: plans(11) }, currentKey: K1 }], longer(ready));
    const back = run([{ type: 'reset', base: BASE }], ok);
    const again = longer(back);
    expect(again.pending).toBeUndefined();
    expect(currentAdjust(again, BASE)).toEqual(LONGER);
  });
});

describe('another start point during searching', () => {
  it('the adjustment lapses without a line; at that start point what applied before applies again', () => {
    const s = longer(ready);
    expect(pendingStale(s, BASE, 0)).toBe(false);
    expect(pendingStale(s, 'ander|punt', 0)).toBe(true);
    expect(pendingStale(s, BASE, 1)).toBe(true);
    const dropped = run([{ type: 'drop' }], s);
    expect(dropped.pending).toBeUndefined();
    expect(dropped.failLine).toBe('');
    expect(currentAdjust(dropped, BASE)).toEqual(NO_ADJUST);
    // At a new start point everything begins with the training.
    expect(currentAdjust(dropped, 'ander|punt')).toEqual(NO_ADJUST);
  });
});

describe('the answer of the training and a second tap', () => {
  it('after five times Langer the loop of the training is still there: Terug naar het voorstel does not search again', () => {
    let s = ready;
    for (let d = 1; d <= MEMORY_SIZE + 1; d++) {
      const next: LoopAdjust = { ...NO_ADJUST, deltaKm: d };
      s = run([
        { type: 'adjust', base: BASE, attempt: 0, keyBase: KB, next, action: 'longer', style: 'adventure' },
        { type: 'answer', key: searchKey(KB, next), answer: { kind: 'plans', plans: plans(10 + d) }, currentKey: searchKey(KB, next) },
      ], s);
    }
    expect(s.memory.length).toBeLessThanOrEqual(MEMORY_SIZE);
    const back = run([{ type: 'reset', base: BASE }], s);
    expect(needsSearch(back, K0)).toBe(false);
  });

  it('a second tap while the first is still searching: if it fails, back to what applied before the first', () => {
    const LONGER2: LoopAdjust = { ...NO_ADJUST, deltaKm: 2 };
    const K2 = searchKey(KB, LONGER2);
    const s = run([
      { type: 'adjust', base: BASE, attempt: 0, keyBase: KB, next: LONGER, action: 'longer', style: 'adventure' },
      { type: 'adjust', base: BASE, attempt: 0, keyBase: KB, next: LONGER2, action: 'longer', style: 'adventure' },
      { type: 'answer', key: K2, answer: { kind: 'offline' }, currentKey: K2 },
    ], ready);
    expect(currentAdjust(s, BASE)).toEqual(NO_ADJUST);
    expect(failLineFor(s, K0)).toBe('Zonder netwerk kan de route niet bijgestuurd worden. De route blijft zoals hij was.');
  });

  it('another start after a failed adjustment: the line is not under the other loop', () => {
    const failed = run([{ type: 'answer', key: K1, answer: { kind: 'offline' }, currentKey: K1 }], longer(ready));
    expect(failLineFor(failed, searchKey('0|52.2|5.8', NO_ADJUST))).toBe('');
  });
});
