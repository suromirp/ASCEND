import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, PlannedSessionsRepo, SessionTemplatesRepo, SessionLogsRepo, SettingsRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan } from '../planning/horizonPlan';
import { snapshotWritten, undoPlanChangeNow } from '../history/undoPlanChange';
import { primePlanningRegisters } from '../../state/planningSync';
import { REENTRY_TITLE, REENTRY_WHY, reentryCatchUp, reentryCatchUpItems, reentryNote } from '../../engine/body/reentry';
import type { RecentPlanChange } from '../../models/planChange';
import { addDays } from '../../utils/dates';

// A light missed training on the first rest day of the reentry, through the real planning round. Made-up user: the
// full program with its goal.

const START = '2026-11-16';

const rowOf = async (id: string) => (await PlannedSessionsRepo.getAll()).find((s) => s.id === id);

describe('gentler return: a missed training on the first rest day, only with Akkoord', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${START}T08:00:00`));
    await wipeAllData();
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-reentry-catch-up', seedProgram: true });
    await syncProgramHorizon();
  });
  afterEach(() => vi.useRealTimers());

  it('Akkoord puts it on the rest day, a new round leaves it, Ongedaan maken puts everything back', async () => {
    const [planned, templates, logs] = await Promise.all([PlannedSessionsRepo.getAll(), SessionTemplatesRepo.getAll(), SessionLogsRepo.getAll()]);
    // The first day in the coming weeks with a missed light training in the days before it and a rest day within
    // seven days.
    let found;
    let today = START;
    for (let k = 3; k < 28 && !found; k++) {
      today = addDays(START, k);
      found = reentryCatchUp({ week: { from: today, until: addDays(today, 6), factor: 0.75 }, pauseFrom: addDays(today, -3), today, plannedSessions: planned, logs, templates });
    }
    expect(found).toBeDefined();
    const c = found!;
    vi.setSystemTime(new Date(`${today}T08:00:00`));
    const week = { from: today, until: addDays(today, 6), factor: 0.75 };
    const was = planned.find((s) => s.id === c.sessionId)!;
    const before = JSON.stringify(await PlannedSessionsRepo.getAll());

    const plan = await computeHorizonPlan({
      title: REENTRY_TITLE, why: 'Rustiger instap na een pauze.', explanation: REENTRY_WHY, trigger: 'reentry_planned',
      settings: { reentryWeeks: [week] }, notes: [reentryNote(week, undefined, undefined, c)], startItems: reentryCatchUpItems(c),
    }, { prime: primePlanningRegisters });
    expect(plan.proposal.changes.some((ch) => ch.plannedSessionId === c.sessionId && ch.toDate === c.toDate)).toBe(true);
    // Before Akkoord, and so also with Liever niet, nothing changes.
    expect(JSON.stringify(await PlannedSessionsRepo.getAll())).toBe(before);
    expect((await SettingsRepo.get()).reentryWeeks).toBeUndefined();

    const result = await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
    expect(result.status).toBe('applied');
    expect(await rowOf(c.sessionId)).toMatchObject({ scheduledDate: c.toDate, movedFromDate: c.fromDate });
    await syncProgramHorizon();
    expect((await rowOf(c.sessionId))?.scheduledDate).toBe(c.toDate);

    if (result.status !== 'applied') return;
    const change: RecentPlanChange = {
      id: plan.proposal.id, trigger: plan.proposal.trigger, title: plan.proposal.issue, lines: [], why: plan.proposal.explanation,
      before: result.before, addedIds: result.addedIds, written: await snapshotWritten(result.before, result.addedIds),
      settingsBefore: result.restore.settings, goalsBefore: result.restore.goals, goalsAdded: result.restore.newGoalIds, createdAt: `${today}T08:05:00.000Z`,
    };
    await undoPlanChangeNow(change);
    const back = await rowOf(c.sessionId);
    expect(back?.scheduledDate).toBe(was.scheduledDate);
    expect(back?.lock).toBeUndefined();
    expect((await SettingsRepo.get()).reentryWeeks ?? []).toEqual([]);
  });
});
