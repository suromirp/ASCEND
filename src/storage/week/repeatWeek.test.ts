// Akkoord puts a Monday on the program (`repeatedWeeks`). The planning run after it may change what the system planned
// but never what is locked or history, and a second start writes nothing. The field is optional and travels along in
// the export, so an old backup without it needs no migration.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { runWeeklyPrescriptionStep } from '../planning/weeklyPrescriptionStep';
import {
  wipeAllData, syncProgramHorizon, SettingsRepo, TrainingGoalsRepo, PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo,
} from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel, parseBackupText } from '../integrations/backupNormalize';
import { buildImportPreview } from '../integrations/backupPreview';
import { createImportPlan, createPreImportSnapshot, applyImportPlan } from '../integrations/backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from '../integrations/backupMerge';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { canRepeatWeek, withWeekRepeated } from '../../engine/week/repeatWeek';
import type { PlannedSession } from '../../models/training';

const NOW = '2026-10-07T08:00:00';
const TODAY = '2026-10-07';

async function countWrites<T>(fn: () => Promise<T>): Promise<{ result: T; writes: string[] }> {
  const writes: string[] = [];
  const spies = (['put', 'add', 'delete', 'clear'] as const).map((method) => {
    const original = IDBObjectStore.prototype[method] as (...args: unknown[]) => unknown;
    return vi.spyOn(IDBObjectStore.prototype, method).mockImplementation(function (this: IDBObjectStore, ...args: unknown[]) {
      writes.push(`${method} ${this.name}`);
      return original.apply(this, args);
    } as never);
  });
  try {
    return { result: await fn(), writes };
  } finally {
    spies.forEach((s) => s.mockRestore());
  }
}

async function boot() {
  await runBootMigrations({ seedProgram: true });
  await syncProgramHorizon();
  return runWeeklyPrescriptionStep(TODAY);
}

async function importEnvelope(payload: unknown) {
  const backup = normalizeBackupToCurrentModel(payload);
  const categorySelections = defaultActionsForMode('full_restore');
  const planPolicy = defaultPlanPolicyForMode('full_restore');
  const preview = await buildImportPreview(backup, categorySelections, planPolicy);
  const snapshot = await createPreImportSnapshot();
  const conflicts = preview.diffByCategory.flatMap((d) => d.conflicts);
  await applyImportPlan(backup, createImportPlan(backup, 'full_restore', categorySelections, planPolicy, conflicts, snapshot.id));
}

describe('a repeated week in the storage', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(NOW));
    await wipeAllData();
    await SettingsRepo.set({ marathonRaceType: 'half', marathonTargetDate: '2027-03-06' });
    await runBootMigrations({ seedProgram: true });
    const gr5 = (await TrainingGoalsRepo.getAll()).find((g) => g.id === 'obj_gr5');
    await TrainingGoalsRepo.put({ ...gr5!, status: 'active', targetDate: '2027-07-18' });
  });
  afterEach(() => vi.useRealTimers());

  // The first week in which a repeat is possible, as Akkoord would pick it.
  async function repeatableMonday() {
    const [program] = await ProgramsRepo.getAll();
    const monday = Array.from({ length: 12 }, (_, i) => addDays(mondayOfWeek(TODAY), 7 * (i + 1))).find((m) => canRepeatWeek(program, m))!;
    expect(monday).toBeDefined();
    return { program, monday };
  }

  async function accept() {
    await boot();
    const { program, monday } = await repeatableMonday();
    await ProgramsRepo.put(withWeekRepeated(program, monday, true));
    return monday;
  }

  it('stays on the programme through the planning rounds, and the second start writes nothing', async () => {
    const monday = await accept();
    await boot();
    expect((await ProgramsRepo.getAll())[0].repeatedWeeks).toEqual([monday]);
    const before = await PlannedSessionsRepo.getAll();
    const { writes } = await countWrites(boot);
    expect(writes).toEqual([]);
    expect(await PlannedSessionsRepo.getAll()).toEqual(before);
  });

  it('touches no pinned session and no session with a log', async () => {
    await boot();
    const { program, monday } = await repeatableMonday();
    // Sessions without the mark of a leg swap: locking one of a swapped pair drops its mark on purpose. The ids are
    // random, so picking one of those would make this test flaky.
    const inWeek = (await PlannedSessionsRepo.getAll()).filter((s) => s.weekStartDate === monday && s.status === 'planned' && !s.raceBlock);
    const pinned = { ...inWeek[0], lock: { by: 'user' as const, at: '2026-10-07T08:00:00Z' } } as PlannedSession;
    const logged = inWeek[1];
    await PlannedSessionsRepo.put(pinned);
    await SessionLogsRepo.put({ id: 'fake_log', plannedSessionId: logged.id, templateId: logged.templateId, type: 'cardio', completedDate: logged.scheduledDate, completedAt: `${logged.scheduledDate}T18:00:00`, variant: 'full', durationMinutes: 40, source: 'manual' });
    await ProgramsRepo.put(withWeekRepeated(program, monday, true));
    await boot();
    await boot();
    const now = await PlannedSessionsRepo.getAll();
    expect(now.find((s) => s.id === pinned.id)).toEqual(pinned);
    expect(now.find((s) => s.id === logged.id)).toEqual(logged);
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
  });

  it('travels along in the export, also through the file', async () => {
    const monday = await accept();
    const envelope = await buildBackupEnvelope();
    expect(envelope.payload.program?.repeatedWeeks).toEqual([monday]);
    const file = parseBackupText(JSON.stringify(envelope));
    await wipeAllData();
    await importEnvelope(file);
    expect((await ProgramsRepo.getAll())[0].repeatedWeeks).toEqual([monday]);
  });

  it('an old backup without the field simply imports, without a repeated week', async () => {
    await boot();
    const envelope = await buildBackupEnvelope();
    expect(envelope.payload.program?.repeatedWeeks).toBeUndefined();
    await wipeAllData();
    await importEnvelope(JSON.parse(JSON.stringify(envelope)));
    const [program] = await ProgramsRepo.getAll();
    expect(program).toBeDefined();
    expect(program.repeatedWeeks).toBeUndefined();
  });
});
