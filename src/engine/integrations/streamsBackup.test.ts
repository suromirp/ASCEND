import { describe, expect, it } from 'vitest';
import { logIdsForBackup, resolveStreamsBackup } from './streamsBackup';

describe('resolveStreamsBackup', () => {
  it('by default the last 2 years', () => {
    expect(resolveStreamsBackup(undefined)).toBe('twoYears');
    expect(resolveStreamsBackup({})).toBe('twoYears');
    expect(resolveStreamsBackup({ streamsInBackup: true })).toBe('twoYears');
  });
  it('the old switch off becomes Geen reeksen', () => {
    expect(resolveStreamsBackup({ streamsInBackup: false })).toBe('none');
  });
  it('a chosen value goes before the old switch', () => {
    expect(resolveStreamsBackup({ streamsBackup: 'all', streamsInBackup: false })).toBe('all');
    expect(resolveStreamsBackup({ streamsBackup: 'none' })).toBe('none');
    expect(resolveStreamsBackup({ streamsBackup: 'wat' as never })).toBe('twoYears');
  });
});

describe('logIdsForBackup', () => {
  const logs = [
    { id: 'nieuw', completedDate: '2026-10-01' },
    { id: 'grens', completedDate: '2024-10-31' },
    { id: 'oud', completedDate: '2024-10-30' },
  ];
  it('the last 2 years, from the day exactly 2 years back', () => {
    expect([...logIdsForBackup(logs, 'twoYears', '2026-10-31')]).toEqual(['nieuw', 'grens']);
  });
  it('all or none', () => {
    expect(logIdsForBackup(logs, 'all', '2026-10-31').size).toBe(3);
    expect(logIdsForBackup(logs, 'none', '2026-10-31').size).toBe(0);
  });
});
