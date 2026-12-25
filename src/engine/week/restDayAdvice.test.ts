import { describe, it, expect } from 'vitest';
import { movedFromRestDay } from './restDayProposal';
import { restDayRhythm, restDayRhythmOffer, rhythmAdviceId, RHYTHM_MIN_WEEKS, type RhythmInput, type RhythmOfferInput, type RhythmPlan } from './restDayAdvice';
import type { PlanChangeItem } from '../../models/planChange';
import type { PlannedSession } from '../../models/training';
import { addDays } from '../../utils/dates';

// Today is a Monday, and the eight weeks before it start on the first Monday.
const TODAY = '2026-12-14';
const FIRST_MONDAY = '2026-10-19';

type L = RhythmInput['logs'][number];
const log = (date: string, type: L['type'] = 'strength'): L => ({ completedDate: date, plannedSessionId: undefined, source: 'manual', type });

// `weekdays[w]` holds the weekdays, 1 to 7, on which you trained in week w.
function weeksOf(weekdays: number[][]): L[] {
  return weekdays.flatMap((days, w) => days.map((wd) => log(addDays(FIRST_MONDAY, w * 7 + wd - 1))));
}
const same = (days: number[], n = 8) => Array.from({ length: n }, () => days);

const base = (over: Partial<RhythmInput> = {}): RhythmInput => ({
  today: TODAY, restDay: 1, logs: weeksOf(same([1, 2, 4, 6, 7])), planned: [], weekendHeavy: true, ...over,
});

describe('restDayRhythm', () => {
  it('proposes Friday when you do train on your Monday and Friday is always free', () => {
    const r = restDayRhythm(base())!;
    expect(r).toMatchObject({ restDay: 5, from: 1, weeks: 8, trainedNow: 8, freeCandidate: 8 });
    expect(r.line).toBe('Je traint op maandag in 8 van de 8 weken. Vrijdag was vrij in 8 van de 8.');
  });

  it('names the real numbers', () => {
    const logs = weeksOf([[1, 2], [2, 4], [1, 4], [2, 4], [1, 2], [2, 4], [1, 4], [2, 4]]);
    // Monday in 4 of 8, Friday never.
    expect(restDayRhythm(base({ logs }))!.line).toBe('Je traint op maandag in 4 van de 8 weken. Vrijdag was vrij in 8 van de 8.');
  });

  it('Monday wins when your rest day is Friday and Monday is free', () => {
    const r = restDayRhythm(base({ restDay: 5, logs: weeksOf(same([2, 4, 5, 6, 7])) }))!;
    expect(r.restDay).toBe(1);
  });

  it('does not choose Friday when Monday itself was not often trained, nor Monday when your rest day is already the best', () => {
    // The rest day is Tuesday, with training on Tuesday and Monday, and Friday is free.
    const r = restDayRhythm(base({ restDay: 2, logs: weeksOf(same([1, 2, 4, 6, 7])) }))!;
    expect(r.restDay).toBe(5);
  });

  it('gives nothing when you do not train often enough on your rest day', () => {
    const logs = weeksOf([[1, 2], [2, 4], [2, 4], [2, 4], [1, 4], [2, 4], [2, 4], [2, 4]]);
    // Monday in 2 of 8, below the threshold of 3.
    expect(restDayRhythm(base({ logs }))).toBeUndefined();
  });

  it('gives nothing without a heavy Saturday or Sunday', () => {
    expect(restDayRhythm(base({ weekendHeavy: false }))).toBeUndefined();
  });

  it('gives nothing with a gentle entry', () => {
    expect(restDayRhythm(base({ quiet: true }))).toBeUndefined();
  });

  it('gives nothing when Friday itself is often trained', () => {
    expect(restDayRhythm(base({ logs: weeksOf(same([1, 2, 4, 5, 7])) }))).toBeUndefined();
  });

  it('does not count a week with a vacation day, and gives nothing under six weeks', () => {
    const excluded = new Set<string>();
    for (let w = 0; w < 3; w++) excluded.add(addDays(FIRST_MONDAY, w * 7 + 2));
    expect(RHYTHM_MIN_WEEKS).toBe(6);
    expect(restDayRhythm(base({ excludedDays: excluded }))).toBeUndefined();
    const two = new Set([addDays(FIRST_MONDAY, 2), addDays(FIRST_MONDAY, 9)]);
    expect(restDayRhythm(base({ excludedDays: two }))!.weeks).toBe(6);
  });

  it('does not count a week without training', () => {
    const logs = weeksOf([[], [], [1, 2, 4], [1, 2, 4], [1, 2, 4], [1, 2, 4], [1, 2, 4], [1, 2, 4]]);
    expect(restDayRhythm(base({ logs }))!.weeks).toBe(6);
  });

  it('does not count Herstel as training', () => {
    const logs = weeksOf(same([2, 4, 6, 7]));
    const walks = Array.from({ length: 8 }, (_, w) => log(addDays(FIRST_MONDAY, w * 7), 'recovery'));
    expect(restDayRhythm(base({ logs: [...logs, ...walks] }))).toBeUndefined();
  });

  it('does not count the week of today', () => {
    // The only training on the Monday of today itself does not change the outcome.
    const r = restDayRhythm(base({ logs: [...weeksOf(same([1, 2, 4, 6, 7])), log(TODAY)] }))!;
    expect(r.weeks).toBe(8);
  });
});

const session = (id: string, date: string, templateId = 'tpl_upper_b', extra: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId, scheduledDate: date, weekStartDate: addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7)), status: 'planned', order: 0, ...extra,
});
const move = (id: string, fromDate: string, toDate: string): PlanChangeItem => ({ plannedSessionId: id, action: 'move', fromDate, toDate, reason: 'x', generatedBy: ['test'] });
const plan = (changes: PlanChangeItem[], remaining: RhythmPlan['remaining'] = []): RhythmPlan => ({
  proposal: { id: 'p', trigger: 'availability_changed', issue: 'x', changes, alternatives: [], consequences: '', explanation: '', createdAt: '2026-12-14T00:00:00Z' },
  remaining,
});
const finding = (rule: string) => ({ rule, date: '2026-12-18', sessionIds: [], subjectId: 'a', level: 3, message: '' }) as unknown as RhythmPlan['remaining'][number];

const offerBase = (over: Partial<RhythmOfferInput> = {}): RhythmOfferInput => ({
  ...base(),
  // The training of Friday the 18th goes to Monday the 21st, and Herstel goes from Monday to Friday.
  sessions: [session('up', '2026-12-18'), session('walk', '2026-12-21', 'tpl_herstel')],
  isRestTemplate: (id) => id === 'tpl_herstel',
  plan: () => plan([move('up', '2026-12-18', '2026-12-21'), move('walk', '2026-12-21', '2026-12-25')]),
  ...over,
});

describe('restDayRhythmOffer', () => {
  it('gives the advice with the proposal when the training has a place', () => {
    const offer = restDayRhythmOffer(offerBase())!;
    expect(offer.restDay).toBe(5);
    expect(offer.plan.proposal.changes).toHaveLength(2);
  });

  it('gives nothing when the proposal lets a training lapse', () => {
    const remove: PlanChangeItem = { plannedSessionId: 'up', action: 'remove', fromDate: '2026-12-18', reason: 'x', generatedBy: ['test'] };
    expect(restDayRhythmOffer(offerBase({ plan: () => plan([remove, move('walk', '2026-12-21', '2026-12-25')]) }))).toBeUndefined();
  });

  it('gives nothing when after the proposal there is still a training on the new rest day (a slot of yours, a test, a trek)', () => {
    const locked = session('up', '2026-12-18', 'tpl_upper_b', { lock: { by: 'user', at: '2026-12-01T08:00:00Z' } });
    const o = offerBase({ sessions: [locked, session('walk', '2026-12-21', 'tpl_herstel')], plan: () => plan([move('walk', '2026-12-21', '2026-12-25')]) });
    expect(restDayRhythmOffer(o)).toBeUndefined();
  });

  it('leaves a training after the coming two weeks out of account', () => {
    const far = session('far', '2027-01-08');
    const o = offerBase({ sessions: [...offerBase().sessions, far] });
    expect(restDayRhythmOffer(o)).toBeDefined();
  });

  it('gives nothing without changes: there is nothing that moves', () => {
    expect(restDayRhythmOffer(offerBase({ plan: () => plan([]) }))).toBeUndefined();
  });

  it('gives nothing when the week check finds something new in it, but does when it was there already', () => {
    const p = (day: number) => (day === 5 ? plan([move('up', '2026-12-18', '2026-12-21'), move('walk', '2026-12-21', '2026-12-25')], [finding('LEG-SPACING')]) : plan([], []));
    expect(restDayRhythmOffer(offerBase({ plan: p }))).toBeUndefined();
    const same = (day: number) => (day === 5 ? plan([move('up', '2026-12-18', '2026-12-21'), move('walk', '2026-12-21', '2026-12-25')], [finding('LEG-SPACING')]) : plan([], [finding('LEG-SPACING')]));
    expect(restDayRhythmOffer(offerBase({ plan: same }))).toBeDefined();
  });

  it('gives nothing when the rhythm does not ask for it', () => {
    expect(restDayRhythmOffer(offerBase({ weekendHeavy: false }))).toBeUndefined();
  });
});

describe('rhythmAdviceId', () => {
  it('is per candidate day and per block of eight weeks', () => {
    expect(rhythmAdviceId(5, '2026-12-14')).toBe(rhythmAdviceId(5, '2026-12-15'));
    expect(rhythmAdviceId(5, '2026-12-14')).not.toBe(rhythmAdviceId(1, '2026-12-14'));
    expect(rhythmAdviceId(5, '2026-12-14')).not.toBe(rhythmAdviceId(5, '2027-02-20'));
  });
});

describe('movedFromRestDay', () => {
  const names: Record<string, string> = { up: 'Bovenlichaam B', low: 'Beenkracht', walk: 'Herstel' };
  const nameOf = (id: string) => names[id];

  it('names the training of the new rest day and where it goes, once', () => {
    const changes = [move('up', '2026-12-18', '2026-12-21'), move('up', '2026-12-25', '2026-12-28'), move('walk', '2026-12-21', '2026-12-25')];
    expect(movedFromRestDay(changes, 5, nameOf)).toEqual(['Bovenlichaam B gaat van vrijdag naar maandag.']);
  });

  it('puts two trainings with the same destination in one sentence', () => {
    expect(movedFromRestDay([move('up', '2026-12-18', '2026-12-21'), move('low', '2026-12-18', '2026-12-21')], 5, nameOf)).toEqual(['Bovenlichaam B en Beenkracht gaan van vrijdag naar maandag.']);
  });

  it('is silent about a training that does not come from the new rest day or does not leave it', () => {
    expect(movedFromRestDay([move('walk', '2026-12-21', '2026-12-25')], 5, nameOf)).toEqual([]);
    expect(movedFromRestDay([move('up', '2026-12-18', '2026-12-18')], 5, nameOf)).toEqual([]);
  });
});
