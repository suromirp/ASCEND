import { describe, expect, it } from 'vitest';
import { capList, moreLine } from './listCap';

describe('capList', () => {
  it('laat een korte lijst heel', () => {
    expect(capList([1, 2, 3], 6)).toEqual({ shown: [1, 2, 3], more: 0 });
  });
  it('kapt af en telt wat er mist', () => {
    expect(capList([1, 2, 3, 4, 5, 6, 7, 8, 9], 6)).toEqual({ shown: [1, 2, 3, 4, 5, 6], more: 3 });
  });
});

describe('moreLine', () => {
  it('zwijgt als er niets mist', () => {
    expect(moreLine(0)).toBeNull();
  });
  it('zegt hoeveel er nog zijn', () => {
    expect(moreLine(3)).toBe('en nog 3');
    expect(moreLine(2, 'andere')).toBe('en nog 2 andere');
  });
});
