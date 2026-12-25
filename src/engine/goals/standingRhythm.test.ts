import { describe, it, expect } from 'vitest';
import { buildRhythm, loadVerdict, standingSentence } from './standingRhythm';
import { adherenceSummary, type Adherence } from '../route/onCourse';
import type { WeekReview } from '../week/weekReview';
import type { WeekLoad } from './standing';

const review = (weekStart: string, done: number, planned: number, over: Partial<WeekReview> = {}): WeekReview => ({
  weekStart, title: '', done, planned, plannedWeek: { done, planned }, minutes: 0, perSport: [], missed: [], missedTemplateIds: [], keyPlanned: 1, keyDone: 1, heavier: 0, pain: [], lighter: 0,
  effort: { easy: 0, hard: 0, uncounted: 0 }, running: false, todayLeft: 0, advice: [], ...over,
});
const adherenceOf = (reviews: WeekReview[]): Adherence => ({
  reviews, weeks: reviews.length, done: reviews.reduce((n, r) => n + r.done, 0), planned: reviews.reduce((n, r) => n + r.planned, 0),
  keyDone: reviews.reduce((n, r) => n + r.keyDone, 0), keyPlanned: reviews.reduce((n, r) => n + r.keyPlanned, 0), enough: reviews.length >= 2,
});

describe('buildRhythm', () => {
  const four = [review('2026-10-19', 5, 6), review('2026-10-12', 4, 6), review('2026-10-05', 6, 6), review('2026-09-28', 3, 5)];

  it('gives the weeks old to new and the same count as the coach', () => {
    const a = adherenceOf(four);
    const r = buildRhythm({ adherence: a, thisWeek: null, streak: 0 });
    expect(r.weeks.map((w) => w.weekStart)).toEqual(['2026-09-28', '2026-10-05', '2026-10-12', '2026-10-19']);
    expect(r.sentence).toBe('Laatste 4 weken: 18 van 23 gedaan.');
    // The number is the one of the coach: adherenceSummary says the same "18 van 23".
    expect(adherenceSummary(a)).toContain(r.fact);
    expect(r.verdict).toBe('Bijna op schema');
  });

  it('adds this week with open circles for what is still coming, without touching the number', () => {
    const r = buildRhythm({ adherence: adherenceOf(four), thisWeek: review('2026-10-26', 2, 5, { missed: ['x'], running: true }), streak: 0 });
    const w = r.weeks[r.weeks.length - 1];
    expect(w).toMatchObject({ current: true, done: 2, missed: 1, open: 2 });
    expect(r.fact).toBe('18 van 23');
  });

  it('says nothing about in a row under three, and a normal sentence from three', () => {
    expect(buildRhythm({ adherence: adherenceOf(four), thisWeek: null, streak: 2 }).streakLine).toBeUndefined();
    expect(buildRhythm({ adherence: adherenceOf(four), thisWeek: null, streak: 0 }).streakLine).toBeUndefined();
    expect(buildRhythm({ adherence: adherenceOf(four), thisWeek: null, streak: 5 }).streakLine).toBe('Nu 5 trainingsdagen op rij alles gedaan.');
  });

  it('is honest when there are too few weeks', () => {
    const r = buildRhythm({ adherence: adherenceOf([review('2026-10-19', 3, 4)]), thisWeek: null, streak: 0 });
    expect(r.enough).toBe(false);
    expect(r.verdict).toBeUndefined();
    expect(r.fact).toBe('nog niets');
  });
});

const load = (i: number, done: number, planned: number, over: Partial<WeekLoad> = {}): WeekLoad => ({
  weekStart: `2026-09-${String(10 + i * 7).padStart(2, '0')}`, items: [], done: { lopen: 0, kracht: 0, wandelen: 0, overig: 0 }, planned: { lopen: 0, kracht: 0, wandelen: 0, overig: 0 },
  doneTotal: done, plannedTotal: planned, estimated: 0, isRestWeek: false, isCurrent: false, ...over,
});

describe('loadVerdict', () => {
  const before = [load(0, 500, 0), load(1, 520, 0), load(2, 540, 0), load(3, 540, 0)];
  it('says in line, heavy or easy with the same limit as the week bars', () => {
    expect(loadVerdict([...before, load(4, 300, 200, { isCurrent: true })])?.word).toBe('In lijn');
    // On Monday with nothing done yet the number includes the whole planned week, and is not "0 van".
    expect(loadVerdict([...before, load(4, 0, 500, { isCurrent: true })])?.fact).not.toMatch(/^0 /);
    expect(loadVerdict([...before, load(4, 300, 400, { isCurrent: true })])?.word).toBe('Zwaar');
    expect(loadVerdict([...before, load(4, 100, 100, { isCurrent: true })])?.word).toBe('Rustig');
  });
  it('is silent without comparison', () => {
    expect(loadVerdict([load(0, 100, 0, { isCurrent: true })])).toBeUndefined();
  });
});

describe('standingSentence', () => {
  it('turns the judgements into one sentence', () => {
    const rhythm = buildRhythm({ adherence: adherenceOf([review('a', 5, 6), review('b', 5, 6)]), thisWeek: null, streak: 0 });
    expect(standingSentence({ legLevel: 0, load: { word: 'Rustig', level: 'rustig', fact: '' }, rhythm, restWeek: false })).toBe('Je benen zijn fris, je week is rustig en je ritme houdt.');
    expect(standingSentence({ legLevel: 0, rhythm, restWeek: true })).toContain('Deze week is een rustweek');
  });
  it('stays empty without judgements', () => {
    const rhythm = buildRhythm({ adherence: adherenceOf([]), thisWeek: null, streak: 0 });
    expect(standingSentence({ legLevel: undefined, rhythm, restWeek: false })).toBe('');
  });
});
