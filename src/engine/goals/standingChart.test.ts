import { describe, expect, it } from 'vitest';
import { keyStep, nearestIndex, scrubIntent, yFraction } from './standingChart';

describe('the label moves along: the choices of the charts on Je stand', () => {
  it('the dot under your finger is the nearest, also before the first and past the last', () => {
    const xs = [0, 0.25, 0.5, 0.75, 1];
    expect(nearestIndex(xs, 0.3)).toBe(1);
    expect(nearestIndex(xs, 0.62)).toBe(2);
    expect(nearestIndex(xs, -0.4)).toBe(0);
    expect(nearestIndex(xs, 1.7)).toBe(4);
    expect(nearestIndex([0.5], 0.9)).toBe(0);
  });

  it('sideways is sliding, up and down keeps scrolling, a small movement is nothing yet', () => {
    expect(scrubIntent(3, 2)).toBeUndefined();
    expect(scrubIntent(12, 4)).toBe('scrub');
    expect(scrubIntent(-12, 4)).toBe('scrub');
    expect(scrubIntent(4, 14)).toBe('scroll');
    expect(scrubIntent(10, -11)).toBe('scroll');
  });

  it('with the keyboard: arrows along the dots, Home and End, Escape back to today', () => {
    expect(keyStep(3, 3, 7, 'ArrowLeft')).toBe(2);
    expect(keyStep(3, 3, 7, 'ArrowRight')).toBe(4);
    expect(keyStep(0, 3, 7, 'ArrowLeft')).toBe(0);
    expect(keyStep(6, 3, 7, 'ArrowRight')).toBe(6);
    expect(keyStep(5, 3, 7, 'Home')).toBe(0);
    expect(keyStep(1, 3, 7, 'End')).toBe(6);
    expect(keyStep(1, 3, 7, 'Escape')).toBe(3);
    expect(keyStep(1, 3, 7, 'a')).toBeUndefined();
    expect(keyStep(0, 0, 0, 'ArrowLeft')).toBeUndefined();
  });

  it('fresher on top: with Frisheid the low index is on top, with load the high value', () => {
    expect(yFraction(0, 0, 20, 'low')).toBe(0);
    expect(yFraction(20, 0, 20, 'low')).toBe(1);
    expect(yFraction(5, 0, 20, 'low')).toBeLessThan(yFraction(15, 0, 20, 'low'));
    expect(yFraction(500, 0, 1000, 'high')).toBe(0.5);
    expect(yFraction(1000, 0, 1000, 'high')).toBe(0);
    // Outside the range it stays inside the chart.
    expect(yFraction(40, 0, 20, 'low')).toBe(1);
  });
});
