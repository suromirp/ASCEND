// The prescription and the planning run may not undo each other. If the run turns or removes what the prescription
// adds, it comes back at every opening, with a notice each time for a plan that did not change. Made-up data only:
// the demo program, a race, a trek and room for two trainings on Saturday.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { runWeeklyPrescriptionStep, keptByPlanningRound } from './weeklyPrescriptionStep';
import {
  wipeAllData,
  syncProgramHorizon,
  SettingsRepo,
  TrainingGoalsRepo,
  SessionLogsRepo,
  PlannedSessionsRepo,
  PlanChangeProposalsRepo,
  GoalEngineConfigRepo,
} from '../core/database';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays } from '../../utils/dates';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { TrainingGoal } from '../../models/goals';
import type { PlanChangeItem } from '../../models/planChange';

const NOW = '2026-11-09T08:00:00';
const TODAY = '2026-11-09';

function fakeLog(i: number, daysAgo: number, templateId: string, type: SessionLog['type'], minutes: number, distanceKm?: number, elevationGainM?: number): SessionLog {
  const date = addDays(TODAY, -daysAgo);
  const data = { durationMinutes: minutes, distanceKm, elevationGainM, environment: 'outdoor' as const, source: 'manual' as const };
  return {
    id: `fake_log_${i}`, templateId, type, completedDate: date, completedAt: `${date}T18:00:00`, variant: 'full', durationMinutes: minutes, rpe: 6, source: 'manual',
    ...(type === 'hiking' ? { outdoorData: data } : { cardioData: data }),
  };
}

const req = (id: string, kind: string, amount: number, unit: string, scope: string, discipline?: string) =>
  ({ id, kind, scope, target: { amount, unit }, ...(discipline ? { discipline } : {}) });

// One opening of the app: the boot steps, the registers, the planning run and the prescription.
async function open(build: string) {
  await runBootMigrations({ build });
  await primePlanningRegisters();
  const sync = await syncProgramHorizon();
  const weekly = await runWeeklyPrescriptionStep();
  return { sync, weekly };
}

const rows = async () => (await PlannedSessionsRepo.getAll()).map((s) => JSON.stringify(s)).sort();

describe('opening after opening: no ping-pong between prescription and planning round', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(NOW));
    await wipeAllData();
    // A half marathon on a Saturday as the goal in between, and a trek as the main goal.
    await SettingsRepo.set({ marathonRaceType: 'half', marathonTargetDate: '2027-03-27' });
    await runBootMigrations({ seedProgram: true });
    const gr5 = (await TrainingGoalsRepo.getAll()).find((g) => g.id === 'obj_gr5')!;
    await TrainingGoalsRepo.put({
      ...gr5, status: 'active', targetDate: '2027-08-01', execution: 'stages',
      requirements: [
        req('q1', 'distance', 600, 'km', 'TOTAL_EVENT', 'hiking'), req('q2', 'elevationGain', 30000, 'm', 'TOTAL_EVENT'),
        req('q3', 'eventDays', 30, 'days', 'TOTAL_EVENT', 'hiking'), req('q4', 'packWeight', 12, 'kg', 'SINGLE_EVENT'),
        req('q5', 'consecutiveDays', 6, 'days', 'CONSECUTIVE_DAYS'),
      ] as TrainingGoal['requirements'],
    });
    // Saturday has a budget for a second training, so that the prescription puts one next to it.
    const config = await GoalEngineConfigRepo.get();
    await GoalEngineConfigRepo.set({ ...config, availability: { ...config.availability, dailyTimeBudget: { sat: { preferredMinutes: 240, softFlexMinutes: 30 } } } });
    for (const l of [
      fakeLog(1, 2, 'tpl_easy_run', 'cardio', 40, 6), fakeLog(2, 4, 'tpl_long_run', 'cardio', 75, 11), fakeLog(3, 9, 'tpl_easy_run', 'cardio', 35, 5.5),
      fakeLog(4, 12, 'tpl_bergconditie', 'hiking', 90, 9, 450), fakeLog(5, 16, 'tpl_easy_run', 'cardio', 45, 7), fakeLog(6, 19, 'tpl_long_run', 'cardio', 80, 12),
      fakeLog(7, 23, 'tpl_bergconditie', 'hiking', 100, 10, 520), fakeLog(8, 26, 'tpl_easy_run', 'cardio', 40, 6.5),
    ]) await SessionLogsRepo.put(l);
    // The first opening after the goals are set may still change the plan.
    await open('stand');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('three openings in a row: no notice, no card and the same planning', async () => {
    const logbook = (await PlanChangeProposalsRepo.getAll()).length;
    const first = await open('opening-1');
    const afterFirst = await rows();
    const second = await open('opening-2');
    const afterSecond = await rows();
    const third = await open('opening-3');
    const afterThird = await rows();
    for (const o of [first, second, third]) {
      expect(o.sync.repairs?.lines ?? []).toEqual([]);
      expect(o.weekly.kind).toBe('unchanged');
    }
    expect(afterSecond).toEqual(afterFirst);
    expect(afterThird).toEqual(afterFirst);
    expect((await PlanChangeProposalsRepo.getAll()).length).toBe(logbook);
  });

  it('Trap af never comes from the prescription or the round: only a proposal with Akkoord puts it down', async () => {
    // Walking down stairs is a hiking session without a fixed day. Without its exclusion it would be a candidate
    // for hiking and land in a week by itself.
    for (const build of ['opening-1', 'opening-2', 'opening-3']) {
      const o = await open(build);
      expect(JSON.stringify(o.weekly).includes('tpl_stairs_down')).toBe(false);
    }
    expect((await PlannedSessionsRepo.getAll()).filter((s) => s.templateId === 'tpl_stairs_down')).toEqual([]);
    expect(JSON.stringify(await PlanChangeProposalsRepo.getAll()).includes('tpl_stairs_down')).toBe(false);
  });

  it('the prescription keeps no training that the phase rule converts afterwards: a Wandeldag in a week without a walking day', async () => {
    const planned = await PlannedSessionsRepo.getAll();
    // A Saturday in a building week, long before the last phase of the trek.
    const saturday = planned.find((s) => s.scheduledDate === '2027-03-06' && s.status !== 'skipped');
    expect(saturday).toBeDefined();
    const hikeDay: PlanChangeItem = { action: 'add', newSessionDraft: { templateId: 'tpl_hike_day_one', scheduledDate: '2027-03-06', weekStartDate: '2027-03-01' }, reason: 'nagemaakt' };
    const replace: PlanChangeItem = { action: 'replace', plannedSessionId: saturday!.id, newPrescriptionId: 'tp_nagemaakt', reason: 'nagemaakt' };
    expect(await keptByPlanningRound([hikeDay, replace], planned)).toEqual([replace]);
  });

  it('the round reports only what changes net: a Wandeldag that is converted and removed is one line, after that nothing', async () => {
    const planned = await PlannedSessionsRepo.getAll();
    const saturday = planned.find((s) => s.scheduledDate === '2027-03-06' && s.status !== 'skipped')!;
    // An older version could leave a hiking day next to the training of Saturday.
    await PlannedSessionsRepo.put({ id: 'planned_wandeldag', templateId: 'tpl_hike_day_one', scheduledDate: '2027-03-06', weekStartDate: '2027-03-01', status: 'planned', order: 99 });
    await PlannedSessionsRepo.put({ ...saturday, templateId: 'tpl_hill_intervals' });
    await primePlanningRegisters();
    const first = await syncProgramHorizon();
    const lines = first.repairs?.lines ?? [];
    expect(lines.filter((l) => l.startsWith('Wandeldag 1 van 2'))).toHaveLength(1);
    expect(lines.some((l) => l.includes('wordt Heuvelintervallen'))).toBe(false);
    expect((await PlannedSessionsRepo.getAll()).some((s) => s.id === 'planned_wandeldag')).toBe(false);
    const second = await syncProgramHorizon();
    expect(second.repairs).toBeUndefined();
  });

  // In a week without a free day the prescription takes a training out and puts the new one there. When the run
  // does not keep the new one, the old one must stay.
  it('full week: if the Wandeldag drops out, the Saturday training it would replace stays', async () => {
    const planned = await PlannedSessionsRepo.getAll();
    const saturday = planned.find((s) => s.scheduledDate === '2027-03-06' && s.status !== 'skipped')!;
    const remove: PlanChangeItem = { plannedSessionId: saturday.id, action: 'remove', fromDate: '2027-03-06', toDate: '2027-03-06', reason: 'nagemaakt' };
    const hikeDay: PlanChangeItem = {
      action: 'add', newSessionDraft: { templateId: 'tpl_hike_day_one', scheduledDate: '2027-03-06', weekStartDate: '2027-03-01' }, reason: 'nagemaakt', replacesSessionId: saturday.id,
    };
    const replace: PlanChangeItem = { action: 'replace', plannedSessionId: planned.find((s) => s.scheduledDate === '2027-03-02' && s.status !== 'skipped')!.id, newPrescriptionId: 'tp_nagemaakt', reason: 'nagemaakt' };
    // Storage is read once, because the caller passes the plan.
    const reads = vi.spyOn(PlannedSessionsRepo, 'getAll');
    expect(await keptByPlanningRound([remove, hikeDay, replace], planned)).toEqual([replace]);
    expect(reads).not.toHaveBeenCalled();
    reads.mockRestore();
  });

  it('a training the round leaves stays in the prescription', async () => {
    const planned = await PlannedSessionsRepo.getAll();
    const free = freeDay(planned, '2027-03-01');
    const add: PlanChangeItem = { action: 'add', newSessionDraft: { templateId: 'tpl_recovery_run', scheduledDate: free ?? '2027-03-06', weekStartDate: '2027-03-01' }, reason: 'nagemaakt' };
    const kept = await keptByPlanningRound([add], planned);
    // The run leaves a recovery run alone, on a free day or next to Saturday.
    expect(kept).toEqual([add]);
  });
});

// With the ladder of a very light start the lengths differ per week, and that may not make the run move things back
// and forth.
describe('opening after opening in a beginner start with the ladder', () => {
  const START = '2026-10-26';
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${START}T08:00:00`));
    await wipeAllData();
    await runBootMigrations({ build: 'ladder', seedProgram: true });
    for (const g of await TrainingGoalsRepo.getAll()) await TrainingGoalsRepo.put({ ...g, status: 'archived' } as TrainingGoal);
    await SettingsRepo.set({ restDay: 1, beginnerStart: 'ja', direction: 'maintain', directionStart: START, noGoalWaves: 'agreed', beginnerBuild: 'licht', beginnerLadder: 'agreed' });
    await open('stand');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('three openings in a row: no notice, no card and the same planning', async () => {
    expect((await PlannedSessionsRepo.getAll()).some((s) => s.templateId === 'tpl_walk_jog_long')).toBe(true);
    const logbook = (await PlanChangeProposalsRepo.getAll()).length;
    const first = await open('opening-1');
    const afterFirst = await rows();
    for (const build of ['opening-2', 'opening-3']) {
      const o = await open(build);
      expect(o.sync.repairs?.lines ?? []).toEqual([]);
      expect(o.weekly.kind).toBe('unchanged');
      expect(await rows()).toEqual(afterFirst);
    }
    expect(first.sync.repairs?.lines ?? []).toEqual([]);
    expect((await PlanChangeProposalsRepo.getAll()).length).toBe(logbook);
  });
});

function freeDay(planned: PlannedSession[], monday: string): string | undefined {
  for (let i = 0; i < 7; i++) {
    const d = addDays(monday, i);
    if (!planned.some((s) => s.scheduledDate === d && s.status !== 'skipped')) return d;
  }
  return undefined;
}
