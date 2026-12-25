// Training through, putting the rest week back, repeating a week and undoing that go through a proposal. Nothing
// changes before Akkoord. After it you get what the proposal showed, a done or past training does not change, what you
// locked keeps its length, and the planning run finds nothing left to do. Undo also puts the program back.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import {
  wipeAllData, seedIfEmpty, syncProgramHorizon, PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, TrainingGoalsRepo,
} from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonApplyResult, type HorizonPlan } from '../planning/horizonPlan';
import { undoPlanChangeNow } from '../history/undoPlanChange';
import { weekLoadInput } from './weekLoadPlan';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { isRestWeekAt } from '../../engine/week/weekLoadChange';
import { resolveVariantDuration } from '../../engine/planning/substitutions';
import { addDays, mondayOfWeek } from '../../utils/dates';
import type { Program } from '../../models/program';
import type { PlannedSession } from '../../models/training';
import type { RecentPlanChange } from '../../models/planChange';

const TODAY = '2026-10-21';

function noticeOf(plan: HorizonPlan, result: HorizonApplyResult): RecentPlanChange {
  if (!('before' in result)) throw new Error(`niet toegepast: ${result.status}`);
  return {
    id: plan.proposal.id, trigger: plan.proposal.trigger, title: plan.proposal.issue, lines: [], why: '',
    before: result.before, addedIds: result.addedIds, programBefore: result.restore.program, createdAt: new Date().toISOString(),
  };
}

async function minutesOf(sessions: PlannedSession[], program: Program): Promise<Map<string, number>> {
  const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  return new Map(sessions.map((s) => [s.id, s.plannedMinutes ?? resolveVariantDuration(templates.get(s.templateId)!, 'full', s.scheduledDate, program)]));
}

describe('a rest week or repeated week as a proposal with Akkoord', () => {
  let rest: string;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-week-load' });
    const gr5 = (await TrainingGoalsRepo.getAll()).find((g) => g.id === 'obj_gr5');
    await TrainingGoalsRepo.put({ ...gr5!, status: 'active', targetDate: '2027-08-01' });
    await syncProgramHorizon();
    const [program] = await ProgramsRepo.getAll();
    rest = Array.from({ length: 12 }, (_, i) => addDays(mondayOfWeek(TODAY), 7 * (i + 1))).find((m) => isRestWeekAt(program, m))!;
    expect(rest).toBeDefined();
    // Thursday of the rest week, after the training of Tuesday.
    vi.setSystemTime(new Date(`${addDays(rest, 3)}T08:00:00`));
    await syncProgramHorizon();
  });
  afterEach(() => vi.useRealTimers());

  it('training on in the middle of the week: first the proposal, then exactly that, and the days before stay', async () => {
    const tuesday = (await PlannedSessionsRepo.getAll()).find((s) => s.scheduledDate === addDays(rest, 1) && s.status !== 'skipped')!;
    await SessionLogsRepo.put({ id: 'log_test', plannedSessionId: tuesday.id, templateId: tuesday.templateId, type: 'strength', completedDate: tuesday.scheduledDate, completedAt: `${tuesday.scheduledDate}T18:00:00`, variant: 'full', durationMinutes: 50, source: 'manual' });
    const [programBefore] = await ProgramsRepo.getAll();
    const rowsBefore = await PlannedSessionsRepo.getAll();

    const plan = await computeHorizonPlan(await weekLoadInput('rest', rest, true));
    // Nothing is stored before Akkoord, and declining keeps it that way.
    expect(await ProgramsRepo.getAll()).toEqual([programBefore]);
    expect(await PlannedSessionsRepo.getAll()).toEqual(rowsBefore);
    expect(plan.notes[0]).toMatch(/^Maakt de .* deze week zwaarder\.$/);
    expect(plan.lengths.length).toBeGreaterThan(0);

    const result = await applyHorizonPlanNow(plan);
    expect(['applied', 'unchanged']).toContain(result.status);
    const [programAfter] = await ProgramsRepo.getAll();
    expect(programAfter.skippedRestWeeks).toEqual([rest]);
    expect(programAfter.heldWeekDays).toEqual([{ week: rest, until: addDays(rest, 3) }]);

    // Done or past: the same length. Still open: what the proposal named.
    const rowsAfter = await PlannedSessionsRepo.getAll();
    const was = await minutesOf(rowsBefore, programBefore);
    const now = await minutesOf(rowsAfter, programAfter);
    const week = rowsAfter.filter((s) => s.scheduledDate >= rest && s.scheduledDate <= addDays(rest, 6));
    for (const s of week.filter((x) => x.scheduledDate < addDays(rest, 3))) expect(now.get(s.id)).toBe(was.get(s.id));
    const changed = week.filter((s) => s.scheduledDate >= addDays(rest, 3) && was.get(s.id) !== now.get(s.id));
    expect(changed.length).toBe(plan.lengths.filter((l) => l.includes('minuten')).length);

    // The planning run after it finds nothing left to do.
    const again = await syncProgramHorizon();
    expect([again.added, again.swapped, again.removed]).toEqual([0, 0, 0]);
    expect(result.status === 'applied' || result.status === 'unchanged' ? result.restore.program : undefined).toEqual(programBefore);

    // Undo puts the program back as well.
    await undoPlanChangeNow(noticeOf(plan, result));
    expect(await ProgramsRepo.getAll()).toEqual([programBefore]);
  });

  it('what you pinned yourself keeps its length, and undo gives the row back', async () => {
    const lock = { by: 'user' as const, at: '2026-10-21T08:00:00.000Z' };
    const [program] = await ProgramsRepo.getAll();
    const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    const longRun = (await PlannedSessionsRepo.getAll()).find((s) => s.scheduledDate >= addDays(rest, 3) && s.scheduledDate <= addDays(rest, 6) && s.status !== 'skipped' && templates.get(s.templateId)!.type !== 'recovery' && templates.get(s.templateId)!.weeklyProgression)!;
    const mine = { ...longRun, lock };
    await PlannedSessionsRepo.put(mine);
    const minutes = resolveVariantDuration(templates.get(mine.templateId)!, 'full', mine.scheduledDate, program);

    const input = await weekLoadInput('rest', rest, true);
    expect(input.pinMinutes).toEqual([{ id: mine.id, minutes }]);
    const plan = await computeHorizonPlan(input);
    expect(plan.proposal.changes.some((i) => i.plannedSessionId === mine.id)).toBe(false);
    expect(plan.notes.some((n) => n.includes('zette je zelf vast'))).toBe(true);
    const result = await applyHorizonPlanNow(plan);
    const after = (await PlannedSessionsRepo.getAll()).find((s) => s.id === mine.id)!;
    expect(after).toEqual({ ...mine, plannedMinutes: minutes });
    await undoPlanChangeNow(noticeOf(plan, result));
    expect((await PlannedSessionsRepo.getAll()).find((s) => s.id === mine.id)).toEqual(mine);
  });

  it('a programme that changed in the meantime: nothing happens', async () => {
    const plan = await computeHorizonPlan(await weekLoadInput('rest', rest, true));
    const [program] = await ProgramsRepo.getAll();
    await ProgramsRepo.put({ ...program, repeatedWeeks: ['2020-01-06'] });
    expect((await applyHorizonPlanNow(plan)).status).toBe('stale');
    expect((await ProgramsRepo.getAll())[0].skippedRestWeeks).toBeUndefined();
  });

  it('a past week: no proposal but the sentence', async () => {
    vi.setSystemTime(new Date(`${addDays(rest, 8)}T08:00:00`));
    await expect(weekLoadInput('rest', rest, true)).rejects.toThrow();
  });

  it('the held days travel along in the backup; an old backup without the field stays ordinary', async () => {
    const plan = await computeHorizonPlan(await weekLoadInput('rest', rest, true));
    await applyHorizonPlanNow(plan);
    const envelope = await buildBackupEnvelope();
    const back = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(envelope)));
    expect(back.program?.heldWeekDays).toEqual([{ week: rest, until: addDays(rest, 3) }]);
    const old = JSON.parse(JSON.stringify(envelope));
    delete old.payload.program.heldWeekDays;
    delete old.payload.program.skippedRestWeeks;
    expect(normalizeBackupToCurrentModel(old).program?.heldWeekDays).toBeUndefined();
  });
});
