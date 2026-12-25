import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GoalPriority, TrainingGoal } from '../../models/goals';
import type { SessionTemplate } from '../../models/training';
import { buildGoalDraft } from '../../engine/goals/goalDraft';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { planUpdateAdvice, planUpdateChange, planUpdateProposal } from '../../engine/planning/planUpdateOffer';
import { phaseGoalAhead, phaseTrek, trekPhasesConsent } from '../../engine/planning/trekPhases';
import { isLegHeavyTemplate } from '../../engine/planning/scheduler';
import { plannedMinutesOf } from '../../engine/planning/substitutions';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays, daysBetween, resolveProgramWeek } from '../../utils/dates';
import { runBootMigrations } from '../core/bootMigrations';
import { GoalMilestonesRepo, MetaRepo, PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, SettingsRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData } from '../core/database';
import { cleanPlanningSettings } from '../integrations/backupClean/cleanPlanningSettings';
import { applyHorizonPlanNow, computeHorizonPlan } from './horizonPlan';
import { runWeeklyPrescriptionStep } from './weeklyPrescriptionStep';
import { applyPlanChangeItems } from '../../engine/planning/proposalEngine';
import { plannerCardId, plannerCardHolds } from '../../engine/planning/plannerCard';
import { goalsText } from '../../text/goals';
import { closingAdviceId } from '../../engine/goals/goalClosing';

// A trek that is added beside another goal. Made-up profiles.

const TODAY = '2026-12-22';
const START = '2026-12-21';
const dayOf = (week: number, weekday: number) => addDays(START, 7 * (week - 1) + weekday);
const at = (day: string) => vi.setSystemTime(new Date(`${day}T08:00:00`));

async function open(times = 1): Promise<void> {
  for (let i = 0; i < times; i++) {
    await primePlanningRegisters();
    await syncProgramHorizon();
  }
  await primePlanningRegisters();
}

async function start(answers: Partial<StartAnswers>): Promise<void> {
  const setup = buildFirstPlan({ ...defaultAnswers('race'), beginner: false, daysPerWeek: 5, ...answers }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  const plan = await computeHorizonPlan({
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals,
    settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  });
  expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
  await open(2);
}

const trekOn = (date: string, days = 5, priority: GoalPriority = 'top', id = 'trek') =>
  buildGoalDraft({ id, now: `${TODAY}T08:00:00.000Z`, tile: 'trek', details: { shelter: 'hut', days, distanceKm: 16 * days, gainM: 800 * days, lossM: 800 * days }, date, name: '', priority, order: 1 });

async function change(goals: TrainingGoal[], trigger: 'goal_created' | 'goal_changed' = 'goal_created') {
  const plan = await computeHorizonPlan({ title: 'Doel', why: 'Test.', explanation: 'Test.', trigger, goals });
  expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toMatch(/^(applied|unchanged)$/);
  await open(2);
  return plan;
}
const accept = async (change: ReturnType<typeof planUpdateChange>) => {
  await applyHorizonPlanNow(await computeHorizonPlan({ title: 'T', why: 'T', explanation: 'T', trigger: 'availability_changed', ...change }), { prime: primePlanningRegisters });
  await open(2);
};

interface Row { date: string; tpl: string; t: SessionTemplate; minutes: number }
async function rows(): Promise<Row[]> {
  const byId = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  const program = (await ProgramsRepo.getAll())[0];
  return (await PlannedSessionsRepo.getAll())
    .filter((s) => s.status !== 'skipped')
    .map((s) => ({ date: s.scheduledDate, tpl: s.templateId, t: byId.get(s.templateId)!, minutes: plannedMinutesOf(s, byId.get(s.templateId)!, program) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}
const names = (all: Row[]) => all.map((r) => `${r.date} ${r.tpl}`);
const snapshot = async () => JSON.stringify([(await PlannedSessionsRepo.getAll()).sort((a, b) => a.id.localeCompare(b.id)), await ProgramsRepo.getAll()]);
const phaseOn = async (date: string) => resolveProgramWeek((await ProgramsRepo.getAll())[0], date)?.phase.id;
const facts = async (today = TODAY) => ({ settings: await SettingsRepo.get(), goals: await TrainingGoalsRepo.getAll(), milestones: await GoalMilestonesRepo.getAll(), logs: [], templates: await SessionTemplatesRepo.getAll(), program: (await ProgramsRepo.getAll())[0], planned: await PlannedSessionsRepo.getAll(), today });

const HARD = ['tpl_tempo_run', 'tpl_intervals', 'tpl_test_run', 'tpl_hill_intervals', 'tpl_hills_descent'];

async function expectAroundTrek(day: string, days: number): Promise<void> {
  const last = addDays(day, days - 1);
  const all = await rows();
  expect(names(all.filter((r) => r.date >= day && r.date <= last && r.tpl !== 'tpl_race'))).toEqual([]);
  for (const r of all) {
    if (r.t.type === 'strength' && isLegHeavyTemplate(r.t)) expect(daysBetween(r.date, day) <= 2 && r.date < day, r.date).toBe(false);
    if (HARD.includes(r.tpl)) expect(r.date > last && daysBetween(last, r.date) <= 2, `${r.date} ${r.tpl}`).toBe(false);
  }
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(TODAY);
  await wipeAllData();
  await runBootMigrations({ build: 'test' });
  await primePlanningRegisters();
});
afterEach(() => vi.useRealTimers());

describe('a trek beside another goal', () => {
  const cases: [Partial<StartAnswers>, number, number][] = [
    [{ race: '10k', goalDate: dayOf(14, 6) }, 26, 5],
    [{ race: 'half', goalDate: dayOf(20, 6) }, 26, 3],
    [{ race: '10k', goalDate: dayOf(14, 6) }, 13, 5],
    [{ race: '10k', goalDate: dayOf(30, 6) }, 20, 5],
    [{ race: '10k', goalDate: dayOf(14, 6), beginner: true }, 26, 5],
    [{ goal: 'improve' }, 20, 1],
    [{ goal: 'fit', daysPerWeek: 4 }, 24, 6],
  ];
  for (const [answers, week, days] of cases) {
    it(`builds up to it and leaves its days free: ${answers.goal ?? answers.race}${answers.beginner ? ', beginner' : ''}, trek of ${days} in week ${week}`, async () => {
      await start(answers);
      const day = dayOf(week, 5);
      const plan = await change([trekOn(day, days)]);
      expect(plan.notes.join(' ')).toContain('Je weken tellen terug vanaf Trektocht.');
      for (const today of [addDays(day, -30), addDays(day, -3), day, addDays(day, days)]) {
        at(today);
        await open(2);
        if (today < day) {
          expect(await phaseOn(day)).toBe('phase_taper');
          const hikes = (await rows()).filter((r) => r.tpl === 'tpl_mountain_hike' && r.date < day);
          if (today === addDays(day, -30)) expect(hikes.map((r) => daysBetween(r.date, day)).some((d) => d <= 13)).toBe(true);
        }
        await expectAroundTrek(day, days);
        const was = await snapshot();
        await open();
        expect(await snapshot()).toBe(was);
      }
      // The plan goes on after it.
      expect((await rows()).some((r) => r.date > addDays(day, days + 14))).toBe(true);
    }, 30000);
  }

  it('fills the days again when it moves or goes', async () => {
    await start({ race: '10k', goalDate: dayOf(30, 6) });
    const without = names(await rows());
    await change([trekOn(dayOf(11, 5))]);
    await change([trekOn(dayOf(13, 5))], 'goal_changed');
    await expectAroundTrek(dayOf(13, 5), 5);
    const old = (await rows()).filter((r) => r.date >= dayOf(11, 5) && r.date <= addDays(dayOf(11, 5), 4));
    expect(old.length).toBeGreaterThanOrEqual(4);
    await change([{ ...trekOn(dayOf(13, 5)), status: 'archived' }], 'goal_changed');
    expect(names(await rows()).map((n) => n.slice(0, 10))).toEqual(without.map((n) => n.slice(0, 10)));
  });

  it('gets no training on its days from the weekly prescription', async () => {
    await start({ race: '10k', goalDate: dayOf(30, 6) });
    const day = dayOf(5, 2);
    await change([trekOn(day)]);
    at(dayOf(4, 0));
    await open(2);
    await runWeeklyPrescriptionStep();
    await open(2);
    await expectAroundTrek(day, 5);
  });
});

describe('a plan from before it', () => {
  it('stays as it is until the offer is accepted, and undo of the consent brings it back', async () => {
    await start({ race: '10k', goalDate: dayOf(30, 6) });
    const day = dayOf(16, 5);
    await TrainingGoalsRepo.put(trekOn(day));
    await SettingsRepo.set({ trekPhases: undefined });
    await open(2);
    expect((await rows()).some((r) => r.date === day)).toBe(true);
    const was = names(await rows());
    const offer = planUpdateAdvice({ ...(await facts()), responded: () => false });
    expect(offer.map((a) => a.id)).toEqual(['trek-phases:trek']);
    expect(planUpdateAdvice({ ...(await facts()), responded: () => true })).toEqual([]);
    expect(planUpdateProposal('trek', await facts()).notes).toEqual(['Je weken tellen terug vanaf Trektocht. Vlak voor vertrek worden ze lichter.', 'Tijdens Trektocht staat er geen training in je planning.']);
    await accept(planUpdateChange('trek', await facts()));
    await expectAroundTrek(day, 5);
    expect(planUpdateAdvice({ ...(await facts()), responded: () => false })).toEqual([]);
    await SettingsRepo.set({ trekPhases: undefined });
    await open(3);
    expect(names(await rows()).map((n) => n.slice(0, 10))).toEqual(was.map((n) => n.slice(0, 10)));
  });

  it('offers nothing without a trek, for one that is over, or for one that is not in the plan', async () => {
    await start({ race: '10k', goalDate: dayOf(30, 6) });
    const known = await facts();
    const ask = (goals: TrainingGoal[]) => planUpdateAdvice({ ...known, settings: { ...known.settings, trekPhases: undefined }, goals, responded: () => false }).length;
    expect(ask(known.goals)).toBe(0);
    expect(ask([trekOn('2026-12-10')])).toBe(0);
    expect(ask([{ ...trekOn(dayOf(9, 5)), status: 'archived' }])).toBe(0);
    expect(ask([trekOn(dayOf(9, 5))])).toBe(1);
  });

  it('drops a damaged consent from a backup', () => {
    const settings: Record<string, unknown> = { trekPhases: 'yes' };
    cleanPlanningSettings(settings, { n: 0 } as never);
    expect(settings).toEqual({});
  });
});

describe('the weekly prescription beside a trek', () => {
  const day = dayOf(13, 5);
  const moments = [addDays(day, -30), addDays(day, -3), day, addDays(day, 4), addDays(day, 5), addDays(day, 12), addDays(day, 33)];
  const cases: Partial<StartAnswers>[] = [{ race: '10k', goalDate: dayOf(30, 6) }, { goal: 'improve' }];
  const ids = async () => (await PlannedSessionsRepo.getAll()).map((s) => s.id);

  for (const answers of cases) {
    it(`adds no training without asking, and nothing uphill for a trek that has begun: ${answers.goal ?? answers.race}`, async () => {
      await start(answers);
      await change([trekOn(day)]);
      let asked = 0;
      for (const today of moments) {
        at(today);
        await open();
        const was = await ids();
        const out = await runWeeklyPrescriptionStep();
        expect(out.kind).not.toBe('applied');
        expect(await ids()).toEqual(was);
        if (out.kind !== 'ask') continue;
        asked++;
        if (today >= day) expect(out.realChanges.map((c) => c.newSessionDraft?.templateId)).not.toContain('tpl_bergconditie');
      }
      expect(asked).toBeGreaterThan(0);
    }, 30000);
  }

  it('keeps to Liever niet when other weeks come, and asks again for another goal', async () => {
    await start({ goal: 'improve' });
    await change([trekOn(day)]);
    at(moments[0]);
    await open();
    const out = await runWeeklyPrescriptionStep();
    if (out.kind !== 'ask') throw new Error('no question');
    const id = plannerCardId(out.realChanges, out.goals);
    await MetaRepo.set('adviceResponses', { [id]: { response: 'declined', at: `${moments[0]}T08:00:00.000Z`, ruleId: 'WEEKLY-PRESCRIPTION' } });
    for (const today of moments) {
      at(today);
      await open();
      expect((await runWeeklyPrescriptionStep()).kind).toBe('unchanged');
    }
    const other = [trekOn(addDays(day, 7))];
    expect([plannerCardHolds(id, out.goals), plannerCardHolds(id, other), plannerCardHolds('planner:abc', other)]).toEqual([true, false, true]);
    at(moments[0]);
    await change(other, 'goal_changed');
    expect((await runWeeklyPrescriptionStep()).kind).toBe('ask');
  }, 30000);

  it('gives after Akkoord what it asked, and it stays', async () => {
    await start({ goal: 'improve' });
    await change([trekOn(day)]);
    at(moments[0]);
    await open();
    const out = await runWeeklyPrescriptionStep();
    if (out.kind !== 'ask') throw new Error('no question');
    const lock = { by: 'proposal' as const, at: `${moments[0]}T08:00:00.000Z` };
    for (const s of applyPlanChangeItems(out.proposal.changes, await PlannedSessionsRepo.getAll(), undefined, lock).sessions) await PlannedSessionsRepo.put(s);
    await open(3);
    const now = names(await rows());
    for (const c of out.realChanges) expect(now).toContain(`${c.newSessionDraft!.scheduledDate} ${c.newSessionDraft!.templateId}`);
    expect((await runWeeklyPrescriptionStep()).kind).toBe('unchanged');
  });
});

describe('a trek that is over but not closed', () => {
  it('gives way to the next one only after Akkoord', async () => {
    await start({ race: '10k', goalDate: dayOf(40, 6) });
    const [first, second] = [dayOf(9, 5), dayOf(30, 5)];
    await change([trekOn(first, 3, 'top', 'first')]);
    await change([trekOn(second, 3, 'voortop', 'second')]);
    const over = addDays(first, 3);
    const ask = async (today: string, ...said: string[]) => planUpdateAdvice({ ...(await facts(today)), responded: (id) => said.includes(id) }).map((a) => a.id);
    at(addDays(first, -1));
    await open(2);
    expect(await ask(addDays(first, -1))).toEqual([]);
    at(over);
    await open(2);
    // The question how the trek went is on Vandaag first.
    expect(await ask(over)).toEqual([]);
    const id = 'trek-next:first:second';
    expect(await ask(over, closingAdviceId('first'))).toEqual([id]);
    expect(await ask(over, closingAdviceId('first'), id)).toEqual([]);
    const later = addDays(first, 30);
    at(later);
    await open(3);
    expect(await phaseOn(second)).not.toBe('phase_taper');
    expect(await ask(later)).toEqual([id]);
    expect(planUpdateProposal('nextTrek', await facts(later)).notes).toEqual(['Je weken tellen terug vanaf Trektocht. Vlak voor vertrek worden ze lichter.']);
    await accept(planUpdateChange('nextTrek', await facts(later)));
    expect(await phaseOn(second)).toBe('phase_taper');
    expect(await ask(later)).toEqual([]);
    const was = await snapshot();
    await open(3);
    expect(await snapshot()).toBe(was);
    await expectAroundTrek(second, 3);
  }, 30000);

  it('takes the smaller hiking weekends along only when it names them, and never after a no', async () => {
    await start({ race: '10k', goalDate: dayOf(45, 6) });
    const [first, second] = [dayOf(12, 5), dayOf(24, 5)];
    await change([trekOn(first, 3, 'top', 'first')]);
    await change([trekOn(second, 3, 'voortop', 'second')]);
    // A plan from before the smaller step.
    const { weekendStep: _step, ...older } = (await ProgramsRepo.getAll())[0];
    await ProgramsRepo.put(older);
    const plan = async (before: number) => {
      const today = addDays(second, -before);
      at(today);
      await open(2);
      return computeHorizonPlan({ ...planUpdateProposal('nextTrek', await facts(today)), trigger: 'availability_changed', ...planUpdateChange('nextTrek', await facts(today)) });
    };
    const named = (p: Awaited<ReturnType<typeof plan>>) => p.notes.some((n) => n.includes(goalsText.trek.hikesGrow));
    const far = await plan(42);
    expect([!!far.input.program?.weekendStep, named(far)]).toEqual([true, true]);
    // So close to the trek that no longer hike follows: nothing to say about it, so it is no part of this proposal.
    const near = await plan(21);
    expect([!!near.input.program?.weekendStep, named(near)]).toEqual([false, false]);
    // The no was about the trek that is over by now.
    await MetaRepo.set('adviceResponses', { 'weekend-step:first': { response: 'declined', at: `${TODAY}T08:00:00.000Z` } });
    const refused = await plan(42);
    expect([!!refused.input.program?.weekendStep, named(refused)]).toEqual([false, false]);
    expect(refused.input.settings?.trekPhasesFrom).toBe(addDays(second, -42));
  }, 30000);

  it('counts the right trek after the first Akkoord, and says so when a third one takes over', async () => {
    await start({ race: '10k', goalDate: dayOf(48, 6) });
    const [first, second, third] = [dayOf(9, 5), dayOf(30, 5), dayOf(36, 5)];
    await change([trekOn(first, 3, 'top', 'first')]);
    await change([trekOn(second, 3, 'voortop', 'second')]);
    // A plan from before the phases counted back from a trek.
    await SettingsRepo.set({ trekPhases: undefined, trekPhasesFrom: undefined });
    const later = addDays(first, 30);
    at(later);
    await open(2);
    expect(planUpdateAdvice({ ...(await facts(later)), responded: () => false }).map((a) => a.id)).toEqual(['trek-phases:second']);
    expect(planUpdateProposal('trek', await facts(later)).notes[0]).toBe('Je weken tellen terug vanaf Trektocht. Vlak voor vertrek worden ze lichter.');
    await accept(planUpdateChange('trek', await facts(later)));
    expect(await phaseOn(second)).toBe('phase_taper');
    expect(planUpdateAdvice({ ...(await facts(later)), responded: () => false }).filter((a) => a.planUpdate === 'nextTrek')).toEqual([]);
    const plan = await computeHorizonPlan({ title: 'Doel', why: 'T', explanation: 'T', trigger: 'goal_created', goals: [{ ...trekOn(third, 3, 'voortop', 'third'), name: 'Derde' }] });
    expect(JSON.stringify(plan)).toContain('Je weken tellen terug vanaf Derde');
  }, 30000);

  it('asks nothing when no other trek is ahead, or when it is already the one that counts', async () => {
    await start({ race: '10k', goalDate: dayOf(40, 6) });
    await change([trekOn(dayOf(9, 5), 3, 'top', 'first')]);
    const later = dayOf(14, 5);
    at(later);
    expect(planUpdateAdvice({ ...(await facts(later)), responded: () => false }).filter((a) => a.planUpdate === 'nextTrek')).toEqual([]);
    const goals = [trekOn(dayOf(9, 5), 3, 'top', 'first'), trekOn(dayOf(30, 5), 3, 'top', 'second')];
    expect(planUpdateAdvice({ ...(await facts(later)), goals, responded: () => false }).filter((a) => a.planUpdate === 'nextTrek')).toEqual([]);
  });

  it('drops a damaged day from a backup and keeps a good one', () => {
    for (const [value, kept] of [['2027-03-01', true], ['soon', false], [5, false], ['2027-13-45', false]] as const) {
      const settings: Record<string, unknown> = { trekPhasesFrom: value };
      cleanPlanningSettings(settings, { n: 0 } as never);
      expect('trekPhasesFrom' in settings).toBe(kept);
    }
  });
});

describe('which trek counts', () => {
  it('goes by the label, then by the last date, and never by a Verkenning', () => {
    const pick = (...goals: TrainingGoal[]) => phaseTrek(goals, [], trekPhasesConsent)?.id;
    const [a, b] = [trekOn('2027-04-03', 3, 'voortop', 'a'), trekOn('2027-06-05', 3, 'voortop', 'b')];
    expect(pick(a, b)).toBe('b');
    expect(pick({ ...a, priority: 'top' }, b)).toBe('a');
    expect(pick({ ...a, priority: 'verkenning' })).toBeUndefined();
    expect(phaseTrek([a], [], {})).toBeUndefined();
    expect(phaseGoalAhead([a, b], [], TODAY, trekPhasesConsent)).toEqual({ name: b.name, date: '2027-06-05' });
    expect(phaseGoalAhead([a, b], [], TODAY, {})).toBeUndefined();
  });
});
