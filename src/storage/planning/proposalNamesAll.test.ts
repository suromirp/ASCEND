import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import { isPlainWalk } from '../../engine/history/sports';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { buildFirstPlan, defaultAnswers } from '../../engine/planning/firstPlan';
import { listedUntil } from '../../engine/planning/changeImpact';
import { laterChanges } from '../../engine/planning/laterChanges';
import { previewProposal, type PreviewMove } from '../../engine/planning/proposalPreview';
import { plannedMinutesOf } from '../../engine/planning/substitutions';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays } from '../../utils/dates';
import { runBootMigrations } from '../core/bootMigrations';
import { PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, TrainingGoalsRepo, syncProgramHorizon, wipeAllData } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput, type HorizonPlan } from './horizonPlan';

// What Akkoord writes is what the proposal named, for every kind of change. Made-up profiles and dates.

const TODAY = '2027-01-04';
const day = (week: number, weekday = 7) => addDays(TODAY, 7 * (week - 1) + weekday - 1);

const race = (id: string, km: number, targetDate: string): TrainingGoal => ({
  id, name: `Loop ${id}`, kind: 'run_race', status: 'active', targetDate, createdAt: TODAY, updatedAt: TODAY,
  requirements: [{ id: `${id}-r`, kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: km, unit: 'km' }, discipline: 'running' }],
}) as TrainingGoal;

const trek = (id: string, targetDate: string): TrainingGoal => ({
  id, name: `Tocht ${id}`, kind: 'trek_hut', status: 'active', targetDate, createdAt: TODAY, updatedAt: TODAY, details: { days: 4 }, requirements: [],
}) as unknown as TrainingGoal;

// A walk counts too, because a training close to a race can become one.
const isTraining = (t: SessionTemplate | undefined) => !!t && (t.type !== 'recovery' || isPlainWalk(t));

async function minutesNow(): Promise<Map<string, { row: PlannedSession; minutes: number }>> {
  const byId = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  const program = (await ProgramsRepo.getAll())[0];
  return new Map((await PlannedSessionsRepo.getAll()).filter((s) => s.status !== 'skipped' && isTraining(byId.get(s.templateId)) && s.scheduledDate >= TODAY)
    .map((row) => [row.id, { row, minutes: plannedMinutesOf(row, byId.get(row.templateId)!, program) }]));
}
async function apply(input: Partial<HorizonChangeInput>): Promise<HorizonPlan> {
  const plan = await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_created', ...input } as HorizonChangeInput);
  const result = await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
  expect(result.status).toMatch(/^(applied|unchanged)$/);
  return plan;
}
async function start(raceType: 'half' | '10k', goalDate: string): Promise<void> {
  const setup = buildFirstPlan({ ...defaultAnswers('race'), race: raceType, goalDate, daysPerWeek: 5, beginner: false, running: 'long' }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  await apply({ program: setup.program, goals: setup.goals, settings: setup.settings, firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay } } as Partial<HorizonChangeInput>);
  await primePlanningRegisters();
  await syncProgramHorizon();
  await primePlanningRegisters();
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
  await wipeAllData();
  await runBootMigrations({ build: 'test' });
  await primePlanningRegisters();
});
afterEach(() => vi.useRealTimers());

describe('what Akkoord changes stands in the proposal', () => {
  const cases: [string, 'half' | '10k', string, (main: TrainingGoal) => Partial<HorizonChangeInput>][] = [
    ['a second race on the way', 'half', day(14), () => ({ goals: [race('b', 10, day(9))] })],
    ['a second race after the first', '10k', day(10), () => ({ goals: [race('b', 21.1, day(16))] })],
    ['a race close behind another', 'half', day(14), () => ({ goals: [race('b', 21.1, day(17))] })],
    ['a trek beside a race', 'half', day(14), () => ({ goals: [trek('b', day(24, 1))] })],
    ['a race that moves two weeks later', 'half', day(14), (main) => ({ trigger: 'goal_changed', goals: [{ ...main, targetDate: day(16) }] })],
    ['a race that comes three weeks earlier', 'half', day(16), (main) => ({ trigger: 'goal_changed', goals: [{ ...main, targetDate: day(13) }] })],
    ['a race that goes', 'half', day(14), (main) => ({ trigger: 'goal_changed', goals: [{ ...main, status: 'archived' }] })],
    ['less time per training', 'half', day(14), () => ({ trigger: 'availability_changed', settings: { sessionCap: 60 } })],
  ];
  for (const [name, raceType, goalDate, change] of cases) {
    it(name, async () => {
      await start(raceType, goalDate);
      const [before, stored, templates] = [await minutesNow(), await PlannedSessionsRepo.getAll(), await SessionTemplatesRepo.getAll()];
      const plan = await apply(change((await TrainingGoalsRepo.getAll())[0]));
      const after = await minutesNow();
      const nameOf = (id: string) => templates.find((t) => t.id === id)!.name;
      const program = (await ProgramsRepo.getAll())[0];
      const { moves } = previewProposal(plan.proposal.changes, stored, templates, (s) => s, undefined, program);
      const line = new Map(moves.map((m) => [m.sessionId, m]));
      // The rows one by one up to this day, and the text of the sheet after it.
      const until = listedUntil(plan.proposal.changes, TODAY);
      const isNear = (m: PreviewMove) => (m.from ?? m.to ?? '') <= until;
      const later = laterChanges(moves.filter((m) => !isNear(m)), 'Rustdag', true);
      const says = (m: PreviewMove, words: string) => isNear(m) || later.named.some((c) => c.name === m.name && c.lines.some((l) => l.includes(words)));
      let [types, daysOnly] = [0, 0];
      for (const [id, { row, minutes }] of before) {
        const now = after.get(id);
        const move = line.get(id);
        if (!now) expect(move && says(move, move.newRest ? 'wordt Rustdag' : 'vervalt'), `${row.scheduledDate} goes`).toBe(true);
        else if (now.row.templateId !== row.templateId) {
          types++;
          expect(move).toMatchObject({ name: nameOf(row.templateId), newName: nameOf(now.row.templateId) });
          expect(says(move!, `wordt ${nameOf(now.row.templateId)}`)).toBe(true);
        } else {
          if (now.minutes !== minutes && !(move && isNear(move) && move.minutes === now.minutes)) {
            expect(plan.lengths.some((l) => l.startsWith(nameOf(row.templateId))), `${row.scheduledDate} ${row.templateId} ${minutes} ${now.minutes}`).toBe(true);
          }
          if (move && !isNear(move) && now.row.scheduledDate !== row.scheduledDate) daysOnly++;
        }
        if (now && now.row.scheduledDate !== row.scheduledDate) expect(move).toMatchObject({ from: row.scheduledDate, to: now.row.scheduledDate });
      }
      if (daysOnly) expect(parseInt(later.counts, 10)).toBeGreaterThanOrEqual(daysOnly);
      for (const [id, { row }] of after) {
        if (before.has(id) || line.get(id)?.newName) continue;
        expect(moves.some((m) => m.action === 'add' && m.to === row.scheduledDate && m.name === nameOf(row.templateId) && says(m, 'komt erbij')), `${row.scheduledDate} ${row.templateId} comes`).toBe(true);
      }
      expect(types + plan.lengths.length).toBeGreaterThan(0);
    });
  }
});
