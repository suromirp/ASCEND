import { describe, expect, it } from 'vitest';
import type { PlanChangeItem } from '../../models/planChange';
import { changeCounts, sameLengthIds } from './changeCounts';

// Made-up dates.
const TODAY = '2027-01-04';
const item = (plannedSessionId: string, fromDate?: string, toDate?: string) => ({ plannedSessionId, fromDate, toDate }) as PlanChangeItem;

describe('how many trainings a proposal changes', () => {
  it('counts a training in the next two weeks by either of its days', () => {
    expect(changeCounts([item('a', '2027-01-17'), item('b', '2027-01-18'), item('c', '2027-01-30', '2027-01-16'), item('d', undefined, '2027-03-01')], [], TODAY)).toEqual({ near: 2, later: 2, onlyLengths: false });
  });
  it('counts a training that only gets another length too', () => {
    const lengths = [{ id: 'x', date: '2027-01-10' }, { id: 'y', date: '2027-01-17' }, { id: 'z', date: '2027-01-24' }];
    expect(changeCounts([], lengths, TODAY)).toEqual({ near: 2, later: 1, onlyLengths: true });
    expect(changeCounts([item('d', undefined, '2027-03-01')], lengths, TODAY)).toEqual({ near: 2, later: 2, onlyLengths: false });
  });
  it('finds the trainings of which the minutes stay the same, with a fixed length that comes or goes', () => {
    const on = (id: string, more = {}) => ({ ...item(id, '2027-01-10', '2027-01-10'), action: 'move', ...more }) as PlanChangeItem;
    const now = (id: string) => ({ comes: 45, goes: 45, longer: 45, moved: 45, other: 45 })[id];
    const after = (id: string) => (id === 'longer' ? 75 : now(id));
    expect(sameLengthIds([on('comes', { plannedMinutes: 45 }), on('goes'), on('longer', { plannedMinutes: 75 }), on('moved', { toDate: '2027-01-11' }), on('other', { templateId: 'tpl_walk' }), on('unknown')], now, after)).toEqual(['comes', 'goes']);
  });
  it('counts another day and another length of one training once', () => {
    expect(changeCounts([item('x', '2027-01-10', '2027-01-11')], [{ id: 'x', date: '2027-01-11' }], TODAY)).toEqual({ near: 1, later: 0, onlyLengths: false });
  });
});
