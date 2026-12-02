import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from './bootMigrations';
import { wipeAllData, syncProgramHorizon, PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, SettingsRepo, StrengthProgramStrategiesRepo } from './database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput, type HorizonPlan } from './horizonPlan';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../engine/firstPlan';
import { isStrengthTemplateId } from '../engine/weekShape';
import { capsTemplate } from '../engine/sessionCap';
import { resolveEffectiveFullDuration, resolveVariantDuration, withDurationScope } from '../engine/substitutions';
import { previewProposal } from '../engine/proposalPreview';
import { primePlanningRegisters } from '../state/planningSync';
import { migrateSessionCap } from './migrations';
import { addDays } from '../utils/dates';

// I-256 en I-247 (testpersonen 1 december): wat je in de start kiest is een bovengrens en geldt. Vier keer kracht is
// vier, met Benen B; drie dagen zijn hoogstens drie trainingen; 30 minuten per training is hoogstens 30 minuten, en
// past je doel daar niet in, dan zegt het voorstel dat in één zin. Nagemaakte profielen.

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
  // Een tweede start die alleen een instelling verandert is 'unchanged' en bewaart die instelling wel.
  expect(['applied', 'unchanged']).toContain((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status);
  for (let i = 0; i < 2; i++) {
    await primePlanningRegisters();
    await syncProgramHorizon();
  }
  return plan;
}

// Per week de trainingen (zonder de rustwandeling), met de minuten zoals Week ze toont.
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

describe('I-256 en I-247: de keuzes uit de start gelden', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await runBootMigrations({ build: 'test-i256' });
    await primePlanningRegisters();
  });
  afterEach(() => vi.useRealTimers());

  it('I-256: Sterker worden met 4 keer kracht geeft vanaf week 1 vier keer kracht met Benen B, een blok van 4 en een tekst die 4 zegt', async () => {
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
    // Vier keer kracht is geen tekort: alleen de minuten mogen onder de richtlijn heten.
    expect(text).not.toMatch(/keer kracht[^.]*onder de richtlijn/);
    expect(text).not.toContain('kracht. Dat is onder de richtlijn');
  });

  it('I-247 (Lookout punt 1): het voorstel "Zo ziet je eerste week eruit" toont al de begrensde minuten, zoals Week na Akkoord', async () => {
    const input = await startInput({ ...defaultAnswers('stronger'), daysPerWeek: 4, strengthSessions: 4, beginner: false, sessionCap: 30 });
    const plan = await computeHorizonPlan(input);
    expect(plan.registers?.sessionCap).toBe(30);
    // Zoals ProposalSheet ze leest: de registers van het voorstel, niet de opgeslagen (daar is nog geen grens).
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

  it('I-247: 3 dagen en 30 minuten zijn hoogstens 3 trainingen per week en elke training hoogstens 30 minuten', async () => {
    await firstPlan({ ...defaultAnswers('fit'), daysPerWeek: 3, sessionCap: 30 });
    expect((await SettingsRepo.get()).sessionCap).toBe(30);
    for (const [i, week] of (await weeks()).entries()) {
      expect(week.length, `week ${i + 1}`).toBeLessThanOrEqual(3);
      for (const r of week.filter((x) => x.capped)) expect(r.minutes, `week ${i + 1} ${r.id}`).toBeLessThanOrEqual(30);
    }
  });

  it('I-247: zonder grens blijft het plan zoals het was, en een nieuwe start zonder grens haalt een oude weg', async () => {
    await firstPlan({ ...defaultAnswers('fit'), daysPerWeek: 3, sessionCap: 45 });
    await firstPlan({ ...defaultAnswers('fit'), daysPerWeek: 3 });
    expect((await SettingsRepo.get()).sessionCap).toBeUndefined();
  });

  it('I-247: te weinig tijd voor het doel zegt het voorstel in één zin, en kort alleen in wat geen wedstrijd of test is', async () => {
    const plan = await firstPlan({ ...defaultAnswers('race'), race: '5k', goalDate: '2027-02-14', daysPerWeek: 3, strength: false, sessionCap: 30 });
    const lines = plan.notes.filter((n) => n.startsWith('Je doel vraagt trainingen tot'));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^Je doel vraagt trainingen tot \d+ minuten \(.+\); met 30 minuten per training blijft het plan daaronder, en dat maakt je doel lastiger te halen\.$/);
    for (const week of await weeks()) for (const r of week.filter((x) => x.capped)) expect(r.minutes).toBeLessThanOrEqual(30);
  });

  it('I-247: zonder grens geen zin over tijd', async () => {
    const plan = await firstPlan({ ...defaultAnswers('race'), race: '5k', goalDate: '2027-02-14', daysPerWeek: 3, strength: false });
    expect(plan.notes.join(' ')).not.toContain('minuten per training');
  });

  it('een oude back-up zonder grens, of met een onbekende waarde, importeert zonder grens', () => {
    expect(migrateSessionCap(45)).toEqual({ value: 45, skipped: 0 });
    expect(migrateSessionCap(40)).toEqual({ skipped: 1 });
    expect(migrateSessionCap('30')).toEqual({ skipped: 1 });
  });
});
