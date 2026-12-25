import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import { addDays } from '../../utils/dates';
import { adviceSessionIds, weekFixId, weekNotice, weekNoticeConcerns } from './weekFixProposal';
import type { CheckInput } from './weekValidator';

// The concerns of a week come at once, and the proposal only on request.
const { templates } = buildDefaultProgramData();
const MONDAY = '2026-10-26';
const lock = { by: 'proposal' as const, at: '2026-10-20T10:00:00.000Z' };
const FULL = ['tpl_long_run', 'tpl_upper_a', 'tpl_lower_a', 'tpl_easy_run', 'tpl_upper_b', 'tpl_hills_descent', 'tpl_long_run'];
const sessions: PlannedSession[] = FULL.map((templateId, i) => ({ id: `w-${i}`, templateId, scheduledDate: addDays(MONDAY, i), weekStartDate: MONDAY, status: 'moved', order: i, lock }));
const input: CheckInput = { sessions, logs: [], templates, today: '2026-10-21', restDay: 4, goalDay: '2027-08-01' };

describe('weekNoticeConcerns', () => {
  it('gives the same notices as weekNotice, without proposals', () => {
    const quick = weekNoticeConcerns(input, MONDAY);
    const full = weekNotice(input, MONDAY, true);
    expect(quick.concerns.map((c) => c.key)).toEqual(full.concerns.map((c) => c.key));
    expect(quick.fixes).toEqual({});
    expect(Object.keys(full.fixes).length).toBeGreaterThan(0);
  });

  it('knows from a notice id which proposal belongs to it, without computing it', () => {
    const full = weekNotice(input, MONDAY, true);
    for (const c of weekNoticeConcerns(input, MONDAY).concerns) {
      if (full.fixes[c.key]) expect(weekFixId(c, sessions)).toBe(full.fixes[c.key].id);
    }
  });

  it('counts what Vandaag already covers', () => {
    const quick = weekNoticeConcerns(input, MONDAY);
    const taken = adviceSessionIds([{ id: 'x', trigger: 'plan_update', ruleId: 'R', title: '', effect: '', why: '', priority: 1, proposal: { id: 'p', trigger: 'plan_check', issue: '', changes: [{ plannedSessionId: 'w-3', action: 'remove', reason: '', generatedBy: [] }], alternatives: [], consequences: '', explanation: '', createdAt: '' } }]);
    expect(weekNoticeConcerns(input, MONDAY, taken).covered.length).toBeGreaterThan(0);
    expect(quick.covered).toEqual([]);
  });

  it('stays under 50 ms, so drawing does not wait', () => {
    // A fixed limit, because comparing two separate times varies with the load on the machine.
    weekNoticeConcerns(input, MONDAY);
    const t0 = performance.now();
    weekNoticeConcerns(input, MONDAY);
    expect(performance.now() - t0).toBeLessThan(50);
  });
});
