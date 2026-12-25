import { describe, it, expect } from 'vitest';
import { zoneAim, zoneAimText, zoneBpm, zoneText } from './heartRateZones';

describe('heart rate zones', () => {
  it('uses LTHR first (Garmin Standaard %LDHS zones)', () => {
    expect(zoneBpm(2, { lthr: 168, maxHr: 190 })).toEqual([136, 150]);
    expect(zoneText(2, 'zone 2', { lthr: 168 })).toBe('zone 2, mik op 143');
  });
  it('matches the watch (Garmin Standaard %LDHS, threshold 171)', () => {
    expect([1, 2, 3, 4].map((i) => zoneBpm(i as 1 | 2 | 3 | 4, { lthr: 171 }))).toEqual([[113, 139], [139, 152], [152, 164], [164, 173]]);
  });
  it('falls back to max HR, and to the zone number alone', () => {
    expect(zoneBpm(2, { maxHr: 200 })).toEqual([120, 140]);
    expect(zoneText(2, 'zone 2', {})).toBe('zone 2');
    expect(zoneText(2, 'zone 2', undefined)).toBe('zone 2');
  });
  it('aims at the middle of the zone, rounded, and says nothing without a setting', () => {
    expect(zoneAim(2, { lthr: 168 })).toBe(143);
    expect(zoneAim(2, { maxHr: 200 })).toBe(130);
    expect(zoneAimText(2, { lthr: 168 })).toBe('mik op 143');
    expect(zoneAim(2, undefined)).toBeUndefined();
    expect(zoneAimText(2, {})).toBeUndefined();
  });
  it('ignores numbers that cannot be a heart rate', () => {
    expect(zoneBpm(2, { lthr: 17 })).toBeUndefined();
  });
});
