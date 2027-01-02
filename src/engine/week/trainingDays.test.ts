import { describe, expect, it } from 'vitest';
import type { PlannedSession } from '../../models/training';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { addDays, isoWeekday, mondayOfWeek } from '../../utils/dates';
import { changeTrainingDays, dayGuide, trainingDayItems, trainingDaysNow, weekNow } from './trainingDays';

// The days you train on, changed later than at the start. Made-up weeks.

const { templates } = buildDefaultProgramData();
const OPEN = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
const TODAY = '2026-10-26'; // A Monday.
const plan = (days: number[], settings = {}, goal: 'trek' | 'race' | 'fit' = 'trek') => changeTrainingDays({ templates, settings, allowedDays: OPEN, goal, days });
const trainings = (days: Record<string, number>) => Object.fromEntries(Object.entries(days).filter(([id]) => id !== 'tpl_herstel'));

const was = weekNow(templates, {});
const row = (templateId: string, week: number, day: number, patch: Partial<PlannedSession> = {}): PlannedSession => {
  const scheduledDate = addDays(TODAY, week * 7 + day - 1);
  return { id: `${templateId}-${week}-${day}`, templateId, scheduledDate, weekStartDate: mondayOfWeek(scheduledDate), status: 'planned', order: 0, ...patch };
};
const weekOf = (week: number) => Object.entries(was).map(([id, day]) => row(id, week, day));
const itemsFor = (sessions: PlannedSession[], days: number[]) => trainingDayItems({ sessions, logs: [], today: TODAY, placeFrom: TODAY, was, change: plan(days)!, reason: { move: 'm', remove: 'r' } });

describe('the days you have now', () => {
  it('are every day but the rest day for who never chose, and your own days for who did', () => {
    expect(trainingDaysNow({}, OPEN)).toEqual([2, 3, 4, 5, 6, 7]);
    expect(trainingDaysNow({ restDay: 4 }, OPEN)).toEqual([1, 2, 3, 5, 6, 7]);
    expect(trainingDaysNow({ weekShape: { days: { tpl_easy_run: 2 }, allowed: [1, 2, 4] } }, OPEN)).toEqual([1, 2, 4]);
    expect(trainingDaysNow({}, ['tue', 'thu', 'sun'])).toEqual([2, 4, 7]);
  });

  it('give the same week back, so nothing moves', () => {
    const same = plan([2, 3, 4, 5, 6, 7])!;
    expect(trainings(same.shape.days)).toEqual(was);
    expect([same.restDay, same.added, same.removed]).toEqual([1, [], []]);
    expect(itemsFor([...weekOf(0), ...weekOf(1)], [2, 3, 4, 5, 6, 7]).items).toEqual([]);
  });
});

describe('other days', () => {
  it('nothing stands on a day you switched off, for every choice of two days or more', () => {
    for (let mask = 0; mask < 128; mask++) {
      const days = OPEN.map((_, i) => i + 1).filter((d) => mask & (1 << (d - 1)));
      const change = plan(days);
      if (days.length < 2) expect(change).toBeUndefined();
      else {
        const on = Object.values(trainings(change!.shape.days));
        expect(on.every((d) => days.includes(d))).toBe(true);
        expect(new Set(on).size).toBe(on.length);
        expect(on).not.toContain(change!.restDay);
      }
    }
  });

  it('no day and one day give no week; all seven leave one day empty', () => {
    expect(plan([])).toBeUndefined();
    expect(plan([3])).toBeUndefined();
    expect(dayGuide(plan([1, 2, 3, 4, 5, 6, 7])!.shape.days, templates).empty).toBe(1);
  });

  it('fewer days take the least important trainings off, and the days back bring them back', () => {
    const fewer = plan([2, 4, 6, 7])!;
    expect(fewer.removed).toHaveLength(Object.keys(was).length - 4);
    expect(fewer.shape.days.tpl_long_run).toBeGreaterThan(5);
    const back = plan([2, 3, 4, 5, 6, 7], { weekShape: fewer.shape, restDay: fewer.restDay })!;
    expect(Object.keys(trainings(back.shape.days)).sort()).toEqual(Object.keys(was).sort());
  });

  it('who trains less than the days allow gets no training more with another day', () => {
    const settings = { weekShape: { days: { tpl_easy_run: 2, tpl_long_run: 7 }, allowed: [2, 4, 6, 7] }, restDay: 1 };
    expect(plan([2, 3, 4, 6, 7], settings)!.added).toEqual([]);
  });

  it('a week without strength stays without', () => {
    const settings = { weekShape: { days: { tpl_easy_run: 2, tpl_long_run: 7 }, allowed: [2, 7] }, restDay: 1 };
    expect(plan([2, 4, 7], settings)!.added).toEqual(['tpl_hill_intervals']);
  });
});

describe('the rows of the plan', () => {
  const closed = was.tpl_hill_intervals;
  const without = Object.values(was).filter((d) => d !== closed).sort();
  it('only the day that closes and what has to make room moves', () => {
    const { items } = itemsFor([...weekOf(0), ...weekOf(1)], [1, ...without]);
    expect(items.length).toBeGreaterThan(0);
    for (const i of items.filter((x) => x.action === 'move')) expect([1, ...without]).toContain(isoWeekday(i.toDate!));
    expect(items.every((i) => mondayOfWeek(i.fromDate!) === mondayOfWeek(i.toDate ?? i.fromDate!))).toBe(true);
  });

  it('what you moved, fixed, did or skipped stays, and so does a holiday', () => {
    const yours = [
      row('tpl_hill_intervals', 1, closed, { lock: { by: 'user', at: 'x' } }), row('tpl_hill_intervals', 2, closed, { status: 'moved' }),
      row('tpl_hill_intervals', 3, closed, { status: 'skipped' }), row('tpl_hill_intervals', 4, closed, { leave: { periodId: 'p', role: 'added' } as never }),
    ];
    const { items, stays } = itemsFor(yours, [1, ...without]);
    expect(items).toEqual([]);
    expect(stays.map((s) => s.id)).toEqual(yours.slice(0, 2).map((s) => s.id));
  });

  it('a training an earlier Akkoord fixed goes only when its own day closes', () => {
    const lock = { by: 'proposal' as const, at: 'x', proposalId: 'p' };
    const open = without[0];
    const { items } = itemsFor([row('tpl_hill_intervals', 1, closed, { lock }), row('tpl_hill_intervals', 2, open, { lock })], [1, ...without]);
    expect(items.map((i) => i.plannedSessionId)).toEqual([`tpl_hill_intervals-1-${closed}`]);
  });

  it('a training that is only there in some weeks goes to the nearest free day', () => {
    const settings = { weekShape: { days: { tpl_upper_a: 2, tpl_lower_a: 3, tpl_hill_intervals: 4, tpl_long_run: 7 }, allowed: [1, 2, 3, 4, 5, 6, 7] }, restDay: 1 };
    const change = plan([2, 3, 4, 6, 7], settings)!;
    const sessions = [...Object.entries(weekNow(templates, settings)).map(([id, day]) => row(id, 1, day)), row('tpl_easy_run', 1, 5)];
    const { items } = trainingDayItems({ sessions, logs: [], today: TODAY, placeFrom: TODAY, was: weekNow(templates, settings), change, reason: { move: 'm', remove: 'r' } });
    expect(items.map((i) => [i.plannedSessionId, isoWeekday(i.toDate!)])).toEqual([['tpl_easy_run-1-5', 6]]);
  });

  it('the second one of a kind in a week goes to a free day, never on top of the first', () => {
    const settings = { weekShape: { days: { tpl_upper_a: 2, tpl_lower_a: 3, tpl_hill_intervals: 4, tpl_long_run: 7 }, allowed: [1, 2, 3, 4, 5, 6, 7] }, restDay: 1 };
    const change = plan([2, 3, 4, 6, 7], settings)!;
    const sessions = [...Object.entries(weekNow(templates, settings)).map(([id, day]) => row(id, 1, day)), row('tpl_hill_intervals', 1, 5)];
    const { items } = trainingDayItems({ sessions, logs: [], today: TODAY, placeFrom: TODAY, was: weekNow(templates, settings), change, reason: { move: 'm', remove: 'r' } });
    expect(items.map((i) => [i.plannedSessionId, isoWeekday(i.toDate!)])).toEqual([['tpl_hill_intervals-1-5', 6]]);
  });

  it('a sport of your own on a closed day is never touched', () => {
    expect(itemsFor([row('sport_fixed', 1, closed)], [1, ...without]).items).toEqual([]);
  });
});

describe('the three guidelines', () => {
  it('count over the edge of the week', () => {
    expect(dayGuide({ tpl_easy_run: 1, tpl_upper_a: 2, tpl_lower_a: 6, tpl_long_run: 7 }, templates)).toMatchObject({ empty: 3, inRow: 4 });
    expect(dayGuide(was, templates)).toMatchObject({ empty: 1, inRow: 6 });
    expect(dayGuide({ tpl_upper_a: 2 }, templates).between).toBeUndefined();
  });
});
