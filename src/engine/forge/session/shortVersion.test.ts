// The short version of a strength training, on made-up trainings.

import { describe, expect, it } from 'vitest';
import { exerciseKey } from '../program/strengthHistory';
import type { SessionLog } from '../../../models/training';
import { shareMuscles } from './muscleShare';
import { isShorter, LOW_SHARE, moveShort, ownMinutesPerSet, proposeShort, viewShort, type ShortExercise, type ShortInput } from './shortVersion';

const ex = (slot: string, name: string, full: number, done = 0): ShortExercise => {
  const exercise = exerciseKey(slot, name).exercise;
  if (!exercise) throw new Error(`unknown exercise ${name}`);
  return { slot, exercise, full, done, begun: done > 0 };
};
const upper = (): ShortInput => ({
  minutesPerSet: 2.7,
  own: [],
  exercises: [ex('press', 'Dumbbell Bench Press', 4), ex('pull', 'Lat Pulldown', 4), ex('side', 'Dumbbell Lateral Raise', 3), ex('row', 'Seated Cable Row', 2), ex('tri', 'Triceps Pushdown', 4), ex('curl', 'Dumbbell Curl', 4)],
});
const inTurns = (minutes: number) => ({ minutes, turns: true });
const apart = (minutes: number) => ({ minutes, turns: false });
const shareOf = (input: ShortInput, sets: Record<string, number>, minutes: number) => Object.fromEntries(viewShort(input, sets, inTurns(minutes)).muscles.map((m) => [m.id, m.share]));

describe('the short version', () => {
  it('fits the time, keeps at least two sets, and grows with the minutes', () => {
    const input = upper();
    let before = 0;
    for (const minutes of [15, 30, 45, 60]) {
      const sets = proposeShort(input, inTurns(minutes));
      const view = viewShort(input, sets, inTurns(minutes));
      expect(view.minutes).toBeLessThanOrEqual(minutes + 1);
      expect(Object.values(sets).every((n) => n === 0 || n >= 2)).toBe(true);
      expect(view.sets).toBeGreaterThanOrEqual(before);
      before = view.sets;
    }
  });

  it('never leaves out a big muscle of the day, not even in a quarter of an hour', () => {
    const input = upper();
    const share = shareOf(input, { ...proposeShort(input, inTurns(15)) }, 15);
    expect(share.chest).toBeGreaterThan(0.3);
    expect(share.back).toBeGreaterThan(0.3);
  });

  it('gives every muscle enough before one gets more', () => {
    const input: ShortInput = {
      minutesPerSet: 2.7, own: [], exercises: [
        ex('press', 'Pin-Loaded Machine Chest Press', 5), ex('pull', 'Underhand Grip Cable Lat Pulldown', 3), ex('bench', 'Dumbbell Bench Press', 4), ex('row', 'Chest-Supported Dumbbell Row', 3),
        ex('calf', 'Standing Calf Raise', 3), ex('fly', 'Reverse Fly', 4), ex('side', 'Standing Dumbbell Lateral Raise', 2),
      ],
    };
    const shares = Object.values(shareOf(input, { ...proposeShort(input, inTurns(30)) }, 30));
    expect(Math.min(...shares)).toBeGreaterThanOrEqual(LOW_SHARE);
  });

  it('keeps everything when it fits, and then takes nothing away', () => {
    const input = upper();
    const sets = proposeShort(input, inTurns(90));
    expect(isShorter(input, sets)).toBe(false);
    const view = viewShort(input, sets, inTurns(90));
    expect(view.notToday).toEqual([]);
    // Nothing is put in turns when there is time enough.
    expect(view.today.every((g) => g.length === 1)).toBe(true);
  });

  it('puts only exercises for other muscles in turns, and then more fits', () => {
    const input = upper();
    const sets = proposeShort(input, inTurns(30));
    const view = viewShort(input, sets, inTurns(30));
    const of = (slot: string) => input.exercises.find((x) => x.slot === slot)!.exercise;
    const pairs = view.today.filter((g) => g.length === 2);
    expect(pairs.length).toBeGreaterThan(0);
    for (const [a, b] of pairs) expect(shareMuscles(of(a), of(b))).toBe(false);
    expect(view.sets).toBeGreaterThan(viewShort(input, proposeShort(input, apart(30)), apart(30)).sets);
  });

  it('without "Om en om" only your own superset stays', () => {
    const input: ShortInput = { ...upper(), own: [['tri', 'curl']] };
    const view = viewShort(input, proposeShort(input, apart(60)), apart(60));
    expect(view.today.filter((g) => g.length === 2)).toEqual([['tri', 'curl']]);
  });

  it('halfway it reckons with what is left, and never takes away what you began', () => {
    const fresh = upper();
    const input: ShortInput = { ...fresh, exercises: fresh.exercises.map((x) => (x.slot === 'side' ? { ...x, done: 2, begun: true } : x)) };
    const sets = proposeShort(input, inTurns(15));
    expect(sets.side).toBeGreaterThanOrEqual(2);
    const rest = viewShort(input, sets, inTurns(15));
    expect(rest.minutes).toBeLessThanOrEqual(16);
    expect(moveShort(input, sets, inTurns(15), 'side', 'notToday')).toBe(sets);
  });

  it('an exercise you drag back gets at least two sets, and the others stay', () => {
    const input = upper();
    const sets = proposeShort(input, inTurns(15));
    const off = viewShort(input, sets, inTurns(15)).notToday[0];
    const back = moveShort(input, sets, inTurns(15), off, 'today');
    expect(back[off]).toBe(2);
    for (const x of input.exercises) if (x.slot !== off) expect(back[x.slot]).toBe(sets[x.slot]);
    expect(moveShort(input, back, inTurns(15), off, 'notToday')[off]).toBe(0);
  });

  it('an exercise it does not know still counts', () => {
    const input: ShortInput = { ...upper(), exercises: [...upper().exercises, { slot: 'own', full: 3, done: 0, begun: false }] };
    expect(proposeShort(input, inTurns(90)).own).toBe(3);
    expect(viewShort(input, proposeShort(input, inTurns(90)), inTurns(90)).sets).toBe(24);
  });

  it('finds as good a version as trying everything', () => {
    // A training small enough to try every version of.
    const input: ShortInput = { ...upper(), exercises: upper().exercises.slice(0, 5) };
    for (const minutes of [15, 30]) {
      const choice = inTurns(minutes);
      const worth = (s: Record<string, number>) => viewShort(input, s, choice).muscles.reduce((n, m) => n + (['chest', 'back'].includes(m.id) ? 3 : 1) * Math.sqrt(m.share), 0);
      let best = 0;
      const go = (i: number, s: Record<string, number>): void => {
        if (i === input.exercises.length) {
          if (viewShort(input, s, choice).minutes <= minutes) best = Math.max(best, worth(s));
          return;
        }
        const x = input.exercises[i];
        for (const n of [0, ...Array.from({ length: x.full - 1 }, (_, k) => k + 2)]) go(i + 1, { ...s, [x.slot]: n });
      };
      go(0, {});
      // The small bonuses may pick another one of nearly the same worth.
      expect(worth({ ...proposeShort(input, choice) })).toBeGreaterThan(best - 0.3);
    }
  });

  it('a long training is ready at once', () => {
    const names = ['Dumbbell Bench Press', 'Lat Pulldown', 'Dumbbell Lateral Raise', 'Seated Cable Row', 'Triceps Pushdown', 'Dumbbell Curl', 'Leg Press', 'Seated Leg Curl', 'Leg Extension', 'Hip Thrust'];
    const input: ShortInput = { minutesPerSet: 2.7, own: [], exercises: names.map((n, i) => ex(`s${i}`, n, 4)) };
    const start = performance.now();
    proposeShort(input, inTurns(45));
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('your own pace', () => {
  const log = (stepMin: number, sets: number): SessionLog => ({
    id: 'l', type: 'strength', completedDate: '2026-12-01', templateId: 't', variant: 'full', durationMinutes: 60, rpe: 7,
    strengthData: [{ exerciseName: 'Dumbbell Curl', sets: Array.from({ length: sets }, (_, i) => ({ reps: 8, at: new Date(Date.UTC(2026, 11, 1, 18) + i * stepMin * 60_000).toISOString() })) }],
  } as unknown as SessionLog);
  it('comes from your ticks, and from the default without enough of them', () => {
    expect(ownMinutesPerSet([log(3, 25)])).toBeCloseTo(3);
    expect(ownMinutesPerSet([log(3, 5)])).toBe(2.7);
    expect(ownMinutesPerSet([])).toBe(2.7);
    expect(ownMinutesPerSet([log(7, 30)])).toBe(4.5);
  });
});
