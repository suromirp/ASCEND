import { describe, expect, it } from 'vitest';
import type { PlannedSession } from '../../models/training';
import { oneTestPerWeek } from './testSlot';

const row = (id: string, templateId: string, scheduledDate: string, over: Partial<PlannedSession> = {}): PlannedSession =>
  ({ id, templateId, scheduledDate, weekStartDate: '2027-01-04', status: 'planned', order: 0, ...over }) as PlannedSession;
const slot = (rows: PlannedSession[], allowed: (date: string) => boolean = () => true, fixed: string[] = []) =>
  oneTestPerWeek(rows, new Set(rows.map((r) => r.id).filter((id) => !fixed.includes(id))), 'test', ['easy'], allowed)('2027-01-06');

describe('the one test of a week', () => {
  const easy = row('easy', 'easy', '2027-01-05');
  const test = row('test', 'test', '2027-01-07');

  it('is the test that stands, or else the earliest run', () => {
    expect(slot([easy, test])).toBe('test');
    expect(slot([row('later', 'easy', '2027-01-08'), easy])).toBe('easy');
    expect(slot([easy, { ...test, status: 'skipped' }], undefined, ['test'])).toBe('test');
  });

  it('stays the test you moved to another week, unless a holiday dropped it', () => {
    const moved = { ...test, scheduledDate: '2027-01-12', movedFromDate: '2027-01-07' };
    expect(slot([easy, moved], undefined, ['test'])).toBe('test');
    expect(slot([easy, { ...moved, status: 'skipped', leave: { periodId: 'h', role: 'dropped' } }])).toBe('easy');
  });

  it('is never on a day that allows no test while another run can take it', () => {
    const notEarly = (date: string) => date > '2027-01-06';
    expect(slot([easy, row('later', 'easy', '2027-01-08')], notEarly)).toBe('later');
    expect(slot([{ ...test, scheduledDate: '2027-01-05' }, row('later', 'easy', '2027-01-08')], notEarly)).toBe('later');
  });
});
