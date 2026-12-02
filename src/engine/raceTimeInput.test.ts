import { describe, it, expect } from 'vitest';
import { parseRaceTime, raceTimeText } from './raceTimeInput';

describe('parseRaceTime', () => {
  it('leest gangbare schrijfwijzen', () => {
    expect(parseRaceTime('49:30').minutes).toBe(49.5);
    expect(parseRaceTime('49.30').minutes).toBe(49.5);
    expect(parseRaceTime('1:45:00').minutes).toBe(105);
    expect(parseRaceTime('1.45.00').minutes).toBe(105);
    expect(parseRaceTime('1u45').minutes).toBe(105);
    expect(parseRaceTime('49m30s').minutes).toBe(49.5);
    expect(parseRaceTime(' 105 ').minutes).toBe(105);
    expect(parseRaceTime('3:59:59').minutes).toBeCloseTo(239.9833, 3);
  });
  it('leeg is geen fout en geen tijd', () => {
    expect(parseRaceTime('  ')).toEqual({});
  });
  it('meldt wat dubbelzinnig of onmogelijk is', () => {
    for (const bad of ['49,5', '49.5', '49:75', '1:2:3', 'snel', '2:30', '4:00:00:00', '99999']) {
      const r = parseRaceTime(bad);
      expect(r.minutes, bad).toBeUndefined();
      expect(r.problem, bad).toBeTruthy();
    }
  });
  it('raceTimeText keert het om', () => {
    expect(raceTimeText(49.5)).toBe('49:30');
    expect(raceTimeText(105)).toBe('1:45:00');
    expect(raceTimeText(undefined)).toBe('');
    expect(parseRaceTime(raceTimeText(239.98333)).minutes).toBeCloseTo(239.98333, 3);
  });
});
