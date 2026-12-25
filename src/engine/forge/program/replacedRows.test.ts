import { describe, it, expect, vi } from 'vitest';
import { replacedByPlanRows } from './replacedRows';
import { catchUpRows, droppedCatchUps } from '../../week/catchUp';
import { computeCurrentStreak } from '../../history/streak';
import { buildWeekReview } from '../../week/weekReview';
import { applyPlanChangeItems } from '../../planning/proposalEngine';
import { restoredRow, movedRow, backOnOwnDayRow } from '../../running/testMoveRestore';
import { leftOutOfCount } from '../../week/weekLogs';
import { weekProgress } from '../../week/weekProfile';
import { restDaysToBringBack } from '../../week/restDayBack';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../../models/training';
import type { PlanChangeItem, PlanChangeProposal } from '../../../models/planChange';

// A training that the plan itself replaced (an Akkoord or a new Krachtblok) and that was never done goes out of the
// planning. What you skipped or did yourself always stays, like every row that a rule still reads.

const { templates } = buildDefaultProgramData();
const ACCEPTED = '2026-12-01T09:00:00.000Z';
const row = (id: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId: 'tpl_upper_a', scheduledDate: date, weekStartDate: '2026-11-30', status: 'skipped', order: 1, ...extra,
});
const remove = (id: string, extra: Partial<PlanChangeItem> = {}): PlanChangeItem => ({ plannedSessionId: id, action: 'remove', generatedBy: ['engine/strengthScheduling.ts'], ...extra });
const proposal = (id: string, changes: PlanChangeItem[], extra: Partial<PlanChangeProposal> = {}): PlanChangeProposal => ({
  id, trigger: 'strength_program_changed', issue: 'Krachtblok', changes, alternatives: [], consequences: '', explanation: '',
  createdAt: ACCEPTED, resolvedAt: ACCEPTED, resolution: 'accepted', ...extra,
});
const log = (plannedSessionId: string, date = '2026-12-03', templateId = 'tpl_upper_a'): SessionLog => ({
  id: `log-${plannedSessionId}`, plannedSessionId, templateId, type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 50, source: 'manual',
} as SessionLog);
const replaced = (sessions: PlannedSession[], proposals: PlanChangeProposal[], logs: SessionLog[] = [], openDraft?: string) =>
  replacedByPlanRows(sessions, proposals, logs, templates, { openDraft });

describe('replacedByPlanRows', () => {
  it('a row replaced by a new strength block (without a slot) is removed, even if its day has already passed', () => {
    const sessions = [row('a', '2026-12-03'), row('b', '2026-11-20')];
    expect(replaced(sessions, [proposal('p1', [remove('a')])])).toEqual(['a']);
  });

  it('a row replaced by a proposal with Akkoord is removed, only by the proposal of its slot', () => {
    const sessions = [
      row('a', '2026-12-04', { lock: { by: 'proposal', proposalId: 'p2', at: ACCEPTED } }),
      row('b', '2026-12-04', { lock: { by: 'proposal', proposalId: 'p-ander', at: ACCEPTED } }),
      row('c', '2026-12-04', { lock: { by: 'proposal', at: ACCEPTED } }),
    ];
    const proposals = [proposal('p-ander', [], { resolvedAt: '2026-11-30T09:00:00.000Z' }), proposal('p2', [remove('a'), remove('b'), remove('c')], { trigger: 'schedule_anomaly_detected' })];
    expect(replaced(sessions, proposals)).toEqual(['a']);
  });

  it('a row with a log always stays', () => {
    expect(replaced([row('a', '2026-12-03')], [proposal('p1', [remove('a')])], [log('a')])).toEqual([]);
  });

  it('what you skipped yourself stays, even if a proposal named it earlier', () => {
    const sessions = [row('a', '2026-12-03', { lock: { by: 'user', at: '2026-12-02T10:00:00.000Z' } })];
    expect(replaced(sessions, [proposal('p1', [remove('a')])])).toEqual([]);
  });

  it('a row of yours that a proposal let lapse stays (wasYours), and the reason remains that of the proposal', () => {
    const mine = row('a', '2026-12-03', { status: 'planned', lock: { by: 'user', at: '2026-11-29T10:00:00.000Z' } });
    const lock = { by: 'proposal' as const, proposalId: 'p1', at: ACCEPTED };
    const after = applyPlanChangeItems([remove('a')], [mine], undefined, lock).sessions;
    expect(after[0].lock).toEqual({ ...lock, wasYours: true });
    expect(replaced(after, [proposal('p1', [remove('a')], { trigger: 'schedule_anomaly_detected' })])).toEqual([]);
    // A moved row with a lock of a proposal: it may have been yours, and that cannot be seen. It stays.
    const moved = row('b', '2026-12-03', { movedFromDate: '2026-12-02', lock: { by: 'proposal', proposalId: 'p2', at: ACCEPTED } });
    expect(replaced([moved], [proposal('p2', [remove('b')], { trigger: 'schedule_anomaly_detected' })])).toEqual([]);
  });

  it('Toch doen, dragging away and back to its own day leaves the row as yours when ASCEND skips it afterwards', () => {
    const p1 = proposal('p1', [remove('a')]);
    const planLock = { by: 'proposal' as const, proposalId: 'p1', at: ACCEPTED };
    const removed = row('a', '2026-12-03', { lock: planLock });
    const userLock = { by: 'user' as const, at: '2026-12-02T10:00:00.000Z' };
    const doneAgain = restoredRow(removed, '2026-12-03', userLock);
    const away = movedRow(doneAgain, '2026-12-04', userLock);
    const back = backOnOwnDayRow(away, '2026-12-03');
    // The planning then skips it by itself, without a new lock.
    const skippedAgain = { ...back, status: 'skipped' as const };
    expect(replaced([skippedAgain], [p1])).toEqual([]);
    // A plain row that you moved and dragged back belongs to the plan again.
    const plain = backOnOwnDayRow(movedRow(row('b', '2026-12-03', { status: 'planned' }), '2026-12-04', userLock), '2026-12-03');
    expect(plain.lock).toBeUndefined();
  });

  it('a missed training that ASCEND skipped itself (no proposal) stays', () => {
    expect(replaced([row('a', '2026-11-20')], [])).toEqual([]);
  });

  it('your skipping or missing through a proposal (Volle week, catch-up) stays, just like in the count', () => {
    const sessions = [row('a', '2026-12-03'), row('b', '2026-12-03')];
    const proposals = [proposal('p1', [remove('a')], { trigger: 'session_skipped' }), proposal('p2', [remove('b')], { trigger: 'session_missed' as PlanChangeProposal['trigger'] })];
    expect(replaced(sessions, proposals)).toEqual([]);
  });

  it('a proposal that cleans up a past training leaves it standing: that is missed, not replaced', () => {
    expect(replaced([row('a', '2026-11-28')], [proposal('p1', [remove('a')], { trigger: 'schedule_anomaly_detected' })])).toEqual([]);
  });

  it('sickness, pain and periods leave their rows in place', () => {
    const sessions = [row('z', '2026-12-03'), row('p', '2026-12-03'), row('v', '2026-12-03'), row('m', '2026-12-03', { leave: { periodId: 'v1', role: 'dropped', from: '2026-12-03' } })];
    const proposals = [
      proposal('pz', [remove('z')], { trigger: 'illness_reported' }),
      proposal('pp', [remove('p')], { trigger: 'injury_added' }),
      proposal('pv', [remove('v')], { trigger: 'leave_added' }),
      proposal('pm', [remove('m')]),
    ];
    expect(replaced(sessions, proposals)).toEqual([]);
  });

  it('Minder, a test, a race, Herstel and an unknown template stay', () => {
    const sessions = [
      row('minder', '2026-12-03', { amount: { kind: 'strength', change: 'left_out' } }),
      row('test', '2026-12-03', { templateId: 'tpl_test_run' }),
      row('race', '2026-12-03', { templateId: 'tpl_race' }),
      row('herstel', '2026-12-03', { templateId: 'tpl_herstel' }),
      row('weg', '2026-12-03', { templateId: 'tpl_bestaat_niet' }),
    ];
    expect(replaced(sessions, [proposal('p1', sessions.map((s) => remove(s.id)))])).toEqual([]);
  });

  it('a row with an open draft in Forge stays', () => {
    expect(replaced([row('a', '2026-12-03')], [proposal('p1', [remove('a')])], [], 'a')).toEqual([]);
  });

  it('a rejected, undone or undecided proposal does not count', () => {
    const sessions = [row('a', '2026-12-03'), row('b', '2026-12-03'), row('c', '2026-12-03')];
    const proposals = [
      proposal('p1', [remove('a')], { resolution: 'rejected' }),
      proposal('p2', [remove('b')]),
      { ...proposal('undo', []), revertsProposalId: 'p2', resolution: 'rejected' as const },
      proposal('p3', [remove('c')], { resolution: undefined, resolvedAt: undefined }),
    ];
    expect(replaced(sessions, proposals)).toEqual([]);
  });

  it('a discard, a row that is still planned or an unreadable moment stays out of scope', () => {
    const sessions = [row('a', '2026-12-03', { status: 'planned' }), row('b', '2026-12-03')];
    const proposals = [proposal('p1', [remove('a'), remove('b', { discard: true })], { resolvedAt: '2026-11-30T09:00:00.000Z' }), proposal('p2', [remove('b')], { resolvedAt: 'x', createdAt: 'x' })];
    expect(replaced(sessions, proposals)).toEqual([]);
  });

  it('chain: a strength block removes, a proposal puts back, then ASCEND skips it itself: the row stays', () => {
    const start = row('a', '2026-12-05', { status: 'planned' });
    const block = proposal('p-blok', [remove('a')], { resolvedAt: '2026-12-01T09:00:00.000Z' });
    let sessions = applyPlanChangeItems(block.changes, [start]).sessions;
    expect(replaced(sessions, [block])).toEqual(['a']);
    const back = proposal('p-terug', [{ plannedSessionId: 'a', action: 'add', restore: true, newSessionDraft: { templateId: 'tpl_upper_a', scheduledDate: '2026-12-05', weekStartDate: '2026-11-30' } }], { trigger: 'goal_changed', resolvedAt: '2026-12-02T09:00:00.000Z' });
    sessions = applyPlanChangeItems(back.changes, sessions).sessions;
    expect(sessions[0].status).toBe('planned');
    // Skipped without a proposal: no lock and no new record.
    sessions = sessions.map((s) => ({ ...s, status: 'skipped' as const }));
    expect(replaced(sessions, [block, back])).toEqual([]);
  });

  it('a Herstel row that a proposal let lapse stays, so REST-BACK can put it back', () => {
    // Monday is the rest day and the Sunday before it had a training. A proposal took the recovery session
    // off Monday.
    const recovery = row('herstel', '2026-12-07', { templateId: 'tpl_herstel', weekStartDate: '2026-12-07', lock: { by: 'proposal', proposalId: 'p-rust', at: ACCEPTED } });
    const proposals = [proposal('p-rust', [remove('herstel', { reason: 'Rustdag niet nodig.' })], { trigger: 'new_training_data' })];
    const logs = [log('zondag', '2026-12-06', 'tpl_long_run')];
    expect(replaced([recovery], proposals, logs)).toEqual([]);
    expect(restDaysToBringBack({ plannedSessions: [recovery], logs, templates, today: '2026-12-05', restDay: 1 }).map((s) => s.id)).toEqual(['herstel']);
  });

  it('removing does not change the count: every row that goes already did not count', () => {
    const week = [
      row('gedaan1', '2026-11-23', { status: 'planned', weekStartDate: '2026-11-23' }),
      row('gedaan2', '2026-11-24', { status: 'planned', weekStartDate: '2026-11-23' }),
      row('gedaan3', '2026-11-25', { status: 'planned', weekStartDate: '2026-11-23' }),
      row('vol', '2026-11-26', { weekStartDate: '2026-11-23' }),
      row('gemist', '2026-11-27', { status: 'planned', weekStartDate: '2026-11-23' }),
      row('blok', '2026-11-28', { weekStartDate: '2026-11-23' }),
    ];
    const proposals = [
      proposal('p-vol', [remove('vol')], { trigger: 'session_skipped', resolvedAt: '2026-11-22T09:00:00.000Z' }),
      proposal('p-blok', [remove('blok')], { resolvedAt: '2026-11-22T09:00:00.000Z' }),
    ];
    const logs = [log('gedaan1', '2026-11-23'), log('gedaan2', '2026-11-24'), log('gedaan3', '2026-11-25')];
    const byId = new Map(templates.map((t) => [t.id, t]));
    const count = (list: PlannedSession[]) => weekProgress(list, logs, byId, leftOutOfCount(list, proposals, undefined, '2026-12-01', undefined, { loggedIds: new Set(logs.map((l) => l.plannedSessionId)) }));
    const gone = new Set(replacedByPlanRows(week, proposals, logs, templates));
    expect([...gone]).toEqual(['blok']);
    expect(count(week)).toEqual({ done: 3, total: 5 });
    expect(count(week.filter((s) => !gone.has(s.id)))).toEqual({ done: 3, total: 5 });
  });
});

// A catch-up that the plan replaced later. A new Krachtblok took the source row away, the catch-up then gave it your
// lock, and the catch-up row went away with the next Krachtblok.
describe('replacedByPlanRows: the chain of a catch-up', () => {
  const P1_AT = '2026-12-09T18:30:00.000Z';
  const CATCH_UP_AT = '2026-12-09T23:09:41.000Z';
  const P2_AT = '2026-12-09T23:12:44.000Z';
  const lower = (id: string, date: string, extra: Partial<PlannedSession> = {}) => row(id, date, { templateId: 'tpl_lower_a', weekStartDate: '2026-12-07', ...extra });
  const p1 = proposal('p-blok-1', [remove('bron', { fromDate: '2026-12-09' })], { createdAt: P1_AT, resolvedAt: P1_AT });
  const p2 = proposal('p-blok-2', [remove('inhaal', { fromDate: '2026-12-10' })], { createdAt: P2_AT, resolvedAt: P2_AT });
  const userLock = { by: 'user' as const, at: CATCH_UP_AT };

  // The catch-up writes both rows with one lock of yours (writeCatchUp in catchUpApply.ts); the Krachtblok is applied
  // without a lock, so the catch-up row keeps yours.
  function chain(): PlannedSession[] {
    const { skipped, added } = catchUpRows(lower('bron', '2026-12-09', { status: 'planned' }), '2026-12-10', userLock, 'inhaal');
    const after = applyPlanChangeItems(p2.changes, [skipped, added]).sessions;
    expect(after.find((s) => s.id === 'inhaal')).toMatchObject({ status: 'skipped', lock: userLock, catchUp: { fromId: 'bron', fromDate: '2026-12-09' } });
    expect(after.find((s) => s.id === 'bron')).toMatchObject({ status: 'skipped', lock: userLock });
    return after;
  }

  it('source row and catch-up row go away together if the plan replaced both', () => {
    expect(replaced(chain(), [p1, p2]).sort()).toEqual(['bron', 'inhaal']);
  });

  it('after Ongedaan maken of the cleanup they stay (your slot is then newer than the proposal)', () => {
    const undoLock = { by: 'user' as const, at: '2026-12-10T06:07:02.000Z' };
    const back = chain().map((s) => ({ ...s, lock: undoLock }));
    expect(replaced(back, [p1, p2])).toEqual([]);
  });

  it('a catch-up that no proposal removed stays, even if you skipped the catch-up row yourself', () => {
    const own = chain().map((s) => (s.id === 'inhaal' ? { ...s, lock: { by: 'user' as const, at: '2026-12-10T08:00:00.000Z' } } : s));
    expect(replaced(own, [p1])).toEqual([]);
    expect(replaced(own, [p1, p2])).toEqual([]);
  });

  it('only the same slot of yours on both rows: an own slot in between or a proposal slot keeps the chain', () => {
    const between = '2026-12-09T23:10:00.000Z';
    const ownSkip = chain().map((s) => (s.id === 'inhaal' ? { ...s, lock: { by: 'user' as const, at: between } } : s));
    expect(replaced(ownSkip, [p1, p2])).toEqual([]);
    const proposalLock = chain().map((s) => ({ ...s, lock: { by: 'proposal' as const, proposalId: 'p-ander', at: CATCH_UP_AT } }));
    expect(replaced(proposalLock, [p1, p2])).toEqual([]);
  });

  it('if another row still points to the source row, the chain stays (no orphan that Week shows again)', () => {
    // Source to c1, c1 skipped by yourself, then source to c2, and the Krachtblok takes c2 away.
    const c1 = lower('c1', '2026-12-10', { lock: { by: 'user', at: '2026-12-09T22:00:00.000Z' }, catchUp: { fromId: 'bron', fromDate: '2026-12-09' } });
    const sessions = [...chain(), c1];
    expect(replaced(sessions, [p1, p2])).toEqual([]);
    // With the source row there c1 stays hidden; without it the week would show it again.
    expect(droppedCatchUps(sessions).hidden.has('c1')).toBe(true);
    expect(droppedCatchUps(sessions.filter((s) => s.id !== 'bron')).hidden.has('c1')).toBe(false);
  });

  it('a missed training that you caught up stays if no proposal removes the source row', () => {
    expect(replaced(chain(), [p2])).toEqual([]);
  });

  it('your slot from before the proposal on the source row: you skipped it yourself, the chain stays', () => {
    const early = { by: 'user' as const, at: '2026-12-09T17:00:00.000Z' };
    expect(replaced(chain().map((s) => ({ ...s, lock: early })), [p1, p2])).toEqual([]);
  });

  it('a later restore or move, or an undone or discard proposal, leaves the chain in place', () => {
    const later = '2026-12-09T20:00:00.000Z';
    const move = proposal('p-terug', [{ plannedSessionId: 'bron', action: 'move', fromDate: '2026-12-08', toDate: '2026-12-09', generatedBy: ['test'] }], { trigger: 'goal_changed', createdAt: later, resolvedAt: later });
    expect(replaced(chain(), [p1, move, p2])).toEqual([]);
    const add = proposal('p-erbij', [{ plannedSessionId: 'inhaal', action: 'add', restore: true, newSessionDraft: { templateId: 'tpl_lower_a', scheduledDate: '2026-12-10', weekStartDate: '2026-12-07' }, generatedBy: ['test'] }], { trigger: 'goal_changed', createdAt: '2026-12-09T23:30:00.000Z', resolvedAt: '2026-12-09T23:30:00.000Z' });
    expect(replaced(chain(), [p1, p2, add])).toEqual([]);
    const undo = { ...proposal('undo', []), revertsProposalId: 'p-blok-2' };
    expect(replaced(chain(), [p1, p2, undo])).toEqual([]);
    const discard = proposal('p-blok-2', [remove('inhaal', { discard: true })], { createdAt: P2_AT, resolvedAt: P2_AT });
    expect(replaced(chain(), [p1, discard])).toEqual([]);
  });

  it('a log or an open draft on either of the two keeps the chain', () => {
    expect(replaced(chain(), [p1, p2], [log('inhaal', '2026-12-10', 'tpl_lower_a')])).toEqual([]);
    expect(replaced(chain(), [p1, p2], [log('bron', '2026-12-09', 'tpl_lower_a')])).toEqual([]);
    expect(replaced(chain(), [p1, p2], [], 'bron')).toEqual([]);
    expect(replaced(chain(), [p1, p2], [], 'inhaal')).toEqual([]);
  });

  it('a proposal with Akkoord that let your catch-up row lapse (wasYours) keeps the chain', () => {
    const lock = { by: 'proposal' as const, proposalId: 'p-blok-2', at: P2_AT };
    const { skipped, added } = catchUpRows(lower('bron', '2026-12-09', { status: 'planned' }), '2026-12-10', userLock, 'inhaal');
    const after = applyPlanChangeItems(p2.changes, [skipped, added], undefined, lock).sessions;
    expect(after.find((s) => s.id === 'inhaal')?.lock).toEqual({ ...lock, wasYours: true });
    expect(replaced(after, [p1, p2])).toEqual([]);
  });

  it('Herstel, a test and a race stay, also as a chain', () => {
    for (const templateId of ['tpl_herstel', 'tpl_test_run', 'tpl_race']) {
      const sessions = chain().map((s) => ({ ...s, templateId }));
      expect(replaced(sessions, [p1, p2])).toEqual([]);
    }
  });

  it('removing the chain does not change "x van n", the streak or the review', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-14T10:00:00.000Z'));
    try {
      const week = [
        lower('gedaan1', '2026-12-07', { status: 'planned', templateId: 'tpl_upper_a' }),
        lower('gedaan2', '2026-12-08', { status: 'planned', templateId: 'tpl_upper_b' }),
        lower('gemist', '2026-12-11', { status: 'planned', templateId: 'tpl_upper_a' }),
        ...chain(),
      ];
      const proposals = [p1, p2];
      const logs = [log('gedaan1', '2026-12-07'), log('gedaan2', '2026-12-08', 'tpl_upper_b')];
      const loggedIds = new Set(logs.map((l) => l.plannedSessionId));
      const byId = new Map(templates.map((t) => [t.id, t]));
      const gone = new Set(replacedByPlanRows(week, proposals, logs, templates));
      expect([...gone].sort()).toEqual(['bron', 'inhaal']);
      const left = (list: PlannedSession[]) => leftOutOfCount(list, proposals, undefined, '2026-12-14', undefined, { loggedIds });
      // Both rows already did not count.
      expect(left(week)('bron')).toBe(true);
      expect(left(week)('inhaal')).toBe(true);
      const kept = week.filter((s) => !gone.has(s.id));
      const count = (list: PlannedSession[]) => weekProgress(list, logs, byId, left(list));
      expect(count(kept)).toEqual(count(week));
      expect(count(week)).toEqual({ done: 2, total: 3 });
      const streak = (list: PlannedSession[]) => computeCurrentStreak(list, logs, { templateById: byId, leftOut: left(list) });
      expect(streak(kept)).toEqual(streak(week));
      const review = (list: PlannedSession[]) => {
        const r = buildWeekReview({ weekStart: '2026-12-07', plannedSessions: list, logs, templates, program: null, planChangeLog: proposals, asOf: '2026-12-14' })!;
        return { done: r.done, planned: r.planned, missed: r.missed };
      };
      expect(review(kept)).toEqual(review(week));
      expect(review(week)).toMatchObject({ done: 2, planned: 3 });
    } finally {
      vi.useRealTimers();
    }
  });
});
