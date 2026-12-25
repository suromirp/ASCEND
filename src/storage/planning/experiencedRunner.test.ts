import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, syncProgramHorizon, PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonPlan } from './horizonPlan';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { isStrengthTemplateId } from '../../engine/week/weekShape';
import { resolveEffectiveFullDuration } from '../../engine/planning/substitutions';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays } from '../../utils/dates';

// An experienced runner with a half marathon in 12 weeks and six days with strength gets three runs and three
// strength sessions, because the week pattern has three run templates. The start does not ask for running days or
// distance. This test holds that behaviour; the running grows to about 200 minutes in the heaviest week. Made-up
// profile.

const TODAY = '2026-12-03';
const RACE = '2027-02-21';
// The Monday of the first full week and that of the taper week with the race.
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

// Every full week up to the taper week, with the minutes that Week shows. Running is all but strength and recovery.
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

describe('experienced runner, half marathon over 12 weeks', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await runBootMigrations({ build: 'test-i245' });
    await primePlanningRegisters();
  });
  afterEach(() => vi.useRealTimers());

  it('six days with strength: every week three runs and three times strength, the proposal names them, and the running volume grows towards the race', async () => {
    const plan = await start(advancedRunner(6));
    const weeks = await fullWeeks();
    expect(weeks).toHaveLength(10);
    for (const [i, week] of weeks.entries()) {
      expect(week.filter((r) => r.run).length, `week ${i + 2} loopjes`).toBe(3);
      expect(week.filter((r) => r.strength).length, `week ${i + 2} kracht`).toBe(3);
      // The long run stays a run up to the race.
      expect(week.some((r) => r.id === 'tpl_long_run'), `week ${i + 2} lange duurloop`).toBe(true);
      expect(week.some((r) => HIKES.test(r.id)), `week ${i + 2} geen bergtocht`).toBe(false);
    }
    // The proposal says what comes: six trainings, with the three runs by name.
    const text = plan.notes.join(' ');
    expect(text).toContain('6 trainingen per week');
    for (const name of ['Rustige duurloop', 'Lange duurloop']) expect(text).toContain(name);

    // The plan grows from about 135 minutes of running, a little over 20 km at 6:00 per km, to at least 190 in the
    // heaviest week, with a long run of more than an hour and a half.
    const minutes = weeks.map(runMinutes);
    expect(minutes[0]).toBeGreaterThanOrEqual(120);
    expect(Math.max(...minutes)).toBeGreaterThanOrEqual(190);
    const longest = Math.max(...weeks.flat().filter((r) => r.id === 'tpl_long_run').map((r) => r.minutes));
    expect(longest).toBeGreaterThanOrEqual(100);
    // The race stands on the day of the goal.
    expect((await PlannedSessionsRepo.getAll()).some((s) => s.templateId === 'tpl_race' && s.scheduledDate === RACE)).toBe(true);
  });

  it('five days with strength: three runs and twice strength, closest to running four times and strength twice', async () => {
    await start(advancedRunner(5));
    for (const [i, week] of (await fullWeeks()).entries()) {
      expect(week.filter((r) => r.run).length, `week ${i + 2} loopjes`).toBe(3);
      expect(week.filter((r) => r.strength).length, `week ${i + 2} kracht`).toBe(2);
    }
  });
});
