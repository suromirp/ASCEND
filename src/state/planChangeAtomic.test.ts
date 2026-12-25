// Akkoord writes the whole proposal or nothing, through the real hook: rows, the change log, the setting that goes
// with it and the answer to the advice. The failure comes from a record that cannot be stored, which is written last.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async (orig) => ({ ...(await orig<typeof import('react')>()), useRef: <T,>(current: T) => ({ current }), useCallback: <T,>(fn: T) => fn, useMemo: <T,>(fn: () => T) => fn() }));
vi.mock('../utils/flipDom', () => ({ armFlip: () => undefined, disarmFlip: () => undefined }));

import { MetaRepo, PlanChangeProposalsRepo, PlannedSessionsRepo, SessionLogsRepo, SettingsRepo, seedIfEmpty, wipeAllData } from '../storage/core/database';
import { undoPlanChangeNow } from '../storage/history/undoPlanChange';
import { PLAN_CHANGED_MEANWHILE } from '../storage/week/planChangeWrite';
import type { Advice } from '../engine/today/adviceEngine';
import type { PlanChangeItem, PlanChangeProposal, RecentPlanChange } from '../models/planChange';
import type { PlannedSession, SessionLog } from '../models/training';
import { useBodyAndLeave } from './bodyAndLeave';
import { useGoalActions } from './goalActions';
import { useNotesAndIllness } from './notesAndIllness';
import { usePlanChangeActions } from './planChangeActions';

const TODAY = '2027-03-22';
const row = (id: string, scheduledDate: string): PlannedSession => ({ id, templateId: 'tpl_easy_run', scheduledDate, weekStartDate: '2027-03-22', status: 'planned', order: 0 });
const removal = (id: string, date: string): PlanChangeItem => ({ plannedSessionId: id, action: 'remove', fromDate: date, toDate: date });
const proposal = (changes: PlanChangeItem[], over: Partial<PlanChangeProposal> = {}): PlanChangeProposal => ({ id: 'pc_test', trigger: 'week_floor', issue: 'Test', changes, alternatives: [], consequences: '', explanation: '', createdAt: `${TODAY}T08:00:00.000Z`, ...over });
const both = [removal('a', '2027-03-24'), removal('b', '2027-03-26')];
const unstorable = { explanation: (() => undefined) as unknown as string };
const advice = (p: PlanChangeProposal, over: Partial<Advice> = {}): Advice => ({ id: 'test-due:1', trigger: 'plan_update', ruleId: 'TEST-DUE', title: 'Test', effect: '', why: '', priority: 1, proposal: p, ...over });

function useFlow(refresh: () => Promise<void> = async () => undefined) {
  const box: { change: RecentPlanChange | null } = { change: null };
  const setRecentChange = (v: RecentPlanChange | null | ((p: RecentPlanChange | null) => RecentPlanChange | null)) => { box.change = typeof v === 'function' ? v(box.change) : v; };
  const actions = usePlanChangeActions({ setGoalEngineConfig: () => undefined, setSettings: () => undefined, setRecentChange, recentChange: null, setAdviceResponses: () => undefined, refresh });
  return { actions, setRecentChange, change: () => box.change };
}

const everything = async () => ({ rows: await PlannedSessionsRepo.getAll(), log: await PlanChangeProposalsRepo.getAll(), settings: await SettingsRepo.get(), answers: await MetaRepo.get('adviceResponses'), restDay: await MetaRepo.get('appliedRestDay') });

describe('Akkoord on a proposal: all or nothing', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T10:00:00`));
    await wipeAllData();
    await seedIfEmpty({ withProgram: false });
    for (const s of [row('a', '2027-03-24'), row('b', '2027-03-26')]) await PlannedSessionsRepo.put(s);
  });
  afterEach(() => vi.useRealTimers());

  it('leaves everything as it was when the write fails, and says so to its caller', async () => {
    const before = await everything();
    const { actions, change } = useFlow();
    await expect(actions.commitPlanChange(proposal(both, unstorable), 'Test')).rejects.toThrow();
    expect(await everything()).toEqual(before);
    expect(change()).toBeNull();
  });

  it('a row that cannot be stored takes the others with it', async () => {
    const before = await everything();
    const { actions } = useFlow();
    const broken = { ...both[1], reason: unstorable.explanation, action: 'add', newSessionDraft: { templateId: unstorable.explanation, scheduledDate: '2027-03-27', weekStartDate: '2027-03-22' }, plannedSessionId: undefined } as unknown as PlanChangeItem;
    await expect(actions.commitPlanChange(proposal([both[0], broken]), 'Test')).rejects.toThrow();
    expect(await everything()).toEqual(before);
  });

  it('an advice that could not be applied is not answered, and its rest day stays', async () => {
    const before = await everything();
    const { actions } = useFlow();
    await expect(actions.respondToAdvice(advice(proposal(both, unstorable), { restDayRhythm: { restDay: 4 } as Advice['restDayRhythm'] }), 'accepted')).rejects.toThrow();
    expect(await everything()).toEqual(before);
  });

  it('an advice whose week changed in the meantime is not recorded as accepted', async () => {
    await PlannedSessionsRepo.delete('b');
    const before = await everything();
    const { actions } = useFlow();
    await expect(actions.respondToAdvice(advice(proposal(both)), 'accepted')).rejects.toThrow(PLAN_CHANGED_MEANWHILE);
    expect(await everything()).toEqual(before);
  });

  it.each([
    ['moved to another day', async () => PlannedSessionsRepo.put(row('b', '2027-03-27'))],
    ['done', async () => { await SessionLogsRepo.add({ id: 'log', plannedSessionId: 'b', templateId: 'tpl_easy_run', type: 'cardio', completedDate: '2027-03-26', completedAt: '2027-03-26T10:00:00Z', variant: 'full', durationMinutes: 40, source: 'manual' } as SessionLog); }],
  ])('writes nothing when one of the trainings is %s in the meantime', async (_, change) => {
    await change();
    const before = await everything();
    const { actions } = useFlow();
    expect(await actions.commitPlanChangeOutcome(proposal(both), 'Test')).toBe('stale');
    expect(await everything()).toEqual(before);
  });

  it('merging into a training that is done by now writes nothing', async () => {
    await SessionLogsRepo.add({ id: 'log', plannedSessionId: 'b', templateId: 'tpl_easy_run', type: 'cardio', completedDate: '2027-03-22', completedAt: '2027-03-22T10:00:00Z', variant: 'full', durationMinutes: 40, source: 'manual' } as SessionLog);
    const before = await everything();
    const { actions } = useFlow();
    const merge: PlanChangeItem[] = [{ plannedSessionId: 'b', action: 'keep', forgeAdd: { fromSessionId: 'a' } as unknown as PlanChangeItem['forgeAdd'] }, { plannedSessionId: 'a', action: 'keep', mergedInto: 'b' as unknown as PlanChangeItem['mergedInto'] }];
    expect(await actions.commitPlanChange(proposal(merge), 'Test')).toBe(false);
    expect(await everything()).toEqual(before);
  });

  it('merging into a training that is gone writes nothing', async () => {
    const before = await everything();
    const { actions } = useFlow();
    const merge: PlanChangeItem[] = [{ plannedSessionId: 'gone', action: 'keep', forgeAdd: { fromSessionId: 'a' } as unknown as PlanChangeItem['forgeAdd'] }, { plannedSessionId: 'a', action: 'keep', mergedInto: 'gone' as unknown as PlanChangeItem['mergedInto'] }];
    expect(await actions.commitPlanChange(proposal(merge), 'Test')).toBe(false);
    expect(await everything()).toEqual(before);
  });

  it('writes the rows, the log, the rest day and the answer together, and undo takes it all back', async () => {
    const before = await everything();
    const { actions, change } = useFlow();
    await actions.respondToAdvice(advice(proposal(both), { restDayRhythm: { restDay: 4 } as Advice['restDayRhythm'] }), 'accepted');
    const after = await everything();
    expect(after.rows.map((s) => s.status)).toEqual(['skipped', 'skipped']);
    expect(after.log).toHaveLength(before.log.length + 1);
    expect(after.settings.restDay).toBe(4);
    expect(after.restDay).toBe(4);
    expect(after.answers).toMatchObject({ 'test-due:1': { response: 'accepted', ruleId: 'TEST-DUE' } });
    expect(change()).toMatchObject({ id: 'pc_test', adviceId: 'test-due:1' });
    await undoPlanChangeNow(change()!);
    expect((await everything()).rows).toEqual(before.rows);
    expect((await everything()).settings.restDay).toBe(before.settings.restDay);
  });

  it('a screen that cannot be read again afterwards is not a failed Akkoord: the change stands, with undo', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { actions, change } = useFlow(async () => { throw new Error('reading failed'); });
    expect(await actions.commitPlanChange(proposal(both), 'Test')).toBe(true);
    expect(change()).toMatchObject({ id: 'pc_test' });
    expect(change()?.failed).toBeUndefined();
    quiet.mockRestore();
  });
});

describe('ill, a holiday and the rest day: the setting goes with its layout', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T10:00:00`));
    await wipeAllData();
    await seedIfEmpty({ withProgram: false });
    for (const s of [row('a', '2027-03-24'), row('b', '2027-03-26')]) await PlannedSessionsRepo.put(s);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  const period = { id: 'v1', kind: 'off', startDate: '2027-03-24', endDate: '2027-03-25' };
  const accept = {
    ill: (f: ReturnType<typeof useAll>, p: PlanChangeProposal) => f.ill.applyIllness({ proposal: p, episodesAfter: [{ id: 'i1', startDate: TODAY }] } as unknown as Parameters<typeof f.ill.applyIllness>[0]),
    holiday: (f: ReturnType<typeof useAll>, p: PlanChangeProposal) => f.body.applyLeave({ mode: 'add', period, proposal: p } as unknown as Parameters<typeof f.body.applyLeave>[0]),
    'rest day': (f: ReturnType<typeof useAll>, p: PlanChangeProposal) => f.body.applyRestDay({ restDay: 4, near: 0, remaining: [], proposal: p } as unknown as Parameters<typeof f.body.applyRestDay>[0]),
  };
  const setting = async () => { const { illnessEpisodes, leavePeriods, restDay } = await SettingsRepo.get(); return { illnessEpisodes, leavePeriods, restDay, mark: await MetaRepo.get('appliedRestDay') }; };

  function useAll(refresh: () => Promise<void> = async () => undefined) {
    const { actions, change, setRecentChange } = useFlow(refresh);
    const deps = { ...actions, setRecentChange, refresh, setSettings: () => undefined, settings: {}, templates: [], plannedSessions: [], sessionLogs: [], trainingGoals: [], goalMilestones: [], injuryNotes: [], planChangeLog: [], setCelebration: () => undefined };
    const { showStatusOnlyChange } = useGoalActions(deps as unknown as Parameters<typeof useGoalActions>[0]);
    return {
      change,
      ill: useNotesAndIllness({ ...deps, showStatusOnlyChange } as unknown as Parameters<typeof useNotesAndIllness>[0]),
      body: useBodyAndLeave({ ...deps, showStatusOnlyChange } as unknown as Parameters<typeof useBodyAndLeave>[0]),
    };
  }

  it.each(['ill', 'holiday', 'rest day'] as const)('%s: a write that fails leaves the setting too', async (kind) => {
    const before = await everything();
    await expect(accept[kind](useAll(), proposal(both, unstorable))).rejects.toThrow();
    expect(await everything()).toEqual(before);
  });

  it.each(['ill', 'holiday', 'rest day'] as const)('%s: a week that changed in the meantime is refused, not half stored', async (kind) => {
    await PlannedSessionsRepo.delete('b');
    const before = await everything();
    const outcome = await accept[kind](useAll(), proposal(both)).catch((err: Error) => err.message);
    expect(outcome).toBe(kind === 'holiday' ? 'stale' : PLAN_CHANGED_MEANWHILE);
    expect(await everything()).toEqual(before);
  });

  it.each(['ill', 'holiday', 'rest day'] as const)('%s with nothing to move: stored, and no failure when the screen cannot be read again', async (kind) => {
    const before = await setting();
    const flow = useAll(async () => { throw new Error('reading failed'); });
    await accept[kind](flow, proposal([]));
    expect(await setting()).not.toEqual(before);
    expect(flow.change()).toMatchObject({ id: 'pc_test' });
    if (kind === 'rest day') expect(await setting()).toMatchObject({ restDay: 4, mark: 4 });
  });
});
