import { describe, it, expect } from 'vitest';
import { movedFromRestDay } from './restDayProposal';
import { restDayRhythm, restDayRhythmOffer, rhythmAdviceId, RHYTHM_MIN_WEEKS, type RhythmInput, type RhythmOfferInput, type RhythmPlan } from './restDayAdvice';
import type { PlanChangeItem } from '../models/planChange';
import type { PlannedSession } from '../models/training';
import { addDays } from '../utils/dates';

// Nagemaakt: vandaag is maandag 14 december 2026; de acht weken ervoor beginnen op maandag 19 oktober.
const TODAY = '2026-12-14';
const FIRST_MONDAY = '2026-10-19';

type L = RhythmInput['logs'][number];
const log = (date: string, type: L['type'] = 'strength'): L => ({ completedDate: date, plannedSessionId: undefined, source: 'manual', type });

// `weekdays[w]` zijn de weekdagen (1 tot 7) waarop je in week w trainde.
function weeksOf(weekdays: number[][]): L[] {
  return weekdays.flatMap((days, w) => days.map((wd) => log(addDays(FIRST_MONDAY, w * 7 + wd - 1))));
}
const same = (days: number[], n = 8) => Array.from({ length: n }, () => days);

const base = (over: Partial<RhythmInput> = {}): RhythmInput => ({
  today: TODAY, restDay: 1, logs: weeksOf(same([1, 2, 4, 6, 7])), planned: [], weekendHeavy: true, ...over,
});

describe('restDayRhythm', () => {
  it('stelt de vrijdag voor als je op je maandag toch traint en vrijdag altijd vrij is', () => {
    const r = restDayRhythm(base())!;
    expect(r).toMatchObject({ restDay: 5, from: 1, weeks: 8, trainedNow: 8, freeCandidate: 8 });
    expect(r.line).toBe('Je traint op maandag in 8 van de 8 weken. Vrijdag was vrij in 8 van de 8.');
  });

  it('noemt de echte aantallen', () => {
    const logs = weeksOf([[1, 2], [2, 4], [1, 4], [2, 4], [1, 2], [2, 4], [1, 4], [2, 4]]);
    // maandag in 4 van 8, vrijdag nooit
    expect(restDayRhythm(base({ logs }))!.line).toBe('Je traint op maandag in 4 van de 8 weken. Vrijdag was vrij in 8 van de 8.');
  });

  it('wint de maandag als je rustdag de vrijdag is en de maandag vrij', () => {
    const r = restDayRhythm(base({ restDay: 5, logs: weeksOf(same([2, 4, 5, 6, 7])) }))!;
    expect(r.restDay).toBe(1);
  });

  it('kiest de vrijdag niet als de maandag zelf vaak getraind is, en de maandag niet als je rustdag al de beste is', () => {
    // rustdag dinsdag, getraind op dinsdag en maandag, vrijdag vrij
    const r = restDayRhythm(base({ restDay: 2, logs: weeksOf(same([1, 2, 4, 6, 7])) }))!;
    expect(r.restDay).toBe(5);
  });

  it('geeft niets als je op je rustdag niet vaak genoeg traint', () => {
    const logs = weeksOf([[1, 2], [2, 4], [2, 4], [2, 4], [1, 4], [2, 4], [2, 4], [2, 4]]);
    // maandag in 2 van 8: onder de drempel van 3
    expect(restDayRhythm(base({ logs }))).toBeUndefined();
  });

  it('geeft niets zonder zware zaterdag of zondag', () => {
    expect(restDayRhythm(base({ weekendHeavy: false }))).toBeUndefined();
  });

  it('geeft niets bij een rustiger instap', () => {
    expect(restDayRhythm(base({ quiet: true }))).toBeUndefined();
  });

  it('geeft niets als de vrijdag zelf vaak getraind is', () => {
    expect(restDayRhythm(base({ logs: weeksOf(same([1, 2, 4, 5, 7])) }))).toBeUndefined();
  });

  it('telt een week met een vakantiedag niet mee, en geeft niets onder de zes weken', () => {
    const excluded = new Set<string>();
    for (let w = 0; w < 3; w++) excluded.add(addDays(FIRST_MONDAY, w * 7 + 2));
    expect(RHYTHM_MIN_WEEKS).toBe(6);
    expect(restDayRhythm(base({ excludedDays: excluded }))).toBeUndefined();
    const two = new Set([addDays(FIRST_MONDAY, 2), addDays(FIRST_MONDAY, 9)]);
    expect(restDayRhythm(base({ excludedDays: two }))!.weeks).toBe(6);
  });

  it('telt een week zonder training niet mee', () => {
    const logs = weeksOf([[], [], [1, 2, 4], [1, 2, 4], [1, 2, 4], [1, 2, 4], [1, 2, 4], [1, 2, 4]]);
    expect(restDayRhythm(base({ logs }))!.weeks).toBe(6);
  });

  it('telt Herstel niet als training', () => {
    const logs = weeksOf(same([2, 4, 6, 7]));
    const walks = Array.from({ length: 8 }, (_, w) => log(addDays(FIRST_MONDAY, w * 7), 'recovery'));
    expect(restDayRhythm(base({ logs: [...logs, ...walks] }))).toBeUndefined();
  });

  it('telt de week van vandaag niet mee', () => {
    // de enige training op maandag 14 december zelf verandert de uitkomst niet
    const r = restDayRhythm(base({ logs: [...weeksOf(same([1, 2, 4, 6, 7])), log(TODAY)] }))!;
    expect(r.weeks).toBe(8);
  });
});

// ---- het voorstel -------------------------------------------------------------------------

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
  // De training van vrijdag 18 december gaat naar maandag 21 december, Herstel van maandag naar vrijdag.
  sessions: [session('up', '2026-12-18'), session('walk', '2026-12-21', 'tpl_herstel')],
  isRestTemplate: (id) => id === 'tpl_herstel',
  plan: () => plan([move('up', '2026-12-18', '2026-12-21'), move('walk', '2026-12-21', '2026-12-25')]),
  ...over,
});

describe('restDayRhythmOffer', () => {
  it('geeft het advies met het voorstel als de training een plek heeft', () => {
    const offer = restDayRhythmOffer(offerBase())!;
    expect(offer.restDay).toBe(5);
    expect(offer.plan.proposal.changes).toHaveLength(2);
  });

  it('geeft niets als het voorstel een training laat vervallen', () => {
    const remove: PlanChangeItem = { plannedSessionId: 'up', action: 'remove', fromDate: '2026-12-18', reason: 'x', generatedBy: ['test'] };
    expect(restDayRhythmOffer(offerBase({ plan: () => plan([remove, move('walk', '2026-12-21', '2026-12-25')]) }))).toBeUndefined();
  });

  it('geeft niets als er na het voorstel nog een training op de nieuwe rustdag staat (een slot van jou, een test, een tocht)', () => {
    const locked = session('up', '2026-12-18', 'tpl_upper_b', { lock: { by: 'user', at: '2026-12-01T08:00:00Z' } });
    const o = offerBase({ sessions: [locked, session('walk', '2026-12-21', 'tpl_herstel')], plan: () => plan([move('walk', '2026-12-21', '2026-12-25')]) });
    expect(restDayRhythmOffer(o)).toBeUndefined();
  });

  it('laat een training van na de komende twee weken buiten beschouwing', () => {
    const far = session('far', '2027-01-08');
    const o = offerBase({ sessions: [...offerBase().sessions, far] });
    expect(restDayRhythmOffer(o)).toBeDefined();
  });

  it('geeft niets zonder wijzigingen: er is niets dat verschuift', () => {
    expect(restDayRhythmOffer(offerBase({ plan: () => plan([]) }))).toBeUndefined();
  });

  it('geeft niets als de weekcontrole er iets nieuws van vindt, wel als dat er al was', () => {
    const p = (day: number) => (day === 5 ? plan([move('up', '2026-12-18', '2026-12-21'), move('walk', '2026-12-21', '2026-12-25')], [finding('LEG-SPACING')]) : plan([], []));
    expect(restDayRhythmOffer(offerBase({ plan: p }))).toBeUndefined();
    const same = (day: number) => (day === 5 ? plan([move('up', '2026-12-18', '2026-12-21'), move('walk', '2026-12-21', '2026-12-25')], [finding('LEG-SPACING')]) : plan([], [finding('LEG-SPACING')]));
    expect(restDayRhythmOffer(offerBase({ plan: same }))).toBeDefined();
  });

  it('geeft niets als het ritme er niet om vraagt', () => {
    expect(restDayRhythmOffer(offerBase({ weekendHeavy: false }))).toBeUndefined();
  });
});

describe('rhythmAdviceId', () => {
  it('is per kandidaatdag en per blok van acht weken', () => {
    expect(rhythmAdviceId(5, '2026-12-14')).toBe(rhythmAdviceId(5, '2026-12-15'));
    expect(rhythmAdviceId(5, '2026-12-14')).not.toBe(rhythmAdviceId(1, '2026-12-14'));
    expect(rhythmAdviceId(5, '2026-12-14')).not.toBe(rhythmAdviceId(5, '2027-02-20'));
  });
});

describe('movedFromRestDay', () => {
  const names: Record<string, string> = { up: 'Bovenlichaam B', low: 'Beenkracht', walk: 'Herstel' };
  const nameOf = (id: string) => names[id];

  it('noemt de training van de nieuwe rustdag en waar die heen gaat, één keer', () => {
    const changes = [move('up', '2026-12-18', '2026-12-21'), move('up', '2026-12-25', '2026-12-28'), move('walk', '2026-12-21', '2026-12-25')];
    expect(movedFromRestDay(changes, 5, nameOf)).toEqual(['Bovenlichaam B gaat van vrijdag naar maandag.']);
  });

  it('zet twee trainingen met dezelfde bestemming in één zin', () => {
    expect(movedFromRestDay([move('up', '2026-12-18', '2026-12-21'), move('low', '2026-12-18', '2026-12-21')], 5, nameOf)).toEqual(['Bovenlichaam B en Beenkracht gaan van vrijdag naar maandag.']);
  });

  it('zwijgt over een training die niet van de nieuwe rustdag komt, of er niet vandaan gaat', () => {
    expect(movedFromRestDay([move('walk', '2026-12-21', '2026-12-25')], 5, nameOf)).toEqual([]);
    expect(movedFromRestDay([move('up', '2026-12-18', '2026-12-18')], 5, nameOf)).toEqual([]);
  });
});
