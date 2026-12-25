import { describe, it, expect } from 'vitest';
import { findDuplicateWeeklyLines } from './planLogDedupe';
import type { PlanChangeProposal, PlanChangeItem } from '../../models/planChange';

let n = 0;
function line(at: string, over: Partial<PlanChangeProposal> = {}, changes?: PlanChangeItem[]): PlanChangeProposal {
  n++;
  return {
    id: `pcp_${n}`,
    trigger: 'weekly_prescription_computed',
    issue: 'Weekprescriptie bijgewerkt',
    changes: changes ?? [
      { plannedSessionId: 's1', action: 'replace', newPrescriptionId: `fresh_${n}_a`, reason: 'Meer duur', generatedBy: ['x'] },
      { plannedSessionId: 's2', action: 'replace', newPrescriptionId: `fresh_${n}_b`, reason: 'Meer afstand', generatedBy: ['x'] },
    ],
    alternatives: [],
    consequences: 'Wordt toegepast op het forecast-bereik.',
    explanation: 'Gebaseerd op actieve doelen.',
    createdAt: at,
    resolvedAt: at,
    resolution: 'accepted',
    ...over,
  };
}

describe('findDuplicateWeeklyLines', () => {
  it('merges a series of identical lines into the first', () => {
    const rows = [line('2026-10-01T08:00:00Z'), line('2026-10-02T08:00:00Z'), line('2026-10-03T08:00:00Z'), line('2026-10-04T08:00:00Z')];
    const { removeIds, runs } = findDuplicateWeeklyLines(rows);
    expect(removeIds).toEqual([rows[1].id, rows[2].id, rows[3].id]);
    expect(runs).toBe(1);
  });

  it('ignores the order in which the rows come in', () => {
    const rows = [line('2026-10-03T08:00:00Z'), line('2026-10-01T08:00:00Z'), line('2026-10-02T08:00:00Z')];
    const { removeIds } = findDuplicateWeeklyLines(rows);
    expect(new Set(removeIds)).toEqual(new Set([rows[2].id, rows[0].id]));
  });

  it('keeps a line with different content and starts again after it', () => {
    const other: PlanChangeItem[] = [{ plannedSessionId: 's9', action: 'replace', newPrescriptionId: 'x', reason: 'Iets anders' }];
    const rows = [line('2026-10-01T08:00:00Z'), line('2026-10-02T08:00:00Z'), line('2026-10-03T08:00:00Z', {}, other), line('2026-10-04T08:00:00Z'), line('2026-10-05T08:00:00Z')];
    const { removeIds, runs } = findDuplicateWeeklyLines(rows);
    expect(removeIds).toEqual([rows[1].id, rows[4].id]);
    expect(runs).toBe(2);
  });

  it('does not merge across a line of something else', () => {
    const move = line('2026-10-02T12:00:00Z', { trigger: 'session_moved', issue: 'Verplaatst' }, [{ plannedSessionId: 's1', action: 'move', toDate: '2026-10-05' }]);
    const rows = [line('2026-10-01T08:00:00Z'), move, line('2026-10-03T08:00:00Z')];
    expect(findDuplicateWeeklyLines(rows).removeIds).toEqual([]);
  });

  it('leaves a rejected line and other steps alone', () => {
    const rejected = [line('2026-10-01T08:00:00Z', { resolution: 'rejected' }), line('2026-10-02T08:00:00Z', { resolution: 'rejected' })];
    const check = [line('2026-10-03T08:00:00Z', { trigger: 'plan_check' }), line('2026-10-04T08:00:00Z', { trigger: 'plan_check' })];
    expect(findDuplicateWeeklyLines([...rejected, ...check]).removeIds).toEqual([]);
  });

  it('does not touch a line an undo refers to, or that is one itself', () => {
    const a = line('2026-10-01T08:00:00Z');
    const b = line('2026-10-02T08:00:00Z');
    const c = line('2026-10-04T08:00:00Z');
    const undo = line('2026-10-03T08:00:00Z', { revertsProposalId: b.id, resolution: 'accepted' });
    const { removeIds } = findDuplicateWeeklyLines([a, b, undo, c]);
    // b was undone (stays), undo is an undo (stays), and c comes after those two, so a new run starts.
    expect(removeIds).toEqual([]);
  });

  it('is idempotent: after removing nothing is duplicate any more', () => {
    const rows = [line('2026-10-01T08:00:00Z'), line('2026-10-02T08:00:00Z'), line('2026-10-03T08:00:00Z')];
    const { removeIds } = findDuplicateWeeklyLines(rows);
    const rest = rows.filter((r) => !removeIds.includes(r.id));
    expect(findDuplicateWeeklyLines(rest).removeIds).toEqual([]);
  });

  it('knows of nothing to break in more than a hundred lines', () => {
    const rows = Array.from({ length: 120 }, (_, i) => line(`2026-10-01T08:${String(i % 60).padStart(2, '0')}:00Z`.replace('2026-10-01', `2026-10-${String(1 + Math.floor(i / 60)).padStart(2, '0')}`)));
    const { removeIds } = findDuplicateWeeklyLines(rows);
    expect(removeIds).toHaveLength(119);
  });
});
