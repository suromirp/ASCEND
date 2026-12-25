import { describe, it, expect } from 'vitest';
import { emptyMonthTitle, monthCompare, groupByWeek, mondayKey } from './logbookMonth';
import type { SessionLog } from '../../models/training';

const log = (id: string, date: string, minutes: number, type: SessionLog['type'] = 'cardio'): SessionLog => ({
  id, plannedSessionId: id, templateId: 'tpl_easy_run', type, completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: minutes, source: 'manual',
});
const none = new Map();
const plain = (id: string, date: string, minutes: number): SessionLog => ({ ...log(id, date, minutes, 'recovery'), templateId: 'tpl_walk' });

describe('monthCompare', () => {
  const october = [log('a', '2026-10-02', 60), log('b', '2026-10-05', 60), log('c', '2026-10-09', 60), log('d', '2026-10-20', 120)];

  it('says "nog niets" in the first days of the month and does not compare', () => {
    const r = monthCompare({ anchor: '2026-11-02', today: '2026-11-02', logs: october, plannedById: none });
    expect(r.nothingYet).toBe(true);
    expect(r.vs).toBeUndefined();
    expect(r.totals).toEqual({ minutes: 0, count: 0 });
  });

  it('shows the numbers if there is already something in an early month, without comparison', () => {
    const r = monthCompare({ anchor: '2026-11-02', today: '2026-11-04', logs: [...october, log('n', '2026-11-03', 45)], plannedById: none });
    expect(r.nothingYet).toBe(false);
    expect(r.vs).toBeUndefined();
    expect(r.totals).toEqual({ minutes: 45, count: 1 });
  });

  it('compares from the seventh day with the same days of last month', () => {
    const r = monthCompare({ anchor: '2026-11-02', today: '2026-11-10', logs: [...october, log('n', '2026-11-03', 90), log('m', '2026-11-08', 60)], plannedById: none });
    expect(r.vs).toMatchObject({ from: '2026-10-01', to: '2026-10-10', whole: false, minutes: 180, count: 3, diffMinutes: -30, diffCount: -1 });
  });

  it('compares a closed month with the whole previous month', () => {
    const r = monthCompare({ anchor: '2026-10-15', today: '2026-11-10', logs: [...october, log('s', '2026-09-10', 100)], plannedById: none });
    expect(r.vs).toMatchObject({ whole: true, from: '2026-09-01', to: '2026-09-30', minutes: 100, count: 1, diffMinutes: 200, diffCount: 3 });
  });

  it('stays silent if last month was empty or the month is still to come', () => {
    expect(monthCompare({ anchor: '2026-10-15', today: '2026-11-10', logs: october, plannedById: none }).vs).toBeUndefined();
    expect(monthCompare({ anchor: '2027-01-01', today: '2026-11-10', logs: october, plannedById: none })).toMatchObject({ nothingYet: false });
  });

  it('does not count a rest day as training', () => {
    const r = monthCompare({ anchor: '2026-10-15', today: '2026-10-20', logs: [log('r', '2026-10-03', 20, 'recovery'), log('x', '2026-10-04', 30)], plannedById: none });
    expect(r.totals.count).toBe(1);
  });
});

describe('monthCompare: short months and the year boundary', () => {
  const sum = (anchor: string, today: string, logs: SessionLog[]) => monthCompare({ anchor, today, logs, plannedById: none }).vs;

  it('on 31 March runs up to and including 28 February in an ordinary year', () => {
    const logs = [log('f1', '2027-02-27', 30), log('f2', '2027-02-28', 30), log('m', '2027-03-06', 60)];
    expect(sum('2027-03-15', '2027-03-31', logs)).toMatchObject({ from: '2027-02-01', to: '2027-02-28', minutes: 60, count: 2 });
  });

  it('on 30 March runs up to and including 29 February in a leap year', () => {
    const logs = [log('f1', '2028-02-29', 30), log('f2', '2028-02-10', 30)];
    expect(sum('2028-03-15', '2028-03-30', logs)).toMatchObject({ to: '2028-02-29', minutes: 60, count: 2 });
    // At the end of March too, because this February has a 29th day.
    expect(sum('2028-03-15', '2028-03-29', logs)).toMatchObject({ to: '2028-02-29' });
  });

  it('compares January with December of the year before', () => {
    const logs = [log('d1', '2026-12-05', 40), log('d2', '2026-12-20', 40), log('j', '2027-01-12', 50)];
    expect(sum('2027-01-10', '2027-01-15', logs)).toMatchObject({ from: '2026-12-01', to: '2026-12-15', minutes: 40, count: 1, diffMinutes: 10 });
  });

  it('compares a closed January with the whole of December', () => {
    const logs = [log('d1', '2026-12-05', 40), log('d2', '2026-12-30', 40), log('j', '2027-01-12', 50)];
    expect(sum('2027-01-10', '2027-03-01', logs)).toMatchObject({ whole: true, from: '2026-12-01', to: '2026-12-31', minutes: 80, count: 2 });
  });
});

describe('groupByWeek', () => {
  it('puts the newest week on top and within the week the newest training first', () => {
    const groups = groupByWeek([log('a', '2026-10-27', 30), log('b', '2026-10-21', 30), log('c', '2026-10-29', 30), log('d', '2026-11-01', 30)]);
    expect(groups.map((g) => g.weekStart)).toEqual(['2026-10-26', '2026-10-19']);
    expect(groups[0].logs.map((l) => l.id)).toEqual(['d', 'c', 'a']);
  });
  it('finds the Monday, also on Sunday', () => {
    expect(mondayKey('2026-11-01')).toBe('2026-10-26');
    expect(mondayKey('2026-10-26')).toBe('2026-10-26');
  });
});

describe('emptyMonthTitle', () => {
  const noRecovery = { minutes: 0, count: 0 };
  it('says "Geen trainingen in deze maand." if there are only weigh-ins', () => {
    expect(emptyMonthTitle({ beforeFirst: false, weighings: 2, recovery: noRecovery, listLogs: 0 })).toBe('Geen trainingen in deze maand.');
  });
  it('says "Nog niets" without weigh-ins, and before your first training that you had not started here yet', () => {
    expect(emptyMonthTitle({ beforeFirst: false, weighings: 0, recovery: noRecovery, listLogs: 0 })).toBe('Nog niets in deze maand.');
    expect(emptyMonthTitle({ beforeFirst: true, weighings: 3, recovery: noRecovery, listLogs: 0 })).toBe('Hier begon je nog niet.');
  });
  it('names only recovery with the minutes, also next to weigh-ins', () => {
    expect(emptyMonthTitle({ beforeFirst: false, weighings: 0, recovery: { minutes: 56, count: 1 }, listLogs: 1 })).toBe('Alleen herstel in deze maand: 56 min.');
    expect(emptyMonthTitle({ beforeFirst: false, weighings: 4, recovery: { minutes: 95, count: 2 }, listLogs: 2 })).toBe('Alleen herstel in deze maand: 1 uur 35 min.');
  });
  it('never says nothing if the list has a log that counts in another month', () => {
    const t = emptyMonthTitle({ beforeFirst: false, weighings: 0, recovery: noRecovery, listLogs: 1 });
    expect(t).toBe('Wat hier staat telt bij de maand van de geplande training.');
    expect(t).not.toMatch(/niets|geen trainingen/i);
  });
});

describe('logbook header with only recovery', () => {
  const walk = log('w', '2026-11-03', 56, 'recovery');
  it('does not say "nog niets" in the first days of the month when there is a recovery walk', () => {
    const r = monthCompare({ anchor: '2026-11-01', today: '2026-11-05', logs: [walk], plannedById: none });
    expect(r.nothingYet).toBe(false);
    expect(r.totals.count).toBe(0);
    expect(r.recovery).toEqual({ minutes: 56, count: 1 });
    expect(emptyMonthTitle({ beforeFirst: false, weighings: 0, recovery: r.recovery, listLogs: 1 })).toBe('Alleen herstel in deze maand: 56 min.');
  });
  it('gives the recovery minutes also later in the month and in a closed month', () => {
    expect(monthCompare({ anchor: '2026-11-01', today: '2026-11-20', logs: [walk], plannedById: none }).recovery).toEqual({ minutes: 56, count: 1 });
    expect(monthCompare({ anchor: '2026-11-01', today: '2026-12-20', logs: [walk], plannedById: none }).recovery).toEqual({ minutes: 56, count: 1 });
  });
  it('does not compare with a previous month with only recovery: the comparison needs a training', () => {
    const r = monthCompare({ anchor: '2026-11-01', today: '2026-11-20', logs: [log('o', '2026-10-03', 40, 'recovery'), log('n', '2026-11-04', 30)], plannedById: none });
    expect(r.vs).toBeUndefined();
    expect(r.totals).toEqual({ minutes: 30, count: 1 });
  });
  it('keeps saying "nog niets" in an early month without any log', () => {
    expect(monthCompare({ anchor: '2026-11-01', today: '2026-11-05', logs: [], plannedById: none })).toMatchObject({ nothingYet: true, recovery: { minutes: 0, count: 0 } });
  });
});

describe('logbook header with an ordinary walk', () => {
  const walk = plain('w', '2026-11-03', 45);
  const rest = log('h', '2026-11-04', 30, 'recovery');
  const month = (logs: SessionLog[]) => monthCompare({ anchor: '2026-11-01', today: '2026-11-20', logs, plannedById: none });
  const title = (logs: SessionLog[]) => { const r = month(logs); return emptyMonthTitle({ beforeFirst: false, weighings: 0, recovery: r.recovery, walks: r.walks, listLogs: logs.length }); };
  it('does not count a month with only a Wandeling as recovery', () => {
    const r = month([walk]);
    expect(r.recovery).toEqual({ minutes: 0, count: 0 });
    expect(r.walks).toEqual({ minutes: 45, count: 1 });
    expect(r.totals.count).toBe(0);
    expect(title([walk])).toBe('Alleen wandelen in deze maand: 45 min.');
    expect(title([walk])).not.toMatch(/herstel/i);
  });
  it('keeps a recovery walk with recovery', () => {
    expect(title([rest])).toBe('Alleen herstel in deze maand: 30 min.');
  });
  it('names both in a mixed month, with all minutes', () => {
    expect(title([walk, rest])).toBe('Alleen herstel en wandelen in deze maand: 1 uur 15 min.');
  });
});
