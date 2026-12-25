import { describe, expect, it } from 'vitest';
import { breakable } from './breakable';

describe('breakable', () => {
  it('a soft hyphen between the two words of a long name, nothing else', () => {
    expect(breakable('Heuvelintervallen')).toBe('Heuvel\u00ADintervallen');
    expect(breakable('Lange duurloop')).toBe('Lange duurloop');
    expect(breakable('Upper A')).toBe('Upper A');
    expect(breakable('Heuvelintervallen').replaceAll('\u00AD', '')).toBe('Heuvelintervallen');
  });
});
