import { describe, expect, it } from 'vitest';
import { oneLegDayLine } from './beendagReden';
import type { RunDay } from './weekFromRules';

const two: RunDay[] = [{ weekday: 3, kind: 'heuvel' }, { weekday: 5, kind: 'lang' }];
const three: RunDay[] = [{ weekday: 1, kind: 'interval' }, ...two];

describe('oneLegDayLine: de reden van de ene beendag', () => {
  it('zegt het droge feit bij drie trainingen en twee zware loopdagen', () => {
    expect(oneLegDayLine({ days: 3, aim: 'hypertrofie', runs: two })).toBe('Eén beendag, omdat je week twee zware loopdagen heeft.');
    expect(oneLegDayLine({ layout: 'auto', days: 3, aim: 'hypertrofie', runs: three })).toBe('Eén beendag, omdat je week drie zware loopdagen heeft.');
  });
  it('zwijgt zonder die reden', () => {
    expect(oneLegDayLine({ days: 3, aim: 'hypertrofie', runs: [{ weekday: 5, kind: 'lang' }] })).toBeUndefined();
    expect(oneLegDayLine({ days: 3, aim: 'hypertrofie', runs: [] })).toBeUndefined();
    expect(oneLegDayLine({ days: 4, aim: 'hypertrofie', runs: two })).toBeUndefined();
    // Zelf gekozen opzet: de reden is niet de loopweek.
    expect(oneLegDayLine({ layout: 'upper_lower_upper', days: 3, aim: 'hypertrofie', runs: two })).toBeUndefined();
    expect(oneLegDayLine({ layout: 'full_body', days: 3, aim: 'hypertrofie', runs: two })).toBeUndefined();
    // Algemene fitheid: bij drie dagen altijd heel lichaam, dus geen ene beendag.
    expect(oneLegDayLine({ days: 3, aim: 'fitheid', runs: two })).toBeUndefined();
  });
});
