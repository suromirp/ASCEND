import { describe, expect, it } from 'vitest';
import { declineWarning, inclineMetres } from './treadmillIncline';

describe('inclineMetres', () => {
  it('omhoog geeft stijging', () => expect(inclineMetres(5, 2)).toEqual({ gainM: 100, lossM: 0 }));
  it('een min-stand geeft daling', () => expect(inclineMetres(5, -2)).toEqual({ gainM: 0, lossM: 100 }));
  it('vlak geeft niets', () => expect(inclineMetres(5, 0)).toEqual({ gainM: 0, lossM: 0 }));
});

describe('declineWarning', () => {
  it('zwijgt omhoog, vlak en leeg', () => {
    expect(declineWarning(2, 60)).toBeUndefined();
    expect(declineWarning(0, 60)).toBeUndefined();
    expect(declineWarning('', 60)).toBeUndefined();
  });
  it('zwijgt bij min 3 of minder diep en kort', () => {
    expect(declineWarning(-3, 20)).toBeUndefined();
    expect(declineWarning(-1, 15)).toBeUndefined();
  });
  it('waarschuwt dieper dan min 3', () => expect(declineWarning(-4, 10)).toMatch(/min 3 procent/));
  it('waarschuwt bij lang lopen op een min-stand', () => expect(declineWarning(-2, 45)).toMatch(/Lang lopen/));
});
