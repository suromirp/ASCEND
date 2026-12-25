import { describe, expect, it } from 'vitest';
import { kgLabel } from './kg';

describe('kgLabel', () => {
  it('uses a comma and leaves ,0 out', () => {
    expect(kgLabel(12.5)).toBe('12,5 kg');
    expect(kgLabel(20)).toBe('20 kg');
    expect(kgLabel(20.04)).toBe('20 kg');
  });
  it('rounds to the asked number of decimals', () => {
    expect(kgLabel(2.25, 2)).toBe('2,25 kg');
    expect(kgLabel(2.25)).toBe('2,3 kg');
    expect(kgLabel(1234.5, 0)).toBe('1.235 kg');
  });
  it('keeps a minus in front', () => {
    expect(kgLabel(-1.5)).toBe('-1,5 kg');
  });
});
