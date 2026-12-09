import { describe, expect, it } from 'vitest';
import { exerciseById } from '../data/exercises';
import { estimatedRest, restAfterLast, restFor, tickRow, type RestRule, type WorkoutExercise, type WorkoutRow } from './forgeWorkout';

// Rusttijd tussen sets en bij een nieuwe oefening (I-335, docs/onderzoek/Rusttijd tussen sets en oefeningen.md).
// Testdata is nagemaakt.

const row = (id: string, over: Partial<WorkoutRow> = {}): WorkoutRow => ({
  id,
  kind: 'work',
  target: { weightKg: 50, repsLow: 5, repsHigh: 5, rir: 2 },
  weightKg: 50,
  reps: 5,
  rir: 2,
  done: false,
  ...over,
});
const ex = (slot: string, exerciseId: string, rows: WorkoutRow[], restSec: number, over: Partial<WorkoutExercise> = {}): WorkoutExercise => ({
  slot,
  exerciseId,
  name: slot,
  known: true,
  rows,
  restSec,
  timed: false,
  ...over,
});
const rule = (over: Partial<RestRule> = {}): RestRule => ({ length: 'advice', switchTo: 'next', own: {}, ...over });

describe('Korter, Advies en Langer', () => {
  it('Advies is de schatting van altijd', () => {
    expect(estimatedRest(exerciseById('back-squat'), 5, 'advice')).toBe(180);
    expect(estimatedRest(exerciseById('back-squat'), 5)).toBe(180);
  });
  it('Korter is ongeveer een kwart minder, nooit onder 1:00 en niet onder 2:00 bij een zware stangoefening', () => {
    expect(estimatedRest(exerciseById('back-squat'), 5, 'shorter')).toBe(135);
    expect(estimatedRest(exerciseById('overhead-press'), 10, 'shorter')).toBe(120);
    expect(estimatedRest(exerciseById('lateral-raise'), 12, 'shorter')).toBe(75);
    expect(estimatedRest(exerciseById('plank'), undefined, 'shorter')).toBeGreaterThanOrEqual(60);
    expect(estimatedRest(exerciseById('lateral-raise'), 12, 'shorter')).toBeGreaterThanOrEqual(60);
  });
  it('Langer is ongeveer een kwart meer', () => {
    expect(estimatedRest(exerciseById('back-squat'), 5, 'longer')).toBe(225);
    expect(estimatedRest(exerciseById('lateral-raise'), 12, 'longer')).toBe(120);
  });
  it('je eigen rust per oefening gaat voor, ook bij Korter en Langer', () => {
    expect(restFor('back-squat', exerciseById('back-squat'), 5, { 'back-squat': 240 }, 'shorter')).toBe(240);
    expect(restFor('back-squat', exerciseById('back-squat'), 5, { 'back-squat': 90 }, 'longer')).toBe(90);
  });
});

describe('zware kuitsets', () => {
  it('8 herhalingen of minder krijgen 1:30, lichtere kuitsets 1:00', () => {
    expect(estimatedRest(exerciseById('standing-calf-raise'), 8)).toBe(90);
    expect(estimatedRest(exerciseById('standing-calf-raise'), 6)).toBe(90);
    expect(estimatedRest(exerciseById('standing-calf-raise'), 12)).toBe(60);
    expect(estimatedRest(exerciseById('standing-calf-raise'))).toBe(60);
  });
});

describe('rust bij een nieuwe oefening', () => {
  const squat = (done: boolean) => ex('a', 'back-squat', [row('a1', { done })], 180);
  const lat = ex('b', 'lateral-raise', [row('b1')], 90);
  const press = ex('c', 'leg-press', [row('c1')], 120);

  it('een volgende set van dezelfde oefening houdt de rust van de oefening', () => {
    const w = [ex('a', 'back-squat', [row('a1', { done: true }), row('a2')], 180), lat];
    expect(restAfterLast(w, w[0], rule())).toBe(180);
  });
  it('andere spieren: een korte wisselrust, hoogstens de werkrust van de volgende', () => {
    expect(restAfterLast([squat(true), lat], squat(true), rule())).toBe(90);
    const lightFirst = ex('a', 'lateral-raise', [row('a1', { done: true })], 90);
    const next = ex('b', 'barbell-row', [row('b1')], 180);
    expect(restAfterLast([lightFirst, next], lightFirst, rule())).toBe(60);
    const small = ex('b', 'standing-calf-raise', [row('b1')], 60);
    expect(restAfterLast([squat(true), small], squat(true), rule())).toBe(60);
  });
  it('dezelfde spieren: de werkrust van de volgende oefening', () => {
    expect(restAfterLast([squat(true), press], squat(true), rule())).toBe(120);
  });
  it('dezelfde spieren met opwarmsets op komst: hoogstens de rust na opwarmen', () => {
    const warm = ex('c', 'leg-press', [row('w1', { kind: 'warmup' }), row('c1')], 150);
    expect(restAfterLast([squat(true), warm], squat(true), rule())).toBe(90);
  });
  it('Zoals de vorige oefening: de rust van de oefening die je net afrondde', () => {
    expect(restAfterLast([squat(true), lat], squat(true), rule({ switchTo: 'previous' }))).toBe(180);
  });
  it('Geen timer: niets na de laatste set van een oefening, wel tussen sets', () => {
    expect(restAfterLast([squat(true), lat], squat(true), rule({ switchTo: 'none' }))).toBeUndefined();
    const w = [ex('a', 'back-squat', [row('a1', { done: true }), row('a2')], 180), lat];
    expect(restAfterLast(w, w[0], rule({ switchTo: 'none' }))).toBe(180);
  });
  it('je eigen rust gaat voor: eerst die van de volgende oefening, dan die van de vorige', () => {
    expect(restAfterLast([squat(true), lat], squat(true), rule({ own: { 'lateral-raise': 45, 'back-squat': 200 } }))).toBe(45);
    expect(restAfterLast([squat(true), lat], squat(true), rule({ own: { 'back-squat': 200 } }))).toBe(200);
  });
  it('Korter maakt ook de wisselrust korter, niet onder 1:00', () => {
    expect(restAfterLast([squat(true), lat], squat(true), rule({ length: 'shorter' }))).toBe(75);
    const lightFirst = ex('a', 'lateral-raise', [row('a1', { done: true })], 90);
    const next = ex('b', 'barbell-row', [row('b1')], 180);
    expect(restAfterLast([lightFirst, next], lightFirst, rule({ length: 'shorter' }))).toBe(60);
  });
  it('Korter, Advies en Langer geven dezelfde wisselrustklasse (zwaar of licht)', () => {
    const iso = ex('a', 'lateral-raise', [row('a1', { done: true })], 90);
    const comp = ex('a', 'leg-press', [row('a1', { done: true })], 120);
    const next = ex('b', 'barbell-row', [row('b1')], 300);
    const at = (e: WorkoutExercise, length: RestRule['length'], rs: number) => restAfterLast([{ ...e, restSec: rs }, next], { ...e, restSec: rs }, rule({ length }));
    // Isolatie blijft licht (1:00), samengesteld blijft zwaar (1:30), ook als restSec al geschaald is.
    expect(at(iso, 'advice', 90)).toBe(60);
    expect(at(iso, 'longer', 120)).toBe(75);
    expect(at(comp, 'advice', 120)).toBe(90);
    expect(at(comp, 'shorter', 90)).toBe(75);
  });
  it('een eerder overgeslagen, nog open oefening telt als volgende', () => {
    const skipped = ex('a', 'lateral-raise', [row('a1')], 90);
    const done = ex('b', 'back-squat', [row('b1', { done: true })], 180);
    expect(restAfterLast([skipped, done], done, rule())).toBe(90);
    expect(restAfterLast([skipped, done], done, rule({ switchTo: 'none' }))).toBeUndefined();
  });
  it('de laatste oefening van de training geeft geen rust van dit soort', () => {
    expect(restAfterLast([squat(true)], squat(true), rule({ switchTo: 'none' }))).toBe(180);
  });
});

describe('afvinken met de regel', () => {
  it('zonder regel gedraagt tickRow zich als altijd', () => {
    const w = [ex('a', 'back-squat', [row('a1')], 180), ex('b', 'lateral-raise', [row('b1')], 90)];
    expect(tickRow(w, 'a', 'a1').restSec).toBe(180);
  });
  it('met de regel volgt de rust na de laatste set de volgende oefening', () => {
    const w = [ex('a', 'back-squat', [row('a1')], 180), ex('b', 'lateral-raise', [row('b1')], 90)];
    expect(tickRow(w, 'a', 'a1', 0, rule()).restSec).toBe(90);
    expect(tickRow(w, 'a', 'a1', 0, rule({ switchTo: 'none' })).restSec).toBeUndefined();
  });
});
