import { describe, expect, it } from 'vitest';
import { healthEnableNote, healthOffNote } from './healthConnectNote';

const ALL = ['workouts', 'distance', 'sleep', 'restingHeartRate', 'heartRateVariability', 'weight', 'bodyFat'] as const;

describe('what you see after turning on Health Connect', () => {
  it('on and fetched: what came in', () => {
    expect(healthEnableNote({ status: 'on', granted: [...ALL], sync: { status: 'ok', activities: 2, mornings: 1, weights: 0 } })).toEqual({ text: 'Health Connect staat aan. 2 trainingen en 1 ochtend opgehaald.', tone: 'ok' });
    expect(healthEnableNote({ status: 'on', granted: [...ALL], sync: { status: 'ok', activities: 0, mornings: 0, weights: 0 } }).text).toBe('Health Connect staat aan. Er stond nog niets nieuws in.');
  });

  it('not everything granted: that is stated', () => {
    expect(healthEnableNote({ status: 'on', granted: ['sleep'], sync: { status: 'ok', activities: 0, mornings: 3, weights: 0 } }).text).toBe(
      'Health Connect staat aan. 3 ochtenden opgehaald. Je gaf niet alles vrij: trainingen, afstand, rusthartslag, HRV, gewicht en vetpercentage blijft daarom weg.',
    );
  });

  it('weight that came in is stated', () => {
    expect(healthEnableNote({ status: 'on', granted: [...ALL], sync: { status: 'ok', activities: 1, mornings: 2, weights: 5 } }).text).toBe('Health Connect staat aan. 1 training, 2 ochtenden en 5 dagen gewicht opgehaald.');
  });

  it('on, but fetching did not work yet', () => {
    expect(healthEnableNote({ status: 'on', granted: [...ALL], sync: { status: 'error', kind: 'timeout', message: 'Health Connect gaf niet op tijd antwoord.' } })).toEqual({
      text: 'Health Connect staat aan, maar ophalen lukte nog niet. Health Connect gaf niet op tijd antwoord.',
      tone: 'warn',
    });
  });

  it('refused, not installed, too old or on the web: it stays off and you read why', () => {
    expect(healthEnableNote({ status: 'denied' })).toMatchObject({ tone: 'warn', openSettings: true });
    expect(healthEnableNote({ status: 'denied' }).text).toMatch(/^Je gaf geen toestemming/);
    expect(healthEnableNote({ status: 'not-installed' }).text).toMatch(/Play Store/);
    expect(healthEnableNote({ status: 'needs-update' }).text).toMatch(/bijgewerkt/);
    expect(healthEnableNote({ status: 'web' }).text).toMatch(/Android-app/);
    expect(healthEnableNote({ status: 'error', message: 'Ophalen uit Health Connect lukte niet.' })).toEqual({ text: 'Ophalen uit Health Connect lukte niet.', tone: 'warn' });
  });

  it('uitgezet', () => {
    expect(healthOffNote()).toEqual({ text: 'Health Connect staat uit. De opgehaalde trainingen zijn van je telefoon gehaald; je logs blijven staan.', tone: 'ok' });
  });

  it('no dashes', () => {
    for (const status of ['denied', 'not-installed', 'needs-update', 'web'] as const) expect(healthEnableNote({ status }).text).not.toMatch(/[–—]/);
  });
});
