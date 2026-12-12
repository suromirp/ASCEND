import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../data/exercises';
import { weightOf } from './muscleVolume';
import { weekFromRules, type RunDay, type WeekRulesInput } from './weekFromRules';

// Krachtblok-wizard fase 1, E1.4 en R11a (docs/ontwerp/Krachtblok wizard ontwerp en bouwplan 2026-12-05.md, 5.1):
// de romp krijgt een plek in elke dagsoort en een voorkeursoefening. Bij Sterk voor de berg heeft hij een doel van 2;
// bij de andere doelen geen doel, en dan is de week gelijk aan die van voor de wijziging (vastgelegd in de snapshot,
// gemaakt voor de romp erbij kwam). Let op (R11b): `priority: 'core'` is de kern van een training, niet de romp.

const BY_NAME = new Map(EXERCISES.map((e) => [e.name, e]));
const RUNS: Record<string, RunDay[]> = {
  geen: [],
  twee: [{ weekday: 1, kind: 'interval' }, { weekday: 5, kind: 'tocht' }],
  drie: [{ weekday: 1, kind: 'interval' }, { weekday: 3, kind: 'heuvel' }, { weekday: 5, kind: 'tocht' }],
};
const coreSets = (w: ReturnType<typeof weekFromRules>) =>
  w.days.flatMap((d) => d.slots).reduce((n, s) => n + s.sets * weightOf(BY_NAME.get(s.exerciseName)!, 'core'), 0);
const compact = (input: WeekRulesInput) => {
  const w = weekFromRules(input);
  return { days: w.days.map((d) => `${d.weekday} ${d.kind} ${d.minutes}: ${d.slots.map((s) => `${s.exerciseName} ${s.sets}x${s.reps} ${s.priority}`).join(', ')}`), short: w.short };
};

describe('de romp in de week uit regels (E1.4)', () => {
  for (const [days, minutes] of [[3, 60], [4, 60], [4, 75]] as const) {
    for (const runs of Object.keys(RUNS)) {
      it(`sterk voor de berg, ${days} keer ${minutes} minuten, loopdagen ${runs}: romp minstens 2 en niet tekort`, () => {
        const w = weekFromRules({ days, minutes, aim: 'lopen_bergen', runs: RUNS[runs] });
        expect(w.targets.core).toBe(2);
        expect(coreSets(w)).toBeGreaterThanOrEqual(2);
        expect(w.short).not.toContain('core');
      });
    }
  }

  it('de romp komt na de grote oefeningen, als laatste patroon van de dag', () => {
    const w = weekFromRules({ days: 4, minutes: 60, aim: 'lopen_bergen' });
    for (const d of w.days) expect(d.patterns.at(-1)).toBe('core');
  });

  it('R11a: zonder kabel wordt de plank gekozen, en een houding staat als seconden in de tekst', () => {
    const noCable = (e: (typeof EXERCISES)[number]) => e.resistance !== 'cable' && e.id !== 'hanging-leg-raise';
    const w = weekFromRules({ days: 3, minutes: 60, aim: 'lopen_bergen', allowed: noCable });
    const romp = w.days.flatMap((d) => d.slots).filter((s) => BY_NAME.get(s.exerciseName)!.primary.includes('core'));
    expect(romp.map((s) => s.exerciseName)).toContain('Plank');
    for (const s of romp) expect(s.reps).toBe('45s');
    expect(w.short).not.toContain('core');
  });

  it('bij de andere doelen is de week gelijk aan die van voor de romp', () => {
    const all: Record<string, ReturnType<typeof compact>> = {};
    for (const aim of ['hypertrofie', 'kracht'] as const) {
      for (const days of [2, 3, 4, 5]) {
        for (const minutes of [45, 60, 75]) {
          for (const runs of Object.keys(RUNS)) all[`${aim} ${days}x${minutes} ${runs}`] = compact({ days, minutes, aim, runs: RUNS[runs] });
        }
      }
    }
    expect(all).toMatchSnapshot();
  });
});
