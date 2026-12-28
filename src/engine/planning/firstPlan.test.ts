import { describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { buildFirstPlan, canStartNextWeek, defaultAnswers, firstPlanLines, FOLLOW_WEEKS_LINE, kindOfExistingGoals, startDateProblem, startMonday, startSteps, stepCounter, tapTooSoon, GOAL_OPTIONS, STEP_TAP_GUARD_MS } from './firstPlan';
import { adviceDays } from '../week/weekShape';
import { isBeginnerStart, WALK_JOG_LINE } from './beginnerStart';
import type { SessionLog } from '../../models/training';
import { addDays, longDayNL, mondayOfWeek } from '../../utils/dates';

const templates = buildDefaultProgramData().templates;
const TODAY = '2026-11-02';
const NOW = '2026-11-02T09:00:00.000Z';

describe('buildFirstPlan', () => {
  // The preview shows two weeks; with a goal the weekly prescription tunes the weeks after that.
  it('says with a goal that the week plan tunes the weeks from the week after next, without a goal not', () => {
    expect(buildFirstPlan({ ...defaultAnswers('race'), goalDate: '2027-06-20' }, templates, TODAY, NOW).lines).toContain(FOLLOW_WEEKS_LINE);
    expect(buildFirstPlan({ ...defaultAnswers('trek'), goalDate: '2027-07-10' }, templates, TODAY, NOW).lines).toContain(FOLLOW_WEEKS_LINE);
    expect(buildFirstPlan(defaultAnswers('fit'), templates, TODAY, NOW).lines).not.toContain(FOLLOW_WEEKS_LINE);
  });

  it('fit: no goal and no ladder, but a program that starts this week', () => {
    const plan = buildFirstPlan(defaultAnswers('fit'), templates, TODAY, NOW);
    expect(plan.goals).toEqual([]);
    expect(plan.milestones).toEqual([]);
    expect(plan.program.startDate).toBe(TODAY);
    expect(plan.program.phases.length).toBeGreaterThan(0);
    expect(plan.count).toBe(3);
    expect(plan.strategy?.sessionsPerWeek).toBeGreaterThan(0);
  });

  it('trek with a date: the goal with the ladder, the program laid out toward it', () => {
    const plan = buildFirstPlan({ ...defaultAnswers('trek'), goalDate: '2027-07-10' }, templates, TODAY, NOW);
    expect(plan.goals).toHaveLength(1);
    expect(plan.goals[0].status).toBe('active');
    expect(plan.goals[0].targetDate).toBe('2027-07-10');
    expect(plan.milestones.length).toBeGreaterThan(5);
    expect(plan.milestones.every((m) => m.goalId === plan.goals[0].id)).toBe(true);
    const weeks = plan.program.phases.reduce((n, p) => n + p.weekCount, 0);
    expect(weeks).toBe(36);
  });

  it('trek without a date: the goal waits (paused), the ladder is there', () => {
    const plan = buildFirstPlan(defaultAnswers('trek'), templates, TODAY, NOW);
    expect(plan.goals[0].status).toBe('paused');
    expect(plan.milestones.length).toBeGreaterThan(5);
  });

  it('half marathon: the Marathon goal and its settings', () => {
    const plan = buildFirstPlan({ ...defaultAnswers('race'), race: 'half', goalDate: '2027-04-11' }, templates, TODAY, NOW);
    expect(plan.goals[0].name).toBe('Halve marathon');
    expect(plan.settings.marathonRaceType).toBe('half');
    expect(plan.settings.marathonTargetDate).toBe('2027-04-11');
    expect(plan.milestones).toEqual([]);
  });

  it('10 km: a running distance goal', () => {
    const plan = buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: '2027-04-11' }, templates, TODAY, NOW);
    expect(plan.goals[0].requirements[0]).toMatchObject({ kind: 'distance', discipline: 'running', target: { amount: 10 } });
    expect(plan.settings.marathonRaceType).toBeUndefined();
  });

  it('without strength there is no strength block', () => {
    const plan = buildFirstPlan({ ...defaultAnswers('fit'), strength: false }, templates, TODAY, NOW);
    expect(plan.strategy).toBeNull();
    expect(plan.lines.join(' ')).toContain('Zonder krachttraining');
  });

  it('the strength block lists exactly the strength trainings of the week', () => {
    const plan = buildFirstPlan({ ...defaultAnswers('trek'), daysPerWeek: 5 }, templates, TODAY, NOW);
    const inWeek = Object.keys(plan.settings.weekShape.days).filter((id) => ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'].includes(id));
    expect([...plan.strategy!.sessionTemplateIds].sort()).toEqual([...inWeek].sort());
    expect(plan.strategy!.sessionsPerWeek).toBe(inWeek.length);
  });

  it('stores the days you can as weekday keys', () => {
    const plan = buildFirstPlan({ ...defaultAnswers('fit'), allowedDays: [2, 4, 6] }, templates, TODAY, NOW);
    expect(plan.allowedDays).toEqual(['tue', 'thu', 'sat']);
  });

  it('is plain Dutch without dashes', () => {
    const plan = buildFirstPlan({ ...defaultAnswers('trek'), goalDate: '2027-07-10' }, templates, TODAY, NOW);
    expect(plan.lines.join(' ')).not.toMatch(/[\u2013\u2014]/);
    expect(plan.title).toBe('Zo ziet je eerste week eruit');
  });
});

describe('the five choices of the first question', () => {
  it('has four directions and a trek or race, in fixed order', () => {
    expect(GOAL_OPTIONS.map((o) => o.label)).toEqual(['Fit blijven', 'Fitter worden', 'Sterker worden', 'Rustig aan', 'Een tocht of wedstrijd']);
    expect(GOAL_OPTIONS.map((o) => o.note).join(' ')).not.toMatch(/[\u2013\u2014!]/);
  });

  it('the advice for days per direction', () => {
    expect([adviceDays('fit').days, adviceDays('improve').days, adviceDays('stronger').days, adviceDays('easy').days]).toEqual([3, 4, 4, 3]);
  });

  it('a direction: no goal, but the direction and the Monday on which it starts', () => {
    const plan = buildFirstPlan({ ...defaultAnswers('improve'), beginner: false }, templates, TODAY, NOW);
    expect(plan.goals).toEqual([]);
    expect(plan.settings).toMatchObject({ direction: 'improve', directionStart: TODAY, beginnerStart: 'nee' });
    expect(plan.lines).toContain('Richting: Fitter worden.');
    expect(plan.lines.some((l) => l.startsWith('Je week: '))).toBe(true);
    expect(plan.program.phases[0].id).toBe('phase_golf');
  });

  it('Fit blijven is the direction Fit blijven', () => {
    expect(buildFirstPlan(defaultAnswers('fit'), templates, TODAY, NOW).settings.direction).toBe('maintain');
  });

  it('Sterker worden plans the chosen number of times of strength', () => {
    const three = buildFirstPlan(defaultAnswers('stronger'), templates, TODAY, NOW);
    expect(three.strategy?.sessionsPerWeek).toBe(3);
    const two = buildFirstPlan({ ...defaultAnswers('stronger'), strengthSessions: 2 }, templates, TODAY, NOW);
    expect(two.strategy?.sessionsPerWeek).toBe(2);
  });

  it('Rustig aan: three days and once strength', () => {
    const plan = buildFirstPlan(defaultAnswers('easy'), templates, TODAY, NOW);
    expect(plan.count).toBe(3);
    expect(plan.strategy?.sessionsPerWeek).toBe(1);
  });

  it('a beginner starts with at most four days, and the proposal says so', () => {
    const plan = buildFirstPlan({ ...defaultAnswers('fit'), daysPerWeek: 6, beginner: true }, templates, TODAY, NOW);
    expect(plan.count).toBe(4);
    expect(plan.settings.beginnerStart).toBe('ja');
    expect(plan.lines).toContain('Je begint met hoogstens 4 dagen per week.');
    expect(plan.lines.join(' ')).toMatch(/Je begint rustig/);
  });

  it('without an answer Automatisch chooses with your logs, and the proposal names what the planning then does', () => {
    // Made up: someone who comes back after a break, with one run in the eight weeks before.
    const log = (id: string, date: string): SessionLog => ({ id, templateId: 'tpl_easy_run', type: 'cardio', completedDate: date, completedAt: `${date}T10:00:00.000Z`, variant: 'full', durationMinutes: 30, source: 'manual' });
    const back = buildFirstPlan(defaultAnswers('fit'), templates, TODAY, NOW, undefined, { logs: [log('l1', '2026-10-10')] });
    expect(back.lines).toContain(WALK_JOG_LINE);
    expect(back.lines.join(' ')).toMatch(/Je begint rustig/);
    // Two trainings a week in the eight weeks before means no beginner's start, so no line about it.
    const fit = Array.from({ length: 16 }, (_, i) => log(`f${i}`, addDays(TODAY, -3 - i * 3)));
    const trained = buildFirstPlan(defaultAnswers('fit'), templates, TODAY, NOW, undefined, { logs: fit });
    expect(trained.lines).not.toContain(WALK_JOG_LINE);
    expect(trained.lines.join(' ')).not.toMatch(/Je begint rustig/);
    // An answer goes first: with a no the line stays away, also with few logs.
    expect(buildFirstPlan({ ...defaultAnswers('fit'), beginner: false }, templates, TODAY, NOW, undefined, { logs: [log('l1', '2026-10-10')] }).lines).not.toContain(WALK_JOG_LINE);
    // A stored choice counts without an answer, as it does in the planning.
    expect(buildFirstPlan(defaultAnswers('fit'), templates, TODAY, NOW, undefined, { logs: fit, beginnerStart: 'ja' }).lines).toContain(WALK_JOG_LINE);
    expect(buildFirstPlan(defaultAnswers('fit'), templates, TODAY, NOW, undefined, { logs: [log('l1', '2026-10-10')], beginnerStart: 'nee' }).lines).not.toContain(WALK_JOG_LINE);
    // The same check as the planning.
    expect(isBeginnerStart('auto', [log('l1', '2026-10-10')], TODAY)).toBe(true);
    expect(isBeginnerStart('auto', fit, TODAY)).toBe(false);
  });

  it('a trek or race sets no direction', () => {
    expect(buildFirstPlan({ ...defaultAnswers('race'), goalDate: '2027-04-11' }, templates, TODAY, NOW).settings.direction).toBeUndefined();
  });
});

describe('startDateProblem', () => {
  it('accepts no date and a date ahead, refuses a past date, ignores fit', () => {
    expect(startDateProblem({ goal: 'trek', goalDate: undefined }, TODAY)).toBeUndefined();
    expect(startDateProblem({ goal: 'trek', goalDate: '2027-07-10' }, TODAY)).toBeUndefined();
    expect(startDateProblem({ goal: 'trek', goalDate: '2026-01-01' }, TODAY)).toBeTruthy();
    expect(startDateProblem({ goal: 'fit', goalDate: '2026-01-01' }, TODAY)).toBeUndefined();
  });
});

describe('goals that are already there', () => {
  it('makes no goal and asks only about the week', () => {
    expect(startSteps('trek', true)).toEqual(['begin', 'days', 'which', 'time', 'strength']);
    expect(startSteps('fit')).toEqual(['goal', 'begin', 'days', 'which', 'time', 'strength', 'beginner']);
    expect(startSteps('fit', false, true)).toEqual(['goal', 'begin', 'days', 'which', 'time', 'strength']);
    // With strength comes the question about experience, and the one about the figure only while that is unknown.
    expect(startSteps('fit', false, true, { strength: true, figureFallback: false })).toEqual(['goal', 'begin', 'days', 'which', 'time', 'strength', 'strengthExperience']);
    expect(startSteps('fit', false, true, { strength: true, figureFallback: true })).toEqual(['goal', 'begin', 'days', 'which', 'time', 'strength', 'strengthExperience', 'figure']);
    expect(startSteps('fit', false, true, { strength: false, figureFallback: true })).toEqual(['goal', 'begin', 'days', 'which', 'time', 'strength']);
    expect(startSteps('trek')).toEqual(['goal', 'target', 'shelter', 'date', 'begin', 'days', 'which', 'time', 'strength', 'beginner']);
    expect(startSteps('race')).toEqual(['goal', 'target', 'race', 'date', 'begin', 'days', 'which', 'time', 'strength', 'beginner']);
    const plan = buildFirstPlan(defaultAnswers('trek'), templates, TODAY, NOW, { kind: 'trek' });
    expect(plan.goals).toEqual([]);
    expect(plan.milestones).toEqual([]);
    expect(plan.lines[0]).toBe('Je doel blijft zoals het is.');
    expect(plan.count).toBe(5);
  });

  it('reads the kind of week from the goals', () => {
    const trek = buildFirstPlan({ ...defaultAnswers('trek'), goalDate: '2027-07-10' }, templates, TODAY, NOW);
    expect(kindOfExistingGoals(trek.goals, trek.milestones)).toBe('trek');
    const race = buildFirstPlan({ ...defaultAnswers('race'), goalDate: '2027-04-11' }, templates, TODAY, NOW);
    expect(kindOfExistingGoals(race.goals, race.milestones)).toBe('race');
    expect(kindOfExistingGoals([], [])).toBe('fit');
    expect(kindOfExistingGoals([{ ...race.goals[0], status: 'archived' }], [])).toBe('fit');
  });
});

describe('the question number does not jump and a double tap skips nothing', () => {
  it('counts up without a total, which would change with the answers', () => {
    expect([0, 1, 8].map((i) => stepCounter(i))).toEqual(['Vraag 1', 'Vraag 2', 'Vraag 9']);
  });
  it('a second tap just after a new question does not count', () => {
    expect(tapTooSoon(1000, 1000 + STEP_TAP_GUARD_MS - 1)).toBe(true);
    expect(tapTooSoon(1000, 1000 + STEP_TAP_GUARD_MS)).toBe(false);
  });
});

// The start asks where you sleep and the goal follows the answer: it never assumes huts silently.
describe('where you sleep on a trek', () => {
  const { templates } = buildDefaultProgramData();

  it('a trek asks it after trek or race, a race and a direction do not', () => {
    expect(startSteps('trek')).toEqual(['goal', 'target', 'shelter', 'date', 'begin', 'days', 'which', 'time', 'strength', 'beginner']);
    expect(startSteps('race')).not.toContain('shelter');
    expect(startSteps('fit')).not.toContain('shelter');
  });

  it('without an answer the advice: a trek with tent', () => {
    const plan = buildFirstPlan({ ...defaultAnswers('trek'), goalDate: '2027-03-15' }, templates, '2026-11-16', '2026-11-16T07:30:00Z');
    expect(plan.goals[0].kind).toBe('trek_tent');
    expect(plan.goals[0].details?.shelter).toBe('tent');
    expect(plan.lines[0]).toBe('Doel: een meerdaagse tocht met rugzak op 15 maart 2027, met tent.');
  });

  it('huts and both end up on the goal', () => {
    const hut = buildFirstPlan({ ...defaultAnswers('trek'), shelter: 'hut', goalDate: '2027-03-15' }, templates, '2026-11-16', '2026-11-16T07:30:00Z');
    expect(hut.goals[0].kind).toBe('trek_hut');
    expect(hut.goals[0].details?.shelter).toBe('hut');
    const both = buildFirstPlan({ ...defaultAnswers('trek'), shelter: 'both', goalDate: '2027-03-15' }, templates, '2026-11-16', '2026-11-16T07:30:00Z');
    expect(both.goals[0].kind).toBe('trek_tent');
    expect(both.goals[0].details?.shelter).toBe('both');
    expect(both.lines[0]).toContain('in hutten en met tent');
  });
});

describe('firstPlanLines: the text follows the week of the plan', () => {
  const row = (weekday: number, name: string, strength = false, rest = false) => ({ weekday, name, strength, rest });

  it('Fit blijven with three days: strength 1 time, the budget apart, and with a fourth day it fits', () => {
    const plan = buildFirstPlan({ ...defaultAnswers('fit'), beginner: false }, templates, TODAY, NOW);
    expect(plan.lines).toContain('Je week: 150 minuten en 1 keer kracht; je richting vraagt 2, met een vierde dag past het. Met 1 keer kracht zit je onder de richtlijn, en dat mag een keuze zijn.');
  });

  it('Fitter worden with four days: plan and budget equal, then the ordinary sentence', () => {
    const plan = buildFirstPlan({ ...defaultAnswers('improve'), beginner: false }, templates, TODAY, NOW);
    expect(plan.lines).toContain('Je week: 120 minuten en 2 keer kracht. Dat is onder de richtlijn, en dat mag een keuze zijn.');
  });

  it('Sterker worden with strength 2 times chosen yourself: no day that makes it fit', () => {
    const plan = buildFirstPlan({ ...defaultAnswers('stronger'), strengthSessions: 2, beginner: false }, templates, TODAY, NOW);
    const line = plan.lines.find((l) => l.startsWith('Je week: '))!;
    expect(line).toContain('2 keer kracht; je richting vraagt 3');
    expect(line).not.toMatch(/past het/);
  });

  it('the word for the rest day follows Op je rustdag, in both states', () => {
    const text = { head: [], tail: [] };
    const rows = [row(2, 'Bovenlichaam A', true), row(1, 'Herstelwandeling', false, true)];
    expect(firstPlanLines(text, rows, false, 'rest')).toContain('Rustdag: maandag.');
    expect(firstPlanLines(text, rows, false, 'active')).toContain('Hersteldag: maandag.');
    expect(firstPlanLines(text, rows)).toContain('Rustdag: maandag.');
  });

  it('the rest day only if the week has a recovery row, on the day of that row', () => {
    const text = { head: [], tail: [] };
    expect(firstPlanLines(text, [row(2, 'Bovenlichaam A', true), row(7, 'Lange duurloop')]).some((l) => l.startsWith('Rustdag'))).toBe(false);
    expect(firstPlanLines(text, [row(2, 'Bovenlichaam A', true), row(3, 'Herstelwandeling', false, true)])).toContain('Rustdag: woensdag.');
  });

  it('a plain walk is a walk and never the rest day; the rest day is then the fixed one, which Week leaves empty', () => {
    const text = { head: [], tail: [], restDay: 1 };
    const walk = { ...row(4, 'Wandeling', false, true), walk: true };
    const lines = firstPlanLines(text, [row(2, 'Wandelen en joggen'), walk, row(6, 'Lange duurloop')]);
    expect(lines).toContain('Daarnaast wandel je op donderdag.');
    expect(lines).toContain('Rustdag: maandag.');
    expect(lines.join(' ')).not.toContain('Rustdag: donderdag');
    // The empty fixed rest day is "Rustdag" in Week, also when a recovery row would be a "Hersteldag".
    expect(firstPlanLines(text, [walk], false, 'active')).toContain('Rustdag: maandag.');
    expect(lines).toContain('2 trainingen per week (dinsdag: Wandelen en joggen, zaterdag: Lange duurloop).');
  });

  it('stays Dutch as a whole when the app is in English, because the proposal is stored', async () => {
    // The texts are picked when a file loads, so the language comes first.
    vi.resetModules();
    const { setTexts } = await import('../../text/language');
    setTexts('en', (await import('../../text/all.en')).texts);
    try {
      const inEnglish = await import('./firstPlan');
      expect((await import('../../text/week')).weekText.walkName).toBe('Walk');
      expect(inEnglish.firstPlanLines({ head: [], tail: [] }, [{ ...row(4, 'Wandeling', false, true), walk: true }])).toContain('Daarnaast wandel je op donderdag.');
    } finally {
      vi.resetModules();
    }
  });

  it('no fixed rest day in the text when something stands on it', () => {
    const lines = firstPlanLines({ head: [], tail: [], restDay: 1 }, [row(1, 'Bovenlichaam A', true)]);
    expect(lines.some((l) => l.startsWith('Rustdag'))).toBe(false);
  });

  it('not every week is like that: the sentence names the first full week', () => {
    expect(firstPlanLines({ head: [], tail: [] }, [row(2, 'Bovenlichaam A', true)], true)).toContain('Je eerste volle week: 1 training (dinsdag: Bovenlichaam A).');
  });
});

describe('the first proposal says nothing about what you did not choose', () => {
  it('no strength, no strength sentence', () => {
    for (const goal of ['race', 'trek'] as const) {
      const plan = buildFirstPlan({ ...defaultAnswers(goal), strength: false, beginner: true, daysPerWeek: 3, goalDate: '2027-07-10' }, templates, TODAY, NOW);
      expect(plan.lines.join(' ')).not.toMatch(/[Kk]racht(?!training)|Met krachttraining/);
      expect(plan.lines.filter((l) => l.includes('Zonder krachttraining'))).toHaveLength(1);
    }
    const said = (strengthExperience: 'beginner' | 'ervaren') => buildFirstPlan({ ...defaultAnswers('race'), beginner: true, strengthExperience, goalDate: '2027-07-10' }, templates, TODAY, NOW).lines.join(' ');
    expect(said('ervaren')).toContain('Kracht is in week 1');
    // The light start has its own sentence; the one about the ladder would not be true beside it.
    expect(said('beginner')).not.toContain('Kracht is in week 1');
    expect(said('beginner')).toContain('Je krachttraining begint licht');
  });
  it('a note about the week that already says it is without strength is the only one', () => {
    const plan = buildFirstPlan({ ...defaultAnswers('race'), strength: false, daysPerWeek: 4 }, templates, TODAY, NOW);
    expect(plan.lines.filter((l) => l.includes('Zonder krachttraining'))).toHaveLength(1);
  });
});

describe('a race that comes too early for the ladder', () => {
  it('is warned about right under the goal', () => {
    const plan = buildFirstPlan({ ...defaultAnswers('race'), race: 'full', beginner: true, goalDate: addDays(TODAY, 21) }, templates, TODAY, NOW);
    expect(plan.lines[1]).toMatch(/^(Je langste training|Je wedstrijd valt)/);
  });
});

describe('the notes name what Week shows on that day', () => {
  it('a walk is a rest day there, so it is no training in the line', () => {
    const rows = [
      { weekday: 4, name: 'Wandelen en joggen', strength: false, rest: false },
      { weekday: 6, name: 'Wandeling', strength: false, rest: true },
      { weekday: 1, name: 'Herstelwandeling', strength: false, rest: true },
    ];
    const lines = firstPlanLines({ head: [], tail: [] }, rows);
    expect(lines).toContain('1 training per week (donderdag: Wandelen en joggen).');
    expect(lines).toContain('Rustdagen: maandag en zaterdag.');
  });
  it('the note about the free weekday counts days, because a walk is one of them', () => {
    const plan = buildFirstPlan({ ...defaultAnswers('race'), daysPerWeek: 6, allowedDays: [1, 2, 3, 4, 5, 6] }, templates, TODAY, NOW);
    expect(plan.lines).toContain('Eén doordeweekse dag blijft vrij voor rust, dus het zijn 5 dagen geworden.');
  });
});

describe('the first proposal names only what the week holds', () => {
  const stronger = (daysPerWeek: number) => buildFirstPlan({ ...defaultAnswers('stronger'), beginner: true, daysPerWeek }, buildDefaultProgramData().templates, '2026-12-23', '2026-12-23T08:00:00.000Z').lines.join(' ');

  it('says nothing about walking or running in a week without a run', () => {
    const text = stronger(3);
    expect(text).not.toContain('wandel en jog');
    expect(text).toContain('Je week bestaat uit kracht.');
    expect(text).not.toContain('minuten en');
  });

  it('names only the run that is there', () => {
    expect(stronger(4)).toContain('op de plek van de rustige duurloop.');
  });
});

describe('a week with only the long run beside strength', () => {
  it('is a week of strength and running', () => {
    const text = buildFirstPlan({ ...defaultAnswers('fit'), daysPerWeek: 2 }, buildDefaultProgramData().templates, '2026-12-23', '2026-12-23T08:00:00.000Z').lines.join(' ');
    expect(text).toContain('Lange duurloop');
    expect(text).toContain('Je week bestaat uit kracht en lopen.');
    expect(text).toMatch(/Je week: \d+ minuten/);
  });
});

describe('the week you begin', () => {
  const race = (goalDate: string) => ({ ...defaultAnswers('race'), goalDate, startOn: addDays(mondayOfWeek(TODAY), 7) });
  it('is this week without an answer, and next Monday when you chose it', () => {
    expect(startMonday({}, TODAY)).toBe(mondayOfWeek(TODAY));
    expect(startMonday(race(addDays(TODAY, 100)), TODAY)).toBe(addDays(mondayOfWeek(TODAY), 7));
    const plan = buildFirstPlan(race(addDays(TODAY, 100)), templates, TODAY, NOW);
    expect(plan.program.startDate).toBe(addDays(mondayOfWeek(TODAY), 7));
    expect(plan.lines.join(' ')).toContain(`Je begint op ${longDayNL(plan.program.startDate)}.`);
  });
  it('is this week when the answer is of an earlier week, or when the goal comes before that week is over', () => {
    expect(startMonday({ startOn: mondayOfWeek(TODAY) }, TODAY)).toBe(mondayOfWeek(TODAY));
    const lastDay = addDays(mondayOfWeek(TODAY), 13);
    expect(startMonday(race(lastDay), TODAY)).toBe(mondayOfWeek(TODAY));
    expect(canStartNextWeek([lastDay], TODAY)).toBe(false);
    expect(canStartNextWeek([addDays(lastDay, 1), undefined, addDays(TODAY, -3)], TODAY)).toBe(true);
  });
  it('without days chosen it is the plan with every day', () => {
    const every = buildFirstPlan({ ...defaultAnswers('fit'), allowedDays: [1, 2, 3, 4, 5, 6, 7] }, templates, TODAY, NOW);
    expect(buildFirstPlan(defaultAnswers('fit'), templates, TODAY, NOW).settings).toEqual(every.settings);
    expect(every.allowedDays).toHaveLength(7);
  });
});
