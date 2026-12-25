import { describe, expect, it } from 'vitest';
import { capList, moreLine } from './listCap';

describe('capList', () => {
  it('leaves a short list whole', () => {
    expect(capList([1, 2, 3], 6)).toEqual({ shown: [1, 2, 3], more: 0 });
  });
  it('cuts off and counts what is missing', () => {
    expect(capList([1, 2, 3, 4, 5, 6, 7, 8, 9], 6)).toEqual({ shown: [1, 2, 3, 4, 5, 6], more: 3 });
  });
});

describe('moreLine', () => {
  it('stays silent when nothing is missing', () => {
    expect(moreLine(0)).toBeNull();
  });
  it('says how many more there are', () => {
    expect(moreLine(3)).toBe('en nog 3');
    expect(moreLine(2, 'andere')).toBe('en nog 2 andere');
  });
});
