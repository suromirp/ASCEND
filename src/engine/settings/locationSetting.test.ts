import { describe, expect, it } from 'vitest';
import { autoLocateAllowed, weatherFollowsLocation, weatherLocateText, locationEnabled, locationFailureText, locationKeepsSearchedPlace, locationSummary } from './locationSetting';

describe('Je locatie', () => {
  it('is off by default', () => {
    expect(locationEnabled({})).toBe(false);
    expect(locationEnabled({ locationOn: false })).toBe(false);
    expect(locationEnabled({ locationOn: true })).toBe(true);
  });

  it('stays on for whoever already had the weather follow via Mijn locatie', () => {
    expect(locationEnabled({ homeLocation: { name: 'Mijn locatie' } })).toBe(true);
    expect(locationEnabled({ homeLocation: { name: 'Mijn locatie' }, locationOn: false })).toBe(false);
    expect(locationEnabled({ homeLocation: { name: 'Utrecht' } })).toBe(false);
  });

  it('gives with every failure a sentence that says what you can do', () => {
    for (const reason of ['unsupported', 'denied', 'unavailable', 'timeout'] as const) {
      const text = locationFailureText(reason);
      expect(text.length).toBeGreaterThan(20);
      expect(text).toContain('blijft uit');
      expect(text).not.toMatch(/[–—]/);
    }
  });

  it('leaves a place of the weather that you searched yourself in place', () => {
    expect(locationKeepsSearchedPlace({ name: 'Utrecht' })).toBe('Utrecht');
    expect(locationKeepsSearchedPlace({ name: 'Mijn locatie' })).toBeUndefined();
    expect(locationKeepsSearchedPlace(undefined)).toBeUndefined();
  });

  it('summarises', () => {
    expect(locationSummary({})).toEqual({ checked: false });
    expect(locationSummary({ locationOn: true })).toEqual({ checked: true });
  });
});

describe('what Je locatie decides', () => {
  it('the weather follows your place only with Je locatie on', () => {
    const mine = { name: 'Mijn locatie' };
    expect(weatherFollowsLocation({ locationOn: false, homeLocation: mine })).toBe(false);
    expect(weatherFollowsLocation({ locationOn: true })).toBe(true);
    expect(weatherFollowsLocation({ locationOn: true, overviews: { weatherFollowsLocation: false } })).toBe(false);
  });
  it('asks of its own accord only with a permission that is already there', () => {
    expect(autoLocateAllowed('granted')).toBe(true);
    for (const p of ['prompt', 'denied', 'unknown'] as const) expect(autoLocateAllowed(p)).toBe(false);
  });
  it('Gebruik mijn locatie says that Je locatie was turned on', () => {
    expect(weatherLocateText(false)).toContain('gebruikt nu je locatie');
    expect(weatherLocateText(true)).not.toContain('gebruikt nu je locatie');
  });
});
