import { describe, expect, it } from 'vitest';
import { FOCUS_ORDER, type FocusGroupId } from './focusAdvice';
import { weekFromRules, type RunDay, type WeekRulesInput } from './weekFromRules';

// Krachtblok-wizard fase 2, E2.1 (docs/ontwerp/Krachtblok wizard ontwerp en bouwplan 2026-12-05.md): met de oude
// invoer (zonder niveaus, zonder vaste opzet, zonder "Herhalingen volgen je doel") is de week gelijk aan die na fase 1.
// De snapshot is gemaakt op de code van fase 1, voor fase 2 begon; maak hem nooit opnieuw om een verschil weg te
// werken. Algemene fitheid staat er bewust niet in: fase 2 geeft dat doel hoogstens 3 sets per oefening en bij 3
// trainingen altijd heel lichaam (5.2 en 5.3). Nagemaakte invoer.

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

describe('E2.1: de oude invoer geeft de week van fase 1', () => {
  it('drie doelen, elk aantal, elke duur, met en zonder oude focus', () => {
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
