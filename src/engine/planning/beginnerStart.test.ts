import { describe, expect, it } from 'vitest';
import { shortcutAnswers } from './beginnerQuestion';
import { defaultAnswers } from './firstPlan';
import { beginnerStartLine, beginnerWeeksFor, isBeginnerStart, parseBeginnerStart, BEGINNER_WEEKS } from './beginnerStart';
import type { SessionLog } from '../../models/training';
import { addDays } from '../../utils/dates';

// Made-up logs.
const START = '2026-11-02';
const log = (id: string, daysBefore: number, type: SessionLog['type'] = 'cardio'): SessionLog => ({
  id, templateId: 'tpl_easy_run', type, completedDate: addDays(START, -daysBefore), completedAt: `${addDays(START, -daysBefore)}T10:00:00.000Z`, variant: 'full', durationMinutes: 40, source: 'manual',
});
const many = (n: number) => Array.from({ length: n }, (_, i) => log(`l${i}`, 1 + Math.floor((i * 55) / n)));

describe('parseBeginnerStart', () => {
  it('only a known value, otherwise auto', () => {
    expect(parseBeginnerStart('ja')).toBe('ja');
    expect(parseBeginnerStart('nee')).toBe('nee');
    expect(parseBeginnerStart('misschien')).toBe('auto');
    expect(parseBeginnerStart(undefined)).toBe('auto');
  });
});

describe('isBeginnerStart', () => {
  it('auto: less than twice a week in the eight weeks before the start', () => {
    expect(isBeginnerStart('auto', [], START)).toBe(true);
    expect(isBeginnerStart('auto', many(15), START)).toBe(true);
    expect(isBeginnerStart('auto', many(16), START)).toBe(false);
  });

  it('recovery does not count as doing sport, and logs from after the start neither', () => {
    const recovery = Array.from({ length: 20 }, (_, i) => log(`h${i}`, 1 + i * 2, 'recovery'));
    expect(isBeginnerStart('auto', recovery, START)).toBe(true);
    const after = Array.from({ length: 20 }, (_, i) => ({ ...log(`a${i}`, 0), completedDate: addDays(START, i) }));
    expect(isBeginnerStart('auto', after, START)).toBe(true);
  });

  it('yes and no win over what the logs say', () => {
    expect(isBeginnerStart('ja', many(40), START)).toBe(true);
    expect(isBeginnerStart('nee', [], START)).toBe(false);
  });

  it('without a start Monday no beginner start', () => {
    expect(isBeginnerStart('auto', [], undefined)).toBe(false);
  });
});

describe('beginnerStartLine', () => {
  it('says it in one sentence and ends by itself', () => {
    expect(beginnerStartLine(START, START)).toBe('Je begint rustig: de eerste vier weken alleen makkelijk, geen harde training. Zo went je lichaam eerst aan het ritme.');
    expect(beginnerStartLine(START, addDays(START, 7 * BEGINNER_WEEKS))).toBeUndefined();
    // With waves of three or six weeks the start takes whole waves, so six weeks.
    expect(beginnerStartLine(START, START, 3)).toMatch(/de eerste zes weken/);
    expect(beginnerWeeksFor(6)).toBe(6);
    expect(beginnerWeeksFor(4)).toBe(4);
  });
});

describe('"De rest overslaan"', () => {
  it('keeps the answer about regular training as you gave it', () => {
    expect(shortcutAnswers({ ...defaultAnswers('trek'), beginner: true, regular: 'back' })).toMatchObject({ beginner: true, regular: 'back' });
    // The days you tapped stay yours, unless there are too few of them to train on.
    expect(shortcutAnswers({ ...defaultAnswers('fit'), daysPerWeek: 3, allowedDays: [1, 3, 5] }).allowedDays).toEqual([1, 3, 5]);
    expect(shortcutAnswers({ ...defaultAnswers('fit'), daysPerWeek: 3, allowedDays: [1, 3] }).allowedDays).toEqual([]);
  });
});
