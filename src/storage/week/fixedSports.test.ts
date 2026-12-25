import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, syncProgramHorizon, PlannedSessionsRepo, SessionTemplatesRepo, SettingsRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from '../planning/horizonPlan';
import { applyImportPlan, createImportPlan, createPreImportSnapshot } from '../integrations/backupApply';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { buildImportPreview } from '../integrations/backupPreview';
import { defaultActionsForMode, defaultPlanPolicyForMode } from '../integrations/backupMerge';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { isUntouchedFixed } from '../../engine/week/fixedSports';
import { buildFirstPlan, defaultAnswers } from '../../engine/planning/firstPlan';
import type { SportHandlingMap } from '../../engine/history/sportRole';

// A fixed day only enters your planning with Akkoord, and the rows travel along in the backup.
const TODAY = '2026-11-02';
const football: SportHandlingMap = { football: { role: 'fixed', fixed: [{ day: 2, minutes: 60, intensity: 'moderate' }, { day: 6, minutes: 90, intensity: 'high' }] } };

async function start() {
  await runBootMigrations({ build: 'test-fixed' });
  const setup = buildFirstPlan({ ...defaultAnswers('fit'), daysPerWeek: 4 }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType: _a, marathonTargetDate: _b, ...rest } = setup.settings;
  void _a; void _b;
  const input: HorizonChangeInput = {
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals, settings: rest,
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
  };
  expect((await applyHorizonPlanNow(await computeHorizonPlan(input))).status).toBe('applied');
  await syncProgramHorizon();
}

describe('fixed day through the proposal', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
  });
  afterEach(() => vi.useRealTimers());

  it('first the proposal, only with Akkoord the rows; after that the daily round changes nothing', async () => {
    await start();
    const before = await PlannedSessionsRepo.getAll();
    const plan = await computeHorizonPlan({ title: 'Voetbal vast', why: 'Test.', explanation: 'Test.', trigger: 'availability_changed', settings: { sportHandling: football } });
    expect(plan.proposal.changes.length).toBeGreaterThan(0);
    // Nothing is stored yet.
    expect(await PlannedSessionsRepo.getAll()).toEqual(before);
    expect((await SettingsRepo.get()).sportHandling).toBeUndefined();
    expect((await applyHorizonPlanNow(plan)).status).toBe('applied');
    const rows = (await PlannedSessionsRepo.getAll()).filter((s) => s.fixed);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((s) => s.lock?.by === 'user' && s.templateId === 'sport_football')).toBe(true);
    const again = await syncProgramHorizon();
    expect(again.repairs).toBeUndefined();
  });

  it('a fixed row travels along in the backup; a broken appointment drops out and the row stays', async () => {
    await start();
    await applyHorizonPlanNow(await computeHorizonPlan({ title: 'Voetbal vast', why: 'Test.', explanation: 'Test.', trigger: 'availability_changed', settings: { sportHandling: football } }));
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.plannedSessions?.filter((s) => s.fixed).length).toBeGreaterThan(0);
    envelope.payload.plannedSessions = envelope.payload.plannedSessions.map((s: { fixed?: unknown }) => (s.fixed ? { ...s, fixed: { sport: 'tennis', day: 9 } } : s));
    const broken = normalizeBackupToCurrentModel(envelope);
    expect(broken.plannedSessions?.some((s) => s.fixed)).toBe(false);
    expect(broken.plannedSessions?.length).toBe(back.plannedSessions?.length);
  });

  it('restoring with a sport that is not on Vaste dag here: the preview says so, the round only removes the open rows on their own day', async () => {
    await start();
    await applyHorizonPlanNow(await computeHorizonPlan({ title: 'Voetbal vast', why: 'Test.', explanation: 'Test.', trigger: 'availability_changed', settings: { sportHandling: football } }));
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    // In the backup you moved the appointment of next week to Wednesday yourself.
    let movedId = '';
    envelope.payload.plannedSessions = envelope.payload.plannedSessions.map((x: { id: string; fixed?: { day: number }; scheduledDate: string; status: string }) => {
      if (!movedId && x.fixed?.day === 2 && x.scheduledDate === '2026-11-10') { movedId = x.id; return { ...x, scheduledDate: '2026-11-11', status: 'moved' }; }
      return x;
    });
    expect(movedId).not.toBe('');
    // On this phone football only counts along.
    await SettingsRepo.set({ sportHandling: { football: { role: 'count' } } });
    const backup = normalizeBackupToCurrentModel(envelope);
    const selections = defaultActionsForMode('full_restore');
    const policy = defaultPlanPolicyForMode('full_restore');
    const preview = await buildImportPreview(backup, selections, policy);
    expect(preview.backupMeta.fixedSportNote).toContain('niet op Vaste dag');
    const snapshot = await createPreImportSnapshot();
    await applyImportPlan(backup, createImportPlan(backup, 'full_restore', selections, policy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id));
    expect((await SettingsRepo.get()).sportHandling).toEqual({ football: { role: 'count' } });
    const result = await syncProgramHorizon();
    const rows = (await PlannedSessionsRepo.getAll()).filter((x) => x.fixed && x.scheduledDate >= TODAY);
    expect(rows.filter(isUntouchedFixed)).toEqual([]);
    expect(rows.map((x) => x.id)).toEqual([movedId]);
    expect(result.repairs?.lines.some((l) => l.includes('vaste afspraak'))).toBe(true);
  });

  it('Hoeveel per soort: how long a round takes', async () => {
    await start();
    const t0 = performance.now();
    await syncProgramHorizon();
    const plain = performance.now() - t0;
    expect((await applyHorizonPlanNow(await computeHorizonPlan({ title: 'Meer', why: 'Test.', explanation: 'Test.', trigger: 'availability_changed', settings: { kindAmount: { easy: 'more', strength: 'less', hard: 'more' } } }))).status).not.toBe('failed');
    const t1 = performance.now();
    await syncProgramHorizon();
    const withAmounts = performance.now() - t1;
    expect(withAmounts).toBeLessThan(Math.max(5000, plain * 4));
  });
});
