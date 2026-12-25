import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../../../data/exercises';
import { weightOf } from '../muscles/muscleVolume';
import { weekFromRules, type RunDay, type WeekRulesInput } from './weekFromRules';

// The trunk has a place in every kind of day and a preferred exercise. "Sterk voor de berg" gives it a target of 2;
// the other goals give it none, and then the week equals the snapshot from before the trunk was added. `priority:
// 'core'` is the core of a training, not the trunk.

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

describe('the trunk in the week from rules', () => {
  for (const [days, minutes] of [[3, 60], [4, 60], [4, 75]] as const) {
    for (const runs of Object.keys(RUNS)) {
      it(`sterk voor de berg, ${days} times ${minutes} minutes, running days ${runs}: trunk at least 2 and not short`, () => {
        const w = weekFromRules({ days, minutes, aim: 'lopen_bergen', runs: RUNS[runs] });
        expect(w.targets.core).toBe(2);
        expect(coreSets(w)).toBeGreaterThanOrEqual(2);
        expect(w.short).not.toContain('core');
      });
    }
  }

  it('the trunk comes after the big exercises, as the last pattern of the day', () => {
    const w = weekFromRules({ days: 4, minutes: 60, aim: 'lopen_bergen' });
    for (const d of w.days) expect(d.patterns.at(-1)).toBe('core');
  });

  it('without cable the plank is chosen, and a hold is written in the text as seconds', () => {
    const noCable = (e: (typeof EXERCISES)[number]) => e.resistance !== 'cable' && e.id !== 'hanging-leg-raise';
    const w = weekFromRules({ days: 3, minutes: 60, aim: 'lopen_bergen', allowed: noCable });
    const trunk = w.days.flatMap((d) => d.slots).filter((s) => BY_NAME.get(s.exerciseName)!.primary.includes('core'));
    expect(trunk.map((s) => s.exerciseName)).toContain('Plank');
    for (const s of trunk) expect(s.reps).toBe('45s');
    expect(w.short).not.toContain('core');
  });

  it('with the other goals the week is equal to that from before the trunk', () => {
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
