// Akkoord on the question about added trainings, through the real hook: the plan may have changed since the card was
// made, and an added training names no row that could tell. Made-up profile.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async (orig) => ({ ...(await orig<typeof import('react')>()), useRef: <T,>(current: T) => ({ current }), useCallback: <T,>(fn: T) => fn, useMemo: <T,>(fn: () => T) => fn() }));
vi.mock('../utils/flipDom', () => ({ armFlip: () => undefined, disarmFlip: () => undefined }));

import { buildGoalDraft } from '../engine/goals/goalDraft';
import { buildFirstPlan, defaultAnswers } from '../engine/planning/firstPlan';
import type { Advice } from '../engine/today/adviceEngine';
import type { RecentPlanChange } from '../models/planChange';
import { runBootMigrations } from '../storage/core/bootMigrations';
import { MetaRepo, PlannedSessionsRepo, SessionTemplatesRepo, SettingsRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData } from '../storage/core/database';
import { undoPlanChangeNow } from '../storage/history/undoPlanChange';
import { applyHorizonPlanNow, computeHorizonPlan } from '../storage/planning/horizonPlan';
import { PLAN_CHANGED_MEANWHILE } from '../storage/week/planChangeWrite';
import { usePlanChangeActions } from './planChangeActions';
import { plannerAdviceNow } from './plannerAdviceNow';
import { primePlanningRegisters } from './planningSync';
import { useStrengthAndReplan } from './strengthAndReplan';

const TODAY = '2026-12-22';
const trek = (date: string, days = 5) => buildGoalDraft({ id: 'trek', now: `${TODAY}T08:00:00.000Z`, tile: 'trek', details: { shelter: 'hut', days, distanceKm: 16 * days, gainM: 800 * days, lossM: 800 * days }, date, name: '', priority: 'top', order: 1 });

async function open(): Promise<void> {
  await primePlanningRegisters();
  await syncProgramHorizon();
  await primePlanningRegisters();
}

function useFlow(card: Advice | null = null) {
  const box: { change: RecentPlanChange | null; card: Advice | null } = { change: null, card };
  const setRecentChange = (v: RecentPlanChange | null | ((p: RecentPlanChange | null) => RecentPlanChange | null)) => { box.change = typeof v === 'function' ? v(box.change) : v; };
  const setPlannerAdvice = (v: Advice | null | ((p: Advice | null) => Advice | null)) => { box.card = typeof v === 'function' ? v(box.card) : v; };
  const refresh = async () => undefined;
  const { respondToAdvice } = usePlanChangeActions({ setGoalEngineConfig: () => undefined, setSettings: () => undefined, setRecentChange, recentChange: null, setAdviceResponses: () => undefined, refresh });
  const { recheckPlannerAdvice, runWeeklyPrescriptionBuild } = useStrengthAndReplan({ setRecentChange, setPlannerAdvice, refresh });
  return { box, respondToAdvice, recheckPlannerAdvice, runWeeklyPrescriptionBuild };
}

const plan = async () => JSON.stringify((await PlannedSessionsRepo.getAll()).sort((a, b) => a.id.localeCompare(b.id)));
const asked = async (): Promise<Advice> => {
  const card = await plannerAdviceNow();
  if (!card?.proposal) throw new Error('no question');
  return card;
};
const daysOf = (card: Advice) => card.proposal!.changes.flatMap((c) => (c.action === 'add' && c.newSessionDraft ? [c.newSessionDraft.scheduledDate] : []));

describe('Akkoord on added trainings', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await runBootMigrations({ build: 'test' });
    await primePlanningRegisters();
    const setup = buildFirstPlan({ ...defaultAnswers('race'), beginner: false, daysPerWeek: 5, goal: 'improve' }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
    const { marathonRaceType: _type, marathonTargetDate: _date, ...settings } = setup.settings;
    const first = await computeHorizonPlan({
      title: setup.title, why: 'T', explanation: 'T', trigger: 'goal_created', program: setup.program, goals: setup.goals, settings,
      firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
    });
    await applyHorizonPlanNow(first, { prime: primePlanningRegisters });
    await applyHorizonPlanNow(await computeHorizonPlan({ title: 'T', why: 'T', explanation: 'T', trigger: 'goal_created', goals: [trek('2027-06-19')] }), { prime: primePlanningRegisters });
    vi.setSystemTime(new Date('2027-01-05T08:00:00'));
    await open();
    await open();
  });
  afterEach(() => vi.useRealTimers());

  it('writes what the card said, says that trainings came on top, and undo brings the question back', async () => {
    const card = await asked();
    const before = await plan();
    const { box, respondToAdvice, recheckPlannerAdvice } = useFlow(card);
    await respondToAdvice(card, 'accepted');
    const rows = (await PlannedSessionsRepo.getAll()).filter((s) => box.change!.addedIds.includes(s.id));
    expect(rows.map((s) => s.scheduledDate).sort()).toEqual(daysOf(card).sort());
    if (rows.length > 1) expect(box.change!.summary).toBe(`${rows.length} trainingen erbij`);
    await recheckPlannerAdvice();
    expect(box.card).toBeNull();
    await undoPlanChangeNow(box.change!);
    expect(await plan()).toBe(before);
    await recheckPlannerAdvice();
    expect(box.card?.id).toBe(card.id);
  }, 30000);

  it('writes nothing on a day you closed since, and shows the question of now', async () => {
    const card = await asked();
    const closed = daysOf(card)[0];
    await SettingsRepo.set({ leavePeriods: [{ id: 'l', kind: 'no_training', startDate: closed, endDate: closed }] });
    await open();
    const before = await plan();
    const { box, respondToAdvice, recheckPlannerAdvice } = useFlow(card);
    await expect(respondToAdvice(card, 'accepted')).rejects.toThrow(PLAN_CHANGED_MEANWHILE);
    expect(await plan()).toBe(before);
    expect((await MetaRepo.get<Record<string, unknown>>('adviceResponses'))?.[card.id]).toBeUndefined();
    await recheckPlannerAdvice();
    expect(box.card?.id).not.toBe(card.id);
    if (box.card) expect(daysOf(box.card)).not.toContain(closed);
  }, 30000);

  it('drops the card when nothing is left to ask, and looking alone writes nothing', async () => {
    const card = await asked();
    const before = await plan();
    const flow = useFlow(card);
    await SettingsRepo.set({ changeApplyMode: 'auto_all' });
    await flow.recheckPlannerAdvice();
    expect(flow.box.card).toBeNull();
    expect(await plan()).toBe(before);
    await SettingsRepo.set({ changeApplyMode: 'auto_small' });
    await flow.runWeeklyPrescriptionBuild();
    expect(flow.box.card?.id).toBe(card.id);
    await TrainingGoalsRepo.delete('trek');
    await MetaRepo.set('adviceResponses', { [card.id]: { response: 'declined', at: '2027-01-05T08:00:00.000Z' } });
    await flow.recheckPlannerAdvice();
    expect(flow.box.card?.id).not.toBe(card.id);
  }, 30000);
});
