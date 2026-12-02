import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from './bootMigrations';
import { wipeAllData, syncProgramHorizon, PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, SettingsRepo } from './database';
import { plannedMinutesOf, withDurationScope } from '../engine/substitutions';
import { previewProposal } from '../engine/proposalPreview';
import { BEGINNER_LADDER } from '../data/beginnerLadder';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';
import { buildFirstPlan, defaultAnswers, startSteps, type StartAnswers } from '../engine/firstPlan';
import { CALM_HARD_TEMPLATES, CALM_START_LINE, parseCalmStart } from '../engine/calmStart';
import { primePlanningRegisters } from '../state/planningSync';
import { migrateCalmStart } from './migrations';
import { addDays, mondayOfWeek } from '../utils/dates';

// I-242 (testrapporten 1 december): een beginner of terugkeerder met een doel kreeg in week 1 heuvelintervallen, een
// Testloop 5 km op dag 2 of 8 en een lange duurloop van 50 minuten. Invariant: wie in de start Ja zegt op de
// beginnersvraag, krijgt ook met een doel de eerste twee weken niets hards (geen intervallen, geen heuvelintervallen,
// geen tempoloop, geen testloop) en een lange duurloop van hoogstens 30 en 35 minuten. Wie Nee zegt houdt het gewone
// plan. Nagemaakte profielen.

const TODAY = '2026-12-01';
const START = '2026-11-30';

async function firstPlan(answers: StartAnswers): Promise<void> {
  const setup = buildFirstPlan(answers, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  const input: HorizonChangeInput = {
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created',
    program: setup.program, goals: setup.goals,
    settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
  };
  // Zoals de app: na Akkoord volgen de registers de bewaarde instellingen (HorizonDeps.prime).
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

describe('I-242: de rustige instap met een doel', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await runBootMigrations({ build: 'test-i242' });
    await primePlanningRegisters();
  });
  afterEach(() => vi.useRealTimers());

  it('de beginnersvraag komt ook bij een wedstrijd en een tocht, niet als je geschiedenis het al zegt', () => {
    expect(startSteps('race')).toContain('beginner');
    expect(startSteps('trek')).toContain('beginner');
    expect(startSteps('race', false, true)).not.toContain('beginner');
    expect(startSteps('race', true)).not.toContain('beginner');
  });

  for (const [race, goalDate] of [['5k', '2027-02-14'], ['10k', '2027-02-14'], ['half', '2027-02-28']] as const) {
    it(`${race} met Ja: twee weken niets hards, de lange duurloop hoogstens 30 en 35 minuten`, async () => {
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

  it('een 5 km binnen twee weken: ook in de afbouw en de dag na de race de lange duurloop hoogstens 35 minuten (Warden M3)', async () => {
    await firstPlan({ ...defaultAnswers('race'), race: '5k', goalDate: '2026-12-12', daysPerWeek: 4, beginner: true });
    const rows = await firstTwoWeeks();
    expect(rows.some((r) => r.date === '2026-12-12' && r.id === 'tpl_race')).toBe(true);
    const long = rows.filter((r) => r.id === 'tpl_long_run');
    expect(long.length).toBeGreaterThan(0);
    for (const r of long) expect(r.minutes, r.date).toBeLessThanOrEqual(r.date < addDays(START, 7) ? 30 : 35);
    expect(rows.filter((r) => CALM_HARD_TEMPLATES.has(r.id))).toEqual([]);
  });

  it('een wedstrijd met Nee houdt het gewone plan: de testloop in week 2', async () => {
    await firstPlan({ ...defaultAnswers('race'), race: '5k', goalDate: '2027-02-14', daysPerWeek: 4, beginner: false });
    expect((await SettingsRepo.get()).calmStart).toBeUndefined();
    expect((await firstTwoWeeks()).some((r) => r.id === 'tpl_test_run')).toBe(true);
  });

  it('een tocht met Ja: geen heuvelintervallen in de eerste twee weken; na de instap komen ze terug', async () => {
    await firstPlan({ ...defaultAnswers('trek'), goalDate: '2027-07-25', beginner: true });
    expect((await firstTwoWeeks()).filter((r) => CALM_HARD_TEMPLATES.has(r.id))).toEqual([]);
    const later = (await PlannedSessionsRepo.getAll()).filter((s) => s.scheduledDate >= addDays(START, 14) && s.scheduledDate < addDays(START, 42));
    expect(later.some((s) => CALM_HARD_TEMPLATES.has(s.templateId))).toBe(true);
  });

  // I-264 (Lookout, 1 december): na de instap sprong de lange duurloop van 35 naar 70 minuten in week 3, en kracht
  // bleef 75 minuten in de rustige weken. Invariant: zonder log groeit de lange duurloop na de instap hoogstens één stap
  // van 10 procent per week (op 5 minuten, minstens 5 erbij, docs/beslissingen/2026-11-15-beginner-tien-procent.md),
  // en kracht volgt in de rustige weken de minuten van de beginnersladder (docs/beslissingen/2026-12-02-rustige-instap-opbouw.md).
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
    it(`I-264 ${race}: na de instap groeit de lange duurloop per week, geen sprong naar het plan`, async () => {
      await firstPlan({ ...defaultAnswers('race'), race, goalDate, daysPerWeek: 4, beginner: true });
      const weeks = [...(await minutesByWeek((id) => id === 'tpl_long_run'))].filter(([w]) => w < addDays(START, 7 * 10));
      expect(weeks.length).toBeGreaterThan(5);
      // Elke week één stap vanaf 35; een lichtere week van het plan zet de ladder niet terug.
      let cap = 35;
      for (const [week, minutes] of weeks.filter(([w]) => w >= addDays(START, 14))) {
        cap = Math.max(Math.round((cap * 1.1) / 5) * 5, cap + 5);
        expect(minutes, week).toBeLessThanOrEqual(cap);
      }
      expect(weeks.find(([w]) => w === addDays(START, 14))?.[1]).toBe(40);
    });
  }

  it('I-264: kracht in de rustige weken hoogstens de minuten van de beginnersladder', async () => {
    await firstPlan({ ...defaultAnswers('race'), race: 'half', goalDate: '2027-04-25', daysPerWeek: 4, beginner: true });
    const weeks = await minutesByWeek((_id, type) => type === 'strength');
    expect(weeks.get(START)).toBeLessThanOrEqual(BEGINNER_LADDER[0].strengthMinutes.value);
    expect(weeks.get(addDays(START, 7))).toBeLessThanOrEqual(BEGINNER_LADDER[1].strengthMinutes.value);
  });

  it('I-264: met Nee blijft kracht het gewone plan', async () => {
    await firstPlan({ ...defaultAnswers('race'), race: 'half', goalDate: '2027-04-25', daysPerWeek: 4, beginner: false });
    expect((await minutesByWeek((_id, type) => type === 'strength')).get(START)).toBeGreaterThan(BEGINNER_LADDER[1].strengthMinutes.value);
  });

  // I-290 (Lookout ronde 4): het blad "Zo ziet je eerste week eruit" noemde kracht 75 minuten, Week na Akkoord 35 en
  // 45. Invariant: elke nieuwe training die het blad met minuten noemt, staat na Akkoord met dezelfde minuten in Week.
  it('I-290: het voorstel noemt kracht zoals Week na Akkoord', async () => {
    const setup = buildFirstPlan({ ...defaultAnswers('race'), race: 'half', goalDate: '2027-04-25', daysPerWeek: 4, beginner: true }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
    const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
    const plan = await computeHorizonPlan({
      title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created',
      program: setup.program, goals: setup.goals,
      settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
      firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
    });
    const templates = await SessionTemplatesRepo.getAll();
    const stored = await PlannedSessionsRepo.getAll();
    // Zoals het blad (components/useHorizonChange.tsx): de items zijn de hele ronde, met de registers van het voorstel.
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

  it('het voorstel zegt het', () => {
    const plan = buildFirstPlan({ ...defaultAnswers('race'), race: '5k', goalDate: '2027-02-14', beginner: true }, [], TODAY);
    expect(plan.text.tail).toContain(CALM_START_LINE);
    // I-288: één zin, ook met kracht zoals Week die toont (35 en 45 minuten).
    expect(CALM_START_LINE).toContain(`kracht ${BEGINNER_LADDER[0].strengthMinutes.value} en ${BEGINNER_LADDER[1].strengthMinutes.value} minuten`);
    expect(CALM_START_LINE.split('. ').length).toBe(1);
    expect(buildFirstPlan({ ...defaultAnswers('race'), race: '5k', goalDate: '2027-02-14', beginner: false }, [], TODAY).settings.calmStart).toBeUndefined();
  });

  it('een back-up: alleen een echte maandag blijft over', () => {
    expect(parseCalmStart('2026-11-30')).toBe('2026-11-30');
    expect(parseCalmStart('2026-12-01')).toBeUndefined();
    expect(migrateCalmStart('2026-11-30')).toEqual({ value: '2026-11-30', skipped: 0 });
    expect(migrateCalmStart('morgen')).toEqual({ skipped: 1 });
  });
});
