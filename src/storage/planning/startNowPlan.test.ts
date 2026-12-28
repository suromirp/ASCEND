import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { painSpotAdvice } from '../../engine/body/painProposal';
import { runNowFrom, startComplaint } from '../../engine/planning/startNow';
import { startSettingsPatch } from '../../engine/settings/startPlanSettings';
import { plannedMinutesOf } from '../../engine/planning/substitutions';
import { BODYWEIGHT_TEMPLATE_ID } from '../../engine/forge/exercises/noGym';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays, daysBetween } from '../../utils/dates';
import { runBootMigrations } from '../core/bootMigrations';
import { GoalMilestonesRepo, PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, SettingsRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan } from './horizonPlan';

// What the new questions of the start do with the plan itself, from the answer to the stored trainings. Made-up answers.
const MONDAY = '2027-01-11';
const at = (day: string) => vi.setSystemTime(new Date(`${day}T08:00:00`));

async function start(answers: Partial<StartAnswers>) {
  await wipeAllData();
  await runBootMigrations({ build: 'test-start' });
  await primePlanningRegisters();
  const setup = buildFirstPlan({ ...defaultAnswers(answers.goal), beginner: false, ...answers }, await SessionTemplatesRepo.getAll(), MONDAY, `${MONDAY}T08:00:00.000Z`);
  const plan = await computeHorizonPlan({
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals, settings: startSettingsPatch(setup),
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  });
  expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
  await open();
  return { setup, plan };
}
async function open() {
  await primePlanningRegisters();
  await syncProgramHorizon();
  await primePlanningRegisters();
}
async function rows() {
  const byId = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  const program = (await ProgramsRepo.getAll())[0];
  return (await PlannedSessionsRepo.getAll()).filter((s) => s.status !== 'skipped').sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))
    .map((s) => ({ date: s.scheduledDate, week: Math.floor(daysBetween(MONDAY, s.scheduledDate) / 7), tpl: s.templateId, type: byId.get(s.templateId)!.type, minutes: plannedMinutesOf(s, byId.get(s.templateId)!, program) }));
}

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); at(MONDAY); });
afterEach(() => vi.useRealTimers());

describe('strength at home', () => {
  it('plans your own weight in the place of the gym, and the runs stay', async () => {
    const same: Partial<StartAnswers> = { goal: 'race', race: '10k', goalDate: '2027-04-11', strength: true, daysPerWeek: 4, weekKm: 'to20', longestKm: 8, running: 'hour' };
    await start(same);
    const gym = await rows();
    const { setup } = await start({ ...same, strengthPlace: 'home' });
    const home = await rows();
    expect(setup.lines.join(' ')).toContain('Kracht doe je thuis met je eigen gewicht, tot en met 4 april');
    const strength = (list: typeof home) => list.filter((r) => r.type === 'strength' && r.week < 2);
    expect(strength(gym).length).toBeGreaterThan(0);
    expect(strength(gym).some((r) => r.tpl === BODYWEIGHT_TEMPLATE_ID)).toBe(false);
    expect(strength(home).map((r) => r.tpl)).toEqual(strength(gym).map(() => BODYWEIGHT_TEMPLATE_ID));
    const runs = (list: typeof home) => list.filter((r) => r.type !== 'strength' && r.week < 2).map((r) => `${r.date} ${r.tpl} ${r.minutes}`);
    expect(runs(home)).toEqual(runs(gym));
  });
});

describe('your longest run', () => {
  it('starts the long runs at your own kilometres, never far above them', async () => {
    let was = 0;
    for (const longestKm of [6, 8, 12, 18]) {
      const { setup } = await start({ goal: 'race', race: 'half', goalDate: '2027-05-30', strength: false, daysPerWeek: 4, weekKm: 'to30', longestKm, running: runNowFrom({ weekKm: 'to30', longestKm }) });
      const first = (await rows()).find((r) => r.tpl === 'tpl_long_run')!;
      expect(first.minutes, `${longestKm} km`).toBeLessThanOrEqual(longestKm * 6 * 1.15 + 5);
      expect(first.minutes, `${longestKm} km`).toBeGreaterThanOrEqual(was);
      was = first.minutes;
      expect(setup.settings.saidRaceTime).toBeUndefined();
    }
  }, 60_000);
});

describe('what hurts', () => {
  it('only promises a proposal that comes: the words of the plan are what the complaint does to it', async () => {
    const race: Partial<StartAnswers> = { goal: 'race', race: '10k', goalDate: '2027-04-11', strength: true, daysPerWeek: 4, weekKm: 'to20', longestKm: 8, running: 'hour' };
    const seen = new Set<boolean>();
    for (const pain of [{ spot: 'Knie', score: 5 }, { spot: 'Schouder', score: 5 }, { spot: 'Schouder', score: 8 }, { spot: 'Onderrug', score: 5 }] as const) for (const strengthPlace of ['gym', 'home'] as const) {
      const { plan } = await start({ ...race, strengthPlace, pain });
      const program = (await ProgramsRepo.getAll())[0];
      const comes = painSpotAdvice({ asOf: MONDAY, injuries: [{ ...startComplaint(pain, MONDAY)!, id: 'pain-1' }], logs: [], plannedSessions: await PlannedSessionsRepo.getAll(), templates: await SessionTemplatesRepo.getAll(), program, respondedIds: new Set(), illnessEpisodes: undefined }).length > 0;
      const said = plan.notes.join(' ');
      expect(said.includes('Hierna krijg je een voorstel'), `${pain.spot} ${pain.score} ${strengthPlace}`).toBe(comes);
      expect(said.includes('Je trainingen blijven zoals ze zijn'), `${pain.spot} ${pain.score} ${strengthPlace}`).toBe(!comes);
      seen.add(comes);
    }
    expect([...seen].sort()).toEqual([false, true]);
  }, 60_000);
});

describe('a beginner with strength at home', () => {
  it('reads nothing about the gym', async () => {
    const { setup } = await start({ goal: 'fit', beginner: true, strength: true, strengthPlace: 'home', daysPerWeek: 3 });
    const said = setup.lines.join(' ');
    expect(said).toContain('Kracht doe je thuis');
    expect(said).not.toMatch(/toestellen|dumbbells|stang|kracht tot \d+/);
  });
});

describe('a trek', () => {
  it('carries the day you chose, and the hikes grow toward it from what you hike now', async () => {
    const trek: Partial<StartAnswers> = { goal: 'trek', shelter: 'hut', goalDate: '2027-07-04', strength: false, daysPerWeek: 4 };
    const longest: Record<string, number> = {};
    for (const [name, more] of Object.entries({ easy: { trekDay: 'easy', trekDays: 3 }, hard: { trekDay: 'hard', trekDays: 6 } } as const)) {
      await start({ ...trek, ...more, hikeNow: 'to2' });
      const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.status === 'active')!;
      expect(goal.details?.days).toBe(more.trekDays);
      expect(goal.name).toBe('Tocht in de bergen');
      expect((await GoalMilestonesRepo.getAll()).some((m) => /gr5/i.test(m.title))).toBe(false);
      longest[name] = goal.details!.distanceKm! / goal.details!.days!;
    }
    expect(longest.hard).toBeGreaterThan(longest.easy);
    const step = async (goalDate: string, hikeNow: StartAnswers['hikeNow']) => (await start({ ...trek, goalDate, trekDay: 'normal', trekDays: 5, hikeNow })).setup.program.weekendStep;
    const hikes = async (hikeNow: StartAnswers['hikeNow']) => { await step('2027-04-12', hikeNow); return (await rows()).filter((r) => r.tpl === 'tpl_mountain_hike').map((r) => r.minutes); };
    const [short, long] = [await hikes('to2'), await hikes('more')];
    expect([short[0], long[0]]).toEqual([120, 120]);
    expect(Math.max(...long)).toBeGreaterThan(Math.max(...short));
    // A trek far away: the answer is too old by then, and it is not asked.
    expect((await step('2027-07-04', 'more'))?.longest).toBe(0);
  }, 60_000);
});

describe('a time', () => {
  it('is stored beside the plan and opening again keeps it; the trainings are the same without it', async () => {
    const race: Partial<StartAnswers> = { goal: 'race', race: '10k', goalDate: '2027-04-11', strength: false, daysPerWeek: 4, weekKm: 'to20', longestKm: 10, running: 'hour' };
    await start(race);
    const without = (await rows()).map((r) => `${r.date} ${r.tpl} ${r.minutes}`);
    await start({ ...race, recent: { km: 5, minutes: 27 } });
    expect((await rows()).map((r) => `${r.date} ${r.tpl} ${r.minutes}`)).toEqual(without);
    // The race itself then lasts as long as your goal, and the training before it stays.
    await start({ ...race, recent: { km: 5, minutes: 27 }, goalMinutes: 52 });
    const timed = (await rows()).map((r) => `${r.date} ${r.tpl} ${r.minutes}`);
    const day = timed.findIndex((r) => r.startsWith('2027-04-11'));
    expect(timed.slice(0, day)).toEqual(without.slice(0, day));
    expect(timed[day]).toBe('2027-04-11 tpl_race 52');
    at(addDays(MONDAY, 3));
    await open();
    expect((await SettingsRepo.get()).saidRaceTime).toEqual({ date: MONDAY, km: 5, minutes: 27 });
    expect((await TrainingGoalsRepo.getAll())[0].requirements).toContainEqual(expect.objectContaining({ kind: 'targetTime', target: { amount: 52, unit: 'min' } }));
  });
});
