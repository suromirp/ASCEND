import { describe, expect, it } from 'vitest';
import { trekImportanceHint } from './trek';

describe('trekImportanceHint names the goal', () => {
  it('without goal it says "je doel"', () => {
    expect(trekImportanceHint('training', 3)).toContain('richting je doel.');
    expect(trekImportanceHint('goal', 3)).toContain('richting je doel.');
  });
  it('with a goal it contains the name and never the GR5', () => {
    for (const t of [trekImportanceHint('training', 3, 'Marathon'), trekImportanceHint('goal', 3, 'Marathon')]) {
      expect(t).toContain('richting Marathon.');
      expect(t).not.toContain('GR5');
    }
  });
});
