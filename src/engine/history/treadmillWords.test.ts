import { describe, expect, it } from 'vitest';
import { WORKOUTS } from '../../data/workoutStructure';
import { indoorText } from '../../text/indoor';
import { en } from '../../text/indoor/en';

describe('the words of a session indoors', () => {
  it('every step and its detail has an English word', () => {
    const steps = Object.values(WORKOUTS).flatMap((w) => w.structure.flatMap((s) => ('repeatsByWeek' in s ? s.steps : [s])));
    // The strength block and the walk and jog ladder have their own texts.
    const words = steps.filter((s) => s.kind !== 'strength').flatMap((s) => [s.label, ...(s.detail ? [s.detail] : [])]);
    expect(words.filter((w) => !(w in indoorText.words) || !(w in en.words))).toEqual([]);
  });
  it('no scale number or bracket stands in what you read', () => {
    expect(Object.values(indoorText.words).filter((w) => /RPE|\(/.test(w))).toEqual([]);
  });
});
