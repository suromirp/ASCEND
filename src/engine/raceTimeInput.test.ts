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

  it('kent per afstand een redelijk bereik (I-286)', () => {
    expect(parseRaceTime('1:45', 21.1).problem).toBe('Bedoel je 1:45:00?');
    expect(parseRaceTime('1.45', 21.1).problem).toBe('Bedoel je 1:45:00?');
    expect(parseRaceTime('3:30', 42.2).problem).toBe('Bedoel je 3:30:00?');
    expect(parseRaceTime('1:45', 10).problem).toBe('Bedoel je 1:45:00?');
    expect(parseRaceTime('1:45:00', 21.1).minutes).toBe(105);
    expect(parseRaceTime('1:45', 21.1).minutes).toBeUndefined();
    expect(parseRaceTime('49:30', 10).minutes).toBe(49.5);
    expect(parseRaceTime('105', 21.1).minutes).toBe(105);
  });
  it('een tijd buiten het bereik zonder redelijke u:mm krijgt een korte melding', () => {
    expect(parseRaceTime('49:30', 21.1).problem).toContain('21,1 km');
    expect(parseRaceTime('1:45:00', 5).problem).toContain('5 km');
    expect(parseRaceTime('2:30', 21.1).problem).toBe('Bedoel je 2:30:00?');
    expect(parseRaceTime('0:30', 21.1).problem).toBeTruthy();
  });
  it('zonder afstand, of een eigen afstand, blijft het oude gedrag', () => {
    expect(parseRaceTime('1:45').problem).toContain('minder dan 5 minuten');
    expect(parseRaceTime('49:30', 15).minutes).toBe(49.5);
    expect(parseRaceTime('49:30', undefined).minutes).toBe(49.5);
  });
});
