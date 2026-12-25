import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, syncProgramHorizon, PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, SettingsRepo } from '../core/database';
import { plannedMinutesOf, withDurationScope } from '../../engine/planning/substitutions';
import { previewProposal } from '../../engine/planning/proposalPreview';
import { BEGINNER_LADDER } from '../../data/beginnerLadder';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';
import { buildFirstPlan, defaultAnswers, startSteps, type StartAnswers } from '../../engine/planning/firstPlan';
import { CALM_HARD_TEMPLATES, parseCalmStart } from '../../engine/today/calmStart';
import { primePlanningRegisters } from '../../state/planningSync';
import { migrateCalmStart } from '../core/migrations';
import { addDays, mondayOfWeek } from '../../utils/dates';

// Whoever answers yes to the beginner's question gets nothing hard in the first two weeks, also with a goal, and a
// long run of at most 30 and 35 minutes. A no keeps the ordinary plan. New plans get the ladder of walking and jogging
// (raceLadder.test.ts, trekLadder.test.ts); here every plan is one from before it. Made-up profiles.

const TODAY = '2026-12-01';
const START = '2026-11-30';

async function firstPlan(answers: StartAnswers): Promise<void> {
  const setup = buildFirstPlan(answers, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  const input: HorizonChangeInput = {
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created',
    program: setup.program, goals: setup.goals,
    settings: { ...rest, calmLadder: undefined, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
  };
  // As in the app: after "Akkoord" the registers follow the stored settings.
  expect((await applyHorizonPlanNow(await computeHorizonPlan(input), { prime: primePlanningRegisters })).status).toBe('applied');
  for (let i = 0; i < 2; i++) {
    await primePlanningRegisters();
    await syncProgramHorizon();
  }
}

async function firstTwoWeeks(): Promise<{ date: string; id: string; minutes?: number }[]> {
  return (await PlannedSessionsRepo.getAll())
    .filter((s) => s.status !== 'skipped' && s.scheduledDate >= START && s.scheduledDate < addDays(START, 14))
    .map((s) => ({ date: s.scheduledDate, id: s.templateId, minutes: s.plannedMinutes }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

describe('the calm entry with a goal', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await runBootMigrations({ build: 'test-i242' });
    await primePlanningRegisters();
  });
  afterEach(() => vi.useRealTimers());

  it('the beginner question also comes for a race and a trek, not when your history already says it', () => {
    expect(startSteps('race')).toContain('beginner');
    expect(startSteps('trek')).toContain('beginner');
    expect(startSteps('race', false, true)).not.toContain('beginner');
    expect(startSteps('race', true)).not.toContain('beginner');
  });

  for (const [race, goalDate] of [['5k', '2027-02-14'], ['10k', '2027-02-14'], ['half', '2027-02-28']] as const) {
    it(`${race} with Ja: two weeks nothing hard, the long endurance run at most 30 and 35 minutes`, async () => {
      await firstPlan({ ...defaultAnswers('race'), race, goalDate, daysPerWeek: 4, beginner: true });
      expect((await SettingsRepo.get()).calmStart).toBe(START);
      const rows = await firstTwoWeeks();
      expect(rows.filter((r) => CALM_HARD_TEMPLATES.has(r.id))).toEqual([]);
      const long = rows.filter((r) => r.id === 'tpl_long_run');
      expect(long.length).toBe(2);
      expect(long[0].minutes).toBeLessThanOrEqual(30);
      expect(long[1].minutes).toBeLessThanOrEqual(35);
    });
  }

  it('a 5 km within two weeks: also in the taper and the day after the race the long endurance run at most 35 minutes', async () => {
    await firstPlan({ ...defaultAnswers('race'), race: '5k', goalDate: '2026-12-12', daysPerWeek: 4, beginner: true });
    const rows = await firstTwoWeeks();
    expect(rows.some((r) => r.date === '2026-12-12' && r.id === 'tpl_race')).toBe(true);
    const long = rows.filter((r) => r.id === 'tpl_long_run');
    expect(long.length).toBeGreaterThan(0);
    for (const r of long) expect(r.minutes, r.date).toBeLessThanOrEqual(r.date < addDays(START, 7) ? 30 : 35);
    expect(rows.filter((r) => CALM_HARD_TEMPLATES.has(r.id))).toEqual([]);
  });

  it('a race with Nee keeps the ordinary plan: the test run in week 2', async () => {
    await firstPlan({ ...defaultAnswers('race'), race: '5k', goalDate: '2027-02-14', daysPerWeek: 4, beginner: false });
    expect((await SettingsRepo.get()).calmStart).toBeUndefined();
    expect((await firstTwoWeeks()).some((r) => r.id === 'tpl_test_run')).toBe(true);
  });

  it('a trek with Ja: no hill intervals in the first two weeks; after the entry they come back', async () => {
    await firstPlan({ ...defaultAnswers('trek'), goalDate: '2027-07-25', beginner: true });
    expect((await firstTwoWeeks()).filter((r) => CALM_HARD_TEMPLATES.has(r.id))).toEqual([]);
    const later = (await PlannedSessionsRepo.getAll()).filter((s) => s.scheduledDate >= addDays(START, 14) && s.scheduledDate < addDays(START, 42));
    expect(later.some((s) => CALM_HARD_TEMPLATES.has(s.templateId))).toBe(true);
  });

  // Without a log the long run grows at most one step per week after the start: 10%, rounded to 5 minutes and at
  // least 5 minutes more. Strength follows the minutes of the beginner's ladder in the calm weeks.
  async function minutesByWeek(kind: (templateId: string, type: string) => boolean): Promise<Map<string, number>> {
    const templates = await SessionTemplatesRepo.getAll();
    const program = (await ProgramsRepo.getAll())[0];
    await primePlanningRegisters();
    const out = new Map<string, number>();
    for (const s of await PlannedSessionsRepo.getAll()) {
      const t = templates.find((x) => x.id === s.templateId);
      if (!t || s.status === 'skipped' || !kind(t.id, t.type) || s.scheduledDate < START) continue;
      const week = mondayOfWeek(s.scheduledDate);
      out.set(week, Math.max(out.get(week) ?? 0, plannedMinutesOf(s, t, program)));
    }
    return new Map([...out].sort(([a], [b]) => a.localeCompare(b)));
  }

  for (const [race, goalDate] of [['half', '2027-04-25'], ['full', '2027-06-27']] as const) {
    it(`${race}: after the entry the long endurance run grows per week, no jump to the plan`, async () => {
      await firstPlan({ ...defaultAnswers('race'), race, goalDate, daysPerWeek: 4, beginner: true });
      const weeks = [...(await minutesByWeek((id) => id === 'tpl_long_run'))].filter(([w]) => w < addDays(START, 7 * 10));
      expect(weeks.length).toBeGreaterThan(5);
      // One step per week from 35 on; a lighter week of the plan does not set the ladder back.
      let cap = 35;
      for (const [week, minutes] of weeks.filter(([w]) => w >= addDays(START, 14))) {
        cap = Math.max(Math.round((cap * 1.1) / 5) * 5, cap + 5);
        expect(minutes, week).toBeLessThanOrEqual(cap);
      }
      expect(weeks.find(([w]) => w === addDays(START, 14))?.[1]).toBe(40);
    });
  }

  it('strength in the calm weeks at most the minutes of the beginner ladder', async () => {
    await firstPlan({ ...defaultAnswers('race'), race: 'half', goalDate: '2027-04-25', daysPerWeek: 4, beginner: true });
    const weeks = await minutesByWeek((_id, type) => type === 'strength');
    expect(weeks.get(START)).toBeLessThanOrEqual(BEGINNER_LADDER[0].strengthMinutes.value);
    expect(weeks.get(addDays(START, 7))).toBeLessThanOrEqual(BEGINNER_LADDER[1].strengthMinutes.value);
  });

  it('with Nee strength stays the ordinary plan', async () => {
    await firstPlan({ ...defaultAnswers('race'), race: 'half', goalDate: '2027-04-25', daysPerWeek: 4, beginner: false });
    expect((await minutesByWeek((_id, type) => type === 'strength')).get(START)).toBeGreaterThan(BEGINNER_LADDER[1].strengthMinutes.value);
  });

  // Every new training that the sheet names with minutes stands in Week with the same minutes after "Akkoord".
  it('the proposal names strength the way Week does after Akkoord', async () => {
    const setup = buildFirstPlan({ ...defaultAnswers('race'), race: 'half', goalDate: '2027-04-25', daysPerWeek: 4, beginner: true }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
    const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
    const plan = await computeHorizonPlan({
      title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created',
      program: setup.program, goals: setup.goals,
      settings: { ...rest, calmLadder: undefined, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
      firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
    });
    const templates = await SessionTemplatesRepo.getAll();
    const stored = await PlannedSessionsRepo.getAll();
    // As the sheet does: the items are the whole run, with the registers of the proposal.
    const sheet = withDurationScope(plan.registers, () => previewProposal(plan.proposal.changes, stored, templates, (s) => s));
    const strengthNames = new Set(templates.filter((t) => t.type === 'strength').map((t) => t.name));
    const shown = sheet.moves.filter((m) => m.isNew && m.minutes !== undefined && strengthNames.has(m.name) && m.to! < addDays(START, 14));
    expect(shown.length).toBeGreaterThan(0);
    expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
    await primePlanningRegisters();
    await syncProgramHorizon();
    const program = (await ProgramsRepo.getAll())[0];
    const week = (await PlannedSessionsRepo.getAll()).filter((s) => s.status !== 'skipped');
    for (const m of shown) {
      const row = week.find((s) => s.scheduledDate === m.to && templates.find((t) => t.id === s.templateId)?.name === m.name);
      expect(row, `${m.name} ${m.to}`).toBeDefined();
      expect(m.minutes, `${m.name} ${m.to}`).toBe(plannedMinutesOf(row!, templates.find((t) => t.id === row!.templateId)!, program));
      expect(m.minutes).toBeLessThanOrEqual(m.to! < addDays(START, 7) ? BEGINNER_LADDER[0].strengthMinutes.value : BEGINNER_LADDER[1].strengthMinutes.value);
    }
  });

  it('No on the beginner question stores no calm start', () => {
    expect(buildFirstPlan({ ...defaultAnswers('race'), race: '5k', goalDate: '2027-02-14', beginner: false }, [], TODAY).settings.calmStart).toBeUndefined();
  });

  it('a backup: only a real Monday remains', () => {
    expect(parseCalmStart('2026-11-30')).toBe('2026-11-30');
    expect(parseCalmStart('2026-12-01')).toBeUndefined();
    expect(migrateCalmStart('2026-11-30')).toEqual({ value: '2026-11-30', skipped: 0 });
    expect(migrateCalmStart('morgen')).toEqual({ skipped: 1 });
  });
});
