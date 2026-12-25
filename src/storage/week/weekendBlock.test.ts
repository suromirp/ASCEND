import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, PlannedSessionsRepo, SessionTemplatesRepo, SettingsRepo, TrainingGoalsRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan } from '../planning/horizonPlan';
import { isWeekendBlockOn, isWeekendBlockPair, isLegHeavyTemplate, setWeekendBlock } from '../../engine/planning/scheduler';
import { addDays } from '../../utils/dates';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { TrainingGoal } from '../../models/goals';
import { primePlanningRegisters } from '../../state/planningSync';

// The weekend block, with the hills on Saturday and the long run on Sunday, is two heavy leg days in a row. The default
// stays as the program was made. Turning the setting off takes them apart, only through a proposal with Akkoord.

const TODAY = '2026-10-21';
const base = { why: 'Test.', explanation: 'Test.', trigger: 'availability_changed' as const, title: 'Weekendblok' };

function backToBack(rows: PlannedSession[], tpls: Map<string, SessionTemplate>, from: string, until: string): string[] {
  const live = rows.filter((s) => s.status !== 'skipped' && s.scheduledDate >= from && s.scheduledDate <= until);
  const out: string[] = [];
  for (const a of live) {
    const ta = tpls.get(a.templateId);
    if (!ta || !isLegHeavyTemplate(ta)) continue;
    for (const b of live) {
      const tb = tpls.get(b.templateId);
      if (tb && b.scheduledDate === addDays(a.scheduledDate, 1) && isWeekendBlockPair(ta, tb)) out.push(`${a.scheduledDate} ${a.templateId} + ${b.templateId}`);
    }
  }
  return out;
}

describe('Weekendblok', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-weekendblok', stepLimitMs: 120_000 });
    const g0 = (await TrainingGoalsRepo.getAll())[0];
    await TrainingGoalsRepo.put({ ...g0, status: 'active', targetDate: '2027-08-01' } as TrainingGoal);
  });
  afterEach(() => {
    setWeekendBlock(true);
    vi.useRealTimers();
  });

  it('off is a proposal: nothing changes before Akkoord, after that no more hills the day before the long endurance run', async () => {
    await syncProgramHorizon();
    const tpls = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    const until = addDays(TODAY, 8 * 7);
    const before = await PlannedSessionsRepo.getAll();
    expect(backToBack(before, tpls, TODAY, until).length).toBeGreaterThan(0);

    const plan = await computeHorizonPlan({ ...base, settings: { weekendBlock: false } });
    expect(plan.proposal.changes.length).toBeGreaterThan(0);
    // Nothing is stored and the switch is as it was.
    expect(JSON.stringify(await PlannedSessionsRepo.getAll())).toBe(JSON.stringify(before));
    expect((await SettingsRepo.get()).weekendBlock).toBeUndefined();
    expect(isWeekendBlockOn()).toBe(true);

    expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
    expect((await SettingsRepo.get()).weekendBlock).toBe(false);
    expect(isWeekendBlockOn()).toBe(false);
    const after = await PlannedSessionsRepo.getAll();
    expect(backToBack(after, tpls, TODAY, until)).toEqual([]);
    // A second run finds nothing left to do: Akkoord leaves a quiet state.
    const again = await syncProgramHorizon();
    expect([again.added, again.swapped, again.removed]).toEqual([0, 0, 0]);
  }, 60000);

  it('on (the standard) leaves the planning', async () => {
    await syncProgramHorizon();
    const plan = await computeHorizonPlan({ ...base, settings: { weekendBlock: true } });
    expect(plan.proposal.changes).toEqual([]);
  }, 60000);
});
