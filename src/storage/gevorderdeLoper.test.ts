import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from './bootMigrations';
import { wipeAllData, syncProgramHorizon, PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo } from './database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonPlan } from './horizonPlan';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../engine/firstPlan';
import { isStrengthTemplateId } from '../engine/weekShape';
import { resolveEffectiveFullDuration } from '../engine/substitutions';
import { primePlanningRegisters } from '../state/planningSync';
import { addDays } from '../utils/dates';

// I-245 (testpersonen 1 december): "gevorderde loper krijgt geen plan voor zijn doel: 11 tot 28 km per week tegen 40
// tot 60 gevraagd, drie loopdagen tegen vier". Nagespeeld met een nagemaakt profiel: halve marathon over 12 weken,
// zes dagen, met kracht, geen beginner. Geen fout in de planner:
// - de start vraagt geen loopdagen en geen km per week; zes dagen met kracht is volgens het weekpatroon drie loopjes en
//   drie keer kracht (engine/weekShape.ts, het patroon heeft drie loopsjablonen), en het voorstel noemt ze per dag;
// - de 11 tot 28 km waren de eigen logs van de tester, op een versie van voor I-244 (bergtocht in plaats van de lange
//   duurloop in week 9 tot 11); het plan zelf groeit naar ongeveer 200 loopminuten in de zwaarste week.
// Deze test legt dat gedrag vast. Een vraag naar loopdagen of weekvolume in de start is een nieuw ontwerp, geen fix.

const TODAY = '2026-12-03';
const RACE = '2027-02-21';
// Eerste volle week (maandag) en de taperweek met de wedstrijd.
const FIRST_MONDAY = '2026-12-07';
const TAPER_MONDAY = '2027-02-15';
const HIKES = /tpl_mountain_hike|tpl_hike_day_one|tpl_ruck_walk/;

const advancedRunner = (daysPerWeek: number): StartAnswers => ({ ...defaultAnswers('race'), race: 'half', goalDate: RACE, beginner: false, daysPerWeek });

async function start(answers: StartAnswers): Promise<HorizonPlan> {
  const setup = buildFirstPlan(answers, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  const plan = await computeHorizonPlan({
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', notes: setup.lines,
    program: setup.program, goals: setup.goals,
    settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  });
  expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
  for (let i = 0; i < 2; i++) {
    await primePlanningRegisters();
    await syncProgramHorizon();
  }
  return plan;
}

interface Row { id: string; date: string; minutes: number; run: boolean; strength: boolean }

// Elke volle week tot de taperweek, met de minuten zoals Week ze toont. Lopen is alles behalve kracht en herstel.
async function fullWeeks(): Promise<Row[][]> {
  const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  const program = (await ProgramsRepo.getAll())[0];
  const rows: Row[] = (await PlannedSessionsRepo.getAll())
    .filter((s) => s.status !== 'skipped')
    .map((s) => {
      const t = templates.get(s.templateId)!;
      const strength = isStrengthTemplateId(t.id);
      return { id: t.id, date: s.scheduledDate, minutes: resolveEffectiveFullDuration(t, s.scheduledDate, program, s.plannedMinutes), strength, run: !strength && t.type !== 'recovery' };
    });
  const weeks: Row[][] = [];
  for (let from = FIRST_MONDAY; from < TAPER_MONDAY; from = addDays(from, 7)) {
    weeks.push(rows.filter((r) => r.date >= from && r.date < addDays(from, 7)));
  }
  return weeks;
}

const runMinutes = (week: Row[]) => week.filter((r) => r.run).reduce((sum, r) => sum + r.minutes, 0);

describe('I-245: gevorderde loper, halve marathon over 12 weken', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await runBootMigrations({ build: 'test-i245' });
    await primePlanningRegisters();
  });
  afterEach(() => vi.useRealTimers());

  it('zes dagen met kracht: elke week drie loopjes en drie keer kracht, het voorstel noemt ze, en het loopvolume groeit naar de wedstrijd', async () => {
    const plan = await start(advancedRunner(6));
    const weeks = await fullWeeks();
    expect(weeks).toHaveLength(10);
    for (const [i, week] of weeks.entries()) {
      expect(week.filter((r) => r.run).length, `week ${i + 2} loopjes`).toBe(3);
      expect(week.filter((r) => r.strength).length, `week ${i + 2} kracht`).toBe(3);
      // De lange duurloop blijft een loop tot de wedstrijd (I-244).
      expect(week.some((r) => r.id === 'tpl_long_run'), `week ${i + 2} lange duurloop`).toBe(true);
      expect(week.some((r) => HIKES.test(r.id)), `week ${i + 2} geen bergtocht`).toBe(false);
    }
    // Het voorstel zegt wat er komt: zes trainingen, met de drie loopjes bij naam.
    const text = plan.notes.join(' ');
    expect(text).toContain('6 trainingen per week');
    for (const name of ['Rustige duurloop', 'Lange duurloop']) expect(text).toContain(name);

    // Het plan groeit: van ongeveer 135 loopminuten (ruim 20 km op 6:00 per km) naar minstens 190 in de zwaarste week,
    // met een lange duurloop van ruim anderhalf uur. Wat de tester als 11 tot 28 km noemde, was zijn eigen log.
    const minutes = weeks.map(runMinutes);
    expect(minutes[0]).toBeGreaterThanOrEqual(120);
    expect(Math.max(...minutes)).toBeGreaterThanOrEqual(190);
    const longest = Math.max(...weeks.flat().filter((r) => r.id === 'tpl_long_run').map((r) => r.minutes));
    expect(longest).toBeGreaterThanOrEqual(100);
    // De wedstrijd staat op de doeldag.
    expect((await PlannedSessionsRepo.getAll()).some((s) => s.templateId === 'tpl_race' && s.scheduledDate === RACE)).toBe(true);
  });

  it('vijf dagen met kracht: drie loopjes en twee keer kracht, het dichtst bij vier keer lopen en twee keer kracht', async () => {
    await start(advancedRunner(5));
    for (const [i, week] of (await fullWeeks()).entries()) {
      expect(week.filter((r) => r.run).length, `week ${i + 2} loopjes`).toBe(3);
      expect(week.filter((r) => r.strength).length, `week ${i + 2} kracht`).toBe(2);
    }
  });
});
