import { describe, expect, it } from 'vitest';
import { logLineParts } from './logLine';

const base = { kind: 'Hardlopen', minutes: 44 };

describe('logLineParts', () => {
  it('names the sport only once if the way already contains the sport', () => {
    const parts = logLineParts({ ...base, modalityLabel: 'Hardlopen, buiten', distanceKm: 7.2, elevationGainM: 60 });
    expect(parts).toEqual(['Hardlopen, buiten', '44 min', '7,2 km', '60 m D+']);
  });

  it('keeps sport and way apart if they differ', () => {
    const parts = logLineParts({ kind: 'Wandelen', minutes: 90, modalityLabel: 'Rugzakwandeling' });
    expect(parts).toEqual(['Wandelen', 'Rugzakwandeling', '90 min']);
  });

  it('falls back to the surroundings and leaves out a duplicate Garmin kind', () => {
    expect(logLineParts({ ...base, environment: 'treadmill' })).toEqual(['Hardlopen', 'Loopband', '44 min']);
    expect(logLineParts({ ...base, garminType: 'Hardlopen' })).toEqual(['Hardlopen', '44 min']);
  });

  it('puts the feeling at the end and marks an estimated climb', () => {
    const parts = logLineParts({ ...base, feel: 'better', elevationGainM: 120, elevationEstimated: true });
    expect(parts).toEqual(['Hardlopen', '44 min', '120 m D+ (geschat)', 'voelde beter']);
  });
});
