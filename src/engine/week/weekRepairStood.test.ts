import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import { addDays } from '../../utils/dates';
import { weekConcerns } from './weekConcerns';
import { previewPlanPass, type PlanPassContext } from '../planning/planPass';
import { planWeekFix } from './weekFixProposal';
import { repairWeeks } from './weekRepair';
import type { CheckInput } from './weekValidator';

// What you did can make two trainings of an agreed plan too close. An opening then moves nothing, and Week asks.

const { templates, program } = buildDefaultProgramData();
const MONDAY = '2026-10-26';
const DAYS = ['tpl_easy_run', 'tpl_lower_a', 'tpl_upper_a', 'tpl_herstel', 'tpl_upper_b', 'tpl_easy_run', 'tpl_long_run'];
const week = (monday: string): PlannedSession[] => DAYS.map((templateId, i) => ({ id: `${monday}-${i}`, templateId, scheduledDate: addDays(monday, i), weekStartDate: monday, status: 'planned', order: i }));
const rows = [...week(addDays(MONDAY, -7)), ...week(MONDAY)];
const LONG = `${addDays(MONDAY, -7)}-6`;
const LEGS = `${MONDAY}-1`;
const log = (rpe: number): SessionLog => ({ id: 'log', plannedSessionId: LONG, templateId: 'tpl_long_run', type: 'cardio', completedDate: addDays(MONDAY, -1), completedAt: `${addDays(MONDAY, -1)}T12:00:00.000Z`, variant: 'full', durationMinutes: 80, rpe, source: 'manual' });
const input = (list: PlannedSession[], logs: SessionLog[], stood?: PlannedSession[]): CheckInput =>
  ({ sessions: list, logs, templates, today: MONDAY, restDay: 4, goalDay: '2027-08-01', ...(stood ? { stood: new Map(stood.map((s) => [s.id, s])) } : {}) });
const day = (list: PlannedSession[], id: string) => list.find((s) => s.id === id)?.scheduledDate;

describe('two leg days too close by what you did', () => {
  it('a long run as planned asks nothing of the leg day after it', () => {
    expect(repairWeeks(input(rows, [log(6)], rows)).repairs).toEqual([]);
    expect(weekConcerns(input(rows, [log(6)]), MONDAY).map((c) => c.rule)).not.toContain('LEG-SPACING');
  });

  it('a very hard long run: the opening leaves the leg day, and Week proposes another day', () => {
    const logs = [log(9)];
    // A plan that is still being made does move it.
    expect(day(repairWeeks(input(rows, logs)).sessions, LEGS)).not.toBe(day(rows, LEGS));
    const opened = repairWeeks(input(rows, logs, rows));
    expect(opened.sessions).toEqual(rows);
    expect(opened.remaining.map((f) => f.rule)).toContain('LEG-SPACING');
    const concern = weekConcerns(input(rows, logs), MONDAY).find((c) => c.rule === 'LEG-SPACING')!;
    expect(planWeekFix(input(rows, logs), concern, MONDAY)?.proposal?.changes.map((c) => c.plannedSessionId)).toContain(LEGS);
  });

  it('a row that this run itself put there is still repaired', () => {
    const stood = rows.map((s) => (s.id === LEGS ? { ...s, scheduledDate: addDays(MONDAY, 3) } : s));
    expect(day(repairWeeks(input(rows, [log(9)], stood)).sessions, LEGS)).not.toBe(day(rows, LEGS));
  });

  it('too close whatever you logged is a fault of the plan and still repaired', () => {
    const close = rows.map((s) => (s.id === LEGS ? { ...s, scheduledDate: MONDAY } : s.id === `${MONDAY}-0` ? { ...s, scheduledDate: addDays(MONDAY, 1) } : s));
    expect(day(repairWeeks(input(close, [log(6)], close)).sessions, LEGS)).not.toBe(MONDAY);
  });

  it('the preview of a proposal leaves it too, so it shows what the opening after Akkoord does', () => {
    const ctx = { today: MONDAY, logs: [log(9)], templates, program, blocks: [], restDay: 4, goalDay: '2027-08-01', newId: () => 'new' } as unknown as PlanPassContext;
    expect(day(previewPlanPass(rows, ctx), LEGS)).toBe(day(rows, LEGS));
  });
});
