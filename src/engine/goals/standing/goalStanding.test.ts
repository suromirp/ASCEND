import { describe, expect, it } from 'vitest';
import type { TrainingGoal } from '../../../models/goals';
import type { SessionLog, SessionTemplate } from '../../../models/training';
import type { WeekReview } from '../../week/weekReview';
import { addDays, mondayOfWeek } from '../../../utils/dates';
import { goalStanding } from './goalStanding';
import type { DirectionWeeks, LiftFact, StandingInputs } from './types';

// Made up. Every group gets one answer, and every sentence says only what the logs or the plan hold.
const TODAY = '2027-03-05';
const TEMPLATES = [
  { id: 'run', name: 'Rustige duurloop', type: 'cardio', durationVariants: { full: 40, short: 25 } },
  { id: 'long', name: 'Lange duurloop', type: 'cardio', durationVariants: { full: 60, short: 40 } },
  { id: 'hike', name: 'Lange wandeling', type: 'hiking', durationVariants: { full: 120, short: 60 } },
  { id: 'gym', name: 'Hele lichaam', type: 'strength', durationVariants: { full: 50, short: 30 } },
] as unknown as SessionTemplate[];

let n = 0;
const log = (day: string, templateId = 'run', durationMinutes = 40, extra: Partial<SessionLog> = {}): SessionLog => ({
  id: `l${n++}`, templateId, completedDate: day, completedAt: `${day}T10:00:00Z`, variant: 'full', durationMinutes, source: 'manual',
  type: templateId === 'gym' ? 'strength' : templateId === 'hike' ? 'hiking' : 'cardio', ...(templateId === 'gym' ? {} : { sport: templateId === 'hike' ? 'hiking' : 'running' }), ...extra,
}) as SessionLog;

const weeksOf = (done: number, planned: number, missed: string[][] = []) => {
  const reviews = [0, 1, 2, 3].map((w) => ({ weekStart: addDays(mondayOfWeek(TODAY), -7 * (w + 1)), plannedWeek: { done: done / 4, planned: planned / 4 }, missedTemplateIds: missed[w] ?? [] })) as unknown as WeekReview[];
  return { reviews, weeks: 4, done, planned, keyDone: 0, keyPlanned: 0, enough: true };
};
const NOT_YET = { reviews: [], weeks: 0, done: 0, planned: 0, keyDone: 0, keyPlanned: 0, enough: false };

const goal = (kind: string, over: Partial<TrainingGoal> = {}): TrainingGoal => ({
  id: 'g', name: 'Mijn doel', kind, status: 'active', targetDate: '2027-05-08', requirements: [], details: {}, createdAt: '2027-01-01T08:00:00Z', updatedAt: '2027-01-01T08:00:00Z', ...over,
}) as TrainingGoal;
const race = (targetMinutes?: number) => goal('run_race', { details: { distanceKm: 10, ...(targetMinutes ? { targetMinutes } : {}) } });

const LOGS = [log('2027-02-10', 'run', 30), log('2027-02-20', 'long', 45), log('2027-03-01', 'long', 55), log('2027-03-03', 'run', 40)];
const standing = (over: Partial<StandingInputs> = {}) => goalStanding({
  today: TODAY, program: null, plannedSessions: [], logs: LOGS, templates: TEMPLATES, goal: race(), adherence: weeksOf(15, 16), lifts: [], strengthOn: false,
  legs: { level: 0, warn: false }, restWeek: false, advice: [], injuries: [], ...over,
});
const row = (s: ReturnType<typeof standing>, id: string) => s.rows.find((r) => r.id === id)?.answer;

const forecast = (verdict: 'solid' | 'edge' | 'beyond', habit?: { planned: number; done: number }) => ({
  status: 'ok', forecast: { fast: 51, slow: 55, verdict, ends: { from: '51', to: '55', unit: 'minutes' }, habit },
}) as unknown as StandingInputs['expected'];

describe('the first thing that holds is the answer', () => {
  const ill = [{ id: 'i', kind: 'below_neck' as const, startDate: '2027-03-04' }];
  const knee = [{ id: 'p', date: '2027-03-03', bodyPart: 'Knie', severity: 'matig' as const, kind: 'pijn' as const }];

  it('ill goes before pain, pain before being behind', () => {
    expect(standing({ illness: ill, injuries: knee, adherence: weeksOf(4, 16) }).state).toBe('ill');
    expect(standing({ injuries: knee, adherence: weeksOf(4, 16) }).state).toBe('pain');
    expect(standing({ adherence: weeksOf(4, 16) }).state).toBe('behind');
  });

  it('ill with a fever never says that you may train, and the goal stays', () => {
    const s = standing({ illness: ill });
    expect(s).toMatchObject({ answer: 'Eerst beter worden', line: 'Je meldde gisteren koorts of klachten op je borst, dus train nu niet. Wat je mist, hoef je niet in te halen.', step: { kind: 'recover' } });
    expect(row(s, 'since')).toBe('Gisteren, 1 dag');
    expect(row(s, 'goal')).toBe('Blijft staan');
  });

  it('a race on the day itself, with nothing about being behind', () => {
    expect(standing({ goal: goal('run_race', { targetDate: TODAY }), adherence: weeksOf(4, 16) })).toMatchObject({ state: 'underway', when: 'vandaag' });
  });

  it('light pain stays in the row about your body, and old pain too', () => {
    const light = standing({ injuries: [{ ...knee[0], severity: 'licht' }] });
    expect(light.state).toBe('course');
    expect(row(light, 'body')).toBe('Fris, pijn: knie');
    expect(standing({ injuries: [{ ...knee[0], date: '2027-02-10' }] }).state).toBe('course');
  });

  it('pain names a score only when you gave one, and a calmer week only when it is ready', () => {
    const scored = log('2027-03-03', 'run', 30, { painReports: [{ area: 'Knie', score: 6 }] });
    const s = standing({ logs: [...LOGS, scored], injuries: [{ ...knee[0], fromLogId: scored.id }], advice: [{ id: 'a1', ruleId: 'PAIN-SPOT' }] });
    expect(s.line).toContain('pijn 6 van 10');
    const old = log('2027-03-03', 'run', 30, { painAreas: ['Knie'] });
    const none = standing({ logs: [...LOGS, old], injuries: [{ ...knee[0], fromLogId: old.id }] });
    expect(none.line).toBe('Je meldde woensdag dat je hier pijn hebt. Stop als het tijdens een training erger wordt.');
    expect(none.step).toBeUndefined();
    expect(row(none, 'pain')).toBe('Matig');
  });
});

describe('beginning and coming back', () => {
  const soon = { id: 's', templateId: 'long', scheduledDate: '2027-03-09', weekStartDate: '2027-03-08', status: 'planned', order: 0 } as StandingInputs['plannedSessions'][number];
  it('a plan that begins later says the day, and shows nothing as missed', () => {
    const s = standing({ program: { startDate: '2027-03-08', phases: [] } as never, logs: [], plannedSessions: [soon], adherence: NOT_YET });
    expect(s).toMatchObject({ state: 'notYet', line: 'Je plan begint op ma 8 mrt. Voor die tijd hoef je geen training te doen.' });
    expect(s.rows).toHaveLength(1);
  });

  it('the first training is named, also when the first weeks say nothing yet', () => {
    expect(row(standing({ logs: [], plannedSessions: [soon], adherence: NOT_YET }), 'next')).toBe('Lange duurloop, di 9 mrt');
    expect(standing({ adherence: NOT_YET })).toMatchObject({ state: 'started', line: 'Je deed al 4 trainingen. Na twee volle weken zie je hier of je op schema ligt.' });
  });

  it('in the first weeks a test already says whether the time fits', () => {
    expect(standing({ goal: race(47), expected: forecast('beyond'), adherence: NOT_YET })).toMatchObject({ state: 'beyond', answer: '47:00 haal je nu niet' });
  });

  it('on holiday nothing counts as missed; without a gym you simply go on', () => {
    const period = { id: 'v', startDate: '2027-03-01', endDate: '2027-03-10' };
    expect(standing({ leave: [{ ...period, kind: 'no_training' }], adherence: weeksOf(4, 16) }).state).toBe('awayNow');
    expect(standing({ leave: [{ ...period, kind: 'no_gym' }] }).state).toBe('course');
  });

  it('after a pause it names the days only when they are the reason', () => {
    const advice = [{ id: 'r', ruleId: 'REENTRY' }];
    expect(standing({ logs: LOGS.slice(0, 2), advice })).toMatchObject({ state: 'back', line: 'Je trainde 13 dagen niet. Er staat een rustigere week voor je klaar.', step: { kind: 'advice', adviceId: 'r' } });
    expect(standing({ advice }).line).toBe('Je trainde de laatste twee weken weinig. Er staat een rustigere week voor je klaar.');
  });
});

describe('a race', () => {
  it('without a goal time: how the longest run grew, in minutes', () => {
    const s = standing();
    expect(s).toMatchObject({ answer: 'Je ligt op schema', name: 'Mijn doel', when: 'nog 10 weken' });
    expect(s.line).toBe('Je langste loop ging van 30 min naar 55 min.');
    expect(s.picture).toMatchObject({ kind: 'line', startLabel: '30 min', now: { label: 'Nu 55 min' } });
  });

  it.each([['solid', '52:00 is haalbaar', false], ['edge', '52:00 wordt krap', false], ['beyond', '52:00 haal je nu niet', true]] as const)('a goal time that is %s', (verdict, answer, warn) => {
    const s = standing({ goal: race(52), expected: forecast(verdict) });
    expect(s).toMatchObject({ answer, warn, picture: { kind: 'time', lo: '51', hi: '55' } });
    expect(s.line).toContain('verwacht je op 8 mei 51 tot 55 minuten.');
    if (verdict === 'beyond') expect(s.line).toContain('Je doel blijft staan tot jij het verandert.');
  });

  it('names running more often only when you clearly run less than planned', () => {
    expect(row(standing({ goal: race(52), expected: forecast('edge', { planned: 3, done: 2 }) }), 'helps')).toBe('3 keer per week lopen, nu 2');
    expect(row(standing({ goal: race(52), expected: forecast('edge', { planned: 3, done: 2.8 }) }), 'helps')).toBeUndefined();
  });

  it('a goal time without a test is no verdict', () => {
    const s = standing({ goal: race(52), expected: { status: 'none' } });
    expect(s).toMatchObject({ state: 'noTest', answer: 'Je ligt op schema' });
    expect(s.line).toContain('Of 52:00 haalbaar is, weet je na een testloop.');
  });

  it('behind: names the training that fell away most, and offers fewer days', () => {
    const s = standing({ adherence: weeksOf(6, 16, [['long'], ['long', 'run'], ['long'], []]) });
    expect(s).toMatchObject({ state: 'behind', line: 'Je deed 6 van de 16 trainingen van de laatste 4 weken. Inhalen hoeft niet, een week die past helpt meer.', step: { to: 'planning', jumpTo: 'bundel-dagen' } });
    expect(row(s, 'often')).toBe('Lange duurloop, 3 van 4 weken');
  });

  it('a lighter week says so', () => {
    expect(standing({ restWeek: true }).line).toBe('Je langste loop ging van 30 min naar 55 min. Deze week is met opzet lichter.');
  });
});

describe('a trek and getting stronger', () => {
  const trek = goal('trek_hut', { details: { days: 10 }, requirements: [
    { id: 'a', kind: 'distance', scope: 'TOTAL_EVENT', target: { amount: 150, unit: 'km' }, discipline: 'hiking' }, { id: 'b', kind: 'eventDays', scope: 'TOTAL_EVENT', target: { amount: 10, unit: 'days' } },
    { id: 'c', kind: 'elevationGain', scope: 'TOTAL_EVENT', target: { amount: 7000, unit: 'm' } }, { id: 'd', kind: 'elevationLoss', scope: 'TOTAL_EVENT', target: { amount: 7000, unit: 'm' } },
  ] as TrainingGoal['requirements'] });

  it('a trek sets your longest hike beside a day of it', () => {
    const s = standing({ goal: trek, logs: [log('2027-02-14', 'hike', 90), log('2027-02-28', 'hike', 125)] });
    expect(s.line).toMatch(/^Een dag van je tocht vraagt \d:\d\d uur lopen\. Jouw langste wandeling is nu 2:05 uur\.$/);
    expect(s.picture).toMatchObject({ kind: 'line', sport: 'mountain', now: { label: 'Nu 2:05 uur' } });
    expect(standing({ goal: trek, logs: LOGS }).line).toContain('Je langste wandeling komt nog.');
  });

  const lift = (name: string, now: number, then?: number, stuckWeeks = 0): LiftFact => ({ name, sessions: 6, unit: 'kg', now, then, stuckWeeks });
  it.each([
    ['strength-up', [lift('A', 80, 70), lift('B', 50, 45), lift('C', 40, 40)]],
    ['strength-same', [lift('A', 80, 70), lift('B', 50, 50), lift('C', 40, 40)]],
    ['strength-down', [lift('A', 70, 80), lift('B', 45, 50), lift('C', 40, 40)]],
    ['strength-early', [lift('A', 80), lift('B', 50)]],
  ])('%s', (state, lifts) => {
    expect(standing({ goal: goal('stronger'), strengthOn: true, lifts, logs: [log('2027-03-03', 'gym')] }).state).toBe(state);
  });

  it('names the exercise that is stuck', () => {
    expect(row(standing({ goal: goal('stronger'), strengthOn: true, lifts: [lift('A', 80, 70), lift('Roeien', 50, 50, 5)] }), 'stuck')).toBe('Roeien, 5 weken');
  });

  it('strength beside a race is one row, and none when strength is off', () => {
    const lifts = [lift('A', 80, 70)];
    expect(row(standing({ strengthOn: true, lifts }), 'strength')).toBe('Gaat vooruit');
    expect(row(standing({ lifts }), 'strength')).toBeUndefined();
  });
});

describe('without a day to train for', () => {
  const weeks = (minutes: number[], id: DirectionWeeks['id'] = 'maintain', target = 150): DirectionWeeks => ({ id, label: 'Fit blijven', target, weeks: minutes.map((m) => ({ minutes: m, target, light: false })) });
  const of = (d: DirectionWeeks, over: Partial<StandingInputs> = {}) => standing({ goal: undefined, direction: d, ...over });

  it('keeping it up is enough', () => {
    expect(of(weeks([150, 140, 155, 150, 160, 40]))).toMatchObject({ state: 'week-steady', when: '150 minuten per week', line: 'Van de laatste 5 weken haalde je er 5. Meer hoeft niet.' });
  });
  it('less than you chose: a smaller number, never a harder push', () => {
    expect(of(weeks([60, 70, 150, 50, 40]))).toMatchObject({ state: 'week-less', step: { jumpTo: 'weekbudget' } });
  });
  it('getting fitter names the growth of a usual week', () => {
    expect(of(weeks([90, 100, 110, 120, 130, 60], 'improve', 100))).toMatchObject({ state: 'week-more', line: 'Een gewone week ging van 95 naar 125 minuten.' });
  });
  it('one full week says nothing yet', () => {
    expect(of(weeks([150, 40])).state).toBe('week-first');
  });
  it('taking it easy counts days, not minutes you fell short', () => {
    const s = of(weeks([10, 10, 10], 'easy', 90));
    expect(s).toMatchObject({ state: 'easy', answer: 'Je bewoog 2 keer', picture: { kind: 'days', done: [true, false, true, false, false, false, false] } });
    expect(s.step).toBeUndefined();
  });
  it('a goal that is over asks for its closing', () => {
    expect(standing({ goal: undefined, closing: goal('run_race', { targetDate: '2027-02-20' }) })).toMatchObject({ state: 'done', name: 'Mijn doel', when: 'geweest' });
  });
});

it('at most three rows, your body last, and no row twice', () => {
  const s = standing({ goal: race(52), expected: forecast('edge', { planned: 3, done: 1 }), strengthOn: true, lifts: [{ name: 'A', sessions: 4, unit: 'kg', now: 80, then: 70, stuckWeeks: 0 }] });
  expect(s.rows).toHaveLength(3);
  expect(s.rows.at(-1)?.id).toBe('body');
  expect(new Set(s.rows.map((r) => r.id)).size).toBe(3);
});
