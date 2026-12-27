import { describe, expect, it } from 'vitest';
import { chooseStart, resolveRouteStart, roundExact, roundHere, startFailureReason, validStartPoint } from './routeStart';

// Made-up point.
const fake = { lat: 52.123456, lon: 5.654321 };

describe('routeStart', () => {
  it('Waar je nu bent is the default, with an unknown value too; an own choice stays', () => {
    expect(resolveRouteStart(undefined)).toBe('here');
    expect(resolveRouteStart('iets')).toBe('here');
    expect(resolveRouteStart('exact')).toBe('exact');
    expect(resolveRouteStart('approx')).toBe('approx');
    expect(resolveRouteStart('here')).toBe('here');
  });

  it('Waar je nu bent asks for the place first, even when there is a fixed point', () => {
    expect(chooseStart('here', fake)).toEqual({ kind: 'here' });
    expect(chooseStart('here', undefined)).toEqual({ kind: 'here' });
  });

  it('Ongeveer never uses the saved point', () => {
    expect(chooseStart('approx', fake)).toEqual({ kind: 'approx' });
  });

  it('Precies with a point uses that point', () => {
    expect(chooseStart('exact', fake)).toEqual({ kind: 'exact', point: fake });
  });

  it('Precies without a saved point asks for a point', () => {
    expect(chooseStart('exact', undefined)).toEqual({ kind: 'needs-point' });
    expect(chooseStart('exact', null)).toEqual({ kind: 'needs-point' });
  });

  it('a broken point counts as no point', () => {
    for (const bad of [{ lat: 'x', lon: 1 }, { lat: NaN, lon: 1 }, { lat: 91, lon: 0 }, { lat: 0, lon: 181 }, 'tekst', 5, { lat: 1 }]) {
      expect(validStartPoint(bad)).toBeUndefined();
      expect(chooseStart('exact', bad)).toEqual({ kind: 'needs-point' });
    }
  });

  it('rounds a saved point to five decimals', () => {
    expect(roundExact({ lat: 52.1234567, lon: 5.6543219 })).toEqual({ lat: 52.12346, lon: 5.65432 });
  });

  it('every reason has one short line, without saying the loop begins somewhere else', () => {
    for (const r of ['denied', 'unavailable', 'timeout', 'unsupported', 'coarse'] as const) {
      expect(startFailureReason(r)).not.toMatch(/Thuis|afgerond/);
    }
  });
});

describe('Waar je nu bent', () => {
  it('the hills around your place to three decimals', () => {
    expect(roundHere({ lat: 52.123456, lon: 5.654321 })).toEqual({ lat: 52.123, lon: 5.654 });
  });
});

describe('the middle of the map while the position is awaited', () => {
  // A made-up home with many decimals.
  const home = { lat: 52.4081234, lon: 6.8905678 };
  it('never gives the exact home: it is rounded like a rough position', async () => {
    const { waitMapCenter } = await import('./routeStart');
    const centre = waitMapCenter({ home });
    expect(centre).toEqual(roundHere(home));
    expect(centre).not.toEqual(home);
  });
  it('takes the asked centre first and the town last', async () => {
    const { waitMapCenter } = await import('./routeStart');
    const town = { lat: 52.41, lon: 6.89 };
    expect(waitMapCenter({ ask: { kind: 'device', point: { lat: 52.5, lon: 6.5 }, line: '' }, home, town })).toEqual({ lat: 52.5, lon: 6.5 });
    expect(waitMapCenter({ ask: { kind: 'overview', line: '' }, town })).toEqual(town);
    expect(waitMapCenter({})).toBeUndefined();
  });
});
