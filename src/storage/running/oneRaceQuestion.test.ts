// One question per race: the build-up around your races and the preparation of the first one, with one Akkoord. Made-up
// profile and dates.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import type { RecentPlanChange } from '../../models/planChange';
import type { StoredResponse } from '../../engine/planning/learning';
import type { Advice } from '../../engine/today/adviceShared';
import { buildFirstPlan, defaultAnswers } from '../../engine/planning/firstPlan';
import { planUpdateAdvice, raceCard } from '../../engine/planning/planUpdateOffer';
import { raceBlocks } from '../../engine/running/raceBlock';
import { raceBuildUpConsent } from '../../engine/running/raceBuildUp';
import { racesAhead, type LongRunWeek } from '../../engine/running/raceBuildUpOffer';
import { acceptedLeadIn } from '../../engine/running/raceLeadIn';
import { alsoAnswered, oneRaceQuestion, RACE_BUILD_UP_ID, raceAdviceChange, raceLeadInAdvice, withAnswer } from '../../engine/running/raceLeadInOffer';
import { plannedMinutesOf, resolveVariantDuration, withDurationScope } from '../../engine/planning/substitutions';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { runBootMigrations } from '../core/bootMigrations';
import { GoalMilestonesRepo, MetaRepo, PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData } from '../core/database';
import { undoPlanChangeNow } from '../history/undoPlanChange';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from '../planning/horizonPlan';

const TODAY = '2027-01-04';
const sunday = (week: number) => addDays(TODAY, 7 * week - 1);
type Answers = Record<string, StoredResponse>;

const inTime = (minutes: number) => ({ id: `t${minutes}`, kind: 'targetTime', scope: 'SINGLE_EVENT', target: { amount: minutes, unit: 'min' }, discipline: 'running' }) as never;
const tenK = { id: 'ten', name: 'Tien', kind: 'run_race', status: 'active', targetDate: sunday(12), createdAt: TODAY, updatedAt: TODAY,
  requirements: [{ id: 'ten-r', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' }, inTime(50)] } as unknown as TrainingGoal;

async function open(times = 2): Promise<void> {
  for (let i = 0; i < times; i++) { await primePlanningRegisters(); await syncProgramHorizon(); }
  await primePlanningRegisters();
}
async function apply(input: Partial<HorizonChangeInput>) {
  const plan = await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'availability_changed', ...input } as HorizonChangeInput);
  const result = await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
  if (!('before' in result)) throw new Error(result.status);
  await open();
  return { plan, result };
}
/** A half marathon with a 10 km before it, in a plan from before the rules for more than one race. */
async function start(races: TrainingGoal[] = [tenK], main: { race: '10k' | 'half'; goalDate: string } = { race: 'half', goalDate: sunday(16) }): Promise<void> {
  await wipeAllData();
  await runBootMigrations({ build: 'test' });
  await primePlanningRegisters();
  const setup = buildFirstPlan({ ...defaultAnswers('race'), ...main, daysPerWeek: 5, beginner: false, running: 'long' }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  await apply({
    trigger: 'goal_created', program: setup.program, goals: setup.goals, settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
  });
  await SettingsRepo.set({ raceBuildUp: undefined, raceLeadIn: undefined });
  for (const race of races) await TrainingGoalsRepo.put(race);
  await open();
}
async function planNow(): Promise<string[]> {
  const byId = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  const program = (await ProgramsRepo.getAll())[0];
  return (await PlannedSessionsRepo.getAll()).filter((s) => s.status !== 'skipped')
    .map((s) => `${s.scheduledDate} ${s.templateId} ${plannedMinutesOf(s, byId.get(s.templateId)!, program)}`).sort();
}
/** What stands on Vandaag about the races, with these answers. */
async function asked(answers: Answers = {}, ill = false): Promise<Advice[]> {
  const settings = await SettingsRepo.get();
  const goals = await TrainingGoalsRepo.getAll();
  const facts = {
    settings, goals, milestones: await GoalMilestonesRepo.getAll(), logs: await SessionLogsRepo.getAll(), templates: await SessionTemplatesRepo.getAll(),
    program: (await ProgramsRepo.getAll())[0], planned: await PlannedSessionsRepo.getAll(), today: TODAY, responded: (id: string) => !!answers[id],
  };
  const leadIn = ill ? [] : raceLeadInAdvice({
    blocks: raceBlocks(goals, undefined, undefined, TODAY, settings), today: TODAY, mode: 'drempel', register: acceptedLeadIn(settings.raceLeadIn, goals, TODAY),
    planned: facts.planned, templates: facts.templates, responded: (id) => answers[id]?.response === 'declined',
  });
  const { updates, leadIn: shown } = oneRaceQuestion({
    updates: planUpdateAdvice(facts), leadIn, ill, races: racesAhead(facts).length, buildUp: () => raceCard(facts).find((a) => !answers[a.id]),
  });
  return [...updates, ...shown].filter((a) => a.raceLeadIn || a.planUpdate === 'races');
}
const agree = (a: Advice) => apply(a.raceLeadIn ? raceAdviceChange(a, a.raceLeadIn) : { settings: raceBuildUpConsent });
const answer = (response: 'accepted' | 'declined', ruleId?: string): StoredResponse => ({ response, at: `${TODAY}T09:00:00.000Z`, ruleId });

/** The picture says the minutes that Week shows after Akkoord. */
function picturesWeek(weeks: LongRunWeek[] | undefined, after: string[]): void {
  expect(weeks?.length).toBeGreaterThan(0);
  for (const w of weeks ?? []) {
    const row = after.find((r) => r.includes('tpl_long_run') && mondayOfWeek(r.slice(0, 10)) === w.week);
    expect(w.now, w.week).toBe(row ? Number(row.split(' ')[2]) : undefined);
  }
}

describe('one question per race', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await start();
  });
  afterEach(() => vi.useRealTimers());

  it('gives with one Akkoord the plan and the lines of both, leaves nothing to ask, and goes back whole', async () => {
    const was = await planNow();
    const cards = await asked();
    expect(cards).toHaveLength(1);
    const [card] = cards;
    expect(card).toMatchObject({ raceBuildUpToo: true, title: 'Voorbereiding op je wedstrijden' });
    const { plan, result } = await agree(card);
    const together = await planNow();
    expect(together).not.toEqual(was);
    expect(await asked()).toEqual([]);
    expect(plan.longRuns?.some((w) => w.was !== w.now)).toBe(true);
    picturesWeek(plan.longRuns, together);
    // The longest run stands with the race it is before, because it grows on toward the next one.
    expect(plan.notes.filter((l) => l.startsWith('Je langste loop'))).toEqual([expect.stringContaining('voor Tien')]);
    // It gets shorter before the half marathon too, so it does not grow on toward it, and one quiet week is named once.
    expect(plan.notes.join(' ')).not.toContain('groeit door');
    expect(plan.notes.filter((l) => /^De week (na|waarin)/.test(l))).toEqual(['De week na Tien is rustig.']);
    // The picture starts at the first week that has something to show.
    expect(plan.longRuns?.[0]).not.toMatchObject({ was: undefined, now: undefined });

    await MetaRepo.set('adviceResponses', withAnswer({}, card, answer('accepted', card.ruleId)));
    await undoPlanChangeNow({
      id: 'u', trigger: 'availability_changed', title: 'Test', lines: [], why: '', before: result.before, addedIds: result.addedIds,
      settingsBefore: result.restore.settings, adviceId: card.id, alsoAnswered: alsoAnswered(card), createdAt: new Date().toISOString(),
    } as RecentPlanChange);
    await open();
    expect(await planNow()).toEqual(was);
    const back = (await MetaRepo.get<Answers>('adviceResponses')) ?? {};
    expect(back).toEqual({});
    expect((await asked(back)).map((a) => a.id)).toEqual([card.id]);

    // Apart, one after the other.
    const [preparation] = (await asked({ [RACE_BUILD_UP_ID]: answer('declined') })).filter((a) => a.raceLeadIn);
    expect(preparation.raceBuildUpToo).toBeUndefined();
    const first = await agree(preparation);
    const second = await agree((await asked())[0]);
    expect(await planNow()).toEqual(together);
    for (const line of [...first.plan.notes, ...second.plan.notes].filter((l) => /tempoloop|stevige|Testlopen|groeit door/.test(l))) expect(plan.notes).toContain(line);
  }, 60000);

  it('keeps an answer you already gave to one of the two', async () => {
    const [card] = await asked();
    // No to the build-up: the preparation asks alone and does not carry it.
    const noBuildUp = await asked({ [RACE_BUILD_UP_ID]: answer('declined', 'PLAN-UPDATE') });
    expect(noBuildUp.map((a) => [a.id, a.raceBuildUpToo])).toEqual([[card.id, undefined]]);
    await agree(noBuildUp[0]);
    expect((await SettingsRepo.get()).raceBuildUp).toBeUndefined();
    // Yes to the preparation: only the build-up is left.
    expect((await asked()).map((a) => a.id)).toEqual([RACE_BUILD_UP_ID]);

    await start();
    // No to the preparation: only the build-up is left.
    expect((await asked({ [card.id]: answer('declined', card.ruleId) })).map((a) => a.id)).toEqual([RACE_BUILD_UP_ID]);
    // Yes to the build-up: only the preparation is left.
    await apply({ settings: raceBuildUpConsent });
    expect((await asked()).map((a) => [a.id, a.raceBuildUpToo])).toEqual([[card.id, undefined]]);
  }, 60000);

  it('names the minutes Week shows, also where the proposal itself fixes the lengths the next weeks build on', async () => {
    const five = (id: string, week: number) => ({ ...tenK, id, name: id, targetDate: sunday(week),
      requirements: [{ id: `${id}-r`, kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 5, unit: 'km' }, discipline: 'running' }, inTime(25)] }) as unknown as TrainingGoal;
    await start([five('Een', 4), five('Twee', 6), five('Drie', 9)], { race: '10k', goalDate: sunday(12) });
    const [card] = await asked();
    expect(card.raceBuildUpToo).toBe(true);
    const { plan } = await agree(card);
    const after = await planNow();
    picturesWeek(plan.longRuns, after);
    const minutes = after.filter((r) => r.includes('tpl_long_run')).map((r) => r.split(' ')[2]);
    const named = plan.notes.flatMap((l) => [...l.matchAll(/lange loop .* wordt (\d+) minuten/g)].map((m) => m[1]));
    expect(named.length).toBeGreaterThan(0);
    for (const n of named) expect(minutes).toContain(n);
    const longest = plan.notes.find((l) => l.startsWith('Je langste loop voor Een'));
    const before = after.filter((r) => r.includes('tpl_long_run') && r.slice(0, 10) >= card.raceLeadIn!.from && r.slice(0, 10) < sunday(4)).map((r) => Number(r.split(' ')[2]));
    if (longest) expect(longest).toContain(`wordt ${Math.max(...before)} minuten`);
    // The list of lengths and the days below the proposal say the same minutes.
    for (const l of plan.lengths.filter((x) => /naar \d+ minuten/.test(x) && x.startsWith('Lange duurloop'))) expect(minutes).toContain(/naar (\d+) minuten/.exec(l)![1]);
    const byId = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    for (const row of after.filter((x) => x.includes('tpl_long_run'))) {
      const [date, id, week] = row.split(' ');
      const fixed = (await PlannedSessionsRepo.getAll()).find((x) => x.scheduledDate === date && x.templateId === id)?.plannedMinutes;
      expect(fixed ?? withDurationScope(plan.registers, () => resolveVariantDuration(byId.get(id)!, 'full', date, plan.programAfter)), date).toBe(Number(week));
    }
  }, 60000);

  it('takes one Liever niet for both, and changes nothing', async () => {
    const was = await planNow();
    const [card] = await asked();
    const answers = withAnswer<StoredResponse>({}, card, answer('declined', card.ruleId));
    expect(answers[RACE_BUILD_UP_ID]).toEqual({ response: 'declined', at: `${TODAY}T09:00:00.000Z`, with: card.id });
    expect(await asked(answers)).toEqual([]);
    expect(await planNow()).toEqual(was);
  }, 30000);

  it('waits whole while you are ill, so that it does not fall apart in two', async () => {
    expect(await asked({}, true)).toEqual([]);
    expect(await asked()).toHaveLength(1);
  }, 30000);
});
