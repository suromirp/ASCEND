import { describe, it, expect } from 'vitest';
import { parseRaceTime, raceTimeText, typedRaceTime } from './raceTimeInput';

describe('typedRaceTime', () => {
  const type = (keys: string) => [...keys].reduce((text, key) => typedRaceTime(text + key), '');
  it('gives digits their colons, so a number keyboard is enough', () => {
    expect(type('4930')).toBe('49:30');
    expect(type('14500')).toBe('1:45:00');
    expect(type('49')).toBe('49');
  });
  it('reads the same when you type the colons yourself, and after a digit is taken off', () => {
    expect(type('49:30')).toBe('49:30');
    expect(type('1:45:00')).toBe('1:45:00');
    expect(typedRaceTime('1:45:0')).toBe('14:50');
  });
  it('leaves every other way of writing alone', () => {
    for (const text of ['', '49.30', '1u45', '49m30s', '1234567']) expect(typedRaceTime(text)).toBe(text);
  });
});

describe('parseRaceTime', () => {
  it('reads common notations', () => {
    expect(parseRaceTime('49:30').minutes).toBe(49.5);
    expect(parseRaceTime('49.30').minutes).toBe(49.5);
    expect(parseRaceTime('1:45:00').minutes).toBe(105);
    expect(parseRaceTime('1.45.00').minutes).toBe(105);
    expect(parseRaceTime('1u45').minutes).toBe(105);
    expect(parseRaceTime('49m30s').minutes).toBe(49.5);
    expect(parseRaceTime(' 105 ').minutes).toBe(105);
    expect(parseRaceTime('3:59:59').minutes).toBeCloseTo(239.9833, 3);
  });
  it('empty is no error and no time', () => {
    expect(parseRaceTime('  ')).toEqual({});
  });
  it('reports what is ambiguous or impossible', () => {
    for (const bad of ['49,5', '49.5', '49:75', '1:2:3', 'snel', '2:30', '4:00:00:00', '99999']) {
      const r = parseRaceTime(bad);
      expect(r.minutes, bad).toBeUndefined();
      expect(r.problem, bad).toBeTruthy();
    }
  });
  it('raceTimeText reverses it', () => {
    expect(raceTimeText(49.5)).toBe('49:30');
    expect(raceTimeText(105)).toBe('1:45:00');
    expect(raceTimeText(undefined)).toBe('');
    expect(parseRaceTime(raceTimeText(239.98333)).minutes).toBeCloseTo(239.98333, 3);
  });

  it('knows a reasonable range per distance', () => {
    expect(parseRaceTime('1:45', 21.1).problem).toBe('Bedoel je 1:45:00?');
    expect(parseRaceTime('1.45', 21.1).problem).toBe('Bedoel je 1:45:00?');
    expect(parseRaceTime('3:30', 42.2).problem).toBe('Bedoel je 3:30:00?');
    expect(parseRaceTime('1:45', 10).problem).toBe('Bedoel je 1:45:00?');
    expect(parseRaceTime('1:45:00', 21.1).minutes).toBe(105);
    expect(parseRaceTime('1:45', 21.1).minutes).toBeUndefined();
    expect(parseRaceTime('49:30', 10).minutes).toBe(49.5);
    expect(parseRaceTime('105', 21.1).minutes).toBe(105);
  });
  it('a time outside the range without reasonable h:mm gets a short message', () => {
    expect(parseRaceTime('49:30', 21.1).problem).toContain('21,1 km');
    expect(parseRaceTime('1:45:00', 5).problem).toContain('5 km');
    expect(parseRaceTime('2:30', 21.1).problem).toBe('Bedoel je 2:30:00?');
    expect(parseRaceTime('0:30', 21.1).problem).toBeTruthy();
  });
  it('without distance, or an own distance, the old behaviour stays', () => {
    expect(parseRaceTime('1:45').problem).toContain('minder dan 5 minuten');
    expect(parseRaceTime('49:30', 15).minutes).toBe(49.5);
    expect(parseRaceTime('49:30', undefined).minutes).toBe(49.5);
  });
});
