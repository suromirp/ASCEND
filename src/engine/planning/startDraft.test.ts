import { describe, expect, it } from 'vitest';
import { defaultAnswers } from './firstPlan';
import { readStartDraft } from './startDraft';

const TODAY = '2027-01-10';
const answers = { ...defaultAnswers('race'), goalDate: '2027-04-04', daysPerWeek: 3 };

describe('the kept answers of the start', () => {
  it('come back at the question you were at', () => {
    expect(readStartDraft({ answers, step: 'time', day: '2027-01-09' }, TODAY)).toEqual({ answers, step: 'time', day: '2027-01-09' });
  });
  it('are gone after two weeks, and when they cannot be read', () => {
    expect(readStartDraft({ answers, step: 'time', day: '2026-12-20' }, TODAY)).toBeUndefined();
    expect(readStartDraft(undefined, TODAY)).toBeUndefined();
    expect(readStartDraft({ step: 'time', day: TODAY }, TODAY)).toBeUndefined();
    expect(readStartDraft({ answers: { ...answers, race: 'x' as never }, step: 'time', day: TODAY }, TODAY)).toBeUndefined();
    expect(readStartDraft({ answers: { ...answers, goal: 'x' as never }, step: 'time', day: TODAY }, TODAY)).toBeUndefined();
  });
  it('are dropped when other goals came or went meanwhile', () => {
    const draft = { answers, step: 'days' as const, day: TODAY };
    expect(readStartDraft(draft, TODAY, 'race')).toBeUndefined();
    expect(readStartDraft({ ...draft, existing: 'race' }, TODAY)).toBeUndefined();
    expect(readStartDraft({ ...draft, existing: 'race' }, TODAY, 'race')?.step).toBe('days');
  });
  it('ask the day again when it has passed', () => {
    expect(readStartDraft({ answers: { ...answers, goalDate: '2027-01-05' }, step: 'time', day: TODAY }, TODAY)?.step).toBe('date');
  });
  it('of an older version had every day on, which is no preference now', () => {
    expect(readStartDraft({ answers: { ...answers, allowedDays: [1, 2, 3, 4, 5, 6, 7] }, step: 'days', day: TODAY }, TODAY)?.answers.allowedDays).toEqual([]);
    // What was left in it may be the days you did not want, so the question comes back.
    const old = readStartDraft({ answers: { ...answers, allowedDays: [2, 4, 6, 7] }, step: 'time', day: TODAY }, TODAY);
    expect(old).toMatchObject({ step: 'days', answers: { allowedDays: [] } });
    const own = { ...answers, allowedDays: [1, 3, 5], daysPerWeek: 3, tapped: { days: true as const } };
    expect(readStartDraft({ answers: own, step: 'time', day: TODAY }, TODAY)).toMatchObject({ step: 'time', answers: { allowedDays: [1, 3, 5] } });
  });
  it('of an older version counts the days you tapped, and asks how heavy a trek day is', () => {
    const own = { ...answers, allowedDays: [1, 2, 3, 5, 6], daysPerWeek: 3, tapped: { days: true as const } };
    expect(readStartDraft({ answers: own, step: 'time', day: TODAY }, TODAY)).toMatchObject({ step: 'days', answers: { daysPerWeek: 5 } });
    const trek = { ...own, daysPerWeek: 5, goal: 'trek' as const };
    expect(readStartDraft({ answers: trek, step: 'time', day: TODAY }, TODAY)?.step).toBe('trekDay');
    for (const was of ['which', 'figure']) expect(readStartDraft({ answers: trek, step: was as never, day: TODAY }, TODAY)?.step).toBe('trekDay');
    expect(readStartDraft({ answers: trek, step: 'shelter', day: TODAY }, TODAY)?.step).toBe('shelter');
    expect(readStartDraft({ answers: { ...trek, trekDay: 'hard' }, step: 'time', day: TODAY }, TODAY)?.step).toBe('time');
  });
  it('of an older version stood on a question that is gone now', () => {
    const own = { ...answers, allowedDays: [1, 3, 5], daysPerWeek: 3, tapped: { days: true as const } };
    for (const [was, now] of [['target', 'goal'], ['which', 'days'], ['figure', 'strengthExperience']]) {
      expect(readStartDraft({ answers: own, step: was as never, day: TODAY }, TODAY)?.step).toBe(now);
    }
  });
  it('keep a start next week only as long as that is next week', () => {
    const draft = { answers: { ...answers, startOn: '2027-01-11', tapped: { begin: true as const } }, step: 'days' as const, day: TODAY };
    expect(readStartDraft(draft, TODAY)?.answers.startOn).toBe('2027-01-11');
    const later = readStartDraft(draft, '2027-01-12');
    expect(later?.answers.startOn).toBeUndefined();
    expect(later?.answers.tapped?.begin).toBeUndefined();
    expect(later?.step).toBe('begin');
  });
});
