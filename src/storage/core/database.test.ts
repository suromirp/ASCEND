import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { applyPlanChangeItems } from '../../engine/planning/proposalEngine';
import {
  wipeAllData,
  seedIfEmpty,
  resetScheduleToDefault,
  resetToDemoData,
  restartProgramAtWeekOne,
  rebuildPlanningFromWeekOne,
  restorePatternSessionsRemovedByPrescription,
  ensureDefaultTemplates,
  SessionTemplatesRepo,
  PlanChangeProposalsRepo,
  ProgramsRepo,
  PlannedSessionsRepo,
  SessionLogsRepo,
  InjuryNotesRepo,
  TrainingGoalsRepo,
  CapabilityEvidenceRepo,
  WeeklyPrescriptionsRepo,
  SettingsRepo,
  GoalMilestonesRepo,
  GoalMilestoneProgressRepo,
  syncProgramHorizon,
  MetaRepo,
} from './database';
import { migrateToGoalEngine } from '../goals/goalMigration';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { mondayOfWeek, todayISO, addDays } from '../../utils/dates';
import type { InjuryNote } from '../../models/injury';
import type { TrainingGoal } from '../../models/goals';
import type { PlannedSession } from '../../models/training';
import type { CapabilityEvidence } from '../../models/capability';
import type { WeeklyPrescription } from '../../models/weeklyPrescription';

// This reset must never become a factory reset: only programs, templates and planned sessions change, and a planned
// session with a log is never touched.
describe('resetScheduleToDefault', () => {
  beforeEach(async () => {
    await wipeAllData();
    await seedIfEmpty();
  });

  async function seedUnrelatedUserData() {
    const injury: InjuryNote = { id: 'inj1', date: todayISO(), bodyPart: 'Knie', severity: 'licht' };
    await InjuryNotesRepo.put(injury);

    const goal: TrainingGoal = {
      id: 'goal1',
      name: 'Test doel',
      requirements: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'paused',
    };
    await TrainingGoalsRepo.put(goal);

    const evidence: CapabilityEvidence = {
      id: 'ev1',
      key: { dimension: 'strength' },
      measured: { amount: 80, unit: 'kg' },
      date: todayISO(),
      evidenceType: 'manual',
      source: 'manualEntry',
    };
    await CapabilityEvidenceRepo.put(evidence);

    return { injury, goal, evidence };
  }

  it('never touches sessionLogs, injuryNotes, trainingGoals or capabilityEvidence', async () => {
    const { injury, goal, evidence } = await seedUnrelatedUserData();

    const sessions = await PlannedSessionsRepo.getAll();
    const todaySession = sessions.find((s) => s.scheduledDate === todayISO());
    expect(todaySession).toBeDefined();

    const log = {
      id: 'log1',
      plannedSessionId: todaySession!.id,
      templateId: todaySession!.templateId,
      type: 'strength' as const,
      completedDate: todayISO(),
      completedAt: new Date().toISOString(),
      variant: 'full' as const,
      durationMinutes: 45,
      source: 'manual' as const,
    };
    await SessionLogsRepo.put(log);

    await resetScheduleToDefault('next_week');

    expect(await SessionLogsRepo.getAll()).toEqual([log]);
    expect(await InjuryNotesRepo.getAll()).toEqual([injury]);
    expect(await TrainingGoalsRepo.getAll()).toEqual([goal]);
    expect(await CapabilityEvidenceRepo.getAll()).toEqual([evidence]);
  });

  it('never deletes a PlannedSession a SessionLog still references, even under the "this_week" (immediate) cutoff', async () => {
    const sessions = await PlannedSessionsRepo.getAll();
    const todaySession = sessions.find((s) => s.scheduledDate === todayISO());
    expect(todaySession).toBeDefined();

    await SessionLogsRepo.put({
      id: 'log1',
      plannedSessionId: todaySession!.id,
      templateId: todaySession!.templateId,
      type: 'strength',
      completedDate: todayISO(),
      completedAt: new Date().toISOString(),
      variant: 'full',
      durationMinutes: 45,
      source: 'manual',
    });

    await resetScheduleToDefault('this_week');

    const after = await PlannedSessionsRepo.getAll();
    expect(after.some((s) => s.id === todaySession!.id)).toBe(true);
  });

  it("'next_week' leaves the rest of the current week's schedule untouched and only regenerates from next Monday", async () => {
    const before = await PlannedSessionsRepo.getAll();
    const thisWeekIds = new Set(
      before.filter((s) => s.scheduledDate >= mondayOfWeek(todayISO()) && s.scheduledDate < addDays(mondayOfWeek(todayISO()), 7)).map((s) => s.id),
    );
    expect(thisWeekIds.size).toBeGreaterThan(0);

    await resetScheduleToDefault('next_week');

    const after = await PlannedSessionsRepo.getAll();
    const afterIds = new Set(after.map((s) => s.id));
    for (const id of thisWeekIds) {
      expect(afterIds.has(id)).toBe(true);
    }
    // From next week on the sessions come from the standard rotation with new ids.
    const nextMonday = addDays(mondayOfWeek(todayISO()), 7);
    expect(after.some((s) => s.scheduledDate >= nextMonday)).toBe(true);
  });

  it("'this_week' regenerates today onward (any unlogged session there gets replaced)", async () => {
    await resetScheduleToDefault('this_week');
    const program = (await ProgramsRepo.getAll())[0];
    expect(program.startDate).toBe(mondayOfWeek(todayISO()));

    const after = await PlannedSessionsRepo.getAll();
    expect(after.some((s) => s.scheduledDate === todayISO())).toBe(true);
  });
});

// One current row per week.
describe('WeeklyPrescriptionsRepo', () => {
  beforeEach(async () => {
    await wipeAllData();
    await seedIfEmpty();
  });

  function prescription(overrides: Partial<WeeklyPrescription> & { id: string; weekStartDate: string }): WeeklyPrescription {
    return {
      lines: [],
      skeletonSignature: 'sig',
      consecutiveKeepWeeks: 0,
      reviewDue: false,
      specificityRampBand: 'base',
      goalSnapshot: [],
      generatedBy: ['test'],
      computedAt: new Date().toISOString(),
      ...overrides,
    };
  }

  it('round-trips a row and reads it back by week', async () => {
    const row = prescription({ id: 'wp1', weekStartDate: '2026-09-21' });
    await WeeklyPrescriptionsRepo.put(row);

    expect(await WeeklyPrescriptionsRepo.byWeekStartDate('2026-09-21')).toEqual(row);
    expect(await WeeklyPrescriptionsRepo.getAll()).toEqual([row]);
  });

  it('delete removes exactly the targeted row', async () => {
    await WeeklyPrescriptionsRepo.put(prescription({ id: 'wp1', weekStartDate: '2026-09-21' }));
    await WeeklyPrescriptionsRepo.put(prescription({ id: 'wp2', weekStartDate: '2026-09-28' }));
    await WeeklyPrescriptionsRepo.delete('wp1');

    const remaining = await WeeklyPrescriptionsRepo.getAll();
    expect(remaining.map((r) => r.id)).toEqual(['wp2']);
  });

  it('wipeAllData clears the store', async () => {
    await WeeklyPrescriptionsRepo.put(prescription({ id: 'wp1', weekStartDate: '2026-09-21' }));
    await wipeAllData();
    expect(await WeeklyPrescriptionsRepo.getAll()).toEqual([]);
  });
});

// A reset has to clear the settings too. The race fields in them point at the same goal, so otherwise the next
// `migrateToGoalEngine` would create the wiped goal again, as a paused goal that the cards show and the planning
// ignores.
describe('resetToDemoData', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('clears the marathon settings fields too, so the next migration does not resurrect a stale goal', async () => {
    await seedIfEmpty();
    // a race type without a date
    await SettingsRepo.set({ marathonRaceType: 'half' });
    await migrateToGoalEngine();

    const beforeReset = await TrainingGoalsRepo.getAll();
    expect(beforeReset.some((g) => g.name === 'Halve marathon' && g.status === 'paused')).toBe(true);

    await resetToDemoData();

    const settingsAfterReset = await SettingsRepo.get();
    expect(settingsAfterReset.marathonRaceType).toBeUndefined();
    expect(settingsAfterReset.marathonTargetDate).toBeUndefined();
    expect(settingsAfterReset.marathonTargetTimeMinutes).toBeUndefined();

    // The reset also clears `goalEngineMigrated`, so the next migration must not bring the goal back from settings
    // that were left.
    await migrateToGoalEngine();
    const afterReset = await TrainingGoalsRepo.getAll();
    expect(afterReset.some((g) => g.marathonSlot === true)).toBe(false);
  });

  it('ends like a fresh install: templates, but no program or planning', async () => {
    await seedIfEmpty();
    expect((await PlannedSessionsRepo.getAll()).length).toBeGreaterThan(0);

    await resetToDemoData();

    expect(await ProgramsRepo.getAll()).toHaveLength(0);
    expect(await PlannedSessionsRepo.getAll()).toHaveLength(0);
    expect((await SessionTemplatesRepo.getAll()).length).toBeGreaterThan(0);
  });
});

describe('restartProgramAtWeekOne', () => {
  beforeEach(async () => {
    await wipeAllData();
    await seedIfEmpty();
  });

  it('makes this week week 1 without deleting or moving anything already planned', async () => {
    const [program] = await ProgramsRepo.getAll();
    // in week 2
    await ProgramsRepo.put({ ...program, startDate: addDays(mondayOfWeek(todayISO()), -7) });
    const before = await PlannedSessionsRepo.getAll();

    await restartProgramAtWeekOne('this_week');

    const [after] = await ProgramsRepo.getAll();
    expect(after.startDate).toBe(mondayOfWeek(todayISO()));
    const sessions = await PlannedSessionsRepo.getAll();
    const byId = new Map(sessions.map((s) => [s.id, s]));
    for (const s of before) expect(byId.get(s.id)).toEqual(s);
    // the last week of the program, now a week later, gets its sessions
    const totalWeeks = after.phases.reduce((sum, p) => sum + p.weekCount, 0);
    const lastWeek = addDays(after.startDate, (totalWeeks - 1) * 7);
    expect(sessions.some((s) => s.weekStartDate === lastWeek)).toBe(true);
  });

  it('can start week 1 next week', async () => {
    await restartProgramAtWeekOne('next_week');
    const [after] = await ProgramsRepo.getAll();
    expect(after.startDate).toBe(addDays(mondayOfWeek(todayISO()), 7));
  });
});

describe('rebuildPlanningFromWeekOne (clean start)', () => {
  beforeEach(async () => {
    await wipeAllData();
    await seedIfEmpty();
  });

  it('drops a session the user moved, keeps logged history, and leaves out switched-off sports', async () => {
    const tomorrow = addDays(todayISO(), 1);
    const future = (await PlannedSessionsRepo.getAll()).filter((s) => s.scheduledDate >= tomorrow);
    const moved = { ...future[0], scheduledDate: addDays(future[0].scheduledDate, 1), status: 'moved' as const, movedFromDate: future[0].scheduledDate };
    await PlannedSessionsRepo.put(moved);
    const loggedSession = future[1];
    await SessionLogsRepo.put({ id: 'log1', plannedSessionId: loggedSession.id, templateId: loggedSession.templateId, type: 'cardio', completedDate: todayISO(), completedAt: new Date().toISOString(), variant: 'full', durationMinutes: 30, source: 'manual' });

    await rebuildPlanningFromWeekOne('this_week', (tpls) => tpls.filter((t) => t.defaultDayOfWeek && t.type !== 'hiking'));

    const after = await PlannedSessionsRepo.getAll();
    expect(after.find((s) => s.id === moved.id)).toBeUndefined();
    expect(after.find((s) => s.id === loggedSession.id)).toBeDefined();
    expect(after.filter((s) => s.scheduledDate >= todayISO() && s.id !== loggedSession.id).every((s) => s.status === 'planned')).toBe(true);
    const templates = await import('./database').then((m) => m.SessionTemplatesRepo.getAll());
    const hikingIds = new Set(templates.filter((t) => t.type === 'hiking').map((t) => t.id));
    // The logged session stays, whatever its sport.
    expect(after.some((s) => s.scheduledDate >= todayISO() && s.id !== loggedSession.id && hikingIds.has(s.templateId))).toBe(false);
    expect((await SessionLogsRepo.getAll()).map((l) => l.id)).toContain('log1');
  });

  it("does not put a second copy next to a session that is already logged on that day", async () => {
    const future = (await PlannedSessionsRepo.getAll()).filter((s) => s.scheduledDate >= todayISO()).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
    const logged = future[0];
    await SessionLogsRepo.put({ id: 'log-today', plannedSessionId: logged.id, templateId: logged.templateId, type: 'cardio', completedDate: todayISO(), completedAt: new Date().toISOString(), variant: 'full', durationMinutes: 30, source: 'manual' });

    await rebuildPlanningFromWeekOne('this_week');

    const sameSlot = (await PlannedSessionsRepo.getAll()).filter((s) => s.templateId === logged.templateId && s.scheduledDate === logged.scheduledDate);
    expect(sameSlot.map((s) => s.id)).toEqual([logged.id]);
  });
});

describe('restorePatternSessionsRemovedByPrescription', () => {
  beforeEach(async () => {
    await wipeAllData();
    await seedIfEmpty();
  });

  it('brings back a long run the weekly prescription took out and drops what it put in, once', async () => {
    const source = 'engine/weeklyPrescriptionEngine.ts#computeWeeklyPrescriptionPlan';
    const future = (await PlannedSessionsRepo.getAll()).filter((s) => s.scheduledDate > addDays(todayISO(), 14));
    const longRun = future.find((s) => s.templateId === 'tpl_long_run')!;
    await PlannedSessionsRepo.put({ ...longRun, status: 'skipped' });
    const added = { id: 'added-berg', templateId: 'tpl_bergconditie', scheduledDate: addDays(longRun.scheduledDate, -2), weekStartDate: longRun.weekStartDate, status: 'planned' as const, order: 99 };
    await PlannedSessionsRepo.put(added);
    await PlanChangeProposalsRepo.put({
      id: 'wp1', trigger: 'weekly_prescription_computed', issue: 'Weekprescriptie bijgewerkt', alternatives: [], consequences: '', explanation: '', createdAt: '', resolvedAt: '', resolution: 'accepted',
      changes: [
        { plannedSessionId: longRun.id, action: 'remove', generatedBy: [source] },
        { action: 'add', newSessionDraft: { templateId: added.templateId, scheduledDate: added.scheduledDate, weekStartDate: added.weekStartDate }, generatedBy: [source] },
      ],
    });

    expect(await restorePatternSessionsRemovedByPrescription()).toBe(1);
    const after = await PlannedSessionsRepo.getAll();
    expect(after.find((s) => s.id === longRun.id)?.status).toBe('planned');
    expect(after.find((s) => s.id === 'added-berg')).toBeUndefined();
    expect(await restorePatternSessionsRemovedByPrescription()).toBe(0);
  });

  it('also brings back a mountain hike it took out, and clears skipped copies of the race', async () => {
    const source = 'engine/weeklyPrescriptionEngine.ts#computeWeeklyPrescriptionPlan';
    const future = (await PlannedSessionsRepo.getAll()).filter((s) => s.scheduledDate > addDays(todayISO(), 14));
    const sunday = future.find((s) => s.templateId === 'tpl_long_run')!;
    const hike = { ...sunday, id: 'hike', templateId: 'tpl_mountain_hike', status: 'skipped' as const };
    await PlannedSessionsRepo.delete(sunday.id);
    await PlannedSessionsRepo.put(hike);
    const raceDay = addDays(todayISO(), 60);
    const race = { id: 'race', templateId: 'tpl_race', scheduledDate: raceDay, weekStartDate: mondayOfWeek(raceDay), status: 'planned' as const, order: 0 };
    await PlannedSessionsRepo.put(race);
    await PlannedSessionsRepo.put({ ...race, id: 'race-copy', status: 'skipped' });
    // The first repair already ran on an earlier version.
    await MetaRepo.set('patternRestoreDone', true);
    await PlanChangeProposalsRepo.put({
      id: 'wp2', trigger: 'weekly_prescription_computed', issue: '', alternatives: [], consequences: '', explanation: '', createdAt: '', resolvedAt: '', resolution: 'accepted',
      changes: [{ plannedSessionId: 'hike', action: 'remove', generatedBy: [source] }],
    });

    expect(await restorePatternSessionsRemovedByPrescription()).toBe(1);
    const after = await PlannedSessionsRepo.getAll();
    expect(after.find((s) => s.id === 'hike')?.status).toBe('planned');
    expect(after.find((s) => s.id === 'race')).toBeDefined();
    expect(after.find((s) => s.id === 'race-copy')).toBeUndefined();
  });
});

describe('planned sessions always belong to the week of their date', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('a session moved into next week is stored in next week', async () => {
    await PlannedSessionsRepo.put({ id: 'x', templateId: 'tpl', scheduledDate: '2026-10-06', weekStartDate: '2026-09-28', status: 'moved', order: 0 });
    const [stored] = await PlannedSessionsRepo.getAll();
    expect(stored.weekStartDate).toBe('2026-10-05');
  });
});

describe('syncProgramHorizon (phase 3: plan up to the goal)', () => {
  beforeEach(async () => {
    await wipeAllData();
    await seedIfEmpty();
  });

  async function setGoal(targetDate: string) {
    await TrainingGoalsRepo.put({ id: 'g_gr5', name: 'GR5', requirements: [], createdAt: '', updatedAt: '', status: 'active', targetDate });
    await GoalMilestonesRepo.put({ id: 'g_gr5_m1', goalId: 'g_gr5', order: 1, title: 'x', requirement: { kind: 'manual' } as never });
  }

  it('plans every week up to the goal, nothing on or after it, and ends with the taper', async () => {
    const goal = addDays(mondayOfWeek(todayISO()), 40 * 7);
    await setGoal(goal);
    const result = await syncProgramHorizon();
    expect(result.phasesChanged).toBe(true);
    const [program] = await ProgramsRepo.getAll();
    expect(program.phases[program.phases.length - 1].id).toBe('phase_taper');
    const sessions = await PlannedSessionsRepo.getAll();
    expect(sessions.some((s) => s.scheduledDate >= goal)).toBe(false);
    const weeks = new Set(sessions.map((s) => s.weekStartDate));
    for (let w = 1; w < 40; w++) expect(weeks.has(addDays(mondayOfWeek(todayISO()), w * 7))).toBe(true);
    // Hikes in the mountain phases, the long run before them.
    expect(sessions.some((s) => s.templateId === 'tpl_mountain_hike')).toBe(true);
    expect(sessions.some((s) => s.templateId === 'tpl_hike_day_one')).toBe(true);
    // Idempotent.
    expect(await syncProgramHorizon()).toEqual({ phasesChanged: false, added: 0, swapped: 0, removed: 0 });
  });

  it('a goal moved earlier removes the unlogged sessions after it and turns long runs into hikes', async () => {
    await setGoal(addDays(mondayOfWeek(todayISO()), 40 * 7));
    await syncProgramHorizon();
    const earlier = addDays(mondayOfWeek(todayISO()), 10 * 7);
    await setGoal(earlier);
    const result = await syncProgramHorizon();
    expect(result.removed).toBeGreaterThan(0);
    const sessions = await PlannedSessionsRepo.getAll();
    expect(sessions.some((s) => s.scheduledDate >= earlier)).toBe(false);
    // With ten weeks left there is no base phase any more, so the Sundays are hikes.
    const sundays = sessions.filter((s) => s.scheduledDate > addDays(todayISO(), 7) && (s.templateId === 'tpl_long_run' || s.templateId === 'tpl_mountain_hike'));
    expect(sundays.every((s) => s.templateId === 'tpl_mountain_hike')).toBe(true);
  });

  it('keeps the long run when the user prefers it, and never touches a logged session', async () => {
    await setGoal(addDays(mondayOfWeek(todayISO()), 10 * 7));
    await syncProgramHorizon();
    const hike = (await PlannedSessionsRepo.getAll()).find((s) => s.templateId === 'tpl_mountain_hike')!;
    await SessionLogsRepo.put({ id: 'l', plannedSessionId: hike.id, templateId: hike.templateId, type: 'hiking', completedDate: todayISO(), completedAt: new Date().toISOString(), variant: 'full', durationMinutes: 120, source: 'manual' });
    await SettingsRepo.set({ longSundaySession: 'run' });
    await syncProgramHorizon();
    const sessions = await PlannedSessionsRepo.getAll();
    expect(sessions.find((s) => s.id === hike.id)?.templateId).toBe('tpl_mountain_hike');
    expect(sessions.filter((s) => s.id !== hike.id).some((s) => s.templateId === 'tpl_mountain_hike' || s.templateId === 'tpl_hike_day_one')).toBe(false);
  });

  it('during and after the main goal it plans nothing: no maintenance weeks after the GR5', async () => {
    const goal = addDays(mondayOfWeek(todayISO()), 10 * 7);
    await setGoal(goal);
    await syncProgramHorizon();
    const [before] = await ProgramsRepo.getAll();
    try {
      // The second day of the trek, and six weeks later.
      for (const day of [addDays(goal, 1), addDays(goal, 45)]) {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(`${day}T08:00:00`));
        await syncProgramHorizon();
        const open = (await PlannedSessionsRepo.getAll()).filter((s) => s.scheduledDate >= todayISO() && s.status !== 'skipped');
        expect(open).toEqual([]);
        const [program] = await ProgramsRepo.getAll();
        expect(program.phases).toEqual(before.phases);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it('without a goal date the planning keeps running past week 16', async () => {
    const result = await syncProgramHorizon();
    expect(result.added).toBe(0);
    const [program] = await ProgramsRepo.getAll();
    expect(program.phases.reduce((n, p) => n + p.weekCount, 0)).toBeGreaterThanOrEqual(13);
  });
});

describe('one planning run, ending with the week check (ascend-admin/background/research/planning-in-one-line.md)', () => {
  beforeEach(async () => {
    vi.useRealTimers();
    await wipeAllData();
    await seedIfEmpty();
  });
  afterEach(() => vi.useRealTimers());

  async function setGoals() {
    const monday = mondayOfWeek(todayISO());
    await TrainingGoalsRepo.put({ id: 'g_gr5', name: 'GR5', requirements: [], createdAt: '', updatedAt: '', status: 'active', targetDate: addDays(monday, 40 * 7) });
    await GoalMilestonesRepo.put({ id: 'g_gr5_m1', goalId: 'g_gr5', order: 1, title: 'x', requirement: { kind: 'manual' } as never });
    // A 10 km race before the main goal, with its first test run within the next weeks.
    await TrainingGoalsRepo.put({
      id: 'race', name: 'Hardloopwedstrijd', status: 'active', targetDate: addDays(monday, 9 * 7 + 5), createdAt: '', updatedAt: '',
      requirements: [
        { id: 'r1', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' },
        { id: 'r2', kind: 'targetTime', scope: 'SINGLE_EVENT', target: { amount: 47, unit: 'min' }, discipline: 'running' },
      ],
    } as TrainingGoal);
  }

  for (const restDay of [undefined, 4] as const) {
    it(`a second run writes nothing, with a race block (rest day ${restDay ?? 'default'})`, async () => {
      await setGoals();
      if (restDay) await SettingsRepo.set({ restDay });
      await syncProgramHorizon();
      expect(await syncProgramHorizon()).toMatchObject({ added: 0, swapped: 0, removed: 0 });
      expect(await syncProgramHorizon()).toMatchObject({ added: 0, swapped: 0, removed: 0 });
    });

    it(`never leaves leg strength on a test day (rest day ${restDay ?? 'default'})`, async () => {
      await setGoals();
      if (restDay) await SettingsRepo.set({ restDay });
      await syncProgramHorizon();
      await syncProgramHorizon();
      const open = (await PlannedSessionsRepo.getAll()).filter((s) => s.status !== 'skipped' && s.scheduledDate >= todayISO());
      for (const test of open.filter((s) => s.templateId === 'tpl_test_run')) {
        expect(open.filter((s) => s.scheduledDate === test.scheduledDate && ['tpl_lower_a', 'tpl_lower_b'].includes(s.templateId))).toEqual([]);
      }
    });
  }

  it('an accepted proposal stays exactly as it was through a week of daily runs', async () => {
    await setGoals();
    await syncProgramHorizon();
    const all = await PlannedSessionsRepo.getAll();
    const test = all.filter((s) => s.templateId === 'tpl_test_run' && s.status !== 'skipped' && s.scheduledDate > addDays(todayISO(), 9)).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
    expect(test).toBeDefined();
    // The "Akkoord" was on a test one day earlier with the leg day kept on its own day.
    const legs = all.find((s) => s.weekStartDate === test.weekStartDate && s.templateId === 'tpl_lower_a' && s.status !== 'skipped')!;
    const lock = { by: 'proposal' as const, proposalId: 'p', at: new Date().toISOString() };
    const accepted = applyPlanChangeItems([
      { plannedSessionId: test.id, action: 'move', fromDate: test.scheduledDate, toDate: addDays(test.scheduledDate, -1) },
      { plannedSessionId: legs.id, action: 'keep' },
    ], all, undefined, lock).sessions;
    for (const id of [test.id, legs.id]) await PlannedSessionsRepo.put(accepted.find((s) => s.id === id)!);
    const shown = (await PlannedSessionsRepo.getAll()).filter((s) => s.lock);

    vi.useFakeTimers({ toFake: ['Date'] });
    for (let d = 0; d < 7; d++) {
      vi.setSystemTime(new Date(`${addDays(todayISO(), 1)}T07:00:00`));
      await syncProgramHorizon();
      const now = await PlannedSessionsRepo.getAll();
      // Day, training, length and status as shown. Only the swap marker of the race block may go, because the week is
      // yours now.
      const seen = (x: PlannedSession | undefined) => x && { date: x.scheduledDate, templateId: x.templateId, status: x.status, minutes: x.plannedMinutes, lock: x.lock };
      for (const s of shown) expect(seen(now.find((x) => x.id === s.id))).toEqual(seen(s));
    }
  });
});

// The pack ladder and the milestone of the full pack hike follow the pack target of the main goal. What already
// happened stays.
describe('syncProgramHorizon: the backpack target of the goal', () => {
  beforeEach(async () => {
    await wipeAllData();
    await seedIfEmpty();
  });

  const goalDate = () => addDays(mondayOfWeek(todayISO()), 40 * 7);
  async function setGoal(packKg?: number) {
    const requirements = packKg === undefined ? [] : [{ id: 'req_pack', kind: 'packWeight' as const, scope: 'SINGLE_EVENT' as const, target: { amount: packKg, unit: 'kg' as const } }];
    await TrainingGoalsRepo.put({ id: 'g_gr5', name: 'GR5', requirements, createdAt: '', updatedAt: '', status: 'active', targetDate: goalDate() });
    if (!(await GoalMilestonesRepo.getAll()).some((m) => m.id === 'ms_gr5_rugzaksessie')) {
      await GoalMilestonesRepo.put({ id: 'ms_gr5_rugzaksessie', goalId: 'g_gr5', order: 11, title: 'Volle rugzaktocht: 12 kg, 15 km', requirement: { kind: 'backpack', minWeightKg: 12, minKm: 15 } });
    }
  }
  const hikeLog = (id: string, kg: number, date = addDays(todayISO(), -3)) => SessionLogsRepo.put({
    id, templateId: 'tpl_mountain_hike', type: 'hiking', completedDate: date, completedAt: `${date}T12:00:00Z`, variant: 'full', durationMinutes: 300,
    outdoorData: { durationMinutes: 300, distanceKm: 16, backpackWeightKg: kg, source: 'manual' }, source: 'manual',
  });
  const milestone = async () => (await GoalMilestonesRepo.getAll()).find((m) => m.id === 'ms_gr5_rugzaksessie')!;

  it('puts the rucksack target of the goal on the program, follows a change, and a second run writes nothing', async () => {
    await setGoal(16);
    await syncProgramHorizon();
    expect((await ProgramsRepo.getAll())[0].packTargetKg).toBe(16);

    // Nothing more to do: no program and no planned session is written.
    const before = JSON.stringify([await ProgramsRepo.getAll(), await PlannedSessionsRepo.getAll()]);
    expect(await syncProgramHorizon()).toEqual({ phasesChanged: false, added: 0, swapped: 0, removed: 0 });
    expect(JSON.stringify([await ProgramsRepo.getAll(), await PlannedSessionsRepo.getAll()])).toBe(before);

    // The goal is set to 12 kg and the program follows. A goal without a target gives the default.
    await setGoal(12);
    await syncProgramHorizon();
    expect((await ProgramsRepo.getAll())[0].packTargetKg).toBe(12);
    await setGoal(undefined);
    await syncProgramHorizon();
    expect((await ProgramsRepo.getAll())[0].packTargetKg).toBeUndefined();
  });

  it('the sessions you moved and the history are not touched by a new pack target', async () => {
    await setGoal(14);
    await syncProgramHorizon();
    const hike = (await PlannedSessionsRepo.getAll()).find((s) => s.templateId === 'tpl_mountain_hike' && s.scheduledDate > addDays(todayISO(), 14))!;
    const mine = { ...hike, scheduledDate: addDays(hike.scheduledDate, -1), weekStartDate: mondayOfWeek(addDays(hike.scheduledDate, -1)), status: 'moved' as const, lock: { by: 'user' as const, at: new Date().toISOString() } };
    await PlannedSessionsRepo.put(mine);
    await hikeLog('old', 12);
    const logsBefore = JSON.stringify(await SessionLogsRepo.getAll());
    await setGoal(16);
    await syncProgramHorizon();
    expect((await PlannedSessionsRepo.getAll()).find((s) => s.id === hike.id)).toMatchObject({ scheduledDate: mine.scheduledDate, status: 'moved' });
    expect(JSON.stringify(await SessionLogsRepo.getAll())).toBe(logsBefore);
  });

  it('milestone 11 follows the rucksack target of the goal, and once only', async () => {
    await setGoal(16);
    await syncProgramHorizon();
    expect(await milestone()).toMatchObject({ title: 'Volle rugzaktocht: 16 kg, 15 km', requirement: { kind: 'backpack', minWeightKg: 16, minKm: 15 } });
    const before = JSON.stringify(await GoalMilestonesRepo.getAll());
    await syncProgramHorizon();
    expect(JSON.stringify(await GoalMilestonesRepo.getAll())).toBe(before);
    // No pack target on the goal: the 14 kg of the tent.
    await setGoal(undefined);
    await syncProgramHorizon();
    expect(await milestone()).toMatchObject({ requirement: { minWeightKg: 14 } });
  });

  it('a milestone you reached stays reached when the requirement goes up', async () => {
    await setGoal(12);
    await hikeLog('l12', 12, '2026-06-01');
    await hikeLog('l11', 11, '2026-05-01');
    // The milestone is reached without a row of its own: a log that fits is enough.
    expect(await GoalMilestoneProgressRepo.getAll()).toEqual([]);
    await setGoal(14);
    await syncProgramHorizon();
    expect(await milestone()).toMatchObject({ requirement: { minWeightKg: 14 } });
    const rows = await GoalMilestoneProgressRepo.getAll();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ goalId: 'g_gr5', milestoneId: 'ms_gr5_rugzaksessie', clearedDate: '2026-06-01' });
    expect(rows[0].sourceSessionLogId).toBeUndefined();
    // Raised and lowered again: the row stays and no second one comes.
    await setGoal(16);
    await syncProgramHorizon();
    await setGoal(12);
    await syncProgramHorizon();
    expect(await GoalMilestoneProgressRepo.getAll()).toEqual(rows);
  });

  it('a milestone cleared by a row keeps that row untouched', async () => {
    await setGoal(12);
    await GoalMilestoneProgressRepo.put({ id: 'mine', goalId: 'g_gr5', milestoneId: 'ms_gr5_rugzaksessie', clearedDate: '2026-04-04', note: 'zelf afgevinkt' });
    await hikeLog('l12', 12, '2026-06-01');
    await setGoal(16);
    await syncProgramHorizon();
    expect(await GoalMilestoneProgressRepo.getAll()).toEqual([{ id: 'mine', goalId: 'g_gr5', milestoneId: 'ms_gr5_rugzaksessie', clearedDate: '2026-04-04', note: 'zelf afgevinkt' }]);
  });
});

describe('ensureDefaultTemplates: new names of trainings', () => {
  beforeEach(async () => {
    await wipeAllData();
    await seedIfEmpty();
  });

  it('sets a stored template with the old default name to the new name, and leaves the rest', async () => {
    const all = await SessionTemplatesRepo.getAll();
    const hills = all.find((t) => t.id === 'tpl_hills_descent')!;
    const strides = all.find((t) => t.id === 'tpl_strides_run')!;
    await SessionTemplatesRepo.put({ ...hills, name: 'Heuvels op en af' });
    await SessionTemplatesRepo.put({ ...strides, name: 'Rustige loop met versnellingen' });
    await ensureDefaultTemplates();
    const after = await SessionTemplatesRepo.getAll();
    expect(after.find((t) => t.id === 'tpl_hills_descent')?.name).toBe('Heuvelsprints en afdalen');
    expect(after.find((t) => t.id === 'tpl_strides_run')?.name).toBe('Duurloop met versnellingen');
    expect(after.find((t) => t.id === 'tpl_long_run')?.name).toBe('Lange duurloop');
  });

  it('adds Wandeling to an existing programme without touching Herstelwandeling', async () => {
    // A device from before the template of the walk: wipe and store only the old templates.
    await wipeAllData();
    const old = buildDefaultProgramData().templates.filter((t) => t.id !== 'tpl_walk');
    for (const t of old) await SessionTemplatesRepo.put(t);
    const recovery = old.find((t) => t.id === 'tpl_herstel')!;
    expect((await SessionTemplatesRepo.getAll()).some((t) => t.id === 'tpl_walk')).toBe(false);
    await ensureDefaultTemplates();
    const after = await SessionTemplatesRepo.getAll();
    const walk = after.find((t) => t.id === 'tpl_walk')!;
    expect(walk.name).toBe('Wandeling');
    expect(walk.type).toBe('recovery');
    expect(walk.defaultDayOfWeek).toBeUndefined();
    expect(after.find((t) => t.id === 'tpl_herstel')).toEqual(recovery);
  });
});
