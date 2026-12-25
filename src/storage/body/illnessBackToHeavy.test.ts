// After "Ik ben weer beter" the app names the first day for something heavy. No planning run puts a heavy training before
// it, and what gets shorter stands in the proposal. Replayed from a clean plan, with a cold and with fever.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { IllnessKind } from '../../models/illness';
import { isHeavySession, planIllnessChange, recoveryRamp, type IllnessChange, type IllnessPlan } from '../../engine/body/illness';
import { lengthsAfterIllness } from '../../engine/body/illnessLengths';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { plannedMinutesOf } from '../../engine/planning/substitutions';
import type { StartGoalKind } from '../../engine/week/weekShape';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays } from '../../utils/dates';
import { runBootMigrations } from '../core/bootMigrations';
import { PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, SettingsRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan } from '../planning/horizonPlan';
import { writePlanChange } from '../week/planChangeWrite';

const TODAY = '2026-12-24';
const at = (day: string, time = '08:00:00') => vi.setSystemTime(new Date(`${day}T${time}`));

async function open() {
  await primePlanningRegisters();
  const result = await syncProgramHorizon();
  await primePlanningRegisters();
  return result;
}

async function start(kind: StartGoalKind, answers: Partial<StartAnswers>): Promise<void> {
  const setup = buildFirstPlan({ ...defaultAnswers(kind), beginner: false, daysPerWeek: 5, ...answers }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  const plan = await computeHorizonPlan({
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals,
    settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  });
  expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
  for (let i = 0; i < 3; i++) await open();
}



beforeEach(async () => { vi.useFakeTimers({ toFake: ['Date'] }); at(TODAY); await wipeAllData(); await runBootMigrations({ build: 'test' }); await primePlanningRegisters(); });
afterEach(() => vi.useRealTimers());

const FIVE = { race: '10k' as const, goalDate: '2027-03-06' };
const FOUR: Partial<StartAnswers> = { ...FIVE, daysPerWeek: 4, allowedDays: [2, 4, 6, 7] };

async function answer(change: IllnessChange, day: string) {
  const [settings, sessions, templates, [program], goals] = await Promise.all([SettingsRepo.get(), PlannedSessionsRepo.getAll(), SessionTemplatesRepo.getAll(), ProgramsRepo.getAll(), TrainingGoalsRepo.getAll()]);
  const plan = planIllnessChange(change, settings.illnessEpisodes ?? [], sessions, templates, [], day, (episodes, proposal) =>
    lengthsAfterIllness({ settings, sessions, templates, logs: [], program, goals, today: day }, episodes, proposal))!;
  if (plan.proposal.changes.length > 0) expect(await writePlanChange(plan.proposal, { settings: { illnessEpisodes: plan.episodesAfter } })).not.toBe('stale');
  else await SettingsRepo.set({ illnessEpisodes: plan.episodesAfter });
  return plan;
}

async function minutes() {
  const [program] = await ProgramsRepo.getAll();
  const byId = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  return new Map((await PlannedSessionsRepo.getAll()).filter((s) => s.status !== 'skipped').map((s) => [s.id, { s, t: byId.get(s.templateId)!, min: plannedMinutesOf(s, byId.get(s.templateId)!, program) }]));
}

// What the proposal did not name: another day, another kind, something new or something gone. The sheet shows only what it
// names, so this stays empty.
type Rows = Awaited<ReturnType<typeof minutes>>;
function others(was: Rows, now: Rows, plan: IllnessPlan) {
  const gone = new Set(plan.proposal.changes.map((c) => c.plannedSessionId));
  const place = (x: ReturnType<Rows['get']>) => (x ? `${x.s.scheduledDate} ${x.t.id}` : 'none');
  return [...new Set([...was.keys(), ...now.keys()])].filter((id) => (gone.has(id) ? now.has(id) : place(was.get(id)) !== place(now.get(id))));
}

it.each<[string, Partial<StartAnswers>, IllnessKind, string, string]>([
  ['five days', FIVE, 'above_neck', '2026-12-26', '2026-12-30'],
  ['five days', FIVE, 'below_neck', '2026-12-24', '2026-12-28'],
  ['five days', FIVE, 'below_neck', '2026-12-26', '2026-12-27'],
  ['four days', FOUR, 'above_neck', '2026-12-24', '2026-12-28'],
  ['four days', FOUR, 'below_neck', '2026-12-24', '2026-12-28'],
])('%s a week, %s %s from %s to %s: nothing heavy before the day the app names, and every other length named', async (_name, answers, kind, from, end) => {
  await start('race', answers);
  at(from); await open();
  const well = await minutes();
  const report = await answer({ action: 'report', kind }, from);
  await open();
  expect(others(well, await minutes(), report)).toEqual([]);
  for (let day = from; day <= end; day = addDays(day, 1)) { at(day); await open(); }
  const before = await minutes();
  const plan = await answer({ action: 'recover' }, end);
  await open();
  const ramp = recoveryRamp((await SettingsRepo.get()).illnessEpisodes, end)!;
  const after = await minutes();
  const shorter = [...after].filter(([id, x]) => { const was = before.get(id); return !!was && x.t.type !== 'recovery' && was.min !== x.min; });
  // More than a few of one kind stand in one line, so the names count and not the lines.
  expect(shorter.map(([, x]) => x.t.name).filter((name) => !plan.lengths.some((l) => l.includes(name)))).toEqual([]);
  expect(others(before, after, plan)).toEqual([]);
  if (shorter.length > 0) expect(plan.changesPlanning).toBe(true);
  for (let day = end; day < ramp.heavyFrom; day = addDays(day, 1)) {
    at(day); await open();
    const early = [...(await minutes()).values()].filter((x) => x.s.scheduledDate >= end && x.s.scheduledDate < ramp.heavyFrom && isHeavySession(x.t));
    expect(early.map((x) => `${x.s.scheduledDate} ${x.t.id}`)).toEqual([]);
  }
}, 60000);
