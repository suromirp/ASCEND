import { describe, expect, it } from 'vitest';
import type { PlannedSession } from '../../models/training';
import { chainTouch, refreshWritten, sameRow, undoBlockReason, undoBlocked, type SyncTouch } from './undoGuard';

const lock = { by: 'user' as const, at: '2026-10-29T08:00:00.000Z' };
const was: PlannedSession = { id: 'p1', templateId: 'tpl_easy_run', scheduledDate: '2026-10-30', weekStartDate: '2026-10-26', status: 'planned', order: 1 };
const moved: PlannedSession = { ...was, scheduledDate: '2026-10-31', status: 'moved', movedFromDate: '2026-10-30', lock };
const added: PlannedSession = { id: 'p2', templateId: 'tpl_upper_a', scheduledDate: '2026-11-01', weekStartDate: '2026-10-26', status: 'planned', order: 1, lock };

const rows = (...list: PlannedSession[]) => new Map(list.map((s) => [s.id, s]));

describe('sameRow', () => {
  it('does not look at the order of the fields or a field that is empty', () => {
    expect(sameRow({ order: 1, id: 'p1', templateId: 'tpl_easy_run', status: 'planned', weekStartDate: '2026-10-26', scheduledDate: '2026-10-30' } as PlannedSession, was)).toBe(true);
    expect(sameRow({ ...was, movedFromDate: undefined }, was)).toBe(true);
    expect(sameRow({ ...was, plannedMinutes: 30 }, was)).toBe(false);
    expect(sameRow(undefined, was)).toBe(false);
  });
});

describe('undoBlocked', () => {
  const change = { before: [was], addedIds: [added.id], written: [moved, added] };

  it('may go back if everything is still what the change wrote and nothing is logged', () => {
    expect(undoBlocked({ ...change, current: rows(moved, added), loggedIds: new Set() })).toBe(false);
  });

  it('not if the training has been logged meanwhile', () => {
    expect(undoBlocked({ ...change, current: rows(moved, added), loggedIds: new Set([moved.id]) })).toBe(true);
    // Also a row the change added.
    expect(undoBlocked({ ...change, current: rows(moved, added), loggedIds: new Set([added.id]) })).toBe(true);
  });

  it('not if the training has been moved again', () => {
    expect(undoBlocked({ ...change, current: rows({ ...moved, scheduledDate: '2026-11-01' }, added), loggedIds: new Set() })).toBe(true);
  });

  it('not if an added row is meanwhile gone or different', () => {
    expect(undoBlocked({ ...change, current: rows(moved), loggedIds: new Set() })).toBe(true);
    expect(undoBlocked({ ...change, current: rows(moved, { ...added, status: 'skipped' }), loggedIds: new Set() })).toBe(true);
  });

  it('a row the change removed must still be gone', () => {
    const gone = { before: [was], addedIds: [], written: [] };
    expect(undoBlocked({ ...gone, current: rows(), loggedIds: new Set() })).toBe(false);
    expect(undoBlocked({ ...gone, current: rows(was), loggedIds: new Set() })).toBe(true);
  });

  it('without rows there is nothing to check', () => {
    expect(undoBlocked({ before: [], addedIds: [], written: [], current: rows(), loggedIds: new Set(['x']) })).toBe(false);
  });

  it('an older notice without recorded rows: only logged holds it back', () => {
    expect(undoBlocked({ before: [was], addedIds: [], current: rows({ ...was, scheduledDate: '2026-11-02' }), loggedIds: new Set() })).toBe(false);
    expect(undoBlocked({ before: [was], addedIds: [], current: rows(was), loggedIds: new Set([was.id]) })).toBe(true);
  });
});

describe('undoBlockReason', () => {
  const change = { before: [was], addedIds: [], written: [moved] };
  it('says why: a log, your own change or the planning', () => {
    expect(undoBlockReason({ ...change, current: rows(moved), loggedIds: new Set() })).toBeNull();
    expect(undoBlockReason({ ...change, current: rows(moved), loggedIds: new Set([was.id]) })).toBe('logged');
    expect(undoBlockReason({ ...change, current: rows({ ...moved, scheduledDate: '2026-11-01', lock: { by: 'user', at: '2026-10-29T09:00:00.000Z' } }), loggedIds: new Set() })).toBe('yours');
    expect(undoBlockReason({ ...change, current: rows({ ...moved, plannedMinutes: 30 }), loggedIds: new Set() })).toBe('plan');
    expect(undoBlockReason({ ...change, current: rows(), loggedIds: new Set() })).toBe('plan');
  });
});

describe('refreshWritten', () => {
  const repaired = { ...moved, plannedMinutes: 40 };
  const touch = (...list: [string, SyncTouch][]) => new Map(list);

  it('takes over a row as the planning left it, if before that it was still what the notice recorded', () => {
    expect(refreshWritten([moved, added], touch([moved.id, { before: moved, after: repaired }], [added.id, { before: added, after: null }]), [moved.id, added.id])).toEqual([repaired]);
  });

  it('if something else wrote the row first (without a notice), the old one stays', () => {
    const other = { ...moved, plannedMinutes: 25 };
    expect(refreshWritten([moved], touch([moved.id, { before: other, after: repaired }]), [moved.id])).toEqual([moved]);
    // A row the notice removed and something else put back.
    expect(refreshWritten([], touch([was.id, { before: was, after: repaired }]), [was.id])).toEqual([]);
    // Something else wrote between two rounds.
    expect(refreshWritten([moved], touch([moved.id, { before: moved, after: repaired, broken: true }]), [moved.id])).toEqual([moved]);
  });

  it('both were missing: what the planning put down counts', () => {
    expect(refreshWritten([], touch([added.id, { before: null, after: added }]), [added.id])).toEqual([added]);
  });

  it('rows that only now come with the notice count as they are now', () => {
    expect(refreshWritten(undefined, touch(), ['p1'], new Map([['p1', moved]]))).toEqual([moved]);
    expect(refreshWritten([moved], touch(), [moved.id], new Map([[moved.id, null]]))).toEqual([]);
  });

  it('a row the week check set with a notice without rows and that you change afterwards does not go back blindly', () => {
    const written = refreshWritten([], touch(), [was.id], new Map([[was.id, moved]]));
    const yours = { ...moved, scheduledDate: '2026-11-02', lock: { by: 'user' as const, at: '2026-10-30T08:00:00.000Z' } };
    expect(undoBlockReason({ before: [was], addedIds: [], written, current: rows(yours), loggedIds: new Set() })).toBe('yours');
  });
});

describe('chainTouch', () => {
  const repaired = { ...moved, plannedMinutes: 40 };
  it('takes the start of the first round and the end of the last', () => {
    expect(chainTouch(undefined, { before: was, after: moved })).toEqual({ before: was, after: moved });
    expect(chainTouch({ before: was, after: moved }, { before: moved, after: repaired })).toEqual({ before: was, after: repaired });
    expect(chainTouch({ before: null, after: null }, { before: null, after: added })).toEqual({ before: null, after: added });
  });

  it('if there was another writer in between, it is broken', () => {
    expect(chainTouch({ before: was, after: moved }, { before: { ...moved, plannedMinutes: 25 }, after: repaired })).toEqual({ before: was, after: repaired, broken: true });
    expect(chainTouch({ before: was, after: moved, broken: true }, { before: moved, after: repaired }).broken).toBe(true);
  });
});
