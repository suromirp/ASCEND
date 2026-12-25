import { describe, expect, it } from 'vitest';
import { resolveMotion, splashMinimumMs } from './motionSettings';

describe('resolveMotion', () => {
  it('without a choice Normaal applies', () => {
    expect(resolveMotion(undefined)).toBe('full');
    expect(resolveMotion({})).toBe('full');
  });

  it('knows Rustig and Uit and ignores nonsense', () => {
    expect(resolveMotion({ motion: 'calm' })).toBe('calm');
    expect(resolveMotion({ motion: 'off' })).toBe('off');
    expect(resolveMotion({ motion: 'veel' })).toBe('full');
    expect(resolveMotion({ motion: 3 })).toBe('full');
  });

  it('reduced motion of the system always goes first', () => {
    expect(resolveMotion({ motion: 'full' }, true)).toBe('off');
    expect(resolveMotion(undefined, true)).toBe('off');
  });
});

describe('splashMinimumMs', () => {
  it('fits the build of the opening screen per state', () => {
    expect(splashMinimumMs('full')).toBe(2600);
    expect(splashMinimumMs('calm')).toBe(1200);
    expect(splashMinimumMs('off')).toBe(600);
  });

  it('never gets shorter as there is more motion', () => {
    expect(splashMinimumMs('full')).toBeGreaterThan(splashMinimumMs('calm'));
    expect(splashMinimumMs('calm')).toBeGreaterThan(splashMinimumMs('off'));
  });
});
