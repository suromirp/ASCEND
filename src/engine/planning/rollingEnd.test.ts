import { describe, it, expect } from 'vitest';
import { rollingCutoff, rowsPastRollingEnd } from './rollingEnd';
import type { PlannedSession } from '../../models/training';

const row = (id: string, date: string, extra: Record<string, unknown> = {}): PlannedSession => ({ id, templateId: 'tpl_long_run', scheduledDate: date, weekStartDate: date, status: 'planned', ...extra }) as unknown as PlannedSession;

describe('rollingEnd', () => {
  it('the end is the programme, or the day after the last race if that falls later', () => {
    expect(rollingCutoff('2027-04-05', [])).toBe('2027-04-05');
    expect(rollingCutoff('2027-04-05', ['2027-04-18', '2027-03-01'])).toBe('2027-04-19');
    expect(rollingCutoff('2027-04-05', ['2027-03-01'])).toBe('2027-04-05');
  });
  it('only open rows of the system on or after the end, never a walk of a period', () => {
    const rows = [row('a', '2027-04-04'), row('b', '2027-04-05'), row('c', '2027-05-01', { lock: { by: 'user', at: 'x' } }), row('d', '2027-05-02', { leave: { periodId: 'p' } })];
    const got = rowsPastRollingEnd(rows, '2027-04-05', { open: () => true, mayGo: (s) => !s.lock });
    expect(got.map((s) => s.id)).toEqual(['b']);
  });
});
