import { describe, expect, it } from 'vitest';
import { declineWarning, inclineMetres } from './treadmillIncline';

describe('inclineMetres', () => {
  it('uphill gives climb', () => expect(inclineMetres(5, 2)).toEqual({ gainM: 100, lossM: 0 }));
  it('a minus setting gives descent', () => expect(inclineMetres(5, -2)).toEqual({ gainM: 0, lossM: 100 }));
  it('flat gives nothing', () => expect(inclineMetres(5, 0)).toEqual({ gainM: 0, lossM: 0 }));
});

describe('declineWarning', () => {
  it('stays silent uphill, flat and empty', () => {
    expect(declineWarning(2, 60)).toBeUndefined();
    expect(declineWarning(0, 60)).toBeUndefined();
    expect(declineWarning('', 60)).toBeUndefined();
  });
  it('stays silent at minus 3 or less deep and short', () => {
    expect(declineWarning(-3, 20)).toBeUndefined();
    expect(declineWarning(-1, 15)).toBeUndefined();
  });
  it('warns deeper than minus 3', () => expect(declineWarning(-4, 10)).toMatch(/min 3 procent/));
  it('warns when running long on a minus setting', () => expect(declineWarning(-2, 45)).toMatch(/Lang lopen/));
});
