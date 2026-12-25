import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, SettingsRepo, TrainingGoalsRepo, type AppSettings } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan } from '../planning/horizonPlan';
import { primePlanningRegisters } from '../../state/planningSync';
import { resolveVariantDuration, setFixedSessionMinutes, setStartBuild } from '../../engine/planning/substitutions';
import { directionChangeLines } from '../../engine/goals/directionChange';
import { ladderConsentPatch, beginnerLadderLinesOn } from '../../engine/forge/program/beginnerLadderOffer';
import { startBudgetsFor, yourWeek } from '../../engine/week/yourWeek';
import { BEGINNER_LADDER } from '../../data/beginnerLadder';
import type { DirectionId } from '../../data/directions';
import type { TrainingGoal } from '../../models/goals';
import type { PlannedSession } from '../../models/training';

// The ladder becomes the planning only with Akkoord. The user has the full programme, all goals archived and a
// beginner start on Ja.

const TODAY = '2026-10-26';
const rungs = BEGINNER_LADDER.map((w) => ({ strength: w.strengthMinutes.value, short: w.shortMinutes.value, long: w.longMinutes.value }));

async function setUp() {
  await seedIfEmpty();
  await runBootMigrations({ build: 'test-ladder', seedProgram: true });
  for (const g of await TrainingGoalsRepo.getAll()) await TrainingGoalsRepo.put({ ...g, status: 'archived' } as TrainingGoal);
  await SettingsRepo.set({ restDay: 1, beginnerStart: 'ja' });
  await syncProgramHorizon();
}

const input = (id: DirectionId, extra: Partial<AppSettings> = {}) => ({
  title: 'Richting', why: 'Test.', explanation: 'Test.', trigger: 'direction_changed' as const,
  settings: { direction: id, directionStart: TODAY, ...extra }, notes: directionChangeLines(id, {}),
});

const ladderChange = () => ({
  title: 'Je start wordt lichter', why: 'Test.', explanation: 'Test.', trigger: 'availability_changed' as const,
  settings: ladderConsentPatch, notes: beginnerLadderLinesOn({}, null, TODAY),
});

async function open() {
  return (await PlannedSessionsRepo.getAll()).filter((s) => s.scheduledDate >= TODAY && s.status !== 'skipped');
}
const sorted = async () => JSON.stringify((await PlannedSessionsRepo.getAll()).sort((a, b) => a.id.localeCompare(b.id)));

// The length as the app shows it, so with the registers from the storage.
async function lengths() {
  await primePlanningRegisters();
  const program = (await ProgramsRepo.getAll())[0];
  const byId = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  return (await open()).map((s) => ({ s, t: byId.get(s.templateId)!, minutes: s.plannedMinutes ?? resolveVariantDuration(byId.get(s.templateId)!, 'full', s.scheduledDate, program) }));
}
const weekOf = (s: PlannedSession) => Math.floor((Date.parse(s.scheduledDate) - Date.parse(TODAY)) / (7 * 86400000)) + 1;

describe('the ladder of very light in the planning', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await setUp();
  });
  afterEach(() => {
    vi.useRealTimers();
    setStartBuild('gewoon');
    setFixedSessionMinutes([]);
  });

  const cases = (['maintain', 'improve', 'stronger'] as const).flatMap((id) => ([3, 4, 6] as const).map((length) => [id, length] as const));
  it.each(cases)('%s with waves of %i weeks: the start follows the ladder, then the normal build', async (id, length) => {
    const waves = length === 4 ? {} : { waves: { length } };
    expect(['applied', 'unchanged']).toContain((await applyHorizonPlanNow(await computeHorizonPlan(input(id, { ...waves, ...ladderConsentPatch })))).status);
    expect((await SettingsRepo.get()).beginnerLadder).toBe('agreed');
    const startWeeks = Math.ceil(4 / length) * length;
    const rows = await lengths();
    const inStart = rows.filter((r) => weekOf(r.s) <= startWeeks);
    expect(inStart.some((r) => r.t.id === 'tpl_walk_jog_long'), id).toBe(true);
    for (const r of inStart) {
      const rung = rungs[Math.min(weekOf(r.s), rungs.length) - 1];
      const label = `${id} ${length} ${r.s.scheduledDate} ${r.t.id}`;
      if (r.t.id === 'tpl_walk_jog') expect(r.minutes, label).toBe(rung.short);
      if (r.t.id === 'tpl_walk_jog_long') expect(r.minutes, label).toBe(rung.long);
      if (r.t.type === 'strength' && weekOf(r.s) <= rungs.length) expect(r.minutes, label).toBeLessThanOrEqual(rung.strength);
      if (r.t.id === 'tpl_herstel') expect(r.minutes, label).toBeLessThanOrEqual(rung.short);
    }
    // In the first week no recovery walk is longer than the long walk, and no strength longer than its rung.
    const first = inStart.filter((r) => weekOf(r.s) === 1);
    const longWalk = first.find((r) => r.t.id === 'tpl_walk_jog_long')?.minutes ?? rungs[0].long;
    for (const r of first.filter((x) => x.t.id === 'tpl_herstel')) expect(r.minutes, id).toBeLessThanOrEqual(longWalk);
    for (const r of first.filter((x) => x.t.type === 'strength')) expect(r.minutes, id).toBeLessThanOrEqual(rungs[0].strength);
    expect(rungs[0].strength).toBeLessThan(75);
    // After the start the ordinary runs, without walk and jog.
    expect(rows.filter((r) => weekOf(r.s) > startWeeks && r.t.id.startsWith('tpl_walk_jog'))).toEqual([]);
    // The week budget in the start is what is planned.
    const program = (await ProgramsRepo.getAll())[0];
    const settings = await SettingsRepo.get();
    const plannedSessions = await PlannedSessionsRepo.getAll();
    const templates = await SessionTemplatesRepo.getAll();
    const budgets = startBudgetsFor({ plannedSessions, templates, program, settings, today: TODAY })!;
    expect(Object.keys(budgets).length, id).toBe(startWeeks);
    expect(budgets[TODAY], id).toBeGreaterThan(0);
    const week = yourWeek({ settings, goals: [], milestones: new Set(), logs: [], templates, plannedSessions, today: TODAY, startBudgets: budgets });
    expect(week?.budget.minutes, id).toBe(budgets[TODAY]);
  });

  it('Meer for strength in the start weeks: the proposal names for every new row the same number as Week after Akkoord', async () => {
    expect((await applyHorizonPlanNow(await computeHorizonPlan(input('maintain', ladderConsentPatch)))).status).toBe('applied');
    // Two free Fridays, as in a start with fewer days, so that Meer can add a training.
    for (const s of await PlannedSessionsRepo.getAll()) if (s.scheduledDate === '2026-10-30' || s.scheduledDate === '2026-11-06') await PlannedSessionsRepo.delete(s.id);
    await primePlanningRegisters();
    const known = new Set((await PlannedSessionsRepo.getAll()).map((s) => s.id));
    const plan = await computeHorizonPlan({
      title: 'Kracht: meer', why: 'Test.', explanation: 'Test.', trigger: 'availability_changed' as const,
      settings: { kindAmount: { strength: 'more' } }, notes: [],
    });
    const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    const adds = plan.proposal.changes.filter((c) => c.action === 'add' && c.newSessionDraft && templates.get(c.newSessionDraft.templateId)?.type === 'strength');
    const inStart = adds.filter((c) => c.newSessionDraft!.scheduledDate < '2026-11-09');
    expect(inStart.length, 'er komt in week 1 of 2 een extra kracht bij').toBeGreaterThan(0);
    expect((await applyHorizonPlanNow(plan)).status).toBe('applied');
    const rows = await lengths();
    for (const c of inStart) {
      const draft = c.newSessionDraft!;
      const row = rows.find((r) => !known.has(r.s.id) && r.s.scheduledDate === draft.scheduledDate && r.t.id === draft.templateId)!;
      expect(row, `${draft.scheduledDate} ${draft.templateId}`).toBeDefined();
      expect(c.plannedMinutes, `voorstel ${draft.scheduledDate}`).toBe(row.minutes);
      expect(row.minutes).toBeLessThanOrEqual(rungs[Math.min(weekOf(row.s), rungs.length) - 1].strength);
      // The row gets no fixed length, so it follows the ladder; the number in the proposal is only text.
      expect(row.s.plannedMinutes, `vaste lengte ${draft.scheduledDate}`).toBeUndefined();
    }
    // With the ordinary build instead of the ladder the new row moves along.
    const program = (await ProgramsRepo.getAll())[0];
    const added = rows.filter((r) => !known.has(r.s.id) && r.t.type === 'strength' && inStart.some((c) => c.newSessionDraft!.scheduledDate === r.s.scheduledDate));
    setStartBuild('gewoon');
    for (const r of added) expect(resolveVariantDuration(r.t, 'full', r.s.scheduledDate, program), r.s.scheduledDate).toBeGreaterThan(r.minutes);
    setStartBuild('ladder');
    for (const r of rows.filter((x) => x.t.type === 'strength' && weekOf(x.s) <= 2)) {
      expect(r.minutes, `${r.s.scheduledDate} ${r.t.id}`).toBeLessThanOrEqual(rungs[weekOf(r.s) - 1].strength);
    }
  });

  it('two rounds in a row give the same, and three openings too', async () => {
    expect((await applyHorizonPlanNow(await computeHorizonPlan(input('maintain', ladderConsentPatch)))).status).toBe('applied');
    await primePlanningRegisters();
    await syncProgramHorizon();
    const once = await sorted();
    for (let i = 0; i < 3; i++) {
      await runBootMigrations({ build: `opening-${i}` });
      await primePlanningRegisters();
      const sync = await syncProgramHorizon();
      expect(sync.repairs?.lines ?? []).toEqual([]);
      expect(await sorted()).toBe(once);
    }
  });

  it('a running start without Akkoord to the ladder stays as it was, also after openings', async () => {
    // A start on very light without the ladder: walk and jog of 20 and 30 minutes, strength as planned.
    expect((await applyHorizonPlanNow(await computeHorizonPlan(input('maintain', { beginnerBuild: 'licht' })))).status).toBe('applied');
    expect((await SettingsRepo.get()).beginnerLadder).toBeUndefined();
    const before = await sorted();
    const minutesBefore = (await lengths()).map((r) => `${r.s.id}:${r.minutes}`);
    expect((await lengths()).filter((r) => r.t.id === 'tpl_walk_jog_long').every((r) => r.minutes === 30)).toBe(true);
    for (let i = 0; i < 2; i++) {
      await primePlanningRegisters();
      await syncProgramHorizon();
    }
    const plan = await computeHorizonPlan(ladderChange());
    expect(plan.notes?.join(' ')).toMatch(/kracht 35 minuten/);
    expect(await sorted()).toBe(before);
    expect((await lengths()).map((r) => `${r.s.id}:${r.minutes}`)).toEqual(minutesBefore);
    expect((await SettingsRepo.get()).beginnerLadder).toBeUndefined();
    expect(['applied', 'unchanged']).toContain((await applyHorizonPlanNow(await computeHorizonPlan(ladderChange()))).status);
    expect((await SettingsRepo.get()).beginnerLadder).toBe('agreed');
    const firstWeek = (await lengths()).filter((r) => weekOf(r.s) === 1);
    expect(firstWeek.filter((r) => r.t.id === 'tpl_walk_jog_long').map((r) => r.minutes)).toEqual([rungs[0].long]);
    for (const r of firstWeek.filter((x) => x.t.type === 'strength')) expect(r.minutes).toBeLessThanOrEqual(rungs[0].strength);
  });

  it('a training you gave a length yourself keeps it', async () => {
    expect((await applyHorizonPlanNow(await computeHorizonPlan(input('maintain', ladderConsentPatch)))).status).toBe('applied');
    const strength = (await lengths()).find((r) => r.t.type === 'strength' && weekOf(r.s) === 1)!;
    await PlannedSessionsRepo.put({ ...strength.s, plannedMinutes: 70 });
    for (let i = 0; i < 2; i++) {
      await primePlanningRegisters();
      await syncProgramHorizon();
    }
    const after = (await lengths()).find((r) => r.s.id === strength.s.id)!;
    expect(after.s.scheduledDate).toBe(strength.s.scheduledDate);
    expect(after.minutes).toBe(70);
  });

  it('at Gewoon nothing changes', async () => {
    expect(['applied', 'unchanged']).toContain((await applyHorizonPlanNow(await computeHorizonPlan(input('maintain', { beginnerBuild: 'gewoon', beginnerLadder: 'agreed' })))).status);
    const rows = await lengths();
    expect(rows.filter((r) => r.t.id.startsWith('tpl_walk_jog'))).toEqual([]);
    const program = (await ProgramsRepo.getAll())[0];
    for (const r of rows.filter((x) => x.t.type === 'strength' && weekOf(x.s) === 1)) {
      setStartBuild('gewoon');
      expect(r.minutes).toBe(resolveVariantDuration(r.t, 'full', r.s.scheduledDate, program));
    }
  });
});
