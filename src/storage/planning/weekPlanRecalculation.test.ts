// A recomputed prescription that leaves every planned row as it is gives no notice, no proposal and no line in the
// change log, though the prescription itself is updated. A real change, such as an added training, is still
// reported, without the recomputed content in its count. Only the engine is faked here. Made-up data.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.stubEnv('TZ', 'Europe/Amsterdam');
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, syncProgramHorizon, PlanChangeProposalsRepo, GoalEngineConfigRepo, SettingsRepo, TrainingGoalsRepo, TrainingPrescriptionsRepo } from '../core/database';
import { runWeeklyPrescriptionStep } from './weeklyPrescriptionStep';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { resolveHorizonZone } from '../../engine/planning/planningHorizon';
import { prescriptionSummary } from '../../engine/planning/changeImpact';
import type { TrainingGoal } from '../../models/goals';
import type { PlanChangeItem } from '../../models/planChange';
import type { TrainingPrescription } from '../../models/prescription';
import type * as engine from '../../engine/planning/weeklyPrescriptionEngine';

// Per opening a new pace for every planned run in the weeks far ahead, and optionally an extra training.
const fake = vi.hoisted(() => ({ pace: 0, extra: [] as unknown[] }));
vi.mock('../../engine/planning/weeklyPrescriptionEngine', async (original) => {
  const real = await original<typeof engine>();
  return {
    ...real,
    computeWeeklyPrescriptionPlan: (...args: Parameters<typeof real.computeWeeklyPrescriptionPlan>) => {
      const out = real.computeWeeklyPrescriptionPlan(...args);
      const planned = args[4];
      const asOf = args[12];
      const runs = planned.filter((s) => s.status !== 'skipped' && /run/.test(s.templateId) && resolveHorizonZone(s.weekStartDate, asOf) === 'forecast');
      const written = runs.map((s) => ({
        id: `presc_${s.id}_${fake.pace}`, plannedSessionId: s.id, role: 'base_endurance', generatedBy: ['engine/specialists/running.ts'], reason: 'nagemaakt',
        targetPaceRange: { min: { value: 330 + fake.pace, unit: 's/km' }, max: { value: 360 + fake.pace, unit: 's/km' } }, createdAt: new Date().toISOString(),
      }) as unknown as TrainingPrescription);
      const items: PlanChangeItem[] = written.map((p) => ({ plannedSessionId: p.plannedSessionId, action: 'replace', newPrescriptionId: p.id, reason: 'nagemaakt', generatedBy: p.generatedBy }));
      return { ...out, newTrainingPrescriptions: written, proposal: { ...out.proposal, changes: [...items, ...(fake.extra as PlanChangeItem[])] } };
    },
  };
});

const TODAY = '2026-12-02';
const req = (id: string, kind: string, amount: number, unit: string, scope: string, discipline?: string) => ({ id, kind, scope, target: { amount, unit }, ...(discipline ? { discipline } : {}) });

async function open(day: string) {
  vi.setSystemTime(new Date(`${day}T08:00:00`));
  await primePlanningRegisters();
  await syncProgramHorizon();
  const outcome = await runWeeklyPrescriptionStep(day);
  if (outcome.wrote) {
    await primePlanningRegisters();
    await syncProgramHorizon();
  }
  return outcome;
}

const weeklyLog = async () => (await PlanChangeProposalsRepo.getAll()).filter((p) => p.trigger === 'weekly_prescription_computed');

describe('a recalculation is not an adjusted planning', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    fake.pace = 0;
    fake.extra = [];
    await wipeAllData();
    // The same state as in `weeklyPrescriptionRepeat.test.ts`: the demo program, a race, a trek and room for a
    // second training on Saturday.
    await SettingsRepo.set({ marathonRaceType: 'half', marathonTargetDate: '2027-03-27' });
    await runBootMigrations({ seedProgram: true });
    const gr5 = (await TrainingGoalsRepo.getAll()).find((g) => g.id === 'obj_gr5')!;
    await TrainingGoalsRepo.put({
      ...gr5, status: 'active', targetDate: '2027-08-01', execution: 'stages',
      requirements: [req('q1', 'distance', 600, 'km', 'TOTAL_EVENT', 'hiking'), req('q2', 'elevationGain', 30000, 'm', 'TOTAL_EVENT'), req('q4', 'packWeight', 12, 'kg', 'SINGLE_EVENT')] as TrainingGoal['requirements'],
    });
    const config = await GoalEngineConfigRepo.get();
    await GoalEngineConfigRepo.set({ ...config, availability: { ...config.availability, dailyTimeBudget: { sat: { preferredMinutes: 240, softFlexMinutes: 30 } } } });
    await primePlanningRegisters();
    await syncProgramHorizon();
    await open(TODAY);
  });
  afterEach(() => vi.useRealTimers());

  it('new paces every week for 20 or more runs: no notice, no log line, but an updated prescription', async () => {
    const log = (await weeklyLog()).length;
    for (let week = 1; week <= 3; week++) {
      fake.pace = week * 5;
      const day = addDays(TODAY, 7 * week);
      const outcome = await open(day);
      const stored = (await TrainingPrescriptionsRepo.getAll()).filter((p) => p.id.endsWith(`_${fake.pace}`));
      expect(stored.length, day).toBeGreaterThanOrEqual(20);
      expect(outcome.kind, day).toBe('unchanged');
      expect(outcome.wrote, day).toBe(true);
    }
    expect((await weeklyLog()).length).toBe(log);
  });

  it('a real change is still reported, and the notice counts no recalculated content', async () => {
    fake.pace = 5;
    const day = addDays(TODAY, 7);
    // With room for a second training the run leaves a recovery run on this Saturday.
    const saturday = '2027-03-06';
    fake.extra = [{ action: 'add', newSessionDraft: { templateId: 'tpl_recovery_run', scheduledDate: saturday, weekStartDate: mondayOfWeek(saturday) }, reason: 'nagemaakt', generatedBy: ['engine/weeklyPrescriptionEngine.ts'] }];
    const outcome = await open(day);
    if (outcome.kind === 'unchanged') throw new Error('de toevoeging verdween (de ronde haalde hem weg)');
    expect(outcome.realChanges.map((c) => c.action)).toEqual(['add']);
    expect(prescriptionSummary(outcome.realChanges)).not.toMatch(/bijgesteld/);
  });
});
