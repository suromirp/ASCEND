import { describe, expect, it } from 'vitest';
import { pad } from './pad';

describe('pad', () => {
  it('puts a zero before a single digit', () => {
    expect(pad(0)).toBe('00');
    expect(pad(5)).toBe('05');
  });
  it('leaves two digits', () => {
    expect(pad(10)).toBe('10');
    expect(pad(59)).toBe('59');
  });
  it('does not cut off a longer number', () => {
    expect(pad(123)).toBe('123');
  });
});
