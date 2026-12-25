import { describe, expect, it } from 'vitest';
import { estimateStorage } from './storageEstimate';

describe('estimateStorage', () => {
  it('passes on the usage and the quota', async () => {
    expect(await estimateStorage(100, async () => ({ usage: 1200, quota: 5000 }))).toEqual({ kind: 'measured', usage: 1200, quota: 5000 });
  });
  it('without the function or with an error: not available', async () => {
    expect(await estimateStorage(100, undefined)).toEqual({ kind: 'unavailable' });
    expect(await estimateStorage(100, async () => { throw new Error('nee'); })).toEqual({ kind: 'unavailable' });
    expect(await estimateStorage(100, async () => ({}))).toEqual({ kind: 'unavailable' });
  });
  it('no answer within the limit: too slow', async () => {
    expect(await estimateStorage(20, () => new Promise(() => undefined))).toEqual({ kind: 'timeout' });
  });
});
