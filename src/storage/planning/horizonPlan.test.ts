import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, PlannedSessionsRepo, TrainingGoalsRepo, SettingsRepo, SessionTemplatesRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';
import { previewProposal } from '../../engine/planning/proposalPreview';
import type { TrainingGoal } from '../../models/goals';
import { isRestTemplate, templateSport } from '../../engine/history/sports';
import { isHardSameDayAllowed, isLongRunThenLegsAllowed, setHardSameDayAllowed, withHardSameDay } from '../../engine/planning/scheduler';
import { addDays, daysBetween } from '../../utils/dates';

// Another goal date or "De lange zondag" becomes a proposal that says what goes or changes. Nothing changes before
// "Akkoord", and after it you get exactly what the proposal showed.

const TODAY = '2026-10-21';
const lock = { by: 'user' as const, at: '2026-10-21T08:00:00.000Z' };
const base = { why: 'Test.', explanation: 'Test.', trigger: 'goal_changed' as const };

async function goal(date: string): Promise<TrainingGoal> {
  const g0 = (await TrainingGoalsRepo.getAll())[0];
  const g = { ...g0, status: 'active', targetDate: date } as TrainingGoal;
  await TrainingGoalsRepo.put(g);
  return g;
}

describe('goal or planning setting as a proposal with Akkoord', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await seedIfEmpty();
    // A wide limit: on a busy machine a boot step may not go to the background and still write during the test.
    await runBootMigrations({ build: 'test-horizon-plan', stepLimitMs: 120_000 });
  });
  afterEach(() => vi.useRealTimers());

  it('an earlier goal date: the proposal names what lapses and what you pinned, nothing changes before Akkoord', async () => {
    const g = await goal('2027-08-01');
    await syncProgramHorizon();
    // The list comes in the order of random ids. A rest day is no training, so the plan rightly says nothing about it.
    const rest = new Set((await SessionTemplatesRepo.getAll()).filter(isRestTemplate).map((t) => t.id));
    const mine = (await PlannedSessionsRepo.getAll()).find((s) => s.scheduledDate > '2027-03-01' && s.status !== 'skipped' && !rest.has(s.templateId))!;
    await PlannedSessionsRepo.put({ ...mine, lock });
    const before = JSON.stringify(await PlannedSessionsRepo.getAll());

    const input: HorizonChangeInput = { ...base, title: 'Doeldatum', goals: [{ ...g, targetDate: '2027-01-15' }] };
    const plan = await computeHorizonPlan(input);
    expect(plan.counts.removed).toBeGreaterThan(20);
    expect(plan.proposal.changes.some((i) => i.plannedSessionId === mine.id)).toBe(false);
    expect(plan.notes.some((n) => n.includes('zette je zelf vast'))).toBe(true);
    expect(plan.proposal.consequences).toContain('vervallen');
    expect(JSON.stringify(await PlannedSessionsRepo.getAll())).toBe(before);
    expect((await TrainingGoalsRepo.getAll()).find((x) => x.id === g.id)?.targetDate).toBe('2027-08-01');

    // The preview shows the same as the run after "Akkoord".
    const templates = await SessionTemplatesRepo.getAll();
    const shown = previewProposal(plan.proposal.changes, JSON.parse(before), templates, (s) => s);
    const result = await applyHorizonPlanNow(plan);
    expect(result.status).toBe('applied');
    const after = await PlannedSessionsRepo.getAll();
    expect(after.find((s) => s.id === mine.id)).toBeTruthy();
    expect(after.filter((s) => s.scheduledDate >= '2027-01-15' && !s.lock)).toEqual([]);
    expect(shown.moves.filter((m) => m.action === 'remove').length).toBe(plan.counts.removed);
    // A second run finds nothing left to do.
    const again = await syncProgramHorizon();
    expect([again.added, again.swapped, again.removed]).toEqual([0, 0, 0]);
    if (!('before' in result)) throw new Error('niet toegepast');
    expect(result.before.length).toBeGreaterThan(20);
    // What undo puts back, read right before "Akkoord" wrote it.
    expect(result.restore.goals[0].targetDate).toBe('2027-08-01');
  });

  it('De lange zondag on Duurloop: mountain treks become long endurance runs, except the pinned ones, and only after Akkoord', async () => {
    await goal('2027-08-01');
    await syncProgramHorizon();
    const hikes = (await PlannedSessionsRepo.getAll()).filter((s) => s.templateId === 'tpl_mountain_hike' && s.scheduledDate >= TODAY);
    await PlannedSessionsRepo.put({ ...hikes[0], lock });
    const plan = await computeHorizonPlan({ ...base, trigger: 'availability_changed', title: 'De lange zondag', settings: { longSundaySession: 'run' } });
    expect(plan.counts.changed).toBeGreaterThanOrEqual(hikes.length - 1);
    expect(plan.proposal.changes.some((i) => i.plannedSessionId === hikes[0].id)).toBe(false);
    expect((await SettingsRepo.get()).longSundaySession).toBeUndefined();
    const result = await applyHorizonPlanNow(plan);
    expect('restore' in result && result.restore.settings).toEqual({ longSundaySession: undefined });
    expect((await SettingsRepo.get()).longSundaySession).toBe('run');
    const all = await PlannedSessionsRepo.getAll();
    expect(all.find((s) => s.id === hikes[0].id)?.templateId).toBe('tpl_mountain_hike');
    expect(all.filter((s) => s.templateId === 'tpl_mountain_hike' && s.scheduledDate >= TODAY).length).toBe(1);
  });

  it('if the planning has changed in the meantime, nothing happens', async () => {
    await goal('2027-08-01');
    await syncProgramHorizon();
    const plan = await computeHorizonPlan({ ...base, title: 'De lange zondag', settings: { longSundaySession: 'run' } });
    const hike = (await PlannedSessionsRepo.getAll()).find((s) => s.templateId === 'tpl_mountain_hike')!;
    await PlannedSessionsRepo.put({ ...hike, lock });
    expect((await applyHorizonPlanNow(plan)).status).toBe('stale');
    expect((await SettingsRepo.get()).longSundaySession).toBeUndefined();
  });

  it('Benen and a hard run: the preview calculates with the value of the proposal and puts the old one back', async () => {
    await goal('2027-08-01');
    await SettingsRepo.set({ hardSameDay: true });
    setHardSameDayAllowed(true);
    await syncProgramHorizon();
    try {
      const tpls = new Map((await SessionTemplatesRepo.getAll()).map((x) => [x.id, x]));
      const open = (await PlannedSessionsRepo.getAll()).filter((s) => s.scheduledDate >= TODAY && s.scheduledDate <= '2026-11-20' && s.status !== 'skipped' && !s.lock);
      const isRun = (s: { templateId: string }) => tpls.get(s.templateId) && templateSport(tpls.get(s.templateId)!) === 'running' && tpls.get(s.templateId)!.type !== 'recovery';
      // Sorted by date, so that the order of the search does not depend on the storage.
      const byDate = (a: { scheduledDate: string }, b: { scheduledDate: string }) => a.scheduledDate.localeCompare(b.scheduledDate);
      const runs = open.filter((s) => isRun(s) && s.templateId !== 'tpl_long_run').sort(byDate);
      const legsList = open.filter((s) => s.templateId === 'tpl_lower_a').sort(byDate);
      // Legs and a hard run on one day, as the setting allows: switching it off moves that, leaving it on does not.
      let shown = false;
      for (const run of runs) {
        for (const legs of legsList) {
          if (legs.scheduledDate === run.scheduledDate) continue;
          // On a full day the strength moves before the run (`sameDayFirst` in `weekValidator.ts`), never by a
          // random id, so this row has a fixed one.
          const moved = { ...legs, id: 'planned_0-benen', scheduledDate: run.scheduledDate };
          await PlannedSessionsRepo.delete(legs.id);
          await PlannedSessionsRepo.put(moved);
          const off = await computeHorizonPlan({ ...base, trigger: 'availability_changed', title: 'Benen en een zware loop', settings: { hardSameDay: false } });
          const on = await computeHorizonPlan({ ...base, trigger: 'availability_changed', title: 'Benen en een zware loop', settings: { hardSameDay: true } });
          await PlannedSessionsRepo.delete(moved.id);
          await PlannedSessionsRepo.put(legs);
          if (off.proposal.changes.some((i) => i.plannedSessionId === moved.id) && !on.proposal.changes.some((i) => i.plannedSessionId === moved.id)) shown = true;
          if (shown) break;
        }
        if (shown) break;
      }
      expect(shown).toBe(true);
      // The register is as it was before, and nothing is stored.
      expect(isHardSameDayAllowed()).toBe(true);
      expect((await SettingsRepo.get()).hardSameDay).toBe(true);
    } finally {
      setHardSameDayAllowed(false);
    }
  }, 30000);

  it('leg strength the day after the long endurance run: the preview calculates with the value of the proposal and keeps nothing', async () => {
    await goal('2027-08-01');
    // With the rest day on Thursday, the Monday after the long run is not free by itself.
    await SettingsRepo.set({ restDay: 4 });
    await syncProgramHorizon();
    const tpls = new Map((await SessionTemplatesRepo.getAll()).map((x) => [x.id, x]));
    const all = await PlannedSessionsRepo.getAll();
    const open = all.filter((s) => s.scheduledDate >= TODAY && s.scheduledDate <= '2026-12-20' && s.status !== 'skipped' && !s.lock);
    const byDate = (a: { scheduledDate: string }, b: { scheduledDate: string }) => a.scheduledDate.localeCompare(b.scheduledDate);
    const longs = open.filter((s) => s.templateId === 'tpl_long_run').sort(byDate);
    const legs = open.filter((s) => s.templateId === 'tpl_lower_a').sort(byDate);
    const heavy = (s: { templateId: string }) => tpls.get(s.templateId)?.baseStressProfile?.lowerBodyLoad === 'heavy';
    let shown = false;
    for (const long of longs) {
      const next = addDays(long.scheduledDate, 1);
      const legsRow = legs.find((l) => l.scheduledDate > next && daysBetween(next, l.scheduledDate) <= 6);
      if (!legsRow) continue;
      // The days around the long run are cleared, so that only this rule counts.
      const cleared = open.filter((o) => o.id !== long.id && o.id !== legsRow.id && (o.scheduledDate === next || (o.scheduledDate === addDays(long.scheduledDate, -1) && heavy(o))));
      for (const c of cleared) await PlannedSessionsRepo.delete(c.id);
      const moved = { ...legsRow, id: 'planned_0-benen', scheduledDate: next, weekStartDate: next };
      await PlannedSessionsRepo.delete(legsRow.id);
      await PlannedSessionsRepo.put(moved);
      const ask = (on: boolean) => computeHorizonPlan({ ...base, trigger: 'availability_changed', title: 'Beenkracht de dag na de lange duurloop', settings: { longRunThenLegs: on } });
      const off = await ask(false);
      const on = await ask(true);
      await PlannedSessionsRepo.delete(moved.id);
      await PlannedSessionsRepo.put(legsRow);
      for (const c of cleared) await PlannedSessionsRepo.put(c);
      const touches = (p: Awaited<ReturnType<typeof ask>>) => p.proposal.changes.some((i) => i.plannedSessionId === moved.id);
      if (touches(off) && !touches(on)) shown = true;
      if (shown) break;
    }
    expect(shown).toBe(true);
    expect(isLongRunThenLegsAllowed()).toBe(false);
    expect((await SettingsRepo.get()).longRunThenLegs).toBeUndefined();
  }, 30000);

  it('withHardSameDay applies for only one call', () => {
    setHardSameDayAllowed(false);
    expect(withHardSameDay(true, () => isHardSameDayAllowed())).toBe(true);
    expect(isHardSameDayAllowed()).toBe(false);
    expect(withHardSameDay(undefined, () => isHardSameDayAllowed())).toBe(false);
    expect(() => withHardSameDay(true, () => { throw new Error('x'); })).toThrow();
    expect(isHardSameDayAllowed()).toBe(false);
  });
});
