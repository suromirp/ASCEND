// Krachtblok-wizard fase 4: de ervaringsvraag en man of vrouw in de start (ontwerp 4.3, 4.4, E4.1, E4.2, E4.5a, R37b).
// Nagemaakte data.

import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import { buildFirstPlan, defaultAnswers, startSteps, STRENGTH_EXPERIENCE_CHOICES, type StartAnswers } from './firstPlan';
import { STRENGTH_LEVELS } from './strengthSettings';

const templates = buildDefaultProgramData().templates;
const TODAY = '2026-12-07';
const NOW = '2026-12-07T09:00:00.000Z';
const fit = (more: Partial<StartAnswers> = {}): StartAnswers => ({ ...defaultAnswers('fit'), ...more });

describe('startSteps: de krachtvragen (E4.1, E4.5a)', () => {
  it('zonder de vierde parameter verandert er niets', () => {
    expect(startSteps('fit')).not.toContain('strengthExperience');
    expect(startSteps('fit', true)).toEqual(['days', 'which', 'time', 'strength']);
  });

  it('de ervaringsvraag staat direct na kracht, alleen als kracht gekozen is', () => {
    const steps = startSteps('fit', false, false, { strength: true });
    expect(steps[steps.indexOf('strength') + 1]).toBe('strengthExperience');
    expect(steps).not.toContain('figure');
    expect(startSteps('fit', false, false, { strength: false, figureFallback: true })).not.toContain('strengthExperience');
    expect(startSteps('fit', false, false, { strength: false, figureFallback: true })).not.toContain('figure');
  });

  it('man of vrouw alleen met kracht en bij de terugval, direct na de ervaringsvraag', () => {
    const steps = startSteps('race', false, false, { strength: true, figureFallback: true });
    const i = steps.indexOf('strengthExperience');
    expect(steps.slice(i - 1, i + 2)).toEqual(['strength', 'strengthExperience', 'figure']);
    expect(startSteps('fit', true, false, { strength: true, figureFallback: true })).toEqual(['days', 'which', 'time', 'strength', 'strengthExperience', 'figure']);
  });

  it('de beginnersvraag blijft waar hij was (E4.2)', () => {
    const before = startSteps('fit');
    const after = startSteps('fit', false, false, { strength: true, figureFallback: true });
    expect(after.filter((s) => s !== 'strengthExperience' && s !== 'figure')).toEqual(before);
  });
});

describe('buildFirstPlan: het niveau en het figuur', () => {
  it('drie keuzes, in de volgorde van het niveau', () => {
    expect(STRENGTH_EXPERIENCE_CHOICES.map((c) => c.level)).toEqual([...STRENGTH_LEVELS]);
    expect(STRENGTH_EXPERIENCE_CHOICES.map((c) => c.label)).toEqual(['Nog weinig', 'Een tijd', 'Jaren']);
  });

  it('een antwoord schrijft één regel met bron profiel (E4.1)', () => {
    for (const level of STRENGTH_LEVELS) {
      const plan = buildFirstPlan(fit({ strengthExperience: level }), templates, TODAY, NOW);
      expect(plan.levelEntry).toEqual({ level, from: TODAY, source: 'profiel' });
    }
  });

  it('Niet nu schrijft niets, en zonder kracht ook niet (E4.1)', () => {
    expect(buildFirstPlan(fit(), templates, TODAY, NOW).levelEntry).toBeUndefined();
    expect(buildFirstPlan(fit({ strength: false, strengthExperience: 'ervaren' }), templates, TODAY, NOW).levelEntry).toBeUndefined();
    expect(buildFirstPlan(fit({ strengthExperience: 'meester' as 'ervaren' }), templates, TODAY, NOW).levelEntry).toBeUndefined();
  });

  it('man of vrouw schrijft alleen figure; Niet nu niets (E4.5a)', () => {
    const base = buildFirstPlan(fit(), templates, TODAY, NOW);
    const vrouw = buildFirstPlan(fit({ figure: 'vrouw' }), templates, TODAY, NOW);
    expect(vrouw.settings).toEqual({ ...base.settings, figure: 'vrouw' });
    expect(vrouw.levelEntry).toBeUndefined();
    expect('figure' in base.settings).toBe(false);
    expect('figure' in buildFirstPlan(fit({ strength: false, figure: 'vrouw' }), templates, TODAY, NOW).settings).toBe(false);
    // Alleen bij de terugval: een eigen keuze of een koppeling wordt nooit overschreven.
    expect('figure' in buildFirstPlan(fit({ figure: 'vrouw' }), templates, TODAY, NOW, undefined, { figureSource: 'chosen' }).settings).toBe(false);
    expect('figure' in buildFirstPlan(fit({ figure: 'vrouw' }), templates, TODAY, NOW, undefined, { figureSource: 'linked' }).settings).toBe(false);
    expect(buildFirstPlan(fit({ figure: 'vrouw' }), templates, TODAY, NOW, undefined, { figureSource: 'fallback' }).settings.figure).toBe('vrouw');
  });

  it('de krachtvraag verandert de planning niet, bij elk antwoord (E4.2)', () => {
    const sameStrategy = (s: ReturnType<typeof buildFirstPlan>['strategy']) => (s ? { ...s, id: '', createdAt: '', updatedAt: '' } : s);
    for (const beginner of [true, false, undefined]) {
      const base = buildFirstPlan(fit({ beginner }), templates, TODAY, NOW);
      for (const level of STRENGTH_LEVELS) {
        const plan = buildFirstPlan(fit({ beginner, strengthExperience: level }), templates, TODAY, NOW);
        expect(plan.settings).toEqual(base.settings);
        expect(sameStrategy(plan.strategy)).toEqual(sameStrategy(base.strategy));
        expect(plan.lines).toEqual(base.lines);
        expect(plan.program.phases).toEqual(base.program.phases);
      }
    }
  });

  it('weer beginnen en Jaren: beide bewaard zoals gegeven (R37b)', () => {
    const plan = buildFirstPlan(fit({ beginner: true, strengthExperience: 'ervaren' }), templates, TODAY, NOW);
    expect(plan.settings.startChoices).toEqual({ beginnerStart: 'ja' });
    expect(plan.levelEntry?.level).toBe('ervaren');
  });
});
