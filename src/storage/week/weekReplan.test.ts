import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, PlannedSessionsRepo, SessionLogsRepo, TrainingGoalsRepo, PlanChangeProposalsRepo, StrengthProgramStrategiesRepo, SessionTemplatesRepo } from '../core/database';
import { undoPlanChangeNow } from '../history/undoPlanChange';
import { restoredRow } from '../../engine/running/testMoveRestore';
import { replanPreview } from '../../engine/week/replanWeek';
import { applyPlanChangeItems } from '../../engine/planning/proposalEngine';
import { planWeekReplan, writeWeekReplan, undoWeekReplan, REPLAN_STALE, REPLAN_UNDO_STALE } from './weekReplan';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { TrainingGoal } from '../../models/goals';

// A week seen on Wednesday. A series of moves makes it messy, and Week opnieuw plannen puts it back as the plan makes
// it.
const TODAY = '2026-11-04';
const MON = '2026-11-02';
const SUN = '2026-11-08';
const yours = { by: 'user' as const, at: '2026-11-03T08:00:00.000Z' };
const inWeek = (s: PlannedSession) => s.scheduledDate >= MON && s.scheduledDate <= SUN;
const open = (s: PlannedSession) => s.status !== 'skipped' && s.scheduledDate >= TODAY;
const shape = (rows: PlannedSession[]) => rows.filter(inWeek).filter(open).map((s) => `${s.scheduledDate} ${s.templateId}`).sort();

async function week(): Promise<PlannedSession[]> {
  return (await PlannedSessionsRepo.getAll()).filter(inWeek);
}

describe('planning the week again', () => {
  let plan: string[];
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-replan' });
    const g0 = (await TrainingGoalsRepo.getAll())[0];
    await TrainingGoalsRepo.put({ ...g0, status: 'active', targetDate: '2027-08-01' } as TrainingGoal);
    await syncProgramHorizon();
    await syncProgramHorizon();
    plan = shape(await week());
  });
  afterEach(() => vi.useRealTimers());

  // Everything that still has to come on one day, the last, all of it yours, plus an extra copy of the longest
  // training.
  async function messUp(): Promise<PlannedSession[]> {
    const rows = (await week()).filter(open);
    expect(rows.length).toBeGreaterThan(2);
    const last = rows.map((r) => r.scheduledDate).sort().at(-1)!;
    const target = last === TODAY ? SUN : last;
    for (const r of rows) await PlannedSessionsRepo.put({ ...r, scheduledDate: target, status: 'moved', movedFromDate: r.scheduledDate, lock: yours });
    await PlannedSessionsRepo.put({ ...rows[0], id: 'extra-copy', scheduledDate: TODAY, lock: yours });
    return week();
  }

  it('a lopsided week becomes the plan again; what you moved yourself goes back too', async () => {
    const messy = await messUp();
    expect(shape(messy)).not.toEqual(plan);
    const proposal = (await planWeekReplan(MON))!;
    expect(proposal.hadYours).toBe(true);
    expect(proposal.diff.writes.length + proposal.diff.removedIds.length).toBeGreaterThan(0);
    await writeWeekReplan(proposal);
    const after = await week();
    expect(shape(after)).toEqual(plan);
    // Nothing of yours stays locked in what still has to come.
    expect(after.filter(open).some((s) => s.lock)).toBe(false);
    // A second time there is no difference any more.
    const again = (await planWeekReplan(MON))!;
    expect(again.diff.writes).toEqual([]);
    expect(again.diff.removedIds).toEqual([]);
  });

  it('logged and past days stay exactly as they were', async () => {
    const past = (await week()).filter((s) => s.scheduledDate < TODAY);
    const done = past[0];
    if (done) await SessionLogsRepo.put({ id: 'log1', plannedSessionId: done.id, templateId: done.templateId, type: 'cardio', completedDate: done.scheduledDate, variant: 'full', durationMinutes: 40 } as SessionLog);
    await messUp();
    const before = (await week()).filter((s) => s.scheduledDate < TODAY);
    const logsBefore = await SessionLogsRepo.getAll();
    await writeWeekReplan((await planWeekReplan(MON))!);
    expect((await week()).filter((s) => s.scheduledDate < TODAY)).toEqual(before);
    expect(await SessionLogsRepo.getAll()).toEqual(logsBefore);
  });

  it('no difference: the proposal has nothing to do', async () => {
    const proposal = (await planWeekReplan(MON))!;
    expect(proposal.diff.writes).toEqual([]);
    expect(proposal.diff.removedIds).toEqual([]);
  });

  it('a week that is already past it does not plan again', async () => {
    expect(await planWeekReplan('2026-10-26')).toBeNull();
  });

  it('undo puts the week back exactly', async () => {
    const messy = await messUp();
    const written = await writeWeekReplan((await planWeekReplan(MON))!);
    await undoWeekReplan(written);
    const back = await week();
    const byId = (rows: PlannedSession[]) => [...rows].sort((a, b) => a.id.localeCompare(b.id));
    expect(byId(back)).toEqual(byId(messy));
  });

  it('undo is no longer possible if the week changed in the meantime, and then changes nothing', async () => {
    await messUp();
    const written = await writeWeekReplan((await planWeekReplan(MON))!);
    const row = written.written[0];
    await PlannedSessionsRepo.put({ ...row, scheduledDate: SUN, lock: yours });
    const between = await week();
    await expect(undoWeekReplan(written)).rejects.toThrow(REPLAN_UNDO_STALE);
    expect(await week()).toEqual(between);
  });

  it('all or nothing: if the week changed after the proposal, it writes nothing', async () => {
    await messUp();
    const proposal = (await planWeekReplan(MON))!;
    const row = (await week()).find(open)!;
    await PlannedSessionsRepo.put({ ...row, plannedMinutes: 12 });
    const between = await week();
    await expect(writeWeekReplan(proposal)).rejects.toThrow(REPLAN_STALE);
    expect(await week()).toEqual(between);
  });

  it('all or nothing: if it goes wrong halfway, everything stays', async () => {
    const messy = await messUp();
    const proposal = (await planWeekReplan(MON))!;
    expect(proposal.diff.writes.length).toBeGreaterThan(1);
    // The last row is broken, without an id, so the write fails halfway.
    const broken = { ...proposal, diff: { ...proposal.diff, writes: [...proposal.diff.writes, { ...proposal.diff.writes[0], id: undefined as unknown as string }] } };
    await expect(writeWeekReplan(broken)).rejects.toBeTruthy();
    const byId = (rows: PlannedSession[]) => [...rows].sort((a, b) => a.id.localeCompare(b.id));
    expect(byId(await week())).toEqual(byId(messy));
  });

  it('after Akkoord the sync has nothing to repair, also with a heavy leg day on Monday of the week after', async () => {
    const nextLower = (await PlannedSessionsRepo.getAll()).find((x) => x.templateId === 'tpl_lower_a' && x.scheduledDate >= '2026-11-09' && x.scheduledDate <= '2026-11-15')!;
    expect(nextLower).toBeTruthy();
    // One of the system's, on Monday straight after the long run of Sunday.
    await PlannedSessionsRepo.put({ ...nextLower, scheduledDate: '2026-11-09' });
    await messUp();
    const proposal = (await planWeekReplan(MON))!;
    expect(proposal.nextWeek).toBe(true);
    await writeWeekReplan(proposal);
    const result = await syncProgramHorizon();
    expect(result.repairs).toBeUndefined();
    expect(result.added + result.removed + result.swapped).toBe(0);
  });

  it('never writes a row that was not in the checked days at calculation time', async () => {
    await messUp();
    const proposal = (await planWeekReplan(MON))!;
    const far = (await PlannedSessionsRepo.getAll()).find((x) => x.scheduledDate > '2026-12-01')!;
    const sneaky = { ...proposal, diff: { ...proposal.diff, writes: [...proposal.diff.writes, { ...far, scheduledDate: '2026-12-31' }] } };
    const before = await PlannedSessionsRepo.getAll();
    await expect(writeWeekReplan(sneaky)).rejects.toThrow(REPLAN_STALE);
    expect(await PlannedSessionsRepo.getAll()).toEqual(before);
  });

  it('the Akkoord is in the change log, and Ongedaan maken is noted there too', async () => {
    await messUp();
    const proposal = (await planWeekReplan(MON))!;
    await writeWeekReplan(proposal);
    const log = await PlanChangeProposalsRepo.getAll();
    expect(log.find((p) => p.id === proposal.proposal.id)).toMatchObject({ resolution: 'accepted', issue: 'Week opnieuw gepland' });
  });

  it('a caught up training that goes back is named', async () => {
    const row = (await week()).find(open)!;
    await PlannedSessionsRepo.put({ ...row, id: 'ingehaald', scheduledDate: SUN, catchUp: { fromId: row.id, fromDate: '2026-11-02' }, lock: yours });
    const proposal = (await planWeekReplan(MON))!;
    expect(proposal.caughtUp.length).toBe(1);
  });

  it('a row that comes back on the planning (Toch doen, or after a moved test) is yours, and Ongedaan maken puts it back', async () => {
    const row = (await week()).find(open)!;
    const skipped = { ...row, status: 'skipped' as const, lock: { by: 'proposal' as const, proposalId: 'retry1', at: '2026-11-02T08:00:00.000Z' } };
    await PlannedSessionsRepo.put(skipped);
    await PlannedSessionsRepo.put(restoredRow(skipped, skipped.scheduledDate, yours));
    expect((await PlannedSessionsRepo.getAll()).find((x) => x.id === row.id)).toMatchObject({ status: 'planned', lock: yours });
    await undoPlanChangeNow({ id: 'u1', trigger: 'session_moved', title: 'Sessies verplaatst', lines: [], why: '', before: [skipped], addedIds: [], createdAt: '2026-11-04T08:00:00.000Z' });
    expect((await PlannedSessionsRepo.getAll()).find((x) => x.id === row.id)).toEqual(skipped);
  });

  it('the sheet shows every change, and the items of the proposal can all be applied', async () => {
    // A training that a proposal let go comes back.
    const last = (await week()).filter(open).sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate))[0];
    await PlannedSessionsRepo.put({ ...last, status: 'skipped', lock: { by: 'proposal', proposalId: 'p1', at: '2026-11-03T08:00:00.000Z' } });
    await messUp();
    const proposal = (await planWeekReplan(MON))!;
    const preview = replanPreview(proposal.stored, proposal.after, proposal.diff, await SessionTemplatesRepo.getAll());
    expect(preview.moves.length).toBe(proposal.diff.writes.length + proposal.diff.removedIds.length);
    expect(preview.moves.length).toBeGreaterThan(0);
    expect(preview.moves.some((m) => m.action === 'add')).toBe(true);
    expect(applyPlanChangeItems(proposal.items, proposal.stored).unsupported).toEqual([]);
  });

  // With an active strength block, the rows of the block stay and no base training of Forge comes back.
  it('an active strength block stays on planning the week again, without Forge trainings added', async () => {
    const all = await SessionTemplatesRepo.getAll();
    const base = all.find((t) => t.id === 'tpl_lower_a')!;
    const ids = ['tpl_kb_blok1_2_1', 'tpl_kb_blok1_2_2', 'tpl_kb_blok1_2_3', 'tpl_kb_blok1_2_4'];
    for (const id of ids) await SessionTemplatesRepo.put({ ...base, id, name: `Blok ${id}`, defaultDayOfWeek: undefined });
    // The standard block of the seed makes way for the block of the test.
    for (const old of await StrengthProgramStrategiesRepo.getAll()) await StrengthProgramStrategiesRepo.put({ ...old, status: 'completed' });
    await StrengthProgramStrategiesRepo.put({
      id: 'blok1', source: 'manual', startDate: '2026-11-01', sessionsPerWeek: 4, splitType: 'upper_lower', sessionTemplateIds: ids,
      status: 'active', createdAt: '2026-11-01T08:00:00.000Z', updatedAt: '2026-11-01T08:00:00.000Z',
    });
    // The base strength of the week goes out, and the trainings of the block come on Thursday to Sunday.
    const strengthIds = new Set(all.filter((t) => t.type === 'strength').map((t) => t.id));
    for (const r of await week()) if (strengthIds.has(r.templateId)) await PlannedSessionsRepo.delete(r.id);
    const dates = ['2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08'];
    for (let i = 0; i < ids.length; i++) await PlannedSessionsRepo.put({ id: `blok-${i}`, templateId: ids[i], scheduledDate: dates[i], weekStartDate: MON, status: 'planned', order: 5 });
    const blockBefore = (await week()).filter((r) => ids.includes(r.templateId));
    expect(blockBefore).toHaveLength(4);

    const proposal = (await planWeekReplan(MON))!;
    await writeWeekReplan(proposal);
    const after = (await week()).filter((r) => r.status !== 'skipped');
    // The planning run may move a day because of the 48 hours, but the four rows of the block stay the same rows.
    expect(after.filter((r) => ids.includes(r.templateId)).map((r) => r.id).sort()).toEqual(blockBefore.map((r) => r.id).sort());
    expect(after.some((r) => strengthIds.has(r.templateId))).toBe(false);
  });
});

// Seen on Wednesday: you caught up the long run of last Saturday on Tuesday and logged it, and a holiday moved the
// hills to Friday and upper body B to Saturday. Planning again gives no extra hills and leaves the long run of Sunday.
describe('planning the week again after a catch-up and a vacation', () => {
  const NOW = '2026-11-18';
  const W = '2026-11-16';
  const inW = (s: PlannedSession) => s.scheduledDate >= W && s.scheduledDate <= '2026-11-22';
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${NOW}T08:00:00`));
    await wipeAllData();
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-replan-i88' });
    const g0 = (await TrainingGoalsRepo.getAll())[0];
    await TrainingGoalsRepo.put({ ...g0, status: 'active', targetDate: '2027-08-01' } as TrainingGoal);
    await syncProgramHorizon();
    await syncProgramHorizon();
  });
  afterEach(() => vi.useRealTimers());

  it('no second hill session and the long endurance run stays', async () => {
    const rows = (await PlannedSessionsRepo.getAll()).filter(inW);
    const hills = rows.find((s) => s.templateId === 'tpl_hill_intervals' && s.scheduledDate === '2026-11-21')!;
    const upperB = rows.find((s) => s.templateId === 'tpl_upper_b' && s.scheduledDate === '2026-11-20')!;
    const long = rows.find((s) => s.templateId === 'tpl_long_run' && s.scheduledDate === '2026-11-22')!;
    expect(hills && upperB && long).toBeTruthy();
    const leave = (from: string) => ({ periodId: 'v1', role: 'moved', from }) as never;
    await PlannedSessionsRepo.put({ ...hills, templateId: 'tpl_hills_descent', scheduledDate: '2026-11-20', status: 'moved', movedFromDate: '2026-11-21', leave: leave('2026-11-21') });
    await PlannedSessionsRepo.put({ ...upperB, scheduledDate: '2026-11-21', status: 'moved', movedFromDate: '2026-11-20', leave: leave('2026-11-20') });
    await PlannedSessionsRepo.put({ id: 'longCatch', templateId: 'tpl_long_run', scheduledDate: '2026-11-17', weekStartDate: W, status: 'planned', order: 0, lock: { by: 'user', at: '2026-11-15T08:00:00.000Z' }, catchUp: { fromId: 'longPrev', fromDate: '2026-11-14' } });
    await SessionLogsRepo.put({ id: 'logLong', plannedSessionId: 'longCatch', templateId: 'tpl_long_run', type: 'cardio', completedDate: '2026-11-17', variant: 'full', durationMinutes: 75 } as SessionLog);
    const proposal = (await planWeekReplan(W))!;
    const open = proposal.after.filter((s) => inW(s) && s.scheduledDate >= NOW && s.status !== 'skipped');
    expect(open.filter((s) => ['tpl_hill_intervals', 'tpl_hills_descent', 'tpl_intervals'].includes(s.templateId)).map((s) => s.id)).toEqual([hills.id]);
    expect(open.filter((s) => s.templateId === 'tpl_long_run').map((s) => s.id)).toEqual([long.id]);
    expect(proposal.diff.addedIds).toEqual([]);
    expect(proposal.diff.removedIds).toEqual([]);
    expect(proposal.hadYours).toBe(false);
  });
});
