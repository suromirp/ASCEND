import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, syncProgramHorizon, PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, SettingsRepo, StrengthProgramStrategiesRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput, type HorizonPlan } from './horizonPlan';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { buildGoalDraft } from '../../engine/goals/goalDraft';
import { isStrengthTemplateId } from '../../engine/week/weekShape';
import { capsTemplate } from '../../engine/planning/sessionCap';
import { plannedMinutesOf, resolveEffectiveFullDuration, resolveVariantDuration, withDurationScope } from '../../engine/planning/substitutions';
import { previewProposal } from '../../engine/planning/proposalPreview';
import { primePlanningRegisters } from '../../state/planningSync';
import { migrateSessionCap } from '../core/migrations';
import { addDays } from '../../utils/dates';

// What you choose in the start is an upper bound: the number of strength sessions, the number of days and the
// minutes per training. When the goal does not fit within it, the proposal says so in one sentence. Made-up
// profiles.

const TODAY = '2026-12-01';
const START = '2026-11-30';
const WEEKS = 8;

async function startInput(answers: StartAnswers): Promise<HorizonChangeInput> {
  const setup = buildFirstPlan(answers, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  return {
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', notes: setup.lines,
    program: setup.program, goals: setup.goals,
    settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  };
}

async function firstPlan(answers: StartAnswers): Promise<HorizonPlan> {
  const plan = await computeHorizonPlan(await startInput(answers));
  // A second start that changes only a setting is `unchanged` and still stores that setting.
  expect(['applied', 'unchanged']).toContain((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status);
  for (let i = 0; i < 2; i++) {
    await primePlanningRegisters();
    await syncProgramHorizon();
  }
  return plan;
}

// The trainings per week without the rest walk, with the minutes that Week shows.
async function weeks(): Promise<{ id: string; minutes: number; capped: boolean }[][]> {
  const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  const program = (await ProgramsRepo.getAll())[0];
  const rows = (await PlannedSessionsRepo.getAll()).filter((s) => s.status !== 'skipped');
  return Array.from({ length: WEEKS }, (_, w) => {
    const from = addDays(START, w * 7);
    return rows
      .filter((s) => s.scheduledDate >= from && s.scheduledDate < addDays(from, 7) && templates.get(s.templateId)?.type !== 'recovery')
      .map((s) => {
        const t = templates.get(s.templateId)!;
        return { id: s.templateId, minutes: resolveEffectiveFullDuration(t, s.scheduledDate, program, s.plannedMinutes), capped: capsTemplate(t) };
      });
  });
}

describe('the choices from the start apply', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await runBootMigrations({ build: 'test-i256' });
    await primePlanningRegisters();
  });
  afterEach(() => vi.useRealTimers());

  it('Sterker worden with 4 times strength gives four times strength with Benen B from week 1, a block of 4 and a text that says 4', async () => {
    const plan = await firstPlan({ ...defaultAnswers('stronger'), daysPerWeek: 4, strengthSessions: 4 });
    for (const [i, week] of (await weeks()).entries()) {
      const strength = week.filter((r) => isStrengthTemplateId(r.id)).map((r) => r.id);
      expect(strength.length, `week ${i + 1}`).toBe(4);
      expect(strength, `week ${i + 1}`).toContain('tpl_lower_b');
    }
    const strategies = await StrengthProgramStrategiesRepo.getAll();
    expect(strategies.map((s) => s.sessionsPerWeek)).toEqual([4]);
    const text = plan.notes.join(' ');
    expect(text).toContain('4 keer kracht');
    expect(text).not.toContain('3 keer kracht');
    // Four strength sessions are no shortage; only the minutes may be called below the guideline.
    expect(text).not.toMatch(/keer kracht[^.]*onder de richtlijn/);
    expect(text).not.toContain('kracht. Dat is onder de richtlijn');
  });

  it('the proposal "Zo ziet je eerste week eruit" already shows the capped minutes, like Week after Akkoord', async () => {
    const input = await startInput({ ...defaultAnswers('stronger'), daysPerWeek: 4, strengthSessions: 4, beginner: false, sessionCap: 30 });
    const plan = await computeHorizonPlan(input);
    expect(plan.registers?.sessionCap).toBe(30);
    // As the proposal sheet reads them: the registers of the proposal and not the stored ones, which have no bound
    // yet.
    const templates = await SessionTemplatesRepo.getAll();
    const byId = new Map(templates.map((t) => [t.id, t]));
    const sessions = await PlannedSessionsRepo.getAll();
    const data = withDurationScope(plan.registers, () => previewProposal(plan.proposal.changes, sessions, templates));
    const shown = data.weeks.flatMap((w) => w.days.flatMap((d) => d.entries.filter((e) => e.type !== 'recovery' && capsTemplate(byId.get(e.templateId)!)).map((e) => ({ id: e.templateId,
      minutes: e.plannedMinutes ?? withDurationScope(plan.registers, () => resolveVariantDuration(byId.get(e.templateId)!, 'full', d.date, input.program)) }))));
    expect(shown.length).toBeGreaterThan(0);
    for (const r of shown) expect(r.minutes, r.id).toBeLessThanOrEqual(30);
    for (const m of data.moves.filter((x) => x.isNew && x.minutes !== undefined)) expect(m.minutes, m.name).toBeLessThanOrEqual(30);
  });

  it('every run of the first proposal has its minutes, the ones Week shows after Akkoord', async () => {
    const input = await startInput({ ...defaultAnswers('race'), race: '10k', goalDate: '2027-03-21', daysPerWeek: 4, beginner: false, running: 'short' });
    const plan = await computeHorizonPlan(input);
    const templates = await SessionTemplatesRepo.getAll();
    const data = withDurationScope(plan.registers, () => previewProposal(plan.proposal.changes, [], templates, undefined, undefined, plan.programAfter));
    const shown = data.moves.filter((m) => m.isNew && !m.rest).slice(0, 12);
    expect(shown.length).toBe(12);
    await applyHorizonPlanNow(plan);
    await primePlanningRegisters();
    const stored = await PlannedSessionsRepo.getAll();
    const program = (await ProgramsRepo.getAll())[0];
    for (const m of shown) {
      const row = stored.find((s) => s.scheduledDate === m.to && templates.find((t) => t.id === s.templateId)?.name === m.name)!;
      expect(m.minutes, `${m.name} ${m.to}`).toBe(plannedMinutesOf(row, templates.find((t) => t.id === row.templateId)!, program));
    }
  });

  it('3 days and 30 minutes are at most 3 trainings a week and every training at most 30 minutes', async () => {
    await firstPlan({ ...defaultAnswers('fit'), daysPerWeek: 3, sessionCap: 30 });
    expect((await SettingsRepo.get()).sessionCap).toBe(30);
    for (const [i, week] of (await weeks()).entries()) {
      expect(week.length, `week ${i + 1}`).toBeLessThanOrEqual(3);
      for (const r of week.filter((x) => x.capped)) expect(r.minutes, `week ${i + 1} ${r.id}`).toBeLessThanOrEqual(30);
    }
  });

  it('without a cap the plan stays as it was, and a new start without a cap removes an old one', async () => {
    await firstPlan({ ...defaultAnswers('fit'), daysPerWeek: 3, sessionCap: 45 });
    await firstPlan({ ...defaultAnswers('fit'), daysPerWeek: 3 });
    expect((await SettingsRepo.get()).sessionCap).toBeUndefined();
  });

  it('too little time for the goal the proposal says in one sentence, and only shortens what is not a race or test', async () => {
    const plan = await firstPlan({ ...defaultAnswers('race'), race: '5k', goalDate: '2027-02-14', daysPerWeek: 3, strength: false, sessionCap: 30 });
    const lines = plan.notes.filter((n) => n.startsWith('Je doel vraagt trainingen tot'));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^Je doel vraagt trainingen tot \d+ minuten \(.+\); met 30 minuten per training blijft het plan daaronder, en dat maakt je doel lastiger te halen\.$/);
    for (const week of await weeks()) for (const r of week.filter((x) => x.capped)) expect(r.minutes).toBeLessThanOrEqual(30);
  });

  it('getting stronger beside a race does not say that the goal asks longer training', async () => {
    await firstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: '2027-03-21', daysPerWeek: 4, sessionCap: 30 });
    const goal = buildGoalDraft({ id: 'strong', now: '', tile: 'stronger', details: {}, date: undefined, name: '', priority: 'verkenning', order: 1 });
    const plan = await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_created', goals: [goal] });
    expect(plan.notes.join(' ')).not.toContain('Je doel vraagt');
  });

  it('without a cap no sentence about time', async () => {
    const plan = await firstPlan({ ...defaultAnswers('race'), race: '5k', goalDate: '2027-02-14', daysPerWeek: 3, strength: false });
    expect(plan.notes.join(' ')).not.toContain('minuten per training');
  });

  it('an old backup without a cap, or with an unknown value, imports without a cap', () => {
    expect(migrateSessionCap(45)).toEqual({ value: 45, skipped: 0 });
    expect(migrateSessionCap(40)).toEqual({ skipped: 1 });
    expect(migrateSessionCap('30')).toEqual({ skipped: 1 });
  });
});
