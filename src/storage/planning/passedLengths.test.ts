import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { MetaRepo, PlanChangeProposalsRepo, PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, seedIfEmpty, syncProgramHorizon, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { buildImportPreview } from '../integrations/backupPreview';
import { applyImportPlan, createImportPlan, createPreImportSnapshot } from '../integrations/backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from '../integrations/backupMerge';
import { primePlanningRegisters } from '../../state/planningSync';
import { plannedMinutesOf, setKindAmounts } from '../../engine/planning/substitutions';
import { readPassedLengths, setPassedLengths, type PassedLengths } from '../../engine/planning/passedLengths';
import { weekRowMinutes } from '../../engine/week/weekRow';
import { addDays } from '../../utils/dates';
import type { PlanChangeProposal } from '../../models/planChange';
import type { SessionLog } from '../../models/training';
import { PASSED_LENGTHS_KEY } from './passedLengths';

// A Wednesday; made-up data.
const START = '2026-10-21';
const LATER = addDays(START, 7);
const at = (day: string) => vi.setSystemTime(new Date(`${day}T08:00:00`));
const stored = async () => readPassedLengths(await MetaRepo.get<unknown>(PASSED_LENGTHS_KEY));

async function minutesByRow(from: string, until: string): Promise<Record<string, number | undefined>> {
  const [rows, templates, programs] = await Promise.all([PlannedSessionsRepo.getAll(), SessionTemplatesRepo.getAll(), ProgramsRepo.getAll()]);
  const byId = new Map(templates.map((t) => [t.id, t]));
  return Object.fromEntries(rows
    .filter((s) => s.scheduledDate >= from && s.scheduledDate <= until && byId.get(s.templateId)!.type !== 'recovery')
    .map((s) => [`${s.scheduledDate} ${s.templateId}`, weekRowMinutes(s, byId.get(s.templateId)!, programs[0], undefined)]));
}

// Longer weeks and less of every run: both change what the program asks on any date, also one behind you.
async function anotherPlan(): Promise<void> {
  const program = (await ProgramsRepo.getAll())[0];
  await ProgramsRepo.put({ ...program, startDate: addDays(program.startDate, -21) });
  await SettingsRepo.set({ kindAmount: { easy: 'less', long: 'less' } } as never);
  await primePlanningRegisters();
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(START);
  setPassedLengths(undefined);
  await wipeAllData();
  await seedIfEmpty();
  await runBootMigrations({ build: 'test-passed', stepLimitMs: 120_000 });
  await primePlanningRegisters();
  await syncProgramHorizon();
});
afterEach(() => { vi.useRealTimers(); setPassedLengths(undefined); setKindAmounts({}); });

describe('the planned length of a training behind you', () => {
  it('stays what it was when the plan changes, while the weeks ahead do change', async () => {
    const past = await minutesByRow(START, addDays(LATER, -1));
    at(LATER);
    await primePlanningRegisters();
    const ahead = await minutesByRow(LATER, addDays(LATER, 13));
    expect(await minutesByRow(START, addDays(LATER, -1))).toEqual(past);
    await anotherPlan();
    expect(await minutesByRow(LATER, addDays(LATER, 13))).not.toEqual(ahead);
    expect(await minutesByRow(START, addDays(LATER, -1))).toEqual(past);
    expect(Object.keys(past).length).toBeGreaterThan(3);
  });

  it('a training done today keeps its length too, and loses it again when the log goes', async () => {
    const rows = await PlannedSessionsRepo.getAll();
    const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    const row = rows.find((s) => s.scheduledDate >= START && s.status !== 'skipped' && templates.get(s.templateId)?.type === 'cardio')!;
    at(row.scheduledDate);
    await primePlanningRegisters();
    const program = (await ProgramsRepo.getAll())[0];
    const was = plannedMinutesOf(row, templates.get(row.templateId)!, program);
    await SessionLogsRepo.put({ id: 'log', plannedSessionId: row.id, templateId: row.templateId, completedDate: row.scheduledDate, durationMinutes: 12, type: 'cardio' } as SessionLog);
    await primePlanningRegisters();
    expect((await stored())!.minutes[`${row.templateId}|${row.scheduledDate}`]).toBe(was);
    await SessionLogsRepo.delete('log');
    await primePlanningRegisters();
    expect((await stored())!.minutes[`${row.templateId}|${row.scheduledDate}`]).toBeUndefined();
  });

  it('a training done before its day keeps the length it had when it was done', async () => {
    const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    const row = (await PlannedSessionsRepo.getAll()).find((s) => s.scheduledDate > addDays(START, 1) && s.templateId === 'tpl_long_run')!;
    const key = `${row.templateId}|${row.scheduledDate}`;
    at(addDays(row.scheduledDate, -1));
    await primePlanningRegisters();
    const was = plannedMinutesOf(row, templates.get(row.templateId)!, (await ProgramsRepo.getAll())[0]);
    await SessionLogsRepo.put({ id: 'log', plannedSessionId: row.id, templateId: row.templateId, completedDate: addDays(row.scheduledDate, -1), durationMinutes: 12, type: 'cardio' } as SessionLog);
    await primePlanningRegisters();
    await anotherPlan();
    at(addDays(row.scheduledDate, 1));
    await primePlanningRegisters();
    expect((await stored())!.minutes[key]).toBe(was);
  });

  it('stays while its row stands on another day, for when that is undone', async () => {
    const past = await minutesByRow(START, addDays(LATER, -1));
    at(LATER);
    await primePlanningRegisters();
    await anotherPlan();
    const row = (await PlannedSessionsRepo.getAll()).find((s) => s.scheduledDate >= START && s.scheduledDate < LATER && s.templateId === 'tpl_long_run')!;
    await PlannedSessionsRepo.put({ ...row, scheduledDate: addDays(LATER, 1) });
    await primePlanningRegisters();
    await PlannedSessionsRepo.put(row);
    await primePlanningRegisters();
    expect(await minutesByRow(START, addDays(LATER, -1))).toEqual(past);
  });

  it('says nothing about a week from before the lengths were kept', async () => {
    await MetaRepo.set(PASSED_LENGTHS_KEY, null);
    at(LATER);
    await PlanChangeProposalsRepo.put({ id: 'p', resolution: 'accepted', resolvedAt: `${addDays(LATER, -1)}T09:00:00.000Z`, changes: [] } as unknown as PlanChangeProposal);
    await primePlanningRegisters();
    expect((await stored())!.since).toBe(addDays(LATER, -1));
    const before = Object.values(await minutesByRow(START, addDays(LATER, -2)));
    expect(before.length).toBeGreaterThan(2);
    expect(before.every((m) => m === undefined)).toBe(true);
    expect(Object.values(await minutesByRow(LATER, addDays(LATER, 6))).every((m) => m! > 0)).toBe(true);
  });
});

describe('back-up', () => {
  async function restore(file: unknown) {
    const backup = normalizeBackupToCurrentModel(file);
    const selections = defaultActionsForMode('full_restore');
    const policy = defaultPlanPolicyForMode('full_restore');
    const preview = await buildImportPreview(backup, selections, policy);
    const snapshot = await createPreImportSnapshot();
    await applyImportPlan(backup, createImportPlan(backup, 'full_restore', selections, policy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id));
    return backup;
  }

  it('the lengths go along and come back, and a file without them starts anew', async () => {
    at(LATER);
    await primePlanningRegisters();
    const kept = (await stored())!;
    expect(Object.keys(kept.minutes).length).toBeGreaterThan(2);
    const file = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    await MetaRepo.set(PASSED_LENGTHS_KEY, { since: LATER, minutes: {} } satisfies PassedLengths);
    await restore(file);
    expect(await stored()).toEqual(kept);
    delete file.payload.passedLengths;
    expect((await restore(file)).skippedInvalid).toBe(0);
    expect(await stored()).toBeUndefined();
    // The next refresh works them out for the plan that came back, not from what was still in memory.
    setPassedLengths({ since: START, minutes: Object.fromEntries(Object.keys(kept.minutes).map((k) => [k, 7])) });
    await primePlanningRegisters();
    expect(Object.values((await stored())!.minutes)).not.toContain(7);
  });

  it('reads damaged data as absent and drops only a bad line', () => {
    expect(readPassedLengths({ since: 'gisteren', minutes: {} })).toBeUndefined();
    expect(readPassedLengths([])).toBeUndefined();
    expect(readPassedLengths({ since: START, minutes: { 'tpl_easy_run|2026-10-20': 40, 'tpl_easy_run|2026-10-22': 'lang', los: 30 } })).toEqual({ since: START, minutes: { 'tpl_easy_run|2026-10-20': 40 } });
  });
});
