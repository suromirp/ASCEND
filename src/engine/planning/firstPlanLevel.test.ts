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
  it('without the fourth parameter nothing changes', () => {
    expect(startSteps('fit')).not.toContain('strengthExperience');
    expect(startSteps('fit', true)).toEqual(['begin', 'days', 'which', 'time', 'strength']);
  });

  it('the experience question is right after strength, only if strength is chosen', () => {
    const steps = startSteps('fit', false, false, { strength: true });
    expect(steps[steps.indexOf('strength') + 1]).toBe('strengthExperience');
    expect(steps).not.toContain('figure');
    expect(startSteps('fit', false, false, { strength: false, figureFallback: true })).not.toContain('strengthExperience');
    expect(startSteps('fit', false, false, { strength: false, figureFallback: true })).not.toContain('figure');
  });

  it('man or woman only with strength and on the fallback, right after the experience question', () => {
    const steps = startSteps('race', false, false, { strength: true, figureFallback: true });
    const i = steps.indexOf('strengthExperience');
    expect(steps.slice(i - 1, i + 2)).toEqual(['strength', 'strengthExperience', 'figure']);
    expect(startSteps('fit', true, false, { strength: true, figureFallback: true })).toEqual(['begin', 'days', 'which', 'time', 'strength', 'strengthExperience', 'figure']);
  });

  it('the beginner question stays where it was', () => {
    const before = startSteps('fit');
    const after = startSteps('fit', false, false, { strength: true, figureFallback: true });
    expect(after.filter((s) => s !== 'strengthExperience' && s !== 'figure')).toEqual(before);
  });
});

describe('buildFirstPlan: the level and the figure', () => {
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

  it('man or woman writes only figure; Niet nu nothing', () => {
    const base = buildFirstPlan(fit(), templates, TODAY, NOW);
    const woman = buildFirstPlan(fit({ figure: 'vrouw' }), templates, TODAY, NOW);
    expect(woman.settings).toEqual({ ...base.settings, figure: 'vrouw' });
    expect(woman.levelEntry).toBeUndefined();
    expect('figure' in base.settings).toBe(false);
    expect('figure' in buildFirstPlan(fit({ strength: false, figure: 'vrouw' }), templates, TODAY, NOW).settings).toBe(false);
    // Only for the fallback: a choice of your own or a connected source is never overwritten.
    expect('figure' in buildFirstPlan(fit({ figure: 'vrouw' }), templates, TODAY, NOW, undefined, { figureSource: 'chosen' }).settings).toBe(false);
    expect('figure' in buildFirstPlan(fit({ figure: 'vrouw' }), templates, TODAY, NOW, undefined, { figureSource: 'linked' }).settings).toBe(false);
    expect(buildFirstPlan(fit({ figure: 'vrouw' }), templates, TODAY, NOW, undefined, { figureSource: 'fallback' }).settings.figure).toBe('vrouw');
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
