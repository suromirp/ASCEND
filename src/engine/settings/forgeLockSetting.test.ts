import { describe, expect, it } from 'vitest';
import { cleanLockShows, lockShows, storedLockShows } from './forgeLockSetting';

describe('what Forge shows on the lock screen', () => {
  it('reads the old switch: nothing stored or on is the own screen, off is nothing', () => {
    expect([undefined, true, false, 'notice' as const].map(lockShows)).toEqual(['screen', 'screen', 'off', 'notice']);
  });
  it('gives back each choice after storing it', () => {
    for (const choice of ['screen', 'notice', 'off'] as const) expect(lockShows(storedLockShows(choice))).toBe(choice);
  });
  it('keeps only what it knows from a back-up', () => {
    expect([true, false, 'notice', 'bar', 1, null].map(cleanLockShows)).toEqual([true, false, 'notice', undefined, undefined, undefined]);
  });
});
