import { describe, expect, it } from 'vitest';
import { resolveHaptics } from './hapticsSettings';

describe('resolveHaptics', () => {
  it('is on by default', () => {
    expect(resolveHaptics(undefined)).toBe(true);
    expect(resolveHaptics({})).toBe(true);
  });
  it('turns off only a real false', () => {
    expect(resolveHaptics({ haptics: false })).toBe(false);
    expect(resolveHaptics({ haptics: true })).toBe(true);
    expect(resolveHaptics({ haptics: 'nee' })).toBe(true);
    expect(resolveHaptics({ haptics: 0 })).toBe(true);
  });
});
