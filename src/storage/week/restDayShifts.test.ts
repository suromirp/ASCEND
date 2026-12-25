// The rest day follows your drag: declining writes nothing, Akkoord only puts the rest day on the day that came free,
// and undo puts it back without touching your drag. The real `applyProposal` writes the rows, and `useCallback` returns
// the function itself here, so it runs without a screen.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async (orig) => ({ ...(await orig<typeof import('react')>()), useCallback: <T,>(fn: T) => fn }));
vi.mock('../../utils/flipDom', () => ({ armFlip: () => undefined, disarmFlip: () => undefined }));

import { wipeAllData, seedIfEmpty, PlannedSessionsRepo, SessionTemplatesRepo } from '../core/database';
import { undoPlanChangeNow } from '../history/undoPlanChange';
import { useMoveActions } from '../../state/moveActions';
import { restDayFollowAfterMove, withRestDayFollow } from '../../engine/week/restDayFollows';
import type { ScheduleProposal } from '../../engine/planning/scheduleProposals';
import type { PlannedSession } from '../../models/training';
import type { RecentPlanChange } from '../../models/planChange';
import type { GoalEngineConfig } from '../../models/goalEngineConfig';
import type { AppSettings } from '../core/database';

const MON = '2026-11-23';
const TUE = '2026-11-24';
const THU = '2026-11-26';
const row = (id: string, templateId: string, scheduledDate: string): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate: MON, status: 'planned', order: 0 });

// The real `applyProposal`, with the notice for undo from `setRecentChange`. Without a screen: the hook only uses
// `useCallback`, which returns the function itself here.
const moveActionsOf: typeof useMoveActions = useMoveActions;
async function apply(p: ScheduleProposal, deps: { refresh?: () => Promise<void>; reportStorageError?: (err: unknown) => void } = {}): Promise<RecentPlanChange> {
  let change: RecentPlanChange | null = null;
  const actions = moveActionsOf({
    program: null, plannedSessions: [], sessionLogs: [], trainingGoals: [], goalMilestones: [],
    goalEngineConfig: {} as GoalEngineConfig, settings: {} as AppSettings, templates: [],
    setRecentChange: (v) => { change = typeof v === 'function' ? v(change) : v; },
    reportStorageError: () => undefined,
    refresh: async () => undefined, sessionsForWeek: () => [],
    ...deps,
  });
  await actions.applyProposal(p);
  if (!change) throw new Error('applyProposal schreef geen melding');
  return change;
}

const rows = async () => Object.fromEntries((await PlannedSessionsRepo.getAll()).filter((s) => ['rest', 'easy', 'upper'].includes(s.id)).map((s) => [s.id, s.scheduledDate]));

describe('rest day moving along in the storage', () => {
  const sleep: ScheduleProposal = { changes: [{ sessionId: 'easy', templateId: 'tpl_easy_run', templateName: 'Rustige duurloop', fromDate: THU, toDate: TUE }], reason: '', resolved: true };

  beforeEach(async () => {
    await wipeAllData();
    await seedIfEmpty({ withProgram: false });
    for (const s of [row('upper', 'tpl_upper_a', MON), row('rest', 'tpl_herstel', TUE), row('easy', 'tpl_easy_run', THU)]) await PlannedSessionsRepo.put(s);
  });

  async function followAfterSleep(): Promise<ScheduleProposal> {
    const templateById = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    const sessions = await PlannedSessionsRepo.getAll();
    await apply(sleep);
    return restDayFollowAfterMove(sleep, { sessions, templateById, logs: [], today: MON, restTitle: 'Rustdag' })!;
  }

  it('a reread that fails after the write is reported as saved, not as a failed move', async () => {
    const report = vi.fn();
    await apply(sleep, { refresh: async () => Promise.reject(new Error('closed')), reportStorageError: report });
    expect((await rows()).easy).toBe(TUE);
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ name: 'PlanStoredFollowUpFailed' }));
  });

  it('Liever niet: everything stays as you dragged it', async () => {
    const follow = await followAfterSleep();
    expect(follow.changes).toHaveLength(1);
    // Declining writes nothing.
    expect(await rows()).toEqual({ upper: MON, rest: TUE, easy: TUE });
  });

  it('Akkoord puts the rest day on Thursday, Ongedaan maken puts it back on Tuesday; your drag stays', async () => {
    const follow = await followAfterSleep();
    const change = await apply(follow);
    expect(await rows()).toEqual({ upper: MON, rest: THU, easy: TUE });
    await undoPlanChangeNow(change);
    expect(await rows()).toEqual({ upper: MON, rest: TUE, easy: TUE });
    const rest = (await PlannedSessionsRepo.getAll()).find((s) => s.id === 'rest');
    expect(rest).toEqual(row('rest', 'tpl_herstel', TUE));
  });

  it('one sheet: drag and rest day together in one Akkoord, and Ongedaan maken puts both back', async () => {
    const templateById = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    const sessions = await PlannedSessionsRepo.getAll();
    const follow = restDayFollowAfterMove(sleep, { sessions, templateById, logs: [], today: MON, restTitle: 'Rustdag' })!;
    const merged = withRestDayFollow(sleep, follow);
    expect(merged.changes.map((c) => c.sessionId)).toEqual(['easy', 'rest']);
    expect(merged.reason).toContain('Rustige duurloop staat nu op je rustdag.');
    // Declining writes nothing: there is no first step that is stored already.
    expect(await rows()).toEqual({ upper: MON, rest: TUE, easy: THU });
    const change = await apply(merged);
    expect(await rows()).toEqual({ upper: MON, rest: THU, easy: TUE });
    // One notice with undo for both your drag and the rest day.
    await undoPlanChangeNow(change);
    expect(await rows()).toEqual({ upper: MON, rest: TUE, easy: THU });
  });
});
