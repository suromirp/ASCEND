import { describe, expect, it } from 'vitest';
import { injuryChangedSince } from './injuryKind';

describe('injuryChangedSince', () => {
  const since = '2026-10-20T08:00:00.000Z';

  it('does not count muscle soreness and stiffness, not even when just reported', () => {
    expect(injuryChangedSince([{ kind: 'spierpijn', date: '2026-10-25' }, { kind: 'stijf', date: '2026-10-25', resolvedDate: '2026-10-26' }], since)).toBe(false);
  });

  it('counts a new pain report and a solved one, also without kind', () => {
    expect(injuryChangedSince([{ date: '2026-10-25' }], since)).toBe(true);
    expect(injuryChangedSince([{ kind: 'pijn', date: '2026-09-01', resolvedDate: '2026-10-25' }], since)).toBe(true);
  });

  it('does not count an old pain report', () => {
    expect(injuryChangedSince([{ kind: 'pijn', date: '2026-09-01' }], since)).toBe(false);
  });
});
