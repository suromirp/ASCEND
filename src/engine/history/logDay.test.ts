import { describe, expect, it } from 'vitest';
import { logDay, logsInRange, plannedByIdOf, withoutLog } from './logDay';

const planned = plannedByIdOf([{ id: 'p1', scheduledDate: '2026-10-29' }, { id: 'p2', scheduledDate: '2026-11-05' }]);
const mf = { source: 'macrofactor' as const };

describe('logDay', () => {
  it('takes the day of the planned training when a MacroFactor log is a day earlier', () => {
    expect(logDay({ completedDate: '2026-10-28', plannedSessionId: 'p1', ...mf }, planned)).toBe('2026-10-29');
  });
  it('keeps its own date for a manual log or a watch log', () => {
    expect(logDay({ completedDate: '2026-10-28', plannedSessionId: 'p1', source: 'manual' }, planned)).toBe('2026-10-28');
    expect(logDay({ completedDate: '2026-10-28', plannedSessionId: 'p1', source: 'garmin' }, planned)).toBe('2026-10-28');
  });
  it('keeps its own date when the planned session is a day earlier', () => {
    expect(logDay({ completedDate: '2026-10-30', plannedSessionId: 'p1', ...mf }, planned)).toBe('2026-10-30');
  });
  it('keeps its own date with more than a day of difference or the same day', () => {
    expect(logDay({ completedDate: '2026-10-27', plannedSessionId: 'p1', ...mf }, planned)).toBe('2026-10-27');
    expect(logDay({ completedDate: '2026-10-29', plannedSessionId: 'p2', ...mf }, planned)).toBe('2026-10-29');
    expect(logDay({ completedDate: '2026-10-29', plannedSessionId: 'p1', ...mf }, planned)).toBe('2026-10-29');
  });
  it('keeps its own date without a planned training', () => {
    expect(logDay({ completedDate: '2026-10-28', ...mf }, planned)).toBe('2026-10-28');
    expect(logDay({ completedDate: '2026-10-28', plannedSessionId: 'weg', ...mf }, planned)).toBe('2026-10-28');
  });
});

describe('logsInRange', () => {
  it('counts a log in the month of its planned day, the list stays on the file', () => {
    const p = plannedByIdOf([{ id: 'p1', scheduledDate: '2026-11-01' }]);
    const late = { completedDate: '2026-10-31', plannedSessionId: 'p1', ...mf };
    expect(logsInRange([late], p, '2026-10-01', '2026-10-31')).toEqual([]);
    expect(logsInRange([late], p, '2026-11-01', '2026-11-30')).toEqual([late]);
    const plain = { completedDate: '2026-10-31', plannedSessionId: 'p1', source: 'manual' as const };
    expect(logsInRange([plain], p, '2026-10-01', '2026-10-31')).toEqual([plain]);
  });
});

describe('withoutLog', () => {
  it('leaves out sessions with a log', () => {
    expect(withoutLog([{ id: 'a' }, { id: 'b' }], [{ plannedSessionId: 'a' }, {}])).toEqual([{ id: 'b' }]);
  });
});

describe('today is done', () => {
  it('an ordinary log of today counts for today, also without a planned session', () => {
    const p = plannedByIdOf([]);
    expect(logDay({ completedDate: '2026-10-31', source: 'manual' }, p)).toBe('2026-10-31');
    expect(logDay({ completedDate: '2026-10-31', plannedSessionId: 'weg', source: 'garmin' }, p)).toBe('2026-10-31');
  });
});
