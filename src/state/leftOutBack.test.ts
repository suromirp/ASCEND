import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../models/training';
import type { SavedMoment } from '../engine/history/savedMoments';
import { buildBackupEnvelope } from '../storage/integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../storage/integrations/backupNormalize';
import { InjuryNotesRepo, PlanChangeProposalsRepo, PlannedSessionsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, wipeAllData } from '../storage/core/database';
import { migrateLogLeftOut } from '../storage/core/migrations';
import { dropLeftOutOf, putLeftOut, takeLeftOut } from '../storage/forge/leftOutStore';
import { addDays, mondayOfWeek, todayISO } from '../utils/dates';
import type { LogSessionInput } from './appDataTypes';
import { leftOutAfter } from './leftOutBack';
import { runLogSession } from './logSession';

// Lets the second write of a run fail, as with a full disk.
let writes = 0;
let failFrom = Infinity;
vi.mock('../storage/forge/leftOutStore', async (original) => {
  const real = await original<typeof import('../storage/forge/leftOutStore')>();
  return { ...real, putLeftOut: (...args: Parameters<typeof real.putLeftOut>) => (++writes >= failFrom ? Promise.reject(new Error('vol')) : real.putLeftOut(...args)) };
});

// The real week of today, because the choice reads the clock: done on Monday, and the later training on Sunday.
const { templates } = buildDefaultProgramData();
const today = todayISO();
const monday = mondayOfWeek(today);
const row = (id: string, templateId: string, date: string, over: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: monday, status: 'planned', order: 0, ...over });
const sunday = addDays(monday, 6);
const input: LogSessionInput = {
  plannedSessionId: 'ua', templateId: 'tpl_upper_a', type: 'strength', variant: 'full', durationMinutes: 50, completedDate: monday,
  leftOut: [{ slot: 'ex1', name: 'Barbell Bench Press' }],
  strengthData: templates.find((t) => t.id === 'tpl_upper_a')!.exercises!.filter((e) => e.id !== 'ex1').map((e) => ({ exerciseId: e.id, exerciseName: e.exerciseName, sets: Array.from({ length: e.sets }, () => ({ reps: 8, weightKg: 20 })) })),
};

async function finish(over: Partial<LogSessionInput> = {}, refresh: () => Promise<void> = async () => undefined) {
  const errors: unknown[] = [];
  const said: SavedMoment[] = [];
  const ok = await runLogSession({ ...input, ...over }, undefined, { settings: {} as never, loggingInFlight: { current: new Set() }, reportStorageError: (e) => errors.push(e), refresh, announceSaved: (b) => said.push(...b) });
  return { ok, errors, moment: said[0]?.leftOut, log: (await SessionLogsRepo.getAll()).at(-1)! };
}
const host = async () => (await PlannedSessionsRepo.getAll()).find((s) => s.id === 'ub')!;

describe('an exercise left out, after Gedaan', () => {
  beforeEach(async () => {
    writes = 0;
    failFrom = Infinity;
    await wipeAllData();
    for (const t of templates) await SessionTemplatesRepo.put(t);
    await PlannedSessionsRepo.put(row('ua', 'tpl_upper_a', monday));
    await PlannedSessionsRepo.put(row('ub', 'tpl_upper_b', sunday));
  });

  it('stands on the later training at once, without a lock, and the moment says so; undo leaves the row as it was', async () => {
    const before = await host();
    const { ok, errors, moment, log } = await finish();
    expect([ok, errors]).toEqual([true, []]);
    expect(log.leftOut).toEqual(input.leftOut);
    const r = moment!.results[0];
    expect(moment!.mode).toBe('auto');
    if (r.kind !== 'back') throw new Error(r.kind);
    expect(await host()).toMatchObject({ forgeAdd: { kind: 'catchup', from: [log.id] } });
    expect((await host()).lock).toBeUndefined();
    expect(r.plan.minutes).toBeGreaterThan(0);
    expect(await takeLeftOut('ub', r.plan.item)).toBe(true);
    expect(await host()).toEqual(before);
    expect(await takeLeftOut('ub', r.plan.item)).toBe(false);
  });

  it('in a week with only what matters most nothing comes back', async () => {
    const before = await host();
    await PlannedSessionsRepo.put(row('run', 'tpl_easy_run', sunday, { status: 'skipped', lock: { by: 'proposal', at: 'x', proposalId: 'floor' } }));
    await PlanChangeProposalsRepo.put({ id: 'floor', trigger: 'week_floor', issue: 'x', changes: [{ plannedSessionId: 'run', action: 'remove', fromDate: sunday, toDate: sunday }], alternatives: [], consequences: '', explanation: '', createdAt: 'x', resolution: 'accepted', resolvedAt: 'x' });
    const { ok, moment } = await finish();
    expect([ok, moment]).toEqual([true, undefined]);
    expect(await host()).toEqual(before);
  });

  it('a lock of your own stays yours, also after undo', async () => {
    const lock = { by: 'user' as const, at: 'x' };
    await PlannedSessionsRepo.put(row('ub', 'tpl_upper_b', sunday, { lock }));
    const { moment } = await finish();
    const r = moment!.results[0];
    expect((await host()).lock).toEqual(lock);
    if (r.kind === 'back') await takeLeftOut('ub', r.plan.item);
    expect((await host()).lock).toEqual(lock);
  });

  it('Vragen writes nothing until your yes, Uit says and writes nothing', async () => {
    await SettingsRepo.set({ strengthModel: { ...(await SettingsRepo.get()).strengthModel!, leftOutMode: 'ask' } });
    const { moment } = await finish();
    expect(moment!.mode).toBe('ask');
    expect((await host()).forgeAdd).toBeUndefined();
    const r = moment!.results[0];
    if (r.kind !== 'back') throw new Error(r.kind);
    expect(await putLeftOut(r.plan, { id: 'c', at: 'now' })).toBe(true);
    // A second tap adds nothing.
    expect(await putLeftOut(r.plan, { id: 'c', at: 'now' })).toBe(false);
    await SessionLogsRepo.delete((await SessionLogsRepo.getAll())[0].id);
    await PlannedSessionsRepo.put(row('ub', 'tpl_upper_b', sunday));
    await SettingsRepo.set({ strengthModel: { ...(await SettingsRepo.get()).strengthModel!, leftOutMode: 'off' } });
    expect((await finish()).moment).toBeUndefined();
    expect((await host()).forgeAdd).toBeUndefined();
  });

  it('with pain there it never comes back', async () => {
    await InjuryNotesRepo.put({ id: 'n', date: monday, bodyPart: 'Schouder links', severity: 'licht' });
    const { moment } = await finish();
    expect(moment!.results[0].kind).toBe('pain');
    expect((await host()).forgeAdd).toBeUndefined();
  });

  it('a training that moved, was done or already gets something else is left alone', async () => {
    const { moment, log } = await finish();
    const r = moment!.results[0];
    if (r.kind !== 'back') throw new Error(r.kind);
    await PlannedSessionsRepo.put(row('ub', 'tpl_upper_b', addDays(sunday, -1)));
    expect(await putLeftOut(r.plan, { id: 'c', at: 'now' })).toBe(false);
    await PlannedSessionsRepo.put(row('ub', 'tpl_upper_b', sunday));
    await SessionLogsRepo.put({ ...log, id: 'l2', plannedSessionId: 'ub' });
    expect(await putLeftOut(r.plan, { id: 'c', at: 'now' })).toBe(false);
  });

  it('undoing the log takes it off the later training', async () => {
    const before = await host();
    const { log } = await finish();
    await dropLeftOutOf(log.id);
    expect(await host()).toEqual(before);
  });

  it('one write that fails: the notice still names the one that was written', async () => {
    failFrom = 2;
    const two = [{ slot: 'ex1', name: 'Barbell Bench Press' }, { slot: 'ex5', name: 'Standing Dumbbell Lateral Raise' }];
    await SettingsRepo.set({ strengthModel: { ...(await SettingsRepo.get()).strengthModel!, topUpExtra: 30 } });
    const { ok, errors, moment } = await finish({ leftOut: two, strengthData: input.strengthData!.filter((e) => e.exerciseId !== 'ex5') });
    expect([ok, errors.length, writes]).toEqual([true, 1, 2]);
    expect(moment!.results.filter((r) => r.kind === 'back').map((r) => r.slot)).toEqual(['ex1']);
    expect((await host()).forgeAdd!.add).toHaveLength(1);
  });

  it('when the screen cannot reread nobody is told, so nothing stays behind', async () => {
    const before = await host();
    const { ok, errors, moment } = await finish({}, () => Promise.reject(new Error('lezen')));
    expect([ok, errors.length, moment]).toEqual([true, 1, undefined]);
    expect(writes).toBe(1);
    expect(await host()).toEqual(before);
  });

  it('an error between the reread and the notice takes it off again too', async () => {
    const before = await host();
    let reads = 0;
    // The refresh works, then the moment cannot read its data.
    const spy = vi.spyOn(SessionLogsRepo, 'getAll');
    const { moment, errors } = await finish({}, async () => { reads++; if (reads === 1) spy.mockRejectedValueOnce(new Error('lezen')); });
    spy.mockRestore();
    expect([moment, errors.length, reads]).toEqual([undefined, 1, 2]);
    expect(await host()).toEqual(before);
  });

  it('too slow: nothing is written behind your back', async () => {
    const { log } = await finish({ leftOut: undefined });
    const moment = await leftOutAfter({ ...log, leftOut: input.leftOut } as SessionLog, () => undefined, 0);
    await new Promise((r) => setTimeout(r, 200));
    expect(moment).toBeUndefined();
    expect((await host()).forgeAdd).toBeUndefined();
  });
});

describe('the stored fact', () => {
  const log = (leftOut?: unknown) => ({ id: 'a', templateId: 't', type: 'strength', completedDate: monday, completedAt: `${monday}T10:00:00.000Z`, variant: 'full', durationMinutes: 1, source: 'manual', ...(leftOut === undefined ? {} : { leftOut }) }) as unknown as SessionLog;

  it('an older log stays the same object, a damaged one loses only what is damaged', () => {
    const old = log();
    expect(migrateLogLeftOut(old)).toBe(old);
    expect(migrateLogLeftOut(log([{ slot: 'ex1', name: 'Bench' }, { slot: 3 }, null])).leftOut).toEqual([{ slot: 'ex1', name: 'Bench' }]);
    expect('leftOut' in migrateLogLeftOut(log('rommel'))).toBe(false);
  });

  it('goes through a back-up together with the row that got the exercise', async () => {
    await wipeAllData();
    await SessionLogsRepo.put(log(input.leftOut));
    const forgeAdd = { kind: 'catchup' as const, proposalId: 'p', at: 'x', from: ['a'], add: [{ slot: 'ex1', templateId: 'tpl_upper_a', sets: 3, fromId: 'a' }] };
    await PlannedSessionsRepo.put(row('ub', 'tpl_upper_b', sunday, { forgeAdd }));
    const back = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope())));
    expect(back.sessionLogs[0].leftOut).toEqual(input.leftOut);
    expect(back.plannedSessions[0].forgeAdd).toEqual(forgeAdd);
  });
});
