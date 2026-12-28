// Made-up data.

import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { strengthStartText } from '../../text/strengthStart';
import { buildFirstPlan, defaultAnswers, startSteps, STRENGTH_EXPERIENCE_CHOICES, type StartAnswers } from './firstPlan';
import { STRENGTH_LEVELS } from '../forge/program/strengthSettings/levelHistory';

const templates = buildDefaultProgramData().templates;
const TODAY = '2026-12-07';
const NOW = '2026-12-07T09:00:00.000Z';
const fit = (more: Partial<StartAnswers> = {}): StartAnswers => ({ ...defaultAnswers('fit'), ...more });

describe('startSteps: the strength questions', () => {
  it('come right after strength, and only when it is chosen', () => {
    expect(startSteps('fit')).not.toContain('strengthPlace');
    expect(startSteps('fit', true)).toEqual(['begin', 'days', 'time', 'strength', 'pain']);
    expect(startSteps('fit', true, false, { strength: true })).toEqual(['begin', 'days', 'time', 'strength', 'strengthPlace', 'strengthExperience', 'pain']);
    expect(startSteps('fit', false, false, { strength: false, place: 'gym' })).toEqual(startSteps('fit'));
  });

  it('at home nobody asks about experience: there are no weights to choose', () => {
    expect(startSteps('fit', true, false, { strength: true, place: 'home' })).toEqual(['begin', 'days', 'time', 'strength', 'strengthPlace', 'pain']);
  });

  it('the other questions stay where they were', () => {
    const after = startSteps('fit', false, false, { strength: true });
    expect(after.filter((s) => s !== 'strengthExperience' && s !== 'strengthPlace')).toEqual(startSteps('fit'));
  });
});

describe('buildFirstPlan: the level', () => {
  it('three choices, in the order of the level', () => {
    expect(STRENGTH_EXPERIENCE_CHOICES.map((c) => c.level)).toEqual([...STRENGTH_LEVELS]);
    expect(STRENGTH_EXPERIENCE_CHOICES.map((c) => c.label)).toEqual(['Nog weinig', 'Een tijd', 'Jaren']);
  });

  it('an answer writes one line with source profile', () => {
    for (const level of STRENGTH_LEVELS) {
      const plan = buildFirstPlan(fit({ strengthExperience: level }), templates, TODAY, NOW);
      expect(plan.levelEntry).toEqual({ level, from: TODAY, source: 'profiel' });
    }
  });

  it('Niet nu writes nothing, and without strength neither', () => {
    expect(buildFirstPlan(fit(), templates, TODAY, NOW).levelEntry).toBeUndefined();
    expect(buildFirstPlan(fit({ strength: false, strengthExperience: 'ervaren' }), templates, TODAY, NOW).levelEntry).toBeUndefined();
    expect(buildFirstPlan(fit({ strengthExperience: 'meester' as 'ervaren' }), templates, TODAY, NOW).levelEntry).toBeUndefined();
  });

  it('the strength question does not change the days, for every answer; only Nog weinig starts with light strength', () => {
    const sameStrategy = (s: ReturnType<typeof buildFirstPlan>['strategy']) => (s ? { ...s, id: '', createdAt: '', updatedAt: '' } : s);
    for (const beginner of [true, false, undefined]) {
      const base = buildFirstPlan(fit({ beginner }), templates, TODAY, NOW);
      for (const level of STRENGTH_LEVELS) {
        const plan = buildFirstPlan(fit({ beginner, strengthExperience: level }), templates, TODAY, NOW);
        const light = level === 'beginner';
        expect(plan.settings).toEqual({ ...base.settings, strengthStart: light ? { from: TODAY } : undefined });
        expect(sameStrategy(plan.strategy)).toEqual(sameStrategy(base.strategy));
        // The names of the week and the line about the start follow the light trainings, nothing else.
        const same = (lines: string[]) => lines.filter((l) => l !== strengthStartText.proposal).map((l) => l.replace(' (zwaar)', ''));
        expect(same(plan.lines)).toEqual(same(base.lines));
        expect(plan.lines.includes(strengthStartText.proposal)).toBe(light);
        if (light) expect(plan.lines.join(' ')).not.toMatch(/zwaar/i);
        expect(plan.program.phases).toEqual(base.program.phases);
      }
    }
  });

  it('starting again and Jaren: both stored as given', () => {
    const plan = buildFirstPlan(fit({ beginner: true, strengthExperience: 'ervaren' }), templates, TODAY, NOW);
    expect(plan.settings.startChoices).toEqual({ beginnerStart: 'ja' });
    expect(plan.levelEntry?.level).toBe('ervaren');
  });
});
