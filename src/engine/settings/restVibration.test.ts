import { describe, expect, it } from 'vitest';
import { REST_ALARM_PATTERN, restAlertChannels, restVibrationFor, restVibrationPattern } from './restVibration';
import { REST_SOUNDS } from './restSounds';
import type { RestSound } from './restSounds';

const SOUNDS: RestSound[] = [...REST_SOUNDS];
const pulses = (p: number[]) => p.filter((_, i) => i % 2 === 0);
const total = (p: number[]) => p.reduce((a, b) => a + b, 0);

describe('restVibrationPattern: the vibration pattern for the chosen sound', () => {
  it('Heldere bel two short taps, Trommel three, Vikinghoorn and Tempelbel one long', () => {
    const clear = restVibrationPattern('clearbell');
    expect(pulses(clear)).toHaveLength(2);
    expect(Math.max(...pulses(clear))).toBeLessThanOrEqual(100);
    expect(pulses(restVibrationPattern('drum'))).toHaveLength(3);
    for (const long of ['vikinghorn', 'templebell'] as const) {
      const p = restVibrationPattern(long);
      expect(pulses(p)).toHaveLength(1);
      expect(p[0]).toBeGreaterThanOrEqual(600);
    }
  });

  it('an old choice feels like the new one it goes to', () => {
    expect(restVibrationPattern('gong')).toEqual(restVibrationPattern('templebell'));
    expect(restVibrationPattern('boxing')).toEqual(restVibrationPattern('clearbell'));
    expect(restVibrationPattern('cowbell')).toEqual(restVibrationPattern('clearbell'));
    for (const old of ['chime', 'bell', 'beep', 'whistle']) expect(restVibrationPattern(old)).toEqual(restVibrationPattern('clearbell'));
  });

  it('for a next exercise twice, the tick beforehand one short pulse', () => {
    const one = restVibrationPattern('clearbell');
    expect(restVibrationFor('clearbell', 'set')).toEqual(one);
    expect(pulses(restVibrationFor('clearbell', 'exercise'))).toHaveLength(2 * pulses(one).length);
    expect(restVibrationFor('clearbell', 'pre')).toEqual([70]);
  });

  it('every sound has its own pattern, and no two feel the same', () => {
    const seen = new Set(SOUNDS.map((s) => restVibrationPattern(s).join(',')));
    expect(seen.size).toBe(SOUNDS.length);
    // None of them is the fixed fallback pattern.
    for (const s of SOUNDS) expect(restVibrationPattern(s)).not.toEqual([...REST_ALARM_PATTERN]);
  });

  it('is a valid pattern: vibrate, pause, vibrate; whole numbers; no pulse shorter than 70 ms; not too long', () => {
    for (const s of SOUNDS) {
      const p = restVibrationPattern(s);
      expect(p.length % 2).toBe(1);
      expect(p.every((n) => Number.isInteger(n) && n > 0)).toBe(true);
      expect(Math.min(...pulses(p))).toBeGreaterThanOrEqual(70);
      expect(total(p)).toBeLessThanOrEqual(1500);
    }
  });

  it('an unknown or missing sound keeps the fixed pattern', () => {
    expect(restVibrationPattern(undefined)).toEqual([...REST_ALARM_PATTERN]);
    expect(restVibrationPattern('trompet')).toEqual([...REST_ALARM_PATTERN]);
    expect(restVibrationPattern('toString')).toEqual([...REST_ALARM_PATTERN]);
  });

  it('gives a new list every time: nobody can change the pattern of another', () => {
    const a = restVibrationPattern('vikinghorn');
    a[0] = 1;
    expect(restVibrationPattern('vikinghorn')[0]).toBe(900);
  });
});

describe('restAlertChannels: what the signal does', () => {
  it('sound and vibration, only vibration, only sound, nothing', () => {
    expect(restAlertChannels('sound_vibrate')).toEqual({ sound: true, vibrate: true });
    expect(restAlertChannels('vibrate')).toEqual({ sound: false, vibrate: true });
    expect(restAlertChannels('sound')).toEqual({ sound: true, vibrate: false });
    expect(restAlertChannels('off')).toEqual({ sound: false, vibrate: false });
  });
});
