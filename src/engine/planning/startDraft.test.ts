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
});
