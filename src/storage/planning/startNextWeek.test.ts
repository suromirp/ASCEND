import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, syncProgramHorizon, PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, SettingsRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan } from './horizonPlan';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { startSettingsPatch } from '../../engine/settings/startPlanSettings';
import { planMissed, resolveMissedSettings } from '../../engine/week/missedTraining';
import { addDays, isoWeekday, mondayOfWeek } from '../../utils/dates';

// A plan that begins next Monday: nothing stands on a day before it, only your own days get a training, and from that
// Monday on it is the plan you would have made on the day itself. Made-up data with fixed dates.

const MONDAY = '2026-11-09';
const at = (day: string) => vi.setSystemTime(new Date(`${day}T08:00:00`));

async function start(answers: StartAnswers, today: string) {
  at(today);
  await wipeAllData();
  await runBootMigrations({ build: 'test-start' });
  const setup = buildFirstPlan(answers, await SessionTemplatesRepo.getAll(), today);
  const plan = await computeHorizonPlan({
    title: setup.title, why: 'Volgt je antwoorden.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals, settings: startSettingsPatch(setup),
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  });
  if (!plan) throw new Error('no plan');
  expect((await applyHorizonPlanNow(plan)).status).toBe('applied');
  return { plan, setup };
}

const rows = async (from = '') => (await PlannedSessionsRepo.getAll())
  .filter((s) => s.scheduledDate >= from)
  .map((s) => `${s.scheduledDate} ${s.templateId} ${s.status} ${s.plannedMinutes ?? ''}`).sort();

const CASES: [string, StartAnswers][] = [
  ['fit', { ...defaultAnswers('fit'), daysPerWeek: 3, allowedDays: [1, 3, 5], strength: false, beginner: false }],
  ['fit, a beginner', { ...defaultAnswers('fit'), daysPerWeek: 3, allowedDays: [2, 4, 6], beginner: true }],
  ['stronger', { ...defaultAnswers('stronger'), daysPerWeek: 4, allowedDays: [1, 2, 4, 5], beginner: false }],
  ['a race, a beginner', { ...defaultAnswers('race'), race: '10k', goalDate: '2027-04-04', daysPerWeek: 3, allowedDays: [1, 3, 5], beginner: true, strength: false }],
  ['a race, running an hour', { ...defaultAnswers('race'), race: 'half', goalDate: '2027-04-04', daysPerWeek: 4, allowedDays: [2, 4, 6, 7], beginner: false, running: 'hour' }],
  ['a trek', { ...defaultAnswers('trek'), goalDate: '2027-07-05', daysPerWeek: 4, allowedDays: [], beginner: false }],
];

describe('a start next week', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  for (const [name, answers] of CASES) {
    for (const today of ['2026-11-02', '2026-11-05', '2026-11-08']) {
      it(`${name}, chosen on ${today}`, async () => {
        const { plan, setup } = await start({ ...answers, startOn: MONDAY }, today);
        expect(setup.program.startDate).toBe(MONDAY);
        expect(plan.proposal.changes.every((c) => !c.newSessionDraft || c.newSessionDraft.scheduledDate >= MONDAY)).toBe(true);
        const all = await PlannedSessionsRepo.getAll();
        expect(all.length).toBeGreaterThan(10);
        expect(all.map((s) => s.scheduledDate).sort()[0] >= MONDAY).toBe(true);
        if (answers.allowedDays.length > 0) {
          const elsewhere = all.filter((s) => !answers.allowedDays.includes(isoWeekday(s.scheduledDate)) && s.scheduledDate !== answers.goalDate);
          expect(elsewhere.map((s) => `${s.scheduledDate} ${s.templateId}`)).toEqual([]);
        }
        // Opening the app on the days before changes nothing, and nothing counts as missed.
        const first = await rows();
        for (let day = today; day <= MONDAY; day = addDays(day, 1)) {
          at(day);
          await syncProgramHorizon();
          expect((await rows()).filter((r) => first.includes(r)).length, day).toBe(first.length);
        }
        const missed = planMissed({
          plannedSessions: await PlannedSessionsRepo.getAll(), logs: [], templates: await SessionTemplatesRepo.getAll(), today: MONDAY,
          settings: resolveMissedSettings(await SettingsRepo.get()), memory: {}, programStart: (await ProgramsRepo.getAll())[0].startDate,
        });
        expect(missed).toEqual({ autoSkip: [] });
        // The same as a start on that Monday, for as far as both plans reach.
        const later = await rows();
        await start(answers, MONDAY);
        const own = await rows();
        const end = [later.at(-1)!, own.at(-1)!].map((r) => r.slice(0, 10)).sort()[0];
        const until = (list: string[]) => list.filter((r) => r.slice(0, 10) < mondayOfWeek(end));
        expect(until(later)).toEqual(until(own));
      });
    }
  }
});
