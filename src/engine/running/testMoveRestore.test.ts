import { describe, it, expect } from 'vitest';
import adviceComputeSource from '../today/adviceCompute.ts?raw';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import type { PlanChangeProposal } from '../../models/planChange';
import { FRESH_FOR_TEST_REASON, restoredRow, restoreSentence, restoresForTestMove, withTestRestores } from './testMoveRestore';
import { decideMove } from '../week/weekDrag';
import type { ScheduleProposal } from '../planning/scheduleProposals';

// Made up: a retry test on Thursday took the place of the tempo run and dropped the easy run of Friday. Today
// is Tuesday.
const { templates, program } = buildDefaultProgramData();
const TODAY = '2026-11-03';
const s = (id: string, templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: '2026-11-02', status: 'planned', order: 0, ...extra });
const lock = { by: 'proposal' as const, proposalId: 'retry1', at: '2026-11-02T08:00:00.000Z' };
const retry: PlanChangeProposal = {
  id: 'retry1', trigger: 'plan_update' as never, issue: 'Nieuwe testpoging', alternatives: [], consequences: '', explanation: '', createdAt: '2026-11-02T08:00:00.000Z', resolution: 'accepted',
  changes: [
    { plannedSessionId: 'easy', action: 'remove', reason: FRESH_FOR_TEST_REASON, generatedBy: ['engine/adviceEngine.ts', 'TEST-RETRY'] },
    { plannedSessionId: 'test', action: 'move', fromDate: '2026-11-05', toDate: '2026-11-05', templateId: 'tpl_test_run', generatedBy: ['engine/adviceEngine.ts', 'TEST-RETRY'] },
  ],
};
const sessions = () => [
  s('test', 'tpl_test_run', '2026-11-05', { lock }),
  s('easy', 'tpl_easy_run', '2026-11-06', { status: 'skipped', lock }),
  s('upper', 'tpl_upper_a', '2026-11-07'),
];
const input = (over: Partial<Parameters<typeof restoresForTestMove>[0]> = {}) => ({ testId: 'test', toDate: '2026-11-08', sessions: sessions(), proposals: [retry], logs: [], templates, today: TODAY, ...over });

describe('restoresForTestMove', () => {
  it('the training that was removed only for the test comes back if the test moves', () => {
    expect(restoresForTestMove(input())).toEqual([{ sessionId: 'easy', templateId: 'tpl_easy_run', templateName: expect.any(String), fromDate: '2026-11-06', toDate: '2026-11-06', restore: true }]);
  });

  it('not if the test stays on its day or its day falls after the new test day', () => {
    expect(restoresForTestMove(input({ toDate: '2026-11-05' }))).toEqual([]);
    expect(restoresForTestMove(input({ toDate: '2026-11-06' }))).toEqual([]);
    // The day after stays easy: test to Thursday, run on Friday, then not.
    expect(restoresForTestMove(input({ sessions: sessions().map((x) => (x.id === 'test' ? { ...x, scheduledDate: '2026-11-04' } : x)), toDate: '2026-11-05' }))).toEqual([]);
  });

  it('not what you skipped yourself afterwards, not what is logged or past, not after undoing', () => {
    const own = sessions().map((x) => (x.id === 'easy' ? { ...x, lock: { by: 'user' as const, at: '2026-11-02T09:00:00.000Z' } } : x));
    expect(restoresForTestMove(input({ sessions: own }))).toEqual([]);
    expect(restoresForTestMove(input({ logs: [{ id: 'l', plannedSessionId: 'easy' } as never] }))).toEqual([]);
    expect(restoresForTestMove(input({ today: '2026-11-07' }))).toEqual([]);
    const undone: PlanChangeProposal = { ...retry, id: 'u', changes: [], revertsProposalId: 'retry1', resolution: 'rejected' };
    expect(restoresForTestMove(input({ proposals: [retry, undone] }))).toEqual([]);
  });

  it('a test that did not come from TEST-RETRY brings nothing back', () => {
    expect(restoresForTestMove(input({ proposals: [] }))).toEqual([]);
  });

  it('the reason is the same text as in TEST-RETRY', () => {
    expect(adviceComputeSource).toContain(`'${FRESH_FOR_TEST_REASON}'`);
  });

  it('the sentence in the proposal', () => {
    expect(restoreSentence(restoresForTestMove(input()))).toMatch(/ging alleen weg voor de test en komt terug op zijn eigen dag\.$/);
  });
});

// Made up, second case: the retry dropped strength A of Sunday and moved the long run from Friday to
// Saturday. The test goes to the Thursday after.
const heavyRetry: PlanChangeProposal = {
  ...retry,
  changes: [
    { plannedSessionId: 'lower', action: 'remove', reason: FRESH_FOR_TEST_REASON, generatedBy: ['engine/adviceEngine.ts', 'TEST-RETRY'] },
    { plannedSessionId: 'long', action: 'move', fromDate: '2026-11-06', toDate: '2026-11-07', reason: 'De dag na een testloop blijft rustig.', generatedBy: ['engine/adviceEngine.ts', 'TEST-RETRY'] },
    { plannedSessionId: 'test', action: 'move', fromDate: '2026-11-05', toDate: '2026-11-05', templateId: 'tpl_test_run', generatedBy: ['engine/adviceEngine.ts', 'TEST-RETRY'] },
  ],
};
const heavySessions = (withLong = true) => [
  s('test', 'tpl_test_run', '2026-11-05', { lock }),
  ...(withLong ? [s('long', 'tpl_long_run', '2026-11-07', { status: 'moved', movedFromDate: '2026-11-06', lock })] : []),
  s('lower', 'tpl_lower_a', '2026-11-08', { status: 'skipped', lock }),
];
const check = { logs: [], templates, today: TODAY, restDay: 1, program };

describe('restoresForTestMove with the week check', () => {
  it('no return if the row is 48 hours after a training that TEST-RETRY itself shifted', () => {
    const base = { testId: 'test', toDate: '2026-11-12', proposals: [heavyRetry], logs: [], templates, today: TODAY };
    // Without the check it would return: two days from the test, not the day after.
    expect(restoresForTestMove({ ...base, sessions: heavySessions() }).map((c) => c.sessionId)).toEqual(['lower']);
    expect(restoresForTestMove({ ...base, sessions: heavySessions(), check })).toEqual([]);
    // Without the long run next to it nothing is new: then it does.
    // (With the test already on the Tuesday the check would hold it too: the legs are not fresh.)
    expect(restoresForTestMove({ ...base, toDate: '2026-11-10', sessions: heavySessions(false), check })).toEqual([]);
    expect(restoresForTestMove({ ...base, sessions: heavySessions(false), check }).map((c) => c.sessionId)).toEqual(['lower']);
  });

  it('something heavy within two days of the new test day does not come back, something easy does', () => {
    const base = { testId: 'test', proposals: [heavyRetry], logs: [], templates, today: TODAY };
    // Strength A on Sunday, test to Monday: one day before, heavy.
    expect(restoresForTestMove({ ...base, toDate: '2026-11-09', sessions: heavySessions(false) })).toEqual([]);
    // The easy run of Friday with the test on Saturday: the day before, easy, allowed.
    expect(restoresForTestMove(input({ toDate: '2026-11-07' })).map((c) => c.sessionId)).toEqual(['easy']);
  });
});

describe('withTestRestores', () => {
  const move = (): ScheduleProposal => ({ changes: [{ sessionId: 'test', templateId: 'tpl_test_run', templateName: 'Testloop', fromDate: '2026-11-05', toDate: '2026-11-08' }], reason: 'Testloop naar zondag.', resolved: true });
  const rest = { sessions: sessions(), proposals: [retry], logs: [], templates, today: TODAY };

  it('adds the row, with the sentence in the reason, and always asks for Akkoord', () => {
    const out = withTestRestores(move(), 'test', rest);
    expect(out.changes.map((c) => [c.sessionId, c.restore ?? false])).toEqual([['test', false], ['easy', true]]);
    expect(out.reason).toBe(`Testloop naar zondag. ${restoreSentence(out.changes.slice(1))}`);
    expect(decideMove(out).action).toBe('ask');
  });

  it('no double row if the proposal already has it, and nothing for another training', () => {
    const already = { ...move(), changes: [...move().changes, { sessionId: 'easy', templateId: 'tpl_easy_run', templateName: 'Rustige duurloop', fromDate: '2026-11-06', toDate: '2026-11-09' }] };
    expect(withTestRestores(already, 'test', rest)).toBe(already);
    expect(withTestRestores(move(), 'upper', rest)).toEqual(move());
  });
});

describe('restoredRow', () => {
  it('back on the planning: planned on its own day, with your slot', () => {
    const userLock = { by: 'user' as const, at: '2026-11-03T09:00:00.000Z' };
    const row = s('easy', 'tpl_easy_run', '2026-11-06', { status: 'skipped', lock });
    // The plan had removed it (lock of a proposal): the lock remembers it is yours now.
    expect(restoredRow(row, '2026-11-06', userLock)).toEqual({ ...row, status: 'planned', lock: { ...userLock, wasYours: true } });
  });
});
