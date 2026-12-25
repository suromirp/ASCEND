// Ankle and balance work follows the existing rules: a hold gets seconds and your best time of last time, reaching
// goes in reps, and "Ruilen" keeps them within their family. Made-up data.

import { describe, expect, it } from 'vitest';
import { EXERCISES, exerciseById } from '../../../data/exercises';
import type { ExercisePrescription, SessionLog } from '../../../models/training';
import type { SetLog } from '../../../models/sessionMeasures';
import { addedSlotsFor } from './addedExercises';
import { guideLinks } from '../exercises/exerciseGuide';
import { planExercise } from './forgeWorkout/planExercise';
import { planState, type PlanContext } from './forgeWorkout/planState';
import { swapGroups } from './forgeWorkout/exerciseSwap';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';

const settings = resolveStrengthSettings(undefined);
const ex = (id: string) => exerciseById(id)!;

function log(date: string, sets: Record<string, SetLog[]>): SessionLog {
  return {
    id: `l-${date}`, templateId: 'tpl_lower_a', type: 'strength', completedDate: date, completedAt: `${date}T10:00:00.000Z`, variant: 'full', durationMinutes: 50, source: 'manual',
    strengthData: Object.entries(sets).map(([exerciseId, s]) => ({ exerciseId, exerciseName: ex(exerciseId).name, sets: s })),
  };
}
const ctx = (logs: SessionLog[] = []): PlanContext => ({ logs, templates: [], program: null, bodyKg: 75, settings, date: '2026-11-20', modelOn: true });
const added = (id: string): ExercisePrescription => addedSlotsFor({ addedExercises: { tpl_lower_a: [id] } }, 'tpl_lower_a')[0];

describe('single leg and balance in Forge', () => {
  it('standing on one leg, added after Akkoord: three holds of 10 seconds, without RIR and without weight', () => {
    const slot = added('single-leg-stance');
    expect(slot).toMatchObject({ id: 'plus:single-leg-stance', sets: 3, priority: 'accessory' });
    const e = planExercise(slot, ctx(), planState(ctx()));
    expect(e.hold).toBe(true);
    const work = e.rows.filter((r) => r.kind === 'work');
    expect(work).toHaveLength(3);
    for (const r of work) {
      expect(r.target.holdSec).toBe(10);
      expect(r.target.rir).toBeUndefined();
      expect(r.weightKg).toBeUndefined();
    }
  });

  it('next time your best time of the previous time: that way it grows by itself', () => {
    const logs = [log('2026-11-13', { 'single-leg-stance': [{ reps: 1, seconds: 30 }, { reps: 1, seconds: 40 }] })];
    const e = planExercise(added('single-leg-stance'), ctx(logs), planState(ctx(logs)));
    expect(e.rows[0].target.holdSec).toBe(40);
  });

  it('reaching on one leg is counted in reps, without weight', () => {
    const e = planExercise({ id: 'r', exerciseName: 'Star Excursion Reach', sets: 3, reps: '4-6', priority: 'accessory' }, ctx(), planState(ctx()));
    expect(e.hold).toBeUndefined();
    expect(e.timed).toBe(false);
    expect(e.rows.filter((r) => r.kind === 'work').every((r) => r.weightKg === undefined || r.weightKg === 0)).toBe(true);
  });

  it('Ruilen: balance only within the family, never with a calf raise', () => {
    const balance = EXERCISES.filter((e) => e.pattern === 'balance').map((e) => e.id);
    expect(balance).toEqual(['single-leg-stance', 'single-leg-stance-eyes-closed', 'single-leg-stance-cushion', 'star-excursion-reach']);
    const fromStance = swapGroups(ex('single-leg-stance'), settings.profile, [], 50).same.map((s) => s.exercise.id);
    expect(fromStance).toEqual(expect.arrayContaining(['single-leg-stance-eyes-closed', 'single-leg-stance-cushion', 'star-excursion-reach']));
    const fromCalf = swapGroups(ex('single-leg-calf-raise'), settings.profile, [], 50);
    expect([...fromCalf.same.map((s) => s.exercise.id), ...fromCalf.other.map((e) => e.id)].filter((id) => balance.includes(id))).toEqual([]);
  });

  it('Zwaarder in the explanation: eyes closed, then a cushion; reaching leads back to standing', () => {
    expect(guideLinks(ex('single-leg-stance').guide!, exerciseById).harder?.id).toBe('single-leg-stance-eyes-closed');
    expect(guideLinks(ex('single-leg-stance-eyes-closed').guide!, exerciseById).harder?.id).toBe('single-leg-stance-cushion');
    expect(guideLinks(ex('star-excursion-reach').guide!, exerciseById).easier?.id).toBe('single-leg-stance');
  });
});
