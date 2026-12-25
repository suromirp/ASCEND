import { describe, it, expect } from 'vitest';
import { proposeBackOnPlan, proposeMove } from './scheduleProposals';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { daysBetween } from '../../utils/dates';
import type { PlannedSession } from '../../models/training';

// "Toch doen" puts a skipped training back on its own day when the rules allow it, and otherwise gives a proposal.

const { templates } = buildDefaultProgramData();
const WEEK = '2026-10-19';
const TODAY = '2026-10-20';
const row = (id: string, templateId: string, date: string, status: PlannedSession['status'] = 'planned'): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: WEEK, status, order: 0 });

describe('Toch doen: a skipped training back on the planning', () => {
  it('if it fits on its day, it is there again, without another change', () => {
    const week = [row('run', 'tpl_easy_run', '2026-10-19'), row('upper', 'tpl_upper_b', '2026-10-23', 'skipped'), row('long', 'tpl_long_run', '2026-10-25')];
    const p = proposeBackOnPlan(week, templates, 'upper', [], null, undefined, undefined, TODAY);
    expect(p.resolved).toBe(true);
    expect(p.changes).toEqual([expect.objectContaining({ sessionId: 'upper', fromDate: '2026-10-23', toDate: '2026-10-23', restore: true })]);
  });

  it('if it conflicts with a heavy leg day, a proposal comes that moves the other', () => {
    const week = [row('lower', 'tpl_lower_a', '2026-10-21', 'skipped'), row('hills', 'tpl_hill_intervals', '2026-10-22')];
    const p = proposeBackOnPlan(week, templates, 'lower', [], null, undefined, undefined, TODAY);
    expect(p.changes[0]).toMatchObject({ sessionId: 'lower', restore: true });
    expect(p.changes.length).toBeGreaterThan(1);
  });

  it('a day that is already past cannot come back', () => {
    const week = [row('upper', 'tpl_upper_b', '2026-10-19', 'skipped')];
    const p = proposeBackOnPlan(week, templates, 'upper', [], null, undefined, undefined, TODAY);
    expect(p.changes).toEqual([]);
    expect(p.resolved).toBe(false);
  });
});

describe('moving on the 48 hour rule', () => {
  it('does not swap Heuvelsprints en afdalen and the long endurance run over until they are still 24 hours apart in the wrong order', () => {
    // The hills go from Saturday to Sunday, where the long run stands. The week is full, so only Saturday comes
    // free.
    const week = [
      row('run', 'tpl_easy_run', '2026-10-19'), row('upa', 'tpl_upper_a', '2026-10-20'), row('lower', 'tpl_lower_a', '2026-10-21'), row('rest', 'tpl_herstel', '2026-10-22'),
      row('upb', 'tpl_upper_b', '2026-10-23'), row('hills', 'tpl_hills_descent', '2026-10-24'), row('long', 'tpl_long_run', '2026-10-25'),
    ];
    const p = proposeMove(week, templates, 'hills', '2026-10-25', [], null, undefined, undefined, TODAY);
    const long = p.changes.find((c) => c.sessionId === 'long');
    // The long run on Saturday with the hills after it on Sunday would solve nothing.
    expect(p.resolved && long ? daysBetween(long.toDate, '2026-10-25') : undefined).not.toBe(1);
    // The text must match what the proposal does.
    if (!p.resolved) expect(p.reason).not.toMatch(/schuift op\.$/);
  });
});
