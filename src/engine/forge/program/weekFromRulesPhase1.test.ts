import { describe, expect, it } from 'vitest';
import { FOCUS_ORDER, type FocusGroupId } from './focusAdvice';
import { weekFromRules, type RunDay, type WeekRulesInput } from './weekFromRules';

// With the old input (no levels, no fixed layout, no "Herhalingen volgen je doel") the week stays as it was before
// those existed. The snapshot was made on that older code, so never make it again to hide a difference. "Algemene
// fitheid" is left out on purpose, because its rules did change.

const RUNS: Record<string, RunDay[]> = {
  geen: [],
  twee: [{ weekday: 1, kind: 'interval' }, { weekday: 5, kind: 'tocht' }],
  drie: [{ weekday: 1, kind: 'interval' }, { weekday: 3, kind: 'heuvel' }, { weekday: 5, kind: 'tocht' }],
};
const compact = (input: WeekRulesInput) => {
  const w = weekFromRules(input);
  return [
    ...w.days.map((d) => `${d.weekday} ${d.kind} ${d.minutes}: ${d.slots.map((s) => `${s.exerciseName} ${s.sets}x${s.reps}${s.priority === 'core' ? ' kern' : ''}`).join(', ')}`),
    `doel ${Object.entries(w.targets).filter(([, v]) => v > 0).map(([m, v]) => `${m} ${v}`).join(', ')}`,
    `tekort ${w.short.join(', ')}`,
    ...w.notes,
  ].join('\n');
};

describe('the old input gives the week of phase 1', () => {
  it('three goals, every count, every duration, with and without old focus', () => {
    const all: Record<string, string> = {};
    for (const aim of ['hypertrofie', 'kracht', 'lopen_bergen'] as const) {
      for (const days of [2, 3, 4, 5]) {
        for (const minutes of [45, 60, 75]) {
          for (const runs of Object.keys(RUNS)) {
            for (const focus of [undefined, ...FOCUS_ORDER] as (FocusGroupId | undefined)[]) {
              if (focus && (minutes !== 60 || runs !== 'geen')) continue;
              all[`${aim} ${days}x${minutes} ${runs} ${focus ?? 'geen focus'}`] = compact({ days, minutes, aim, runs: RUNS[runs], ...(focus ? { focus } : {}) });
            }
          }
        }
      }
    }
    expect(all).toMatchSnapshot();
  });
});
