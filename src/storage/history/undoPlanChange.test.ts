// Undo only puts back what is exactly as the change wrote it and is not logged. Otherwise nothing changes, also not
// the setting behind it.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, PlannedSessionsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, PlanChangeProposalsRepo, TrainingGoalsRepo, StrengthProgramStrategiesRepo } from '../core/database';
import { runBootMigrations } from '../core/bootMigrations';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from '../planning/horizonPlan';
import { buildFirstPlan, defaultAnswers } from '../../engine/planning/firstPlan';
import { refreshWritten } from '../../engine/history/undoGuard';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import { touchedBlocks } from '../../engine/forge/program/strengthBlockUndo';
import { writeStrengthBlock } from '../forge/strengthBlockWrite';
import { BLOCK_UNDO_STALE, PLAN_UNDO_PLANNED, PLAN_UNDO_STALE, snapshotWritten, undoPlanChangeNow } from './undoPlanChange';
import { writeCatchUp } from '../week/catchUpApply';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { RecentPlanChange } from '../../models/planChange';
import type { TrainingGoal } from '../../models/goals';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { joinPlanCheck, joinsNotice, planCheckRecord, repairAuditItems } from '../../engine/forge/program/repairAudit';
import { weekAdjustments } from '../../engine/history/changeLog';

const lock = { by: 'user' as const, at: '2026-10-29T08:00:00.000Z' };
const run: PlannedSession = { id: 'p-run', templateId: 'tpl_easy_run', scheduledDate: '2026-10-30', weekStartDate: '2026-10-26', status: 'planned', order: 1 };
const moved: PlannedSession = { ...run, scheduledDate: '2026-10-31', status: 'moved', movedFromDate: '2026-10-30', lock };

const logOf = (plannedSessionId: string, id = 'log-1'): SessionLog => ({
  id, plannedSessionId, templateId: 'tpl_easy_run', type: 'run', variant: 'full', completedDate: '2026-10-31', completedAt: '2026-10-31T08:00:00.000Z', source: 'manual', durationMinutes: 40,
} as unknown as SessionLog);

const notice = (over: Partial<RecentPlanChange>): RecentPlanChange => ({
  id: 'usermove-1', trigger: 'session_moved', title: 'Duurloop verplaatst', lines: ['Duurloop: vr 30 → za 31'], why: '', before: [run], addedIds: [], createdAt: '2026-10-29T08:00:00.000Z', ...over,
});

async function moveRun(): Promise<RecentPlanChange> {
  await PlannedSessionsRepo.put(moved);
  return notice({ written: await snapshotWritten([run], []) });
}

const rowOf = async (id: string) => (await PlannedSessionsRepo.getAll()).find((s) => s.id === id);
const undoLogged = async () => (await PlanChangeProposalsRepo.getAll()).filter((p) => p.revertsProposalId).length;

describe('undo from the notice', () => {
  beforeEach(async () => {
    await wipeAllData();
    await seedIfEmpty({ withProgram: false });
    await PlannedSessionsRepo.put(run);
  });

  it('moved and straight back: the training is on its day again, and the undo is in the change log', async () => {
    await undoPlanChangeNow(await moveRun());
    expect(await rowOf(run.id)).toEqual(run);
    expect(await undoLogged()).toBe(1);
  });

  it('logged in the meantime: nothing goes back, and a notice says it is no longer possible', async () => {
    const change = await moveRun();
    await SessionLogsRepo.put(logOf(run.id));
    await expect(undoPlanChangeNow(change)).rejects.toThrow(PLAN_UNDO_STALE);
    expect(PLAN_UNDO_STALE).toContain('Ongedaan maken kan niet meer');
    expect(await rowOf(run.id)).toEqual(moved);
    expect(await undoLogged()).toBe(0);
  });

  it('moved again in the meantime: nothing goes back', async () => {
    const change = await moveRun();
    const again = { ...moved, scheduledDate: '2026-11-01', lock: { by: 'user' as const, at: '2026-10-30T08:00:00.000Z' } };
    await PlannedSessionsRepo.put(again);
    await expect(undoPlanChangeNow(change)).rejects.toThrow(PLAN_UNDO_STALE);
    expect(await rowOf(run.id)).toEqual(again);
  });

  it('removed by the planning in the meantime: nothing goes back, with the sentence that the planning moved on', async () => {
    const change = await moveRun();
    await PlannedSessionsRepo.delete(run.id);
    await expect(undoPlanChangeNow(change)).rejects.toThrow(PLAN_UNDO_PLANNED);
    expect(await rowOf(run.id)).toBeUndefined();
  });

  it('skipped (Niet gedaan?) and then logged after all: stays skipped', async () => {
    const skipped: PlannedSession = { ...run, status: 'skipped', lock };
    await PlannedSessionsRepo.put(skipped);
    const change = notice({ trigger: 'session_skipped', title: 'Duurloop overgeslagen', written: await snapshotWritten([run], []) });
    await SessionLogsRepo.put(logOf(run.id));
    await expect(undoPlanChangeNow(change)).rejects.toThrow(PLAN_UNDO_STALE);
    expect(await rowOf(run.id)).toEqual(skipped);
  });

  it('catching up: the new row logged in the meantime, then both stay', async () => {
    const added = await writeCatchUp(run, '2026-11-02', lock, 'p-ingehaald');
    const oldNow = await rowOf(run.id);
    const change = notice({ title: 'Duurloop ingehaald', addedIds: [added.id], written: await snapshotWritten([run], [added.id]) });
    await SessionLogsRepo.put(logOf(added.id));
    await expect(undoPlanChangeNow(change)).rejects.toThrow(PLAN_UNDO_STALE);
    expect(await rowOf(run.id)).toEqual(oldNow);
    expect(await rowOf(added.id)).toBeDefined();
  });

  it('catching up and straight back: the old row is back, the new one gone', async () => {
    const added = await writeCatchUp(run, '2026-11-02', lock, 'p-ingehaald');
    await undoPlanChangeNow(notice({ addedIds: [added.id], written: await snapshotWritten([run], [added.id]) }));
    expect(await rowOf(run.id)).toEqual(run);
    expect(await rowOf(added.id)).toBeUndefined();
  });

  it('a proposal with a setting and a goal: if it fails, the setting and the goal also stay as they are', async () => {
    await SettingsRepo.set({ restDay: 3 });
    const goal = { id: 'goal-x', name: 'Nagemaakt doel', status: 'active', targetDate: '2027-06-01' } as unknown as TrainingGoal;
    await TrainingGoalsRepo.put({ ...goal, targetDate: '2027-07-01' });
    const change = await moveRun();
    await SessionLogsRepo.put(logOf(run.id));
    await expect(undoPlanChangeNow({ ...change, trigger: 'goal_changed', settingsBefore: { restDay: 1 }, goalsBefore: [goal] } as RecentPlanChange)).rejects.toThrow(PLAN_UNDO_STALE);
    expect((await SettingsRepo.get()).restDay).toBe(3);
    expect((await TrainingGoalsRepo.getAll()).find((g) => g.id === goal.id)?.targetDate).toBe('2027-07-01');
  });

  it('a proposal with a setting and a goal: if it succeeds, everything goes back together', async () => {
    await SettingsRepo.set({ restDay: 3 });
    const goal = { id: 'goal-x', name: 'Nagemaakt doel', status: 'active', targetDate: '2027-06-01' } as unknown as TrainingGoal;
    await TrainingGoalsRepo.put({ ...goal, targetDate: '2027-07-01' });
    const change = await moveRun();
    const out = await undoPlanChangeNow({ ...change, trigger: 'goal_changed', settingsBefore: { restDay: 1 }, goalsBefore: [goal] } as RecentPlanChange);
    expect(out.settings?.restDay).toBe(1);
    expect((await SettingsRepo.get()).restDay).toBe(1);
    expect((await TrainingGoalsRepo.getAll()).find((g) => g.id === goal.id)?.targetDate).toBe('2027-06-01');
    expect(await rowOf(run.id)).toEqual(run);
  });

  it('a log that the change itself linked does not block the undo', async () => {
    const change = await moveRun();
    await SessionLogsRepo.put(logOf(run.id, 'log-gekoppeld'));
    await undoPlanChangeNow({ ...change, linkedLogIds: ['log-gekoppeld'] });
    expect(await rowOf(run.id)).toEqual(run);
  });

  it('only a setting (no rows): always goes back', async () => {
    await SettingsRepo.set({ restDay: 4 });
    const out = await undoPlanChangeNow(notice({ before: [], addedIds: [], written: [], settingsBefore: { restDay: 2 } }));
    expect(out.settings?.restDay).toBe(2);
  });
});

describe('a notice without rows to which the week check added something', () => {
  beforeEach(async () => {
    await wipeAllData();
    await seedIfEmpty({ withProgram: false });
    await PlannedSessionsRepo.put(run);
  });

  it('you change that row afterwards: no blind rollback', async () => {
    // Linking or a note: a notice without rows (written: []). The week check then moves the long run, and that joins
    // the same notice.
    const checked: PlannedSession = { ...run, scheduledDate: '2026-10-31' };
    await PlannedSessionsRepo.put(checked);
    const written = refreshWritten([], new Map(), [run.id], new Map([[run.id, checked]]));
    const change = notice({ before: [run], written });
    // After that you move it yourself.
    const yours: PlannedSession = { ...checked, scheduledDate: '2026-11-01', status: 'moved', movedFromDate: '2026-10-31', lock: { by: 'user', at: '2026-10-30T08:00:00.000Z' } };
    await PlannedSessionsRepo.put(yours);
    await expect(undoPlanChangeNow(change)).rejects.toThrow(PLAN_UNDO_STALE);
    expect(await rowOf(run.id)).toEqual(yours);
  });

  it('a log that the notice linked is unlinked in the same transaction', async () => {
    await SessionLogsRepo.put({ ...logOf(run.id, 'log-later'), linkedLater: { at: '2026-10-30T08:00:00.000Z' } });
    await undoPlanChangeNow(notice({ before: [], addedIds: [], written: [], linkedLogIds: ['log-later'] }));
    const log = (await SessionLogsRepo.getAll()).find((l) => l.id === 'log-later');
    expect(log?.plannedSessionId).toBeUndefined();
    expect(log?.linkedLater).toBeUndefined();
  });
});

describe('the planning moves on after your change (race block)', () => {
  const TODAY = '2026-10-26';
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await runBootMigrations({ build: 'test-ongedaan' });
    // A 10 km race, five days per week.
    const setup = buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: '2027-03-13', daysPerWeek: 5 }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
    const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
    const input: HorizonChangeInput = {
      title: setup.title, why: 'Plan.', explanation: 'Plan.', trigger: 'goal_created', program: setup.program, goals: setup.goals,
      settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
      firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
    };
    expect((await applyHorizonPlanNow(await computeHorizonPlan(input))).status).toBe('applied');
    await syncProgramHorizon();
  });
  afterEach(() => vi.useRealTimers());

  it('the sync says which rows it wrote; with those rows read again a rightful undo simply goes through', async () => {
    // A leg day that the race block moved, chosen by date, and its week: the block also puts the easy run with strides
    // there.
    const all = await PlannedSessionsRepo.getAll();
    const lead = all.filter((s) => s.raceBlock?.pair === s.id).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
    if (!lead) throw new Error('verwacht een beendag van het wedstrijdblok');
    const pair = all.filter((s) => s.weekStartDate === lead.weekStartDate);
    // A change writes the leg day without the mark of the race block.
    const { raceBlock: _gone, ...bare } = lead;
    void _gone;
    await PlannedSessionsRepo.put(bare as PlannedSession);
    const change = notice({ before: pair, written: await snapshotWritten(pair, []) });
    // The planning runs after it and writes in that week again.
    const sync = await syncProgramHorizon();
    const touched = new Map((sync.touched ?? []).map((t) => [t.id, t]));
    const ids = pair.map((s) => s.id).filter((id) => touched.has(id));
    expect(ids.length).toBeGreaterThan(0);
    // Without reading again it is refused, with the line that the planning moved on and not that you did something.
    await expect(undoPlanChangeNow(change)).rejects.toThrow(PLAN_UNDO_PLANNED);
    // Read again as AppDataProvider does after every sync: it goes through, and the week is as it was.
    await undoPlanChangeNow({ ...change, written: refreshWritten(change.written, touched, ids) });
    for (const s of pair) expect(await rowOf(s.id)).toEqual(s);
  }, 60000);

  it('a writer without a notice and then the planning: undo rightly refuses', async () => {
    const all = await PlannedSessionsRepo.getAll();
    const lead = all.filter((s) => s.raceBlock?.pair === s.id).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
    if (!lead) throw new Error('verwacht een beendag van het wedstrijdblok');
    const pair = all.filter((s) => s.weekStartDate === lead.weekStartDate);
    // Your change: a duration of your own for the leg day.
    await PlannedSessionsRepo.put({ ...lead, plannedMinutes: 35 });
    const change = notice({ before: [lead], written: await snapshotWritten([lead], []) });
    // After that something writes the same row without a notice, and the mark goes off.
    const { raceBlock: _gone, ...bare } = lead;
    void _gone;
    await PlannedSessionsRepo.put({ ...(bare as PlannedSession), plannedMinutes: 35 });
    // Then the planning.
    const sync = await syncProgramHorizon();
    const touched = new Map((sync.touched ?? []).map((t) => [t.id, t]));
    const ids = pair.map((s) => s.id).filter((id) => touched.has(id));
    const written = refreshWritten(change.written, touched, [lead.id, ...ids]);
    // The leg day is not taken over: what the other writer did never becomes the new starting point.
    expect(written.find((s) => s.id === lead.id)).toEqual(change.written?.find((s) => s.id === lead.id));
    const now = await rowOf(lead.id);
    if (now && JSON.stringify(now) !== JSON.stringify(change.written?.[0])) {
      await expect(undoPlanChangeNow({ ...change, written })).rejects.toThrow();
      expect(await rowOf(lead.id)).toEqual(now);
    } else {
      throw new Error('verwacht dat de rij na de andere schrijver en de planning anders is');
    }
  }, 60000);
});

// When a round joins your notice within 15 seconds, undo also reverts the record of that round, with a new record.
describe('the week check joins your notice and you undo it', () => {
  const { templates } = buildDefaultProgramData();
  const long: PlannedSession = { id: 'p-long', templateId: 'tpl_long_run', scheduledDate: '2026-11-01', weekStartDate: '2026-10-26', status: 'planned', order: 2 };
  const shorter: PlannedSession = { ...long, plannedMinutes: 60 };
  const at = '2026-10-29T08:00:05.000Z';

  beforeEach(async () => {
    await wipeAllData();
    await seedIfEmpty({ withProgram: false });
    await PlannedSessionsRepo.put(run);
    await PlannedSessionsRepo.put(long);
  });

  it('the record of the round gets a revert record: no longer in the Logboek as done and not in Aangepast door ASCEND', async () => {
    const mine = await moveRun();
    // The round shortens the long run and writes its record with the change.
    await PlannedSessionsRepo.put(shorter);
    const items = repairAuditItems({ ids: [long.id], before: new Map([[long.id, long]]), after: new Map([[long.id, shorter]]), templates: new Map(templates.map((t) => [t.id, t])), program: null, reasonOf: () => 'een lange duurloop per week' });
    expect(items).toHaveLength(1);
    const record = planCheckRecord({ lines: ['Lange duurloop: korter'], items }, 'plancheck-1', at);
    await PlanChangeProposalsRepo.put(record);
    expect(joinsNotice(mine, Date.parse(at))).toBe(true);
    const joined = joinPlanCheck(mine, { lines: ['Lange duurloop: korter'], stored: [long] }, record.id);
    expect(joined.alsoReverts).toEqual(['plancheck-1']);
    const change = { ...joined, written: await snapshotWritten(joined.before, joined.addedIds) };

    expect(weekAdjustments(await PlanChangeProposalsRepo.getAll(), await PlannedSessionsRepo.getAll(), templates, '2026-10-26', '2026-10-29').map((a) => a.sessionId)).toContain(long.id);

    await undoPlanChangeNow(change);
    expect(await rowOf(long.id)).toEqual(long);
    const proposals = await PlanChangeProposalsRepo.getAll();
    // The record of the round stays as it was; a new record points at it.
    expect(proposals.find((p) => p.id === record.id)).toEqual(record);
    expect(proposals.filter((p) => p.revertsProposalId === record.id)).toHaveLength(1);
    expect(proposals.filter((p) => p.revertsProposalId === mine.id)).toHaveLength(1);
    // The revert of the round names only what the round did, that of your own action everything.
    expect(proposals.find((p) => p.revertsProposalId === record.id)?.consequences).toBe('Lange duurloop: korter');
    expect(proposals.find((p) => p.revertsProposalId === mine.id)?.consequences).toBe(joined.lines.join('; '));
    expect(joined.lines.length).toBeGreaterThan(1);
    expect(weekAdjustments(proposals, await PlannedSessionsRepo.getAll(), templates, '2026-10-26', '2026-10-29')).toEqual([]);
  });

  it('after 15 seconds, or with a notice of the week check itself, it does not join', () => {
    const mine = notice({});
    expect(joinsNotice(mine, Date.parse(mine.createdAt) + 15_000)).toBe(false);
    expect(joinsNotice({ ...mine, trigger: 'plan_check' }, Date.parse(mine.createdAt))).toBe(false);
    expect(joinsNotice(null, Date.parse(mine.createdAt))).toBe(false);
  });
});

describe('undoing an accepted Krachtblok', () => {
  const old: StrengthProgramStrategy = {
    id: 'strength_oud', source: 'manual', startDate: '2026-10-05', plannedBlockWeeks: 8, plannedEndDate: '2026-11-30', sessionsPerWeek: 3, splitType: 'full_body',
    sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'], status: 'active', createdAt: '2026-10-05T08:00:00.000Z', updatedAt: '2026-10-05T08:00:00.000Z',
  };
  const fresh: StrengthProgramStrategy = { ...old, id: 'strength_nieuw', startDate: '2026-10-29', sessionsPerWeek: 4, createdAt: '2026-10-29T08:00:00.000Z', updatedAt: '2026-10-29T08:00:00.000Z' };
  const model = { strengthAim: 'hypertrofie' as const, forgePlan: { strength_oud: { focus: { muscles: ['lats' as const], from: '2026-10-05' } } } };

  beforeEach(async () => {
    await wipeAllData();
    await seedIfEmpty({ withProgram: false });
    await PlannedSessionsRepo.put(run);
    await StrengthProgramStrategiesRepo.put(old);
    await SettingsRepo.set({ strengthModel: model });
  });

  // What Akkoord does: first the settings, then the block, then the rows.
  async function accept(): Promise<RecentPlanChange> {
    const before = await StrengthProgramStrategiesRepo.getAll();
    await SettingsRepo.set({ strengthModel: { strengthAim: 'kracht', forgePlan: { ...model.forgePlan, strength_nieuw: { focus: { muscles: ['chest'], from: '2026-10-29' } } } } });
    await writeStrengthBlock(fresh, new Date('2026-10-29T08:00:00.000Z'));
    await PlannedSessionsRepo.put(moved);
    const blockUndo = { ...touchedBlocks(before, await StrengthProgramStrategiesRepo.getAll()), modelBefore: model, modelAfter: (await SettingsRepo.get()).strengthModel };
    return notice({ trigger: 'strength_program_changed', title: 'Nieuw krachtblok', written: await snapshotWritten([run], []), blockUndo });
  }

  it('the old block, your choices and the planning are exactly as before, and the change log says so', async () => {
    const change = await accept();
    expect((await StrengthProgramStrategiesRepo.getAll()).map((s) => [s.id, s.status]).sort()).toEqual([['strength_nieuw', 'active'], ['strength_oud', 'completed']]);
    const out = await undoPlanChangeNow({ ...change, blockUndo: { ...change.blockUndo!, placedNow: { id: 'placed-1', lines: ['twee weken'] } } });
    expect(await StrengthProgramStrategiesRepo.getAll()).toEqual([old]);
    expect((await SettingsRepo.get()).strengthModel).toEqual(model);
    expect(out.settings?.strengthModel).toEqual(model);
    expect(await rowOf(run.id)).toEqual(run);
    const reverts = (await PlanChangeProposalsRepo.getAll()).filter((p) => p.revertsProposalId);
    expect(reverts.map((p) => [p.revertsProposalId, p.trigger]).sort()).toEqual([['placed-1', 'strength_program_changed'], ['usermove-1', 'strength_program_changed']]);
  });

  it('the block changed since then: nothing goes back at all', async () => {
    const change = await accept();
    await StrengthProgramStrategiesRepo.put({ ...fresh, sessionsPerWeek: 2 });
    await expect(undoPlanChangeNow(change)).rejects.toThrow(BLOCK_UNDO_STALE);
    expect((await StrengthProgramStrategiesRepo.getAll()).find((s) => s.id === fresh.id)?.sessionsPerWeek).toBe(2);
    expect((await SettingsRepo.get()).strengthModel?.strengthAim).toBe('kracht');
    expect(await rowOf(run.id)).toEqual(moved);
  });

  it('a training of the new block logged since then: the block stays', async () => {
    const change = await accept();
    await SessionLogsRepo.put(logOf(run.id));
    await expect(undoPlanChangeNow(change)).rejects.toThrow(PLAN_UNDO_STALE);
    expect((await StrengthProgramStrategiesRepo.getAll()).find((s) => s.id === fresh.id)?.status).toBe('active');
  });
});
