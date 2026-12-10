import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from './bootMigrations';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, PlannedSessionsRepo, SessionTemplatesRepo, SettingsRepo, TrainingGoalsRepo } from './database';
import { applyHorizonPlanNow, computeHorizonPlan } from './horizonPlan';
import { isWeekendBlockOn, isWeekendBlockPair, isLegHeavyTemplate, setWeekendBlock } from '../engine/scheduler';
import { addDays } from '../utils/dates';
import type { PlannedSession, SessionTemplate } from '../models/training';
import type { TrainingGoal } from '../models/goals';
import { primePlanningRegisters } from '../state/planningSync';

// I-375 (b): het weekendblok (heuvels op zaterdag, lange duurloop op zondag) zijn twee zware beendagen achter
// elkaar. De standaard blijft zoals het programma is gemaakt (golden A en C bewegen niet); de instelling
// Weekendblok uit haalt ze uit elkaar, alleen via een voorstel met Akkoord. Testdata is nagemaakt.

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

describe('Weekendblok (I-375)', () => {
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

  it('uit is een voorstel: niets verandert voor Akkoord, daarna geen heuvels meer de dag voor de lange duurloop', async () => {
    await syncProgramHorizon();
    const tpls = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    const until = addDays(TODAY, 8 * 7);
    const before = await PlannedSessionsRepo.getAll();
    expect(backToBack(before, tpls, TODAY, until).length).toBeGreaterThan(0);

    const plan = await computeHorizonPlan({ ...base, settings: { weekendBlock: false } });
    expect(plan.proposal.changes.length).toBeGreaterThan(0);
    // Niets bewaard en de schakelaar staat weer zoals hij was.
    expect(JSON.stringify(await PlannedSessionsRepo.getAll())).toBe(JSON.stringify(before));
    expect((await SettingsRepo.get()).weekendBlock).toBeUndefined();
    expect(isWeekendBlockOn()).toBe(true);

    expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
    expect((await SettingsRepo.get()).weekendBlock).toBe(false);
    expect(isWeekendBlockOn()).toBe(false);
    const after = await PlannedSessionsRepo.getAll();
    expect(backToBack(after, tpls, TODAY, until)).toEqual([]);
    // Een tweede ronde vindt niets meer te doen: Akkoord laat een rustige toestand achter.
    const again = await syncProgramHorizon();
    expect([again.added, again.swapped, again.removed]).toEqual([0, 0, 0]);
  }, 60000);

  it('aan (de standaard) laat de planning staan', async () => {
    await syncProgramHorizon();
    const plan = await computeHorizonPlan({ ...base, settings: { weekendBlock: true } });
    expect(plan.proposal.changes).toEqual([]);
  }, 60000);
});
