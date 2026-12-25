import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { PlannedSessionsRepo, ProgramsRepo, seedIfEmpty, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData } from '../core/database';
import { computeAdvice } from '../../engine/today/adviceEngine';
import { applyPlanChangeItems } from '../../engine/planning/proposalEngine';
import { raceForTest } from '../../engine/today/adviceTestDue';
import { buildFirstPlan, defaultAnswers } from '../../engine/planning/firstPlan';
import type { TrainingGoal } from '../../models/goals';
import type { SessionLog } from '../../models/training';
import { addDays, mondayOfWeek } from '../../utils/dates';

// A made-up runner with a 10 km ahead and no test yet. After Akkoord on TEST-DUE the planning rounds leave the test and
// the eased run where they are, and add no training to that week.
const START = '2026-10-21';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${START}T08:00:00`));
  await wipeAllData();
  await seedIfEmpty();
  await runBootMigrations({ build: 'test-due', stepLimitMs: 120_000, seedProgram: true });
  for (const g of await TrainingGoalsRepo.getAll()) await TrainingGoalsRepo.put({ ...g, status: 'archived' } as TrainingGoal);
  const race = buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: '2027-03-13' }, await SessionTemplatesRepo.getAll(), START, `${START}T08:00:00.000Z`).goals[0];
  await TrainingGoalsRepo.put({ ...race, id: 'goal-10k' });
  await SettingsRepo.set({ restDay: 1 });
  await syncProgramHorizon();
  await syncProgramHorizon();
});
afterEach(() => vi.useRealTimers());

const live = async () => (await PlannedSessionsRepo.getAll()).filter((s) => s.status !== 'skipped');

it('keeps the test and its week as agreed, whatever day the question comes', async () => {
  let asked = 0;
  let eased = 0;
  const start = await PlannedSessionsRepo.getAll();
  const goals = await TrainingGoalsRepo.getAll();
  const templates = await SessionTemplatesRepo.getAll();
  const program = (await ProgramsRepo.getAll())[0] ?? null;
  for (const days of [25, 28, 32, 37, 41]) {
    for (const s of await PlannedSessionsRepo.getAll()) await PlannedSessionsRepo.delete(s.id);
    for (const s of start) await PlannedSessionsRepo.put(s);
    for (const l of await SessionLogsRepo.getAll()) await SessionLogsRepo.delete(l.id);
    const today = addDays(START, days);
    vi.setSystemTime(new Date(`${today}T08:00:00`));
    await syncProgramHorizon();
    const planned = await PlannedSessionsRepo.getAll();
    // Every training so far is done, but the test was logged as an ordinary run without a distance.
    const logs = planned.filter((x) => x.scheduledDate < today).map((x): SessionLog => {
      const sport = templates.find((t) => t.id === x.templateId)!.type;
      const templateId = x.templateId === 'tpl_test_run' ? 'tpl_easy_run' : x.templateId;
      const measured = sport === 'strength' ? {} : { cardioData: { durationMinutes: 40, distanceKm: 6, source: 'manual' as const } };
      return { id: `log-${x.id}`, plannedSessionId: x.id, templateId, type: sport, completedDate: x.scheduledDate, completedAt: `${x.scheduledDate}T10:00:00Z`, variant: 'full', durationMinutes: 40, rpe: 5, source: 'manual', ...measured } as SessionLog;
    });
    const advice = computeAdvice({
      logs, plannedSessions: planned, templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: today, restDay: 1,
      testRace: raceForTest(goals, today),
    }).find((a) => a.ruleId === 'TEST-DUE');
    if (!advice) continue;
    asked++;
    if (advice.proposal!.changes.length > 1) eased++;
    const changes = advice.proposal!.changes;
    const next = applyPlanChangeItems(changes, planned, undefined, { by: 'proposal', at: `${today}T08:00:00.000Z` }).sessions;
    for (const l of logs) await SessionLogsRepo.put(l);
    for (const s of next) await PlannedSessionsRepo.put(s);
    const week = mondayOfWeek(changes[0].toDate!);
    const ofWeek = async () => (await live()).filter((s) => s.weekStartDate === week).map((s) => `${s.scheduledDate} ${s.templateId}`).sort();
    const agreed = await ofWeek();
    await syncProgramHorizon();
    await syncProgramHorizon();
    expect(await ofWeek(), today).toEqual(agreed);
  }
  expect(asked).toBeGreaterThan(0);
  expect(eased).toBeGreaterThan(0);
}, 60_000);
