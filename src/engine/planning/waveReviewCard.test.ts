import { describe, expect, it } from 'vitest';
import { waveReviewCard, waveReviewPatch, REVIEW_DAYS } from './waveReviewCard';
import type { SessionLog } from '../../models/training';
import { addDays } from '../../utils/dates';

// Made-up logs: a wave of four weeks from `START`, with the review in the week after.
const START = '2026-11-02';
const NEXT = addDays(START, 28);
const opts = { doubleHard: true };
const run = (id: string, date: string, minutes: number): SessionLog => ({
  id, templateId: 'tpl_easy_run', type: 'cardio', completedDate: date, completedAt: `${date}T10:00:00.000Z`, variant: 'full', durationMinutes: minutes, source: 'manual', rpe: 4,
});
const weeks = (minutes: number[]) => minutes.flatMap((m, i) => [run(`a${i}`, addDays(START, i * 7 + 1), m / 2), run(`b${i}`, addDays(START, i * 7 + 4), m / 2)]);
const base = (over: Partial<Parameters<typeof waveReviewCard>[0]> = {}) => ({
  settings: { direction: 'maintain', directionStart: START }, logs: weeks([150, 150, 150, 100]), today: NEXT, countOptions: opts, noGoal: true, ...over,
});

describe('waveReviewCard', () => {
  it('after a good wave: the verdict, the facts and a step up', () => {
    const card = waveReviewCard(base())!;
    expect(card.title).toBe('Goede golf');
    expect(card.waveStart).toBe(START);
    expect(card.facts[0]).toBe('4 van 4 weken haalde je je minuten.');
    expect(card.facts[1]).toBe('Gemiddeld 138 minuten per week.');
    expect(card.stepUp).toBe(true);
    expect(card.againMinutes).toBe(160);
  });

  it('an easy wave keeps the level, without a verdict about failing', () => {
    const card = waveReviewCard(base({ logs: weeks([60, 60, 60, 40]) }))!;
    expect(card.title).toBe('Een rustige golf');
    expect(card.againMinutes).toBeUndefined();
    expect(card.againLine).toBe('Nog een golf op hetzelfde niveau.');
    expect(card.easierMinutes).toBe(90);
  });

  it('compares with the wave before when there is one', () => {
    const logs = [...weeks([150, 150, 150, 100]).map((l) => ({ ...l, id: `o${l.id}`, completedDate: addDays(l.completedDate, -28) })), ...weeks([165, 165, 165, 110])];
    const card = waveReviewCard(base({ settings: { direction: 'maintain', directionStart: addDays(START, -28) }, logs }))!;
    expect(card.facts[1]).toBe('Gemiddeld 151 minuten per week, 9% meer dan de golf ervoor.');
  });

  it('is there only the first ten days of a new wave, and not after your choice', () => {
    expect(waveReviewCard(base({ today: addDays(NEXT, REVIEW_DAYS - 1) }))).toBeTruthy();
    expect(waveReviewCard(base({ today: addDays(NEXT, REVIEW_DAYS) }))).toBeUndefined();
    expect(waveReviewCard(base({ today: addDays(START, 20) }))).toBeUndefined();
    expect(waveReviewCard(base({ settings: { direction: 'maintain', directionStart: START, waveReviewDone: START } }))).toBeUndefined();
  });

  it('not with a goal, not with Rustig aan and not when the review is off', () => {
    expect(waveReviewCard(base({ noGoal: false }))).toBeUndefined();
    expect(waveReviewCard(base({ settings: { direction: 'easy', directionStart: START } }))).toBeUndefined();
    expect(waveReviewCard(base({ settings: { direction: 'maintain', directionStart: START, waves: { review: false } } }))).toBeUndefined();
  });

  it('Fitter worden: another wave calculates by itself from what you did', () => {
    const card = waveReviewCard(base({ settings: { direction: 'improve', directionStart: START } }))!;
    expect(card.againMinutes).toBeUndefined();
    expect(card.againLine).toBe('Nog een golf begint bij wat je de laatste vier weken deed.');
  });

  it('texts without em dashes and exclamation marks', () => {
    const card = waveReviewCard(base())!;
    expect([card.title, card.againLine, ...card.facts].join(' ')).not.toMatch(/[\u2013\u2014!]/);
  });
});

describe('waveReviewPatch', () => {
  const card = waveReviewCard(base())!;
  it('another wave with a step up: a higher weekly budget, as a proposal', () => {
    expect(waveReviewPatch(card, 'again', {})).toEqual({ plan: true, patch: { waveReviewDone: START, weekBudget: { minutes: 160 } } });
  });

  it('take it easier: Fit blijven at the level of your last wave', () => {
    expect(waveReviewPatch(card, 'easier', {})).toEqual({ plan: true, patch: { waveReviewDone: START, direction: 'maintain', weekBudget: { minutes: 140 } } });
  });

  it('choosing a goal or a wave without a step: only your answer', () => {
    expect(waveReviewPatch(card, 'goal', {})).toEqual({ plan: false, patch: { waveReviewDone: START } });
    const calm = waveReviewCard(base({ logs: weeks([60, 60, 60, 40]) }))!;
    expect(waveReviewPatch(calm, 'again', {})).toEqual({ plan: false, patch: { waveReviewDone: START } });
  });
});
