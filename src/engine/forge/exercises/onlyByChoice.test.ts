import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { ONLY_BY_CHOICE } from '../../../data/exerciseFamilies';
import { EXERCISES, exerciseById } from '../../../data/exercises';
import { MUSCLE_GROUPS } from '../../../models/exercise';
import type { ExercisePrescription, SessionLog } from '../../../models/training';
import { fillByBudget, type Budget } from '../muscles/muscleBudget';
import { mountainPickFor } from '../muscles/mountainMuscles';
import { varietyProposal } from '../program/blockVariety';
import { DEFAULT_PROFILE } from '../program/strengthSettings/gymProfile';
import { swapGroups } from '../session/forgeWorkout/exerciseSwap';
import { extraChoices } from '../session/sessionExtras';

const ID = 'calf-raise-plates';
const calves = EXERCISES.filter((e) => e.pattern === 'calf' && e.id !== ID);
const budget = (calf: number) => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, m === 'calves' ? calf : 0])) as Budget;
const training = (id: string, ids: string[]) => ({
  id, name: id, exercises: ids.map((x, i): ExercisePrescription => ({ id: `${id}_${i}`, exerciseName: exerciseById(x)!.name, sets: 3, reps: '8-12', priority: 'accessory' })),
});

describe('an exercise only you choose', () => {
  it('stands in Ruilen of every other calf raise and in Oefening erbij', () => {
    expect(calves.length).toBeGreaterThanOrEqual(5);
    for (const e of calves) {
      const { same, other } = swapGroups(e, DEFAULT_PROFILE);
      expect([...same.map((s) => s.exercise), ...other].map((x) => x.id), e.id).toContain(ID);
    }
    for (const q of ['kuitheffen', 'calf raise', 'schijven']) {
      const { near, rest } = extraChoices([], q);
      expect([...near, ...rest].map((x) => x.id), q).toContain(ID);
    }
  });

  it('no built-in training holds it', () => {
    const { templates } = buildDefaultProgramData();
    expect(JSON.stringify(templates)).not.toContain(exerciseById(ID)!.name);
    // Nor any list of the data the planner fills a week from.
    const sources = import.meta.glob<string>(['../../../{data,engine}/**/*.ts', '!../../../**/*.test.ts'], { query: '?raw', import: 'default', eager: true });
    const naming = Object.entries(sources).filter(([, src]) => src.includes(ID)).map(([path]) => path.split('/').pop()).sort();
    expect(naming).toEqual(['exerciseArt.ts', 'exerciseFamilies.ts', 'exerciseGuides.ts', 'exerciseTraits.ts', 'exercises.ts', 'loadMuscles.ts']);
  });

  it('topping up and the mountain muscles pass it by, even when it is the only one left', () => {
    const only = (id: string) => ONLY_BY_CHOICE.has(id);
    const all = fillByBudget({ slots: [], maxSets: Infinity, targets: budget(6), weekSoFar: budget(0) });
    expect(all.steps.length).toBeGreaterThan(0);
    const left = fillByBudget({ slots: [], maxSets: Infinity, targets: budget(6), weekSoFar: budget(0), allowed: (e) => e.resistance === 'machine_plates' });
    expect(left.steps).toEqual([]);
    const taken = new Set(EXERCISES.filter((e) => !only(e.id)).map((e) => e.id));
    expect(mountainPickFor('calves', taken, DEFAULT_PROFILE)).toBeUndefined();
  });

  it('Andere oefeningen brings it only when you did it before', () => {
    // Plates are in the block and no other machine is, so nothing but this exercise fits the equipment.
    const trainings = [training('a', ['hack-squat', 'leg-press-calf-raise']), training('b', ['standing-calf-raise'])];
    const run = (logs: SessionLog[]) => varietyProposal({ trainings, model: undefined, on: true, logs, profile: DEFAULT_PROFILE, injuries: [], eventDays: [], today: '2026-12-07' }).map((r) => r.to);
    expect(run([])).not.toContain(ID);
    const did = { id: 'l', templateId: 'x', type: 'strength', completedDate: '2026-11-20', completedAt: '2026-11-20T10:00:00.000Z', variant: 'full', durationMinutes: 40, strengthData: [{ exerciseId: ID, exerciseName: exerciseById(ID)!.name, sets: [{ setNumber: 1, reps: 12, weightKg: 60 }] }] } as unknown as SessionLog;
    expect(run([did])).toContain(ID);
  });
});
