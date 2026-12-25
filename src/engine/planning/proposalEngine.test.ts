import { describe, it, expect } from 'vitest';
import { backToPlanRow } from '../week/kindChoice';
import { backOnOwnDayRow } from '../running/testMoveRestore';
import { applyPlanChangeItems } from './proposalEngine';
import { lockLevel } from '../week/weekValidator';
import type { PlannedSession } from '../../models/training';
import type { PlanChangeItem } from '../../models/planChange';

// The Wednesday of its week.
const ASOF = '2026-09-09';

function session(id: string, templateId: string, scheduledDate: string, weekStartDate: string, status: PlannedSession['status'] = 'planned'): PlannedSession {
  return { id, templateId, scheduledDate, weekStartDate, status, order: 0 };
}

describe('applyPlanChangeItems', () => {
  const sessions = [session('s1', 'tpl_x', '2026-09-09', '2026-09-07'), session('s2', 'tpl_y', '2026-09-10', '2026-09-07')];

  it('keep is a no-op', () => {
    const result = applyPlanChangeItems([{ plannedSessionId: 's1', action: 'keep' }], sessions);
    expect(result.sessions).toEqual(sessions);
    expect(result.prescriptionChanges).toEqual([]);
    expect(result.unsupported).toEqual([]);
  });

  it('an accepted proposal locks what it moves and what it keeps in view; the rest stays free', () => {
    const lock = { by: 'proposal' as const, proposalId: 'p1', at: '2026-09-09T08:00:00Z' };
    const items: PlanChangeItem[] = [
      { plannedSessionId: 's1', action: 'move', fromDate: '2026-09-09', toDate: '2026-09-11', plannedMinutes: 45 },
      { plannedSessionId: 's2', action: 'keep' },
    ];
    const result = applyPlanChangeItems(items, [...sessions, session('s3', 'tpl_z', '2026-09-12', '2026-09-07')], undefined, lock);
    expect(result.sessions.find((s) => s.id === 's1')).toMatchObject({ scheduledDate: '2026-09-11', plannedMinutes: 45, lock });
    expect(result.sessions.find((s) => s.id === 's2')).toEqual({ ...sessions[1], lock });
    expect(result.sessions.find((s) => s.id === 's3')?.lock).toBeUndefined();
  });

  it('a move keeps the short length it promised (korter, 45 minuten)', () => {
    const result = applyPlanChangeItems([{ plannedSessionId: 's1', action: 'move', fromDate: '2026-09-09', toDate: '2026-09-11', plannedMinutes: 45 }], sessions);
    expect(result.sessions.find((s) => s.id === 's1')?.plannedMinutes).toBe(45);
  });

  it('move updates scheduledDate/movedFromDate on the matched session only; the system moving it keeps it the system\'s (Warden Logica punt 4)', () => {
    const items: PlanChangeItem[] = [{ plannedSessionId: 's1', action: 'move', fromDate: '2026-09-09', toDate: '2026-09-11' }];
    const result = applyPlanChangeItems(items, sessions);
    expect(result.sessions.find((s) => s.id === 's1')).toEqual({ ...sessions[0], scheduledDate: '2026-09-11', status: 'planned', movedFromDate: '2026-09-09' });
    // Not a lock of yours, so the week check may still put it right.
    expect(lockLevel(result.sessions.find((s) => s.id === 's1')!, new Set(), ASOF)).toBe(3);
    expect(result.sessions.find((s) => s.id === 's2')).toEqual(sessions[1]);
    expect(result.unsupported).toEqual([]);
  });

  it('remove sets status to skipped without deleting the row', () => {
    const result = applyPlanChangeItems([{ plannedSessionId: 's1', action: 'remove' }], sessions);
    expect(result.sessions).toHaveLength(2);
    expect(result.sessions.find((s) => s.id === 's1')?.status).toBe('skipped');
  });

  it('add appends a brand-new session using the injected id generator', () => {
    const items: PlanChangeItem[] = [{ action: 'add', newSessionDraft: { templateId: 'tpl_z', scheduledDate: '2026-09-12', weekStartDate: '2026-09-07' } }];
    const result = applyPlanChangeItems(items, sessions, () => 'fixed-id');
    expect(result.sessions).toHaveLength(3);
    expect(result.sessions[2]).toEqual({ id: 'fixed-id', templateId: 'tpl_z', scheduledDate: '2026-09-12', weekStartDate: '2026-09-07', status: 'planned', order: 2 });
  });

  // Two trainings on one day are just two `add` items; nothing assumes that a date holds at most one session.
  it('applies two "add" items on the same date cleanly — PAIR is just two ordinary adds, no special-casing needed', () => {
    const items: PlanChangeItem[] = [
      { action: 'add', newSessionDraft: { templateId: 'tpl_easy_run', scheduledDate: '2026-09-12', weekStartDate: '2026-09-07' } },
      { action: 'add', newSessionDraft: { templateId: 'tpl_upper_a', scheduledDate: '2026-09-12', weekStartDate: '2026-09-07' } },
    ];
    let counter = 0;
    const result = applyPlanChangeItems(items, sessions, () => `paired-${counter++}`);
    expect(result.sessions).toHaveLength(4);
    const paired = result.sessions.filter((s) => s.scheduledDate === '2026-09-12');
    expect(paired.map((s) => s.templateId).sort()).toEqual(['tpl_easy_run', 'tpl_upper_a']);
    expect(result.unsupported).toEqual([]);
  });

  it('never touches PlannedSession for replace/reduce (one-directional prescription relationship) — but surfaces them for the caller to actually act on, never silently drops them', () => {
    const items: PlanChangeItem[] = [
      { plannedSessionId: 's1', action: 'replace', newPrescriptionId: 'presc1' },
      { plannedSessionId: 's1', action: 'reduce', newPrescriptionId: 'presc2' },
    ];
    const result = applyPlanChangeItems(items, sessions);
    expect(result.sessions).toEqual(sessions);
    expect(result.prescriptionChanges).toEqual(items);
    expect(result.unsupported).toEqual([]);
  });

  it('reports a bare swap (no pairedWithSessionId) as unsupported, never a silent no-op success', () => {
    const items: PlanChangeItem[] = [{ plannedSessionId: 's2', action: 'swap', toDate: '2026-09-11' }];
    const result = applyPlanChangeItems(items, sessions);
    expect(result.sessions).toEqual(sessions);
    expect(result.unsupported).toEqual(items);
  });

  it('reports one half of a swap as unsupported when its named partner is missing from the batch', () => {
    const items: PlanChangeItem[] = [{ plannedSessionId: 's1', action: 'swap', toDate: '2026-09-10', pairedWithSessionId: 's2' }];
    const result = applyPlanChangeItems(items, sessions);
    expect(result.sessions).toEqual(sessions);
    expect(result.unsupported).toEqual(items);
  });

  it('reports one half of a swap as unsupported when the named partner does not mirror it back', () => {
    const items: PlanChangeItem[] = [
      { plannedSessionId: 's1', action: 'swap', toDate: '2026-09-10', pairedWithSessionId: 's2' },
      { plannedSessionId: 's2', action: 'swap', toDate: '2026-09-09', pairedWithSessionId: 'someone-else' },
    ];
    const result = applyPlanChangeItems(items, sessions);
    expect(result.unsupported).toEqual(items);
  });

  it('applies a genuine, well-formed swap — both sessions exchange dates', () => {
    const items: PlanChangeItem[] = [
      { plannedSessionId: 's1', action: 'swap', fromDate: '2026-09-09', toDate: '2026-09-10', pairedWithSessionId: 's2' },
      { plannedSessionId: 's2', action: 'swap', fromDate: '2026-09-10', toDate: '2026-09-09', pairedWithSessionId: 's1' },
    ];
    const result = applyPlanChangeItems(items, sessions);
    expect(result.unsupported).toEqual([]);
    expect(result.sessions.find((s) => s.id === 's1')).toEqual({ ...sessions[0], scheduledDate: '2026-09-10', status: 'planned', movedFromDate: '2026-09-09' });
    expect(result.sessions.find((s) => s.id === 's2')).toEqual({ ...sessions[1], scheduledDate: '2026-09-09', status: 'planned', movedFromDate: '2026-09-10' });
  });

  it('an accepted proposal (a lock) makes a move yours: status moved, level 1', () => {
    const lock = { by: 'proposal' as const, at: '2026-09-09T08:00:00.000Z' };
    const result = applyPlanChangeItems([{ plannedSessionId: 's1', action: 'move', fromDate: '2026-09-09', toDate: '2026-09-11' }], sessions, undefined, lock);
    const moved = result.sessions.find((s) => s.id === 's1')!;
    expect(moved).toMatchObject({ status: 'moved', lock });
    expect(lockLevel(moved, new Set(), ASOF)).toBe(1);
  });

  it('a move with another template changes the training on that day (a long run that becomes a mountain hike)', () => {
    const result = applyPlanChangeItems([{ plannedSessionId: 's1', action: 'move', fromDate: '2026-09-09', toDate: '2026-09-09', templateId: 'tpl_y', restore: true }], sessions);
    expect(result.sessions.find((s) => s.id === 's1')).toMatchObject({ templateId: 'tpl_y', scheduledDate: '2026-09-09', status: 'planned' });
  });

  it('a restore add or remove (the system\'s own layout) sets no lock', () => {
    const lock = { by: 'proposal' as const, at: '2026-09-09T08:00:00.000Z' };
    const result = applyPlanChangeItems([
      { action: 'add', restore: true, newSessionDraft: { templateId: 'tpl_z', scheduledDate: '2026-09-12', weekStartDate: '2026-09-07' } },
      { plannedSessionId: 's2', action: 'remove', restore: true, fromDate: '2026-09-10' },
    ], sessions, () => 'new1', lock);
    expect(result.sessions.find((s) => s.id === 'new1')?.lock).toBeUndefined();
    expect(result.sessions.find((s) => s.id === 's2')).toMatchObject({ status: 'skipped' });
    expect(result.sessions.find((s) => s.id === 's2')?.lock).toBeUndefined();
  });

  it('a training fixed on its own day is fixed there again when you drag it back after a proposal moved it', () => {
    const lock = { by: 'proposal' as const, proposalId: 'p1', at: '2026-09-09T08:00:00.000Z' };
    const item: PlanChangeItem = { plannedSessionId: 's1', action: 'move', fromDate: '2026-09-09', toDate: '2026-09-11' };
    const own = { ...session('s1', 'tpl_x', '2026-09-09', '2026-09-07'), lock: { by: 'user' as const, at: '2026-09-08T08:00:00.000Z' } };
    const back = (from: PlannedSession) => backOnOwnDayRow(applyPlanChangeItems([item], [from], undefined, lock).sessions[0], '2026-09-09');
    expect(back(own).lock).toEqual({ ...lock, wasYours: true });
    expect(back(session('s1', 'tpl_x', '2026-09-09', '2026-09-07')).lock).toBeUndefined();
  });

  describe('a run of which you chose the kind yourself', () => {
    const kindFrom = { templateId: 'tpl_hill_intervals', at: '2026-09-08T08:00:00.000Z', plannedMinutes: 50 };
    const own: PlannedSession = { ...session('s1', 'tpl_tempo_run', '2026-09-09', '2026-09-07'), kindFrom, lock: { by: 'user', at: '2026-09-08T08:00:00.000Z' } };
    const lock = { by: 'proposal' as const, proposalId: 'p1', at: '2026-09-09T08:00:00.000Z' };
    const move: PlanChangeItem = { plannedSessionId: 's1', action: 'move', fromDate: '2026-09-09', toDate: '2026-09-11' };
    const after = (item: PlanChangeItem) => applyPlanChangeItems([item], [own], undefined, lock).sessions[0];

    it.each([['a move', {}], ['a restore', { restore: true as const }]])('%s that sets another template forgets what the plan had', (_name, extra) => {
      const row = after({ ...move, ...extra, templateId: 'tpl_easy_run' });
      expect(row.templateId).toBe('tpl_easy_run');
      expect('kindFrom' in row).toBe(false);
    });

    it('back on the template of the plan there is nothing left to go back to', () => {
      expect('kindFrom' in after({ ...move, templateId: 'tpl_hill_intervals' })).toBe(false);
    });

    it('only another day, or an old proposal that names the same template, keeps Terug naar het plan', () => {
      expect(after(move).kindFrom).toEqual(kindFrom);
      expect(after({ ...move, templateId: 'tpl_tempo_run' }).kindFrom).toEqual(kindFrom);
      expect(after({ plannedSessionId: 's1', action: 'keep' }).kindFrom).toEqual(kindFrom);
    });

    describe('with a lock and a length from before the choice', () => {
      const before = { by: 'proposal' as const, proposalId: 'p0', at: '2026-09-07T08:00:00.000Z' };
      const row: PlannedSession = { ...own, kindFrom: { ...kindFrom, lock: before } };
      const run = (item: PlanChangeItem, from = row) => applyPlanChangeItems([item], [from], undefined, lock).sessions[0];

      it('a restore gives the row back to the system, also after Terug naar het plan', () => {
        const back = run({ ...move, restore: true });
        expect(back.kindFrom).toEqual({ templateId: 'tpl_hill_intervals', at: kindFrom.at });
        const plan = backToPlanRow(back);
        expect(plan.templateId).toBe('tpl_hill_intervals');
        expect('lock' in plan).toBe(false);
        expect('plannedMinutes' in plan).toBe(false);
      });

      it('a skipped row that comes back on another day loses that lock too, on your own day it keeps it', () => {
        const add = (day: string): PlanChangeItem => ({ plannedSessionId: 's1', action: 'add', restore: true, newSessionDraft: { templateId: 'tpl_tempo_run', scheduledDate: day, weekStartDate: '2026-09-07' } });
        const skipped: PlannedSession = { ...row, status: 'skipped' };
        expect(run(add('2026-09-11'), skipped).kindFrom).toEqual(kindFrom);
        expect(run(add('2026-09-09'), skipped).kindFrom?.lock).toEqual(before);
      });

      it('the length that a period gave goes with the period, also after Terug naar het plan', () => {
        const back = run({ plannedSessionId: 's1', action: 'keep', leave: null, restore: true });
        expect(back.lock).toEqual(own.lock);
        expect('plannedMinutes' in backToPlanRow(back)).toBe(false);
        expect(back.kindFrom?.lock).toEqual(before);
      });

      it('a move without restore keeps it', () => {
        expect(run(move).kindFrom?.lock).toEqual(before);
      });
    });

    it('leaves the row it started from alone, so that undo puts the choice back', () => {
      after({ ...move, templateId: 'tpl_easy_run' });
      expect(own).toMatchObject({ templateId: 'tpl_tempo_run', kindFrom });
    });
  });

  it('reports a malformed move/remove/add item (missing required fields) as unsupported rather than silently ignoring it', () => {
    const malformed: PlanChangeItem[] = [
      // Without a session id and a date.
      { action: 'move' },
      // Without a session id.
      { action: 'remove' },
      // Without a draft.
      { action: 'add' },
    ];
    const result = applyPlanChangeItems(malformed, sessions);
    expect(result.sessions).toEqual(sessions);
    expect(result.unsupported).toEqual(malformed);
  });
});
