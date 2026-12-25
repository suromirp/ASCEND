// The day comes from local time, never from UTC: 22:59 UTC in November is 23:59 in Amsterdam, and 23:00 UTC is already
// the next day there. The time zone must be set before the imports.
(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';

import { describe, expect, it } from 'vitest';
import { fetchedWhen, healthRoundLines } from './healthConnectRound';

describe('fetchedWhen', () => {
  it('says today, yesterday or the date, with the time', () => {
    expect(fetchedWhen('2026-11-09T14:07:00.000Z', '2026-11-09')).toBe('vandaag om 15:07');
    expect(fetchedWhen('2026-11-08T18:07:00.000Z', '2026-11-09')).toBe('gisteren om 19:07');
    expect(fetchedWhen('2026-11-05T18:07:00.000Z', '2026-11-09')).toBe('5 nov om 19:07');
    expect(fetchedWhen('2025-12-30T18:07:00.000Z', '2026-11-09')).toBe('30 dec 2025 om 19:07');
  });

  it('around midnight the day of the device counts', () => {
    // 23:58 in Amsterdam, looked at four minutes later: yesterday.
    expect(fetchedWhen('2026-11-08T22:58:00.000Z', '2026-11-09')).toBe('gisteren om 23:58');
    // Midnight in Amsterdam is still the day before in UTC, and yet it is today.
    expect(fetchedWhen('2026-11-08T23:00:00.000Z', '2026-11-09')).toBe('vandaag om 00:00');
    // The night the clock goes back to winter time: the day stays the same.
    expect(fetchedWhen('2026-10-25T01:30:00.000Z', '2026-10-25')).toBe('vandaag om 02:30');
  });

  it('a moment that cannot be read gives nothing', () => {
    expect(fetchedWhen('kapot', '2026-11-09')).toBeUndefined();
  });
});

describe('healthRoundLines', () => {
  it('one line per kind', () => {
    expect(healthRoundLines({ activities: 6, mornings: 22, weight: 3 })).toEqual(['Trainingen: 6 gevonden', 'Ochtenden: 22 gevonden', 'Gewicht: 3 wegingen']);
    expect(healthRoundLines({ activities: 1, mornings: 1, weight: 1 })[2]).toBe('Gewicht: 1 weging');
  });

  it('says what was not there and why', () => {
    expect(healthRoundLines({ activities: 0, mornings: 0, weight: 0 })).toEqual([
      'Trainingen: niets gevonden in de laatste 7 dagen',
      'Ochtenden: niets gevonden in de laatste 28 dagen',
      'Gewicht: niets gevonden in de laatste 28 dagen',
    ]);
    expect(healthRoundLines({ activities: 0, mornings: 0, weight: 'denied' })[2]).toBe('Gewicht: geen toestemming');
    expect(healthRoundLines({ activities: 0, mornings: 0, weight: 'off' })[2]).toBe('Gewicht: staat uit');
  });
});
