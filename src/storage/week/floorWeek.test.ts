import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { PlanChangeProposalsRepo, PlannedSessionsRepo, SessionTemplatesRepo, SettingsRepo, StrengthProgramStrategiesRepo, TrainingGoalsRepo, seedIfEmpty, syncProgramHorizon, wipeAllData } from '../core/database';
import { applyPlanChangeItems } from '../../engine/planning/proposalEngine';
import { hasRole } from '../../engine/planning/templateRoles';
import type { PlanChangeProposal } from '../../models/planChange';
import { planWeekReplan, undoWeekReplan, writeWeekReplan } from './weekReplan';
import { isFloorWeek, lapsedByFloor } from '../../engine/week/floorWeeks';
import { addDays } from '../../utils/dates';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { TrainingGoal } from '../../models/goals';

const TODAY = '2026-11-02';
const inWeek = (s: PlannedSession) => s.scheduledDate >= TODAY && s.scheduledDate <= addDays(TODAY, 6);
const rows = async () => (await PlannedSessionsRepo.getAll()).sort((a, b) => a.id.localeCompare(b.id));
const setClock = (time: string) => vi.setSystemTime(new Date(`${TODAY}T${time}`));

describe('a week with only what matters most, and the planning run after it', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    setClock('08:00:00');
    await wipeAllData();
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-floor' });
    const goal = (await TrainingGoalsRepo.getAll())[0];
    await TrainingGoalsRepo.put({ ...goal, status: 'active', targetDate: '2027-08-01' } as TrainingGoal);
    await syncProgramHorizon();
    await syncProgramHorizon();
  });
  afterEach(() => vi.useRealTimers());

  // A week that went back to what matters most, as the app wrote it until the proposal for your week took its place:
  // one accepted proposal `week_floor` that removes several trainings. Such weeks still stand in stored plans, and the
  // new proposal writes the same shape for one training (engine/week/lighterWeek.test.ts).
  function oldFloor(sessions: PlannedSession[], templates: SessionTemplate[], today: string, strength: number | undefined): { stays: PlannedSession[]; lapses: PlannedSession[]; proposal: PlanChangeProposal } {
    const byId = new Map(templates.map((t) => [t.id, t]));
    const week = sessions.filter((s) => inWeek(s) && s.status !== 'skipped' && byId.get(s.templateId) && byId.get(s.templateId)!.type !== 'recovery');
    const open = week.filter((s) => s.scheduledDate >= today).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.id.localeCompare(b.id));
    const isStrength = (s: PlannedSession) => byId.get(s.templateId)!.type === 'strength';
    const keep = strength ?? (week.filter(isStrength).length >= 3 ? 2 : 1);
    const kept = new Set(open.filter(isStrength).slice(0, keep).map((s) => s.id));
    const stays = open.filter((s) => kept.has(s.id) || hasRole(byId.get(s.templateId)!, 'long'));
    const lapses = open.filter((s) => !stays.includes(s));
    const proposal: PlanChangeProposal = {
      id: `floor-${today}`, trigger: 'week_floor', issue: 'x', alternatives: [], consequences: 'x', explanation: 'x', createdAt: `${TODAY}T08:00:00Z`,
      changes: lapses.map((s) => ({ plannedSessionId: s.id, action: 'remove' as const, fromDate: s.scheduledDate, toDate: s.scheduledDate, reason: 'x' })),
    };
    return { stays, lapses, proposal };
  }

  async function accept(floor: { floorStrength?: number } = { floorStrength: 1 }, today = TODAY): Promise<{ stays: string[]; lapses: string[] }> {
    const [sessions, templates] = await Promise.all([rows(), SessionTemplatesRepo.getAll()]);
    const plan = oldFloor(sessions, templates, today, floor.floorStrength);
    const proposal = plan.proposal;
    const lock = { by: 'proposal' as const, at: `${TODAY}T08:00:00Z`, proposalId: proposal.id };
    for (const s of applyPlanChangeItems(proposal.changes, sessions, undefined, lock).sessions) await PlannedSessionsRepo.put(s);
    await PlanChangeProposalsRepo.put({ ...proposal, resolution: 'accepted', resolvedAt: `${TODAY}T08:00:00Z` });
    return { stays: plan.stays.map((s) => s.id).sort(), lapses: plan.lapses.map((s) => s.id).sort() };
  }

  // Whatever opens the app again: nothing comes back and nothing moves in to fill the week.
  it.each([
    ['the standard plan', {}],
    ['with Meer strength and Meer running', { kindAmount: { strength: 'more', long: 'more', easy: 'more' } }],
  ])('three openings later the week still holds only that: %s', async (_name, settings) => {
    await SettingsRepo.set(settings as Parameters<typeof SettingsRepo.set>[0]);
    await syncProgramHorizon();
    const { stays, lapses } = await accept({});
    expect(lapses.length).toBeGreaterThan(1);
    const next = (all: PlannedSession[]) => all.filter((s) => !inWeek(s) && s.status !== 'skipped' && s.scheduledDate <= addDays(TODAY, 13)).length;
    for (let i = 0; i < 3; i++) {
      await syncProgramHorizon();
      const all = await rows();
      const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
      const open = all.filter((s) => inWeek(s) && s.status !== 'skipped' && templates.get(s.templateId)?.type !== 'recovery').map((s) => s.id).sort();
      expect(open).toEqual(stays);
      expect(all.filter((s) => lapses.includes(s.id) && s.status === 'skipped' && inWeek(s))).toHaveLength(lapses.length);
      expect(next(all)).toBeGreaterThan(0);
    }
  });

  it('with two strength trainings kept Meer strength still adds nothing', async () => {
    await SettingsRepo.set({ kindAmount: { strength: 'more' } });
    await syncProgramHorizon();
    const { stays } = await accept({ floorStrength: 2 });
    for (let i = 0; i < 2; i++) await syncProgramHorizon();
    const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    const all = await rows();
    expect(all.filter((s) => inWeek(s) && s.status !== 'skipped' && templates.get(s.templateId)?.type !== 'recovery').map((s) => s.id).sort()).toEqual(stays);
  });

  it('Week opnieuw plannen ends it: the rows are back and the week counts as an ordinary one', async () => {
    const { lapses } = await accept();
    expect(isFloorWeek(TODAY, await PlanChangeProposalsRepo.getAll(), await rows())).toBe(true);
    await writeWeekReplan((await planWeekReplan(TODAY))!);
    const all = await rows();
    expect(all.filter((s) => lapses.includes(s.id) && s.status === 'skipped')).toEqual([]);
    expect(isFloorWeek(TODAY, await PlanChangeProposalsRepo.getAll(), all)).toBe(false);
  });

  it('also when one of its days is already past; undo brings such a week back', async () => {
    const { lapses } = await accept();
    vi.setSystemTime(new Date(`${addDays(TODAY, 3)}T09:00:00`));
    await syncProgramHorizon();
    const floor = async () => isFloorWeek(TODAY, await PlanChangeProposalsRepo.getAll(), await rows());
    expect(await floor()).toBe(true);
    const written = await writeWeekReplan((await planWeekReplan(TODAY))!);
    expect((await rows()).some((s) => lapses.includes(s.id) && s.status === 'skipped')).toBe(true);
    expect(await floor()).toBe(false);
    // The day that was past keeps its word: it lapsed, you did not skip it.
    expect(lapsedByFloor(await PlanChangeProposalsRepo.getAll(), await rows()).length).toBeGreaterThan(0);
    await undoWeekReplan(written);
    expect(await floor()).toBe(true);
  });

  it('a first plan made in the evening starts tomorrow', async () => {
    const first = async (time: string) => {
      vi.setSystemTime(new Date(`${addDays(TODAY, 2)}T${time}`));
      for (const s of await rows()) await PlannedSessionsRepo.delete(s.id);
      await syncProgramHorizon();
      return (await rows()).filter((s) => s.scheduledDate === addDays(TODAY, 2)).length;
    };
    expect(await first('09:00:00')).toBeGreaterThan(0);
    expect(await first('21:30:00')).toBe(0);
  });

  async function withBlock() {
    const all = await SessionTemplatesRepo.getAll();
    const base = all.find((t) => t.id === 'tpl_lower_a')!;
    const ids = ['tpl_kb_blok1_2_1', 'tpl_kb_blok1_2_2', 'tpl_kb_blok1_2_3', 'tpl_kb_blok1_2_4'];
    for (const id of ids) await SessionTemplatesRepo.put({ ...base, id, name: `Blok ${id}`, defaultDayOfWeek: undefined });
    for (const old of await StrengthProgramStrategiesRepo.getAll()) await StrengthProgramStrategiesRepo.put({ ...old, status: 'completed' });
    await StrengthProgramStrategiesRepo.put({
      id: 'blok1', source: 'manual', startDate: '2026-11-01', sessionsPerWeek: 4, splitType: 'upper_lower', sessionTemplateIds: ids,
      status: 'active', createdAt: '2026-11-01T08:00:00.000Z', updatedAt: '2026-11-01T08:00:00.000Z',
    });
    const strength = new Set(all.filter((t) => t.type === 'strength').map((t) => t.id));
    for (const r of await rows()) if (inWeek(r) && strength.has(r.templateId)) await PlannedSessionsRepo.delete(r.id);
    for (let i = 0; i < ids.length; i++) await PlannedSessionsRepo.put({ id: `blok-${i}`, templateId: ids[i], scheduledDate: addDays(TODAY, i + 1), weekStartDate: TODAY, status: 'planned', order: 5 });
    return { strength, ids };
  }

  // Generated block trainings have no weekday, so the pattern does not bring them back.
  it.each([
    ['Monday', 0, 3],
    ['Wednesday, with the first day of the block past', 2, 2],
  ])('Week opnieuw plannen also brings back what lapsed of the block, on %s', async (_day, day, count) => {
    await withBlock();
    const { lapses } = await accept();
    const own = lapses.filter((id) => id.startsWith('blok-'));
    expect(own).toHaveLength(3);
    vi.setSystemTime(new Date(`${addDays(TODAY, day)}T09:00:00`));
    await syncProgramHorizon();
    const plan = (await planWeekReplan(TODAY))!;
    expect(plan.lapsedBack).toBe(true);
    await writeWeekReplan(plan);
    await syncProgramHorizon();
    const open = (await rows()).filter((s) => own.includes(s.id) && s.status !== 'skipped');
    expect(open.length).toBeGreaterThanOrEqual(count);
    expect(isFloorWeek(TODAY, await PlanChangeProposalsRepo.getAll(), await rows())).toBe(false);
  });

  it('a week where only block strength lapsed is an ordinary one again after Week opnieuw plannen', async () => {
    const { strength, ids } = await withBlock();
    for (const r of await rows()) if (inWeek(r) && !ids.includes(r.templateId) && !strength.has(r.templateId)) await PlannedSessionsRepo.put({ ...r, status: 'skipped', lock: { by: 'user', at: `${TODAY}T07:00:00Z` } });
    const { lapses } = await accept();
    expect(lapses.every((id) => id.startsWith('blok-'))).toBe(true);
    await writeWeekReplan((await planWeekReplan(TODAY))!);
    const all = await rows();
    expect(all.filter((s) => lapses.includes(s.id) && s.status === 'skipped')).toEqual([]);
    expect(isFloorWeek(TODAY, await PlanChangeProposalsRepo.getAll(), all)).toBe(false);
  });

  it('on the last evening nothing can return, and the proposal does not say so', async () => {
    await accept();
    vi.setSystemTime(new Date(`${addDays(TODAY, 6)}T21:30:00`));
    await syncProgramHorizon();
    expect((await planWeekReplan(TODAY))?.lapsedBack).toBe(false);
  });

  it('an active strength block does not fill the week again', async () => {
    const { strength, ids } = await withBlock();
    const { stays } = await accept();
    expect(stays.filter((id) => id.startsWith('blok-'))).toHaveLength(1);
    for (let i = 0; i < 2; i++) {
      await syncProgramHorizon();
      const open = (await rows()).filter((s) => inWeek(s) && s.status !== 'skipped' && (strength.has(s.templateId) || ids.includes(s.templateId)));
      expect(open.map((s) => s.id)).toEqual(stays.filter((id) => id.startsWith('blok-')));
    }
  });

  // Before a race the leg day swapped with an upper body day for the tempo run. That run lapses, and the proposal named
  // the days as they stood.
  it.each([['Monday morning', 0, '08:00:00'], ['Tuesday evening', 1, '21:00:00']])('in a race block every training stays on the day the proposal named: %s', async (_name, day, time) => {
    for (const g of await TrainingGoalsRepo.getAll()) await TrainingGoalsRepo.put({ ...g, status: 'paused' });
    const race = addDays(TODAY, 20);
    await TrainingGoalsRepo.put({
      id: 'race', kind: 'run_race', name: 'Tien', status: 'active', targetDate: race, priority: 'top', priorityChosen: true, order: 0, createdAt: 'x', updatedAt: 'x',
      requirements: [{ kind: 'distance', discipline: 'running', value: 10, distanceKm: 10 }, { kind: 'targetTime', discipline: 'running', distanceKm: 10, targetMinutes: 50 }],
      details: { distanceKm: 10, targetMinutes: 50, variant: '10k' },
    } as unknown as TrainingGoal);
    await syncProgramHorizon();
    await syncProgramHorizon();
    vi.setSystemTime(new Date(`${addDays(TODAY, day)}T${time}`));
    await syncProgramHorizon();
    expect((await rows()).filter((s) => inWeek(s) && s.raceBlock).length).toBe(2);
    const { lapses } = await accept({}, addDays(TODAY, day));
    expect((await rows()).filter((s) => lapses.includes(s.id)).map((s) => s.templateId)).toContain('tpl_tempo_run');
    const days = async () => (await rows()).filter(inWeek).map((s) => `${s.id} ${s.scheduledDate} ${s.status}`);
    const before = await days();
    for (let i = 0; i < 2; i++) await syncProgramHorizon();
    expect(await days()).toEqual(before);
  });

  it('in the evening Week opnieuw plannen and the planning run put nothing new on today', async () => {
    const today = (await rows()).filter((s) => s.scheduledDate === TODAY).map((s) => s.id);
    // Everything of today goes to later in the week, by hand.
    for (const s of (await rows()).filter((x) => today.includes(x.id))) await PlannedSessionsRepo.put({ ...s, scheduledDate: addDays(TODAY, 4), status: 'moved', movedFromDate: TODAY, lock: { by: 'user', at: `${TODAY}T08:00:00Z` } });
    const placed = (after: PlannedSession[] | undefined) => (after ?? []).filter((s) => s.scheduledDate === TODAY && s.status !== 'skipped').length;
    expect(placed((await planWeekReplan(TODAY))?.after)).toBeGreaterThan(0);
    setClock('21:30:00');
    const evening = await planWeekReplan(TODAY);
    expect(placed(evening?.after)).toBe(0);
    expect(evening?.fromTomorrow).toBe(true);
    await syncProgramHorizon();
    expect((await rows()).filter((s) => s.scheduledDate === TODAY && s.status !== 'skipped')).toEqual([]);
  });
});
