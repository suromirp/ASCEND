import { describe, expect, it } from 'vitest';
import { resolveWatchBrand, watchBrandChoices } from './watchBrand';

describe('which watch', () => {
  it('your own choice wins on every phone', () => {
    expect(resolveWatchBrand('garmin', true)).toBe('garmin');
    expect(resolveWatchBrand('apple', false)).toBe('apple');
    expect(resolveWatchBrand('android', false)).toBe('android');
  });
  it('an iPhone has no Health Connect, so it does not offer the Android watch, but keeps a choice already made', () => {
    expect(watchBrandChoices('garmin', false)).toEqual(['garmin', 'apple', 'android']);
    expect(watchBrandChoices('apple', true)).toEqual(['garmin', 'apple']);
    expect(watchBrandChoices('android', true)).toContain('android');
  });
  it('without a readable choice the phone says it', () => {
    expect(resolveWatchBrand(undefined, true)).toBe('apple');
    expect(resolveWatchBrand(undefined, false)).toBe('garmin');
    expect(resolveWatchBrand('onzin', false)).toBe('garmin');
  });
});
