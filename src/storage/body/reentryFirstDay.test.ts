import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, PlannedSessionsRepo, SessionTemplatesRepo, SessionLogsRepo, SettingsRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan } from '../planning/horizonPlan';
import { primePlanningRegisters } from '../../state/planningSync';
import { reentryFirstDay, reentryFirstDayItems, reentryNote, REENTRY_TITLE, REENTRY_WHY } from '../../engine/body/reentry';
import { addDays } from '../../utils/dates';

// The first day of a reentry is not recovery but the first light training, through the real planning round. Made-up
// user: the full program with its goal.

const START = '2026-11-16';

async function dayOf(date: string): Promise<string[]> {
  const logged = new Set((await SessionLogsRepo.getAll()).map((l) => l.plannedSessionId));
  return (await PlannedSessionsRepo.getAll())
    .filter((s) => s.scheduledDate === date && s.status !== 'skipped' && !logged.has(s.id))
    .map((s) => s.templateId)
    .sort();
}

describe('gentler return: the first day becomes a training, only with Akkoord', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${START}T08:00:00`));
    await wipeAllData();
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-reentry-first-day', seedProgram: true });
    await syncProgramHorizon();
  });
  afterEach(() => vi.useRealTimers());

  it('the swap is in the proposal, happens only after Akkoord and stays after a new round', async () => {
    const [planned, templates, logs] = await Promise.all([PlannedSessionsRepo.getAll(), SessionTemplatesRepo.getAll(), SessionLogsRepo.getAll()]);
    // The first day in the coming weeks with only recovery and a strength training or run after it.
    let first;
    for (let k = 0; k < 28 && !first; k++) first = reentryFirstDay({ from: addDays(START, k), until: addDays(START, k + 6) }, planned, logs, templates);
    expect(first).toBeDefined();
    const f = first!;
    vi.setSystemTime(new Date(`${f.date}T08:00:00`));
    const week = { from: f.date, until: addDays(f.date, 6), factor: 0.75 };
    const training = planned.find((s) => s.id === f.trainingId)!.templateId;
    const rest = planned.find((s) => s.id === f.restId)!.templateId;
    const before = JSON.stringify(await PlannedSessionsRepo.getAll());

    const plan = await computeHorizonPlan({
      title: REENTRY_TITLE, why: 'Rustiger instap na een pauze.', explanation: REENTRY_WHY, trigger: 'reentry_planned',
      settings: { reentryWeeks: [week] }, notes: [reentryNote(week, undefined, f)], startItems: reentryFirstDayItems(f),
    }, { prime: primePlanningRegisters });
    expect(plan.proposal.changes.some((c) => c.plannedSessionId === f.trainingId && c.toDate === f.date)).toBe(true);
    // Nothing changes before Akkoord.
    expect(JSON.stringify(await PlannedSessionsRepo.getAll())).toBe(before);
    expect((await SettingsRepo.get()).reentryWeeks).toBeUndefined();

    expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
    expect(await dayOf(f.date)).toContain(training);
    expect(await dayOf(f.date)).not.toContain(rest);
    expect(await dayOf(f.trainingDate)).toContain(rest);
    // A new round does not put it back.
    await syncProgramHorizon();
    expect(await dayOf(f.date)).toContain(training);
    expect(await dayOf(f.date)).not.toContain(rest);
  });
});
