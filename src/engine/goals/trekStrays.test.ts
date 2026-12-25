import { describe, it, expect } from 'vitest';
import { planPass, type PlanPassContext } from '../planning/planPass';
import { planLeaveChange, type LeavePlan } from '../week/leaveProposal';
import { applyPlanChangeItems } from '../planning/proposalEngine';
import { trekToPeriod } from './trek';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { PlanChangeProposal } from '../../models/planChange';
import { strayTrekRows } from '../week/leaveStrays';
import { addDays } from '../../utils/dates';

// Older versions left a skipped mountain hike behind for every day of a tocht that was changed or removed. A day that
// the tocht placed itself now goes away with it.

const { templates } = buildDefaultProgramData();
const TODAY = '2026-10-22';
const DAYS = ['tpl_easy_run', 'tpl_upper_a', 'tpl_lower_a', 'tpl_herstel', 'tpl_upper_b', 'tpl_hill_intervals', 'tpl_long_run'];
const week = (monday: string): PlannedSession[] => DAYS.map((templateId, i) => ({ id: `${monday}-${i}`, templateId, scheduledDate: addDays(monday, i), weekStartDate: monday, status: 'planned', order: i }));
const WEEKS = ['2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23'];

function context(leave: LeavePeriod[]): PlanPassContext {
  let n = 0;
  return { today: TODAY, logs: [], templates, program: null, blocks: [], restDay: 4, goalDay: '2027-08-01', newId: () => `n${n++}`, leave };
}
const trek = (days: number) => trekToPeriod({ name: 'Ardennen', startDate: '2026-11-07', days, terrain: 'mountain', tent: false, importance: 'goal' }, 'trek-ardennen');

let counter = 0;
function change(mode: 'add' | 'remove', period: LeavePeriod, existing: LeavePeriod[], sessions: PlannedSession[], replaces?: LeavePeriod): LeavePlan {
  return planLeaveChange({ mode, period, replaces, existing, sessions, logs: [], templates, today: TODAY, context: (p) => context(p) });
}
const accept = (plan: LeavePlan, sessions: PlannedSession[]) =>
  applyPlanChangeItems(plan.proposal.changes, sessions, () => `acc-${counter++}`, { by: 'proposal', proposalId: plan.proposal.id, at: '2026-10-22T08:00:00.000Z' }).sessions;
const skippedHikes = (list: PlannedSession[]) => list.filter((s) => s.status === 'skipped' && s.templateId === 'tpl_mountain_hike');
const hikesOn = (list: PlannedSession[], date: string) => list.filter((s) => s.scheduledDate === date && s.templateId === 'tpl_mountain_hike');

describe('changing and deleting a trek leaves no skipped trek days', () => {
  const base = planPass(WEEKS.flatMap(week), context([])).sessions;
  const t3 = trek(3);
  const t4 = trek(4);
  const t2 = trek(2);

  it('after changing only the new trek days are there, without a skipped row next to them', () => {
    const s1 = accept(change('add', t3, [], base), base);
    expect(hikesOn(s1, '2026-11-07')).toHaveLength(1);
    const s2 = accept(change('add', t4, [t3], s1, t3), s1);
    expect(skippedHikes(s2)).toEqual([]);
    for (const day of ['2026-11-07', '2026-11-08', '2026-11-09', '2026-11-10']) expect(hikesOn(s2, day)).toHaveLength(1);
  });

  it('changing twice and then deleting gives the starting planning back, without a row too many', () => {
    const s1 = accept(change('add', t3, [], base), base);
    const s2 = accept(change('add', t4, [t3], s1, t3), s1);
    const s3 = accept(change('add', t2, [t4], s2, t4), s2);
    expect(skippedHikes(s3)).toEqual([]);
    const s4 = accept(change('remove', t2, [t2], s3), s3);
    expect(skippedHikes(s4)).toEqual([]);
    expect(s4.length).toBe(base.length);
    expect(s4.filter((s) => s.status === 'skipped').length).toBe(base.filter((s) => s.status === 'skipped').length);
  });

  it('the delete proposal removes a placed trek day instead of skipping it', () => {
    const s1 = accept(change('add', t3, [], base), base);
    const placed = s1.filter((s) => s.leave?.role === 'placed').map((s) => s.id);
    expect(placed.length).toBeGreaterThan(0);
    const items = change('remove', t3, [t3], s1).proposal.changes.filter((c) => placed.includes(c.plannedSessionId ?? ''));
    expect(items.length).toBe(placed.length);
    for (const item of items) expect(item).toMatchObject({ action: 'remove', discard: true });
  });
});

describe('the trek proposal puts no two heavy leg days in a row', () => {
  it('after Akkoord the week check finds no leg days too close together around the trek', () => {
    const layout = ['tpl_easy_run', 'tpl_upper_a', 'tpl_lower_a', 'tpl_herstel', 'tpl_upper_b', 'tpl_hills_descent', 'tpl_long_run'];
    const weekOf = (monday: string): PlannedSession[] => layout.map((templateId, i) => ({ id: `${monday}-${i}`, templateId, scheduledDate: addDays(monday, i), weekStartDate: monday, status: 'planned', order: i }));
    const base = planPass(WEEKS.flatMap(weekOf), context([])).sessions;
    const t = trek(3);
    const after = accept(change('add', t, [], base), base);
    const spacing = planPass(after, context([t])).remaining.filter((f) => f.rule === 'LEG-SPACING' && f.date >= '2026-10-26' && f.date <= '2026-11-22');
    expect(spacing).toEqual([]);
  });
});

describe('rows an older version already left behind', () => {
  const base = planPass(WEEKS.flatMap(week), context([])).sessions;
  // As the older version did it: a placed day became a skipped row without a mark.
  const oldStyle = (plan: LeavePlan): LeavePlan => ({ ...plan, proposal: { ...plan.proposal, resolution: 'accepted', changes: plan.proposal.changes.map(({ discard, ...c }) => (discard ? { ...c, leave: null } : c)) } });

  it('finds exactly the left-behind trek days, and nothing else', () => {
    const addAccepted = oldStyle(change('add', trek(3), [], base));
    const s1 = accept(addAccepted, base);
    const edit = oldStyle(change('add', trek(4), [trek(3)], s1, trek(3)));
    const s2 = accept(edit, s1);
    const strays = s2.filter((s) => s.status === 'skipped' && !s.leave && s.templateId === 'tpl_mountain_hike');
    expect(strays.length).toBe(3);
    // A session you skipped yourself and a logged row stay.
    const own = { ...base[0], status: 'skipped' as const, lock: { by: 'user' as const, at: 'x' } };
    const found = strayTrekRows([...s2, own], [addAccepted.proposal, edit.proposal], []);
    expect(found.sort()).toEqual(strays.map((s) => s.id).sort());
    const log = { id: 'log', plannedSessionId: strays[0].id } as unknown as SessionLog;
    expect(strayTrekRows(s2, [addAccepted.proposal, edit.proposal], [log])).not.toContain(strays[0].id);
    // Without an accepted proposal that placed it there is no proof, so it stays.
    expect(strayTrekRows(s2, [edit.proposal, { ...addAccepted.proposal, resolution: 'rejected' as const }].map((p) => ({ ...p, changes: p.changes.filter((c) => c.action !== 'add') })), [])).toEqual([]);
  });
});

describe('only a proposal of the same period counts as placer', () => {
  const D = '2026-11-07';
  const placedBy = (id: string, periodId: string): PlanChangeProposal => ({
    id, trigger: 'leave_added', issue: '', alternatives: [], consequences: '', explanation: '', createdAt: '2026-10-20T08:00:00.000Z', resolution: 'accepted',
    changes: [{ action: 'add', newSessionDraft: { templateId: 'tpl_mountain_hike', scheduledDate: D, weekStartDate: '2026-11-02' }, toDate: D, reason: '', generatedBy: ['engine/leaveProposal.ts'], leave: { periodId, role: 'placed', from: D } }],
  });
  // A change of a period that skips a row and clears its mark, as the older version did.
  const removedBy = (id: string, periodId: string): PlanChangeProposal => ({
    id, trigger: 'leave_added', issue: '', alternatives: [], consequences: '', explanation: '', createdAt: '2026-10-21T08:00:00.000Z', resolution: 'accepted',
    changes: [
      { action: 'remove', plannedSessionId: 'x', fromDate: D, reason: '', generatedBy: ['engine/leaveProposal.ts'], leave: null },
      { action: 'add', newSessionDraft: { templateId: 'tpl_easy_run', scheduledDate: '2026-11-12', weekStartDate: '2026-11-09' }, toDate: '2026-11-12', reason: '', generatedBy: ['engine/leaveProposal.ts'], leave: { periodId, role: 'placed', from: '2026-11-12' } },
    ],
  });
  const row = (proposalId: string): PlannedSession => ({ id: 'x', templateId: 'tpl_mountain_hike', scheduledDate: D, weekStartDate: '2026-11-02', status: 'skipped', order: 0, lock: { by: 'proposal', proposalId, at: 'x' } });

  it('a row that skips period B while period A placed something there stays', () => {
    expect(strayTrekRows([row('rB')], [placedBy('pA', 'A'), removedBy('rB', 'B')], [])).toEqual([]);
  });

  it('the same row, skipped by a change of period A itself, goes away', () => {
    expect(strayTrekRows([row('rA')], [placedBy('pA', 'A'), removedBy('rA', 'A')], [])).toEqual(['x']);
  });

  it('an older deletion without period: only when just one period placed something there', () => {
    const r: PlanChangeProposal = { ...removedBy('rX', 'A'), trigger: 'leave_removed', changes: removedBy('rX', 'A').changes.slice(0, 1) };
    expect(strayTrekRows([row('rX')], [placedBy('pA', 'A'), r], [])).toEqual(['x']);
    expect(strayTrekRows([row('rX')], [placedBy('pA', 'A'), placedBy('pB', 'B'), r], [])).toEqual([]);
  });

  it('a new proposal carries its period itself, also when no line has a mark', () => {
    const r: PlanChangeProposal = { ...removedBy('rA', 'A'), leavePeriodId: 'A', changes: removedBy('rA', 'A').changes.slice(0, 1) };
    expect(strayTrekRows([row('rA')], [placedBy('pA', 'A'), r], [])).toEqual(['x']);
    expect(strayTrekRows([row('rA')], [placedBy('pA', 'B'), r], [])).toEqual([]);
  });
});
