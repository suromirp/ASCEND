import { describe, expect, it } from 'vitest';
import { formatClock } from './clock';

describe('formatClock', () => {
  it('writes 24 hours with a colon and two digits', () => {
    expect(formatClock(new Date(2026, 10, 2, 13, 5))).toBe('13:05');
    expect(formatClock(new Date(2026, 10, 2, 6, 11))).toBe('06:11');
    expect(formatClock(new Date(2026, 10, 2, 0, 0))).toBe('00:00');
    expect(formatClock(new Date(2026, 10, 2, 23, 59))).toBe('23:59');
  });
  it('reads a number and a text with a date, in the time of the device', () => {
    const d = new Date(2026, 10, 2, 9, 7);
    expect(formatClock(d.getTime())).toBe('09:07');
    expect(formatClock(d.toISOString())).toBe('09:07');
  });
  it('returns nothing for a time that cannot be read', () => {
    expect(formatClock('geen tijd')).toBe('');
    expect(formatClock(Number.NaN)).toBe('');
  });
  it('uses a full stop between hours and minutes nowhere', () => {
    for (let h = 0; h < 24; h++) expect(formatClock(new Date(2026, 10, 2, h, 5))).toMatch(/^\d{2}:\d{2}$/);
  });
});
