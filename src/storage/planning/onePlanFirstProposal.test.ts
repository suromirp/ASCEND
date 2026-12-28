// What the first proposal names must stand in Week afterwards, for every direction and a goal, with 2 to 6 days.
// Made-up data with a fixed date.
import { isPlainWalk } from '../../engine/history/sports';
import { emptyDayText } from '../../engine/week/restDayBack';
import { joinNL } from '../../utils/joinNL';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, syncProgramHorizon, GoalEngineConfigRepo, PlannedSessionsRepo, SessionTemplatesRepo, TrainingGoalsRepo } from '../core/database';
import { computeForecastReplan } from '../../engine/planning/adaptiveReplanner';
import { activeGoalDemandKeys } from '../../engine/forge/program/progressionDecisions';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonPlan } from './horizonPlan';
import { runWeeklyPrescriptionStep } from './weeklyPrescriptionStep';
import { primePlanningRegisters } from '../../state/planningSync';
import { buildFirstPlan, defaultAnswers, FOLLOW_WEEKS_LINE, WEEKDAY_NAMES, type StartAnswers } from '../../engine/planning/firstPlan';
import { previewProposal } from '../../engine/planning/proposalPreview';
import { REST_DAY_COPY } from '../../data/restDayCopy';
import { addDays, isoWeekday, mondayOfWeek } from '../../utils/dates';
import type { PlannedSession, SessionTemplate } from '../../models/training';

const TODAY = '2026-11-02';
// The first full week after "Akkoord".
const WEEK = '2026-11-09';

// The default choice of the start: staying fit, the advised three days, with strength and every day possible.
let plan: HorizonPlan;
let templates: SessionTemplate[];
let restDay: number;
let week: PlannedSession[];

describe('symptom A: the first proposal against Week (Fit blijven, three days, with strength)', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await runBootMigrations({ build: 'test-een-plan' });
    templates = await SessionTemplatesRepo.getAll();
    const setup = buildFirstPlan(defaultAnswers('fit'), templates, TODAY);
    restDay = setup.settings.restDay;
    const { marathonRaceType, marathonTargetDate, ...settings } = setup.settings;
    plan = await computeHorizonPlan({
      title: setup.title, why: 'Volgt je antwoorden.', explanation: 'Test.', trigger: 'goal_created', notes: setup.lines, program: setup.program, goals: setup.goals,
      settings: { ...settings, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
      firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
    });
    expect((await applyHorizonPlanNow(plan)).status).toBe('applied');
    // One opening of the app: the boot steps, the registers, the planning run and the weekly prescription.
    await runBootMigrations({ build: 'test-een-plan-1' });
    await primePlanningRegisters();
    await syncProgramHorizon();
    await runWeeklyPrescriptionStep(TODAY);
    week = (await PlannedSessionsRepo.getAll()).filter((s) => s.weekStartDate === WEEK && s.status !== 'skipped');
  }, 120_000);
  afterAll(() => {
    vi.useRealTimers();
  });

  const typeOf = (s: PlannedSession) => templates.find((t) => t.id === s.templateId)?.type;

  it('the recovery walk does not disappear: after Akkoord and an opening it is on the rest day, and the text says "Rustdag"', () => {
    const rest = week.filter((s) => typeOf(s) === 'recovery');
    expect(rest.map((s) => s.templateId)).toEqual(['tpl_herstel']);
    expect(isoWeekday(rest[0].scheduledDate)).toBe(restDay);
    expect(plan.notes).toContain('Rustdag: maandag.');
    // Week names a recovery row with the word for the rest day.
    expect(REST_DAY_COPY.rest.title).toBe('Rustdag');
  });

  it('symptom A: the list of the proposal names the recovery walk with the same word as Week', () => {
    // The list of changes must use the same word as the day cards of the proposal and Week, and not the name of the
    // template.
    const moves = previewProposal(plan.proposal.changes, [], templates).moves.filter((m) => m.to?.startsWith('2026-11-09'));
    expect(moves.map((m) => m.name)).toEqual([REST_DAY_COPY.rest.title]);
  });

  it('symptom A: the number of times strength in the text is the number of strength days in Week', () => {
    // The number of strength sessions in the text must be the number in the week.
    const said = plan.notes.map((n) => /(\d+) keer kracht/.exec(n)?.[1]).find(Boolean);
    expect(said).toBeDefined();
    expect(week.filter((s) => typeOf(s) === 'strength')).toHaveLength(Number(said));
  });

  it('symptom A (invariant 1): every training the text names with the days is in Week', () => {
    // With a beginner's start those days hold walking and jogging, so the line with the days must say that too.
    const line = plan.notes.find((n) => /trainingen per week \(/.test(n))!;
    const named = [...line.matchAll(/(?:maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag): ([^,)]+)/g)].map((m) => m[1]);
    const inWeek = new Set(week.map((s) => templates.find((t) => t.id === s.templateId)?.name));
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((n) => !inWeek.has(n))).toEqual([]);
  });
});

// One start with these answers on `today`: the proposal, "Akkoord", and one opening with the boot steps that touch
// the plan. `beforeOpening` holds what would still stand on a day you do not train right after "Akkoord".
async function startWith(answers: StartAnswers, today = TODAY) {
  vi.setSystemTime(new Date(`${today}T08:00:00`));
  await wipeAllData();
  await runBootMigrations({ build: 'test-een-plan' });
  const tpls = await SessionTemplatesRepo.getAll();
  const setup = buildFirstPlan(answers, tpls, today);
  const { marathonRaceType, marathonTargetDate, ...settings } = setup.settings;
  const p = await computeHorizonPlan({
    title: setup.title, why: 'Volgt je antwoorden.', explanation: 'Test.', trigger: 'goal_created', notes: setup.lines, program: setup.program, goals: setup.goals,
    settings: { ...settings, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  });
  // On an empty app every row of the preview is new.
  const shown = p.proposal.changes.filter((c) => c.newSessionDraft).map((c) => `${c.newSessionDraft!.scheduledDate} ${c.newSessionDraft!.templateId}`);
  expect((await applyHorizonPlanNow(p)).status).toBe('applied');
  const [goals, stored, config] = await Promise.all([TrainingGoalsRepo.getAll(), PlannedSessionsRepo.getAll(), GoalEngineConfigRepo.get()]);
  const beforeOpening = activeGoalDemandKeys(goals).length === 0 ? [] : computeForecastReplan({ plannedSessions: stored, templates: tpls, availability: config.availability, asOf: today }).proposal.changes;
  await runBootMigrations({ build: 'test-een-plan-1' });
  await primePlanningRegisters();
  await syncProgramHorizon();
  await runWeeklyPrescriptionStep(today);
  const all = (await PlannedSessionsRepo.getAll()).filter((s) => s.status !== 'skipped');
  return { plan: p, tpls, shown, all, stored, beforeOpening, restDay: setup.settings.restDay ?? 1 };
}

function expectSameAsWeek(r: Awaited<ReturnType<typeof startWith>>, today: string) {
  const { plan: p, tpls, shown, all } = r;
  const name = (id: string) => tpls.find((t) => t.id === id)?.name;
  const type = (id: string) => tpls.find((t) => t.id === id)?.type;
  const week = addDays(mondayOfWeek(today), 7);
  const inWeek = all.filter((s) => s.weekStartDate === week);
  // Every training that is named with its day stands in Week, and the number of strength sessions in the text is
  // that of Week.
  const line = p.notes.find((n) => /trainingen? per week \(/.test(n))!;
  // A name can hold brackets, as in "Benen A (zwaar)", so the list runs from the first bracket to the last one.
  const named = line.slice(line.indexOf('(') + 1, line.lastIndexOf(')')).split(', ').map((part) => part.slice(part.indexOf(': ') + 2));
  expect(named.filter((n) => !inWeek.some((s) => name(s.templateId) === n))).toEqual([]);
  expect(named).toHaveLength(inWeek.filter((s) => type(s.templateId) !== 'recovery').length);
  const said = p.notes.map((n) => /(\d+) keer kracht/.exec(n)?.[1]).find(Boolean);
  if (said !== undefined) expect(inWeek.filter((s) => type(s.templateId) === 'strength')).toHaveLength(Number(said));
  // The rest day in the text is the one Week shows: the recovery row, or else the fixed rest day when nothing stands
  // on it. A walk is named as a walk.
  const days = (ids: PlannedSession[]) => ids.map((s) => WEEKDAY_NAMES[isoWeekday(s.scheduledDate) - 1]);
  const isWalk = (s: PlannedSession) => tpls.some((t) => t.id === s.templateId && isPlainWalk(t));
  const rest = inWeek.filter((s) => type(s.templateId) === 'recovery' && !isWalk(s));
  const restLine = p.notes.find((n) => n.startsWith('Rustdag: '));
  const fixedFree = emptyDayText(addDays(week, r.restDay - 1), r.restDay, inWeek, new Map(tpls.map((t) => [t.id, t]))).rest && !inWeek.some((s) => isoWeekday(s.scheduledDate) === r.restDay);
  if (rest.length > 0) expect(restLine).toBe(`Rustdag: ${days(rest)[0]}.`);
  else expect(restLine).toBe(fixedFree ? `Rustdag: ${WEEKDAY_NAMES[r.restDay - 1]}.` : undefined);
  const walks = inWeek.filter(isWalk).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  const walkLine = p.notes.find((n) => n.startsWith('Daarnaast wandel je op '));
  expect(walkLine).toBe(walks.length === 0 ? undefined : `Daarnaast wandel je op ${joinNL(days(walks))}.`);
  // The first two weeks of the preview are what stands there after "Akkoord" and one opening.
  const until = addDays(today, 13);
  const after = all.filter((s) => s.scheduledDate >= today && s.scheduledDate <= until).map((s) => `${s.scheduledDate} ${s.templateId}`).sort();
  expect(shown.filter((x) => x.slice(0, 10) >= today && x.slice(0, 10) <= until).sort()).toEqual(after);
}

describe('invariant 1 and 2: the first proposal names what is in Week afterwards', () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterAll(() => {
    vi.useRealTimers();
  });

  const cases: [StartAnswers['goal'], number][] = [];
  for (const goal of ['fit', 'improve', 'stronger', 'easy', 'trek'] as const) for (const days of [2, 3, 4, 5, 6]) cases.push([goal, days]);

  it.each(cases)('%s with %i days', async (goal, days) => {
    const answers: StartAnswers = { ...defaultAnswers(goal), daysPerWeek: days, ...(goal === 'trek' ? { goalDate: '2027-06-20' } : {}) };
    expectSameAsWeek(await startWith(answers), TODAY);
  }, 60_000);

  // A start in the middle of the week and one on a Sunday.
  it.each([['2026-11-04', 'woensdag'], ['2026-11-08', 'zondag']])('a start on %s (%s), Fit blijven and a half marathon', async (today) => {
    expectSameAsWeek(await startWith({ ...defaultAnswers('fit') }, today), today);
    expectSameAsWeek(await startWith({ ...defaultAnswers('race'), goalDate: '2027-06-20' }, today), today);
  }, 60_000);
});

// A race on a day you do not train stays, in the preview and after the opening. No step may take
// it out.
describe('a race on a day that is not among your days', () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterAll(() => {
    vi.useRealTimers();
  });
  // A Sunday.
  const RACE_DAY = '2027-06-20';

  it.each([['2026-11-02'], ['2026-11-04'], ['2026-11-08']])('half marathon on Sunday, three days mo, we, fr, start %s', async (today) => {
    const r = await startWith({ ...defaultAnswers('race'), daysPerWeek: 3, goalDate: RACE_DAY, allowedDays: [1, 3, 5] }, today);
    expect(r.shown).toContain(`${RACE_DAY} tpl_race`);
    expect(r.all.filter((s) => s.scheduledDate === RACE_DAY).map((s) => s.templateId)).toEqual(['tpl_race']);
    expectSameAsWeek(r, today);
  }, 60_000);

  // What the opening adds to the preview is the weekly prescription in the weeks of the forecast. It never falls in
  // the first two weeks, and the proposal says so.
  it('what the opening adds beyond the preview lies from two weeks ahead and the proposal says so', async () => {
    const r = await startWith({ ...defaultAnswers('race'), daysPerWeek: 3, goalDate: RACE_DAY, allowedDays: [1, 3, 5] });
    const shown = new Set(r.shown);
    const extra = r.all.map((s) => `${s.scheduledDate} ${s.templateId}`).filter((x) => !shown.has(x));
    const from = addDays(mondayOfWeek(TODAY), 14);
    expect(extra.filter((x) => x.slice(0, 10) < from)).toEqual([]);
    expect(r.plan.notes).toContain(FOLLOW_WEEKS_LINE);
  }, 60_000);

  it('weekdays only: Akkoord itself puts nothing on a day you do not train, as the proposal showed', async () => {
    const r = await startWith({ ...defaultAnswers('race'), daysPerWeek: 3, goalDate: RACE_DAY, allowedDays: [1, 2, 3, 4, 5] });
    expect(r.beforeOpening).toEqual([]);
    const asShown = r.stored.filter((s) => s.status !== 'skipped').map((s) => `${s.scheduledDate} ${s.templateId}`).sort();
    expect(asShown).toEqual([...r.shown].sort());
    expect(r.all.filter((s) => isoWeekday(s.scheduledDate) > 5).map((s) => `${s.scheduledDate} ${s.templateId}`)).toEqual([`${RACE_DAY} tpl_race`]);
  }, 60_000);
});

// When the app already had a row of its own, the proposal says "per week" about a week without that row, or "Je
// eerste volle week" when there is none.
describe('the first proposal on an app with rows of its own', () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
  });
  afterAll(() => {
    vi.useRealTimers();
  });

  async function planWith(ownWeeks: number) {
    await wipeAllData();
    await runBootMigrations({ build: 'test-een-plan' });
    for (let i = 0; i < ownWeeks; i++) {
      const monday = addDays(WEEK, i * 7);
      await PlannedSessionsRepo.put({ id: `own_${i}`, templateId: 'tpl_easy_run', scheduledDate: addDays(monday, 2), weekStartDate: monday, status: 'planned', order: 0, lock: { by: 'user', at: '2026-11-01T10:00:00.000Z' } });
    }
    const tpls = await SessionTemplatesRepo.getAll();
    const setup = buildFirstPlan(defaultAnswers('fit'), tpls, TODAY);
    const { marathonRaceType, marathonTargetDate, ...settings } = setup.settings;
    void marathonRaceType; void marathonTargetDate;
    return computeHorizonPlan({
      title: setup.title, why: 'Volgt je antwoorden.', explanation: 'Test.', trigger: 'goal_created', notes: setup.lines, program: setup.program, goals: setup.goals, settings,
      firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
    });
  }

  it('a row of your own in the first full week: the sentence names the week after it, without that row', async () => {
    const p = await planWith(1);
    const line = p.notes.find((n) => /trainingen per week \(/.test(n))!;
    expect(line).not.toMatch(/Rustige duurloop/);
  }, 60_000);

  it('a row of your own in every week: the sentence says it is the first full week', async () => {
    const p = await planWith(12);
    expect(p.notes.some((n) => n.startsWith('Je eerste volle week: '))).toBe(true);
    expect(p.notes.some((n) => / per week \(/.test(n))).toBe(false);
  }, 60_000);
});
