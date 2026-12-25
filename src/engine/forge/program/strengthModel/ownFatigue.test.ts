import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../../data/exercises';
import type { SetLog } from '../../../../models/sessionMeasures';
import { addDays } from '../../../../utils/dates';
import { FATIGUE_PER_SET, learnFatigue, ownFatigue } from './setFatigue';
import type { SessionInput } from './sessionAnalysis';

// Made-up lifters with a drop per set that is known, so that what is learned can be set against the truth.

const EXERCISES = ['bench-press', 'back-squat', 'romanian-deadlift', 'barbell-row', 'overhead-press', 'lat-pulldown'];
const START = '2026-01-05';

// A fixed row of numbers between 0 and 1, so that every run is the same.
function dice(seed: number): () => number {
  let x = seed;
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x / 2147483648;
  };
}

interface Lifter {
  truth: Record<string, number>;
  sessions: Record<string, SessionInput[]>;
}

function lifter(drop: number, seed: number, trainings: number): Lifter {
  const roll = dice(seed);
  const about = (spread: number) => (roll() + roll() + roll() - 1.5) * spread;
  const out: Lifter = { truth: {}, sessions: {} };
  for (const id of EXERCISES) {
    const own = Math.max(0.005, drop + about(0.015));
    out.truth[id] = own;
    out.sessions[id] = Array.from({ length: trainings }, (_, t) => {
      const day = 100 * (1 + 0.004 * t) * (1 + about(0.03));
      const sets: SetLog[] = [0, 1, 2, 3].map((k) => {
        const strength = day * (1 - own) ** k * (1 + about(0.03));
        // The weight goes down when the reps would fall under eight.
        const weightKg = Math.round((day * (1 - own) ** k) / (1 + 11 / 30) / 2.5) * 2.5;
        const total = Math.max(4, Math.round(30 * (strength / weightKg - 1)));
        const rir = Math.min(3, Math.max(0, Math.round(2 + about(1.5))));
        return { reps: Math.max(1, total - rir), weightKg, rir };
      });
      return { date: addDays(START, 7 * t), sets };
    });
  }
  return out;
}

const ctxOf = (id: string) => ({ exercise: exerciseById(id), bodyKg: 75, maxToFailure: 15 });

// How far the learned drop is from the truth, on average over the exercises, with and without your own start.
function misses(drop: number, trainings: number): { plain: number; own: number } {
  let plain = 0;
  let own = 0;
  let n = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const l = lifter(drop, seed * 7919, trainings);
    const start = ownFatigue(EXERCISES.map((id) => ({ sessions: l.sessions[id], ctx: ctxOf(id) })), false).perSet;
    for (const id of EXERCISES) {
      plain += Math.abs(learnFatigue(l.sessions[id], ctxOf(id), false).perSet - l.truth[id]);
      own += Math.abs(learnFatigue(l.sessions[id], ctxOf(id), false, start).perSet - l.truth[id]);
      n++;
    }
  }
  return { plain: plain / n, own: own / n };
}

describe('your own drop per set', () => {
  it.each([0.02, 0.03, 0.05, 0.08])('a lifter who really loses %d per set', (drop) => {
    for (const trainings of [2, 4, 12]) {
      const m = misses(drop, trainings);
      expect(m.own, `${drop} after ${trainings}`).toBeLessThanOrEqual(m.plain + 0.001);
      // Far from the 3% it is a clear gain: a third less off, or better.
      if (drop >= 0.05) expect(m.own, `${drop} after ${trainings}`).toBeLessThan(0.67 * m.plain);
    }
  });
  it('without any pair it is the ordinary start', () => {
    expect(ownFatigue([], false)).toEqual({ perSet: FATIGUE_PER_SET, pairs: 0 });
  });
});
