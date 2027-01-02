// Around a holiday no six training days in a row, unless your own week has six. Made up.

import { describe, expect, it } from 'vitest';
import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession } from '../../models/training';
import type { PlanPassContext } from './planPass';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { addDays, weekdayOf } from '../../utils/dates';
import { planLeaveChange } from '../week/leaveProposal';
import { planPass } from './planPass';
import { applyPlanChangeItems } from './proposalEngine';

const { templates } = buildDefaultProgramData();
const TODAY = '2026-11-02';
const room = { preferredMinutes: 200, softFlexMinutes: 30 };
const dailyTimeBudget = { mon: room, tue: room, wed: room, thu: room, fri: room, sat: room, sun: room };
type Pattern = [number, string][];
const FIVE: Pattern = [[1, 'tpl_upper_a'], [2, 'tpl_lower_a'], [3, 'tpl_easy_run'], [5, 'tpl_hill_intervals'], [6, 'tpl_long_run']];
const SIX: Pattern = [[1, 'tpl_upper_a'], [2, 'tpl_lower_a'], [3, 'tpl_easy_run'], [4, 'tpl_upper_b'], [5, 'tpl_hill_intervals'], [6, 'tpl_long_run']];

const live = (list: PlannedSession[]) => list.filter((s) => s.status !== 'skipped');
const where = (list: PlannedSession[]) => live(list).map((s) => `${s.scheduledDate} ${s.templateId}`).sort();

function withHoliday(pattern: Pattern, startDate: string, days: number, { extra = [], today = TODAY }: { extra?: PlannedSession[]; today?: string } = {}) {
  const period: LeavePeriod = { id: 'v', kind: 'no_training', startDate, endDate: addDays(startDate, days - 1) };
  const plan = Array.from({ length: 7 }, (_, w) => addDays(TODAY, w * 7)).flatMap((monday) =>
    pattern.map(([d, templateId], i): PlannedSession => ({ id: `${monday}-${i}`, templateId, scheduledDate: addDays(monday, d), weekStartDate: monday, status: 'planned', order: i }))).concat(extra);
  let n = 0;
  const context = (leave: LeavePeriod[]): PlanPassContext => ({
    today, logs: [], templates, program: null, blocks: [], restDay: 0, goalDay: '2027-08-01', newId: () => `new-${n++}`, leave, dailyTimeBudget,
    leaveAround: 'wide', slotDays: new Map(pattern.map(([d, t]) => [t, d + 1])), until: addDays(period.endDate, 21),
  });
  const { proposal } = planLeaveChange({ mode: 'add', period, existing: [], sessions: plan, logs: [], templates, today, goals: [], context });
  const after = applyPlanChangeItems(proposal.changes, plan).sessions;
  return { after, again: planPass(after, context([period])).sessions };
}

/** The longest row of days with a training. */
function longestRow(list: PlannedSession[], from = TODAY): number {
  const days = new Set(live(list).map((s) => s.scheduledDate));
  let row = 0;
  let longest = 0;
  for (let d = from; d < addDays(TODAY, 49); d = addDays(d, 1)) {
    row = days.has(d) ? row + 1 : 0;
    longest = Math.max(longest, row);
  }
  return longest;
}

describe('the days in a row around a holiday', () => {
  const starts = Array.from({ length: 7 }, (_, i) => addDays('2026-11-16', i));

  it.each(starts.map((d) => [weekdayOf(d), d]))('a holiday of three days from %s leaves at most five in a row, and the next run moves nothing', (_, start) => {
    const { after, again } = withHoliday(FIVE, start, 3);
    expect(longestRow(after)).toBeLessThanOrEqual(5);
    expect(where(again)).toEqual(where(after));
  });

  it('a holiday of nine days never gives more than six in a row', () => {
    for (const start of starts) expect(longestRow(withHoliday(FIVE, start, 9).after)).toBeLessThanOrEqual(6);
  });

  it('one week with a sixth day does not make six days your choice', () => {
    const monday = addDays(TODAY, 35);
    const extra: PlannedSession[] = [{ id: 'extra', templateId: 'tpl_upper_b', scheduledDate: addDays(monday, 4), weekStartDate: monday, status: 'planned', order: 9 }];
    expect(longestRow(withHoliday(FIVE, starts[4], 3, { extra }).after.filter((s) => s.scheduledDate < monday))).toBeLessThanOrEqual(5);
  });

  it('a training you missed is no training day', () => {
    const today = '2026-11-16';
    expect(longestRow(withHoliday(FIVE, '2026-11-20', 9, { today }).after, today)).toBeLessThanOrEqual(5);
  });

  it('the days after the stretch count too, so a row does not run on into the next week', () => {
    const row = [[0, 'tpl_lower_a'], [1, 'tpl_upper_a'], [2, 'tpl_hill_intervals'], [3, 'tpl_easy_run'], [4, 'tpl_long_run']] as Pattern;
    for (const start of starts.slice(1, 4)) expect(longestRow(withHoliday(row, start, 3).after)).toBeLessThanOrEqual(5);
  });

  it('five trainings and a mountain hike every week are six days too', () => {
    const hike: Pattern = [...FIVE, [4, 'tpl_bergconditie']];
    const start = starts[1];
    const { after } = withHoliday(hike, start, 9);
    expect(longestRow(after)).toBeGreaterThanOrEqual(6);
  });

  it('someone with six training days keeps six', () => {
    expect(longestRow(withHoliday(SIX, starts[4], 2).after)).toBeGreaterThanOrEqual(6);
  });
});
