import { describe, expect, it } from 'vitest';
import { cleanSettings } from './backupClean/cleanSettings';

describe('stravaTextParts in a backup', () => {
  it('keeps a valid choice', () => {
    const skipped = { n: 0 };
    expect(cleanSettings({ stravaTextParts: 'title' }, skipped)?.stravaTextParts).toBe('title');
    expect(cleanSettings({ stravaTextParts: 'title-line' }, skipped)?.stravaTextParts).toBe('title-line');
    expect(skipped.n).toBe(0);
  });

  it('drops an unknown value and counts it', () => {
    const skipped = { n: 0 };
    const out = cleanSettings({ stravaTextParts: 'alles', stravaText: false }, skipped);
    expect(out && 'stravaTextParts' in out).toBe(false);
    expect(out?.stravaText).toBe(false);
    expect(skipped.n).toBe(1);
  });

  it('an old backup without the field stays as it is', () => {
    const skipped = { n: 0 };
    const out = cleanSettings({ stravaText: true }, skipped);
    expect(out && 'stravaTextParts' in out).toBe(false);
    expect(skipped.n).toBe(0);
  });
});
