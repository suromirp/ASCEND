import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { Program, TrekDay } from '../../models/program';
import { ladderText } from '../../text/ladder';
import { addDays } from '../../utils/dates';
import { layoutPhases } from './programLayout';
import { packLadderOf, progressionTarget } from './programProgression';
import { readTrekDay } from './trekHikes';

const START = '2027-01-04';
const { program: base, templates } = buildDefaultProgramData();
const [saturday, sunday] = ['tpl_hike_day_one', 'tpl_mountain_hike'].map((id) => templates.find((t) => t.id === id)!);

const plan = (weeks: number, trekDay?: TrekDay, longest?: number): Program => ({
  ...base, startDate: START, phases: layoutPhases(START, addDays(START, 7 * weeks - 2), START),
  ...(trekDay ? { trekDay } : {}), ...(longest === undefined ? {} : { weekendStep: { from: START, longest } }),
});
const numbers = (p: Program, weeks: number) => Array.from({ length: weeks }, (_, w) => [saturday, sunday].map((t, i) => {
  const at = progressionTarget(t, p, addDays(START, 7 * w + 5 + i));
  return at && [at.minutes, at.step.elevationGainM, at.step.backpackKg, at.phaseSteps.map((s) => s.targetMinutes)];
}));

describe('hikes that follow a route', () => {
  for (const weeks of [4, 9, 12, 16, 20, 25, 30, 45]) {
    it(`leave the written plan of ${weeks} weeks as it is for a hard trek without the smaller steps`, () => {
      for (const day of [{ minutes: 300, metres: 1000, days: 4 }, { minutes: 360, metres: 1200, days: 20 }, { minutes: 360, days: 9 }]) {
        expect(numbers(plan(weeks, day), weeks)).toEqual(numbers(plan(weeks), weeks));
      }
    });

    it(`never ask more than the route in ${weeks} weeks`, () => {
      for (const longest of [undefined, 0, 240]) {
        for (const p of [plan(weeks, { minutes: 150, metres: 250, days: 3 }, longest)]) {
          for (const [sat, sun] of numbers(p, weeks)) {
            if (sun) expect([Number(sun[0]) <= 150, Number(sun[1]) <= 250]).toEqual([true, true]);
            if (sat && sun) expect(Number(sat[0])).toBeLessThanOrEqual(Number(sun[0]) / 2);
          }
        }
      }
    });

    it(`stay lighter in a rest week and before the trek in ${weeks} weeks, also after a long hike in your log`, () => {
      for (const longest of [0, 270, 600]) for (const minutes of [120, 150, 200, 360]) {
        const p = plan(weeks, { minutes, metres: 300, days: 3 }, longest);
        let most = Math.min(minutes, longest);
        let light = 0;
        for (let w = 0; w < weeks; w++) {
          const at = progressionTarget(sunday, p, addDays(START, 7 * w + 6));
          if (!at) continue;
          if (most > 0 && [ladderText.hikeNotes.light, ladderText.hikeNotes.taper].includes(at.step.note ?? '')) {
            light++;
            expect(at.minutes).toBeLessThanOrEqual(Math.max(90, most) * 0.75);
          }
          most = Math.max(most, at.minutes);
        }
        if (weeks > 9) expect(light).toBeGreaterThan(0);
      }
    });

    it(`never raise the pack and the climb together in ${weeks} weeks`, () => {
      for (const metres of [100, 450, 600, 900, 1200]) {
        const p = plan(weeks, { minutes: 360, metres, days: 6 }, 0);
        let top = { metres: 0, kg: 0 };
        for (const [, sun] of numbers(p, weeks)) {
          if (!sun) continue;
          const [climb, kg] = [Number(sun[1]), Number(sun[2])];
          if (top.metres > 0) expect(climb > top.metres && kg > top.kg).toBe(false);
          top = { metres: Math.max(top.metres, climb), kg: Math.max(top.kg, kg) };
        }
      }
    });
  }

  it('say what is new in a week', () => {
    const p = plan(20, { minutes: 200, metres: 300, days: 3 }, 0);
    const notes = Array.from({ length: 20 }, (_, w) => progressionTarget(sunday, p, addDays(START, 7 * w + 6))?.step.note).filter(Boolean);
    expect(notes[0]).toBe('Wennen');
    expect(notes).not.toContain('Meer hoogtemeters');
    expect(notes.filter((n) => /rust/i.test(n!)).length).toBeGreaterThan(0);
  });

  it('read a damaged field as none, and keep the pack ladder of another route apart', () => {
    for (const trekDay of ['x', null, { minutes: 200 }, { minutes: 0, days: 3 }, { minutes: 200, metres: 'x', days: 3 }]) expect(readTrekDay({ trekDay } as never)).toBeUndefined();
    const [flat, steep] = [50, 1200].map((metres) => packLadderOf(plan(20, { minutes: 360, metres, days: 6 }, 0)));
    expect(flat).not.toEqual(steep);
  });
});
