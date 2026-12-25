// The map centre without a loop and the state of the question. Made-up points.
import { describe, expect, it } from 'vitest';
import { askMapCenter, maySearch, planStart, startView } from './routeStart';

const rough = { lat: 52.123456, lon: 5.654321 };
const home = { lat: 48.11111, lon: 11.22222 };
const town = { lat: 52.3791, lon: 4.9003 };

describe('the middle of the map without a loop', () => {
  it('the coarse place of the device to three decimals, never sharper', () => {
    expect(askMapCenter({ rough, home, town })).toMatchObject({ kind: 'device', point: { lat: 52.123, lon: 5.654 } });
  });
  it('Thuis to three decimals: the middle of the view is not exactly your door', () => {
    expect(askMapCenter({ home, town })).toMatchObject({ kind: 'home', point: { lat: 48.111, lon: 11.222 } });
  });
  it('your location for the weather to two decimals', () => {
    expect(askMapCenter({ town })).toMatchObject({ kind: 'town', point: { lat: 52.38, lon: 4.9 } });
  });
  it('a broken coarse place or a broken Thuis falls through to the next', () => {
    expect(askMapCenter({ rough: { lat: 'x' }, home: { lat: 999, lon: 0 }, town }).kind).toBe('town');
    expect(askMapCenter({}).kind).toBe('overview');
  });
});

describe('the question stays a question, whatever the middle is', () => {
  for (const reason of ['denied', 'approximate', 'coarse', 'timeout', 'unavailable', 'unsupported'] as const) {
    it(`${reason}: no point in the plan, not ready to search, even with Thuis and the Thuis setting`, () => {
      for (const mode of ['here', 'exact'] as const) {
        const plan = planStart({ mode, home, picked: 'here', found: { ok: false, reason } });
        expect(plan.kind).toBe('ask');
        expect('point' in plan).toBe(false);
        const view = startView(plan);
        expect(view.ready).toBe(false);
        expect(maySearch({ closing: false, enabled: true, asked: true, ready: view.ready, searchNeeded: true, hasPlace: true })).toBe(false);
      }
    });
  }
  it('with Ongeveer the question does not occur, not after a failed place either', () => {
    expect(planStart({ mode: 'approx', home, picked: 'here', found: { ok: false, reason: 'coarse' } }).kind).toBe('approx');
  });
});
