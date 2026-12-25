import { describe, expect, it } from 'vitest';
import { localDateOf, localTimeOf } from './dates';
import { backupAge } from '../engine/settings/settingsAttention';

// The moment is built in local time, so this works in every time zone: 00:13 is still the day before in UTC when the
// zone lies east of it.
describe('local date of a stored moment', () => {
  it('gives the local day, not the UTC day', () => {
    const moment = new Date(2026, 9, 27, 0, 13).toISOString();
    expect(localDateOf(moment)).toBe('2026-10-27');
    expect(localTimeOf(moment)).toBe('00:13');
  });
  it('leaves an ordinary date', () => {
    expect(localDateOf('2026-10-27')).toBe('2026-10-27');
  });
  it('a backup just after midnight counts as today', () => {
    const moment = new Date(2026, 9, 27, 0, 13).toISOString();
    expect(backupAge(moment, '2026-10-27').days).toBe(0);
  });
});
