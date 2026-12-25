import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../../models/training';
import type { SetLog } from '../../../models/sessionMeasures';
import { addDays } from '../../../utils/dates';
import { biasLine, calibrate, exerciseLine, fatigueLine, scopeLines, strengthLine, trendOf, MIN_SETS } from './forgeCalibration';

const TODAY = '2026-11-09';

function log(daysAgo: number, exerciseId: string, name: string, sets: SetLog[], id = `l${daysAgo}${exerciseId}`): SessionLog {
  const date = addDays(TODAY, -daysAgo);
  return { id, templateId: 't', type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'custom', durationMinutes: 50, source: 'manual', strengthData: [{ exerciseId, exerciseName: name, sets }] };
}

// A work set from Forge, which asked 10 reps with 2 in reserve at 60 kg.
const set = (o: Partial<SetLog> = {}): SetLog => ({ reps: 10, weightKg: 60, rir: 2, kind: 'work', repsAsked: 10, weightKgAsked: 60, rirAsked: 2, ...o });

describe('Voorspelling', () => {
  it('counts the sets that were at most 1 off the prediction, converted to the asked RIR', () => {
    // 10 with 2 left is 0 off, 9 is -1, 11 with 1 left is 0, 10 with 3 left is +1: all hits. 8 and 12 with 2 left are
    // 2 off: misses. 4 of 6 is 67 percent, below the 70.
    const sets = [set(), set({ reps: 9 }), set({ reps: 11, rir: 1 }), set({ reps: 8 }), set({ reps: 12 }), set({ reps: 10, rir: 3 })];
    const c = calibrate({ logs: [log(3, 'bench-press', 'Bankdrukken', sets)], today: TODAY });
    expect(c.prediction).toMatchObject({ sets: 6, hit: 4, verdict: 'nog_niet' });
    expect(c.lines.prediction).toBe('Voorspelling: 4 van de 6 sets raak');
  });

  it('a set with another weight than Forge asked or without own RIR is not a measurement', () => {
    const sets = [set(), set({ weightKg: 62.5 }), set({ rir: 2, rirAssumed: true }), set({ rir: undefined }), set(), set(), set()];
    const c = calibrate({ logs: [log(3, 'bench-press', 'Bankdrukken', sets)], today: TODAY });
    expect(c.prediction.sets).toBe(4);
  });

  it('follows the weight after an adjustment by Forge (forgeKg)', () => {
    const adjusted = set({ weightKg: 57.5, forgeKg: 57.5 });
    const c = calibrate({ logs: [log(3, 'bench-press', 'Bankdrukken', [adjusted, ...Array.from({ length: 5 }, () => set())])], today: TODAY });
    expect(c.prediction.sets).toBe(6);
    expect(c.adjust.adjusted).toBe(0);
  });

  it('Forge always prescribes 2 too heavy: not a single hit, skewed, and the verdict is not yet', () => {
    // Forge asked 12 and you got 10 with the same reserve: 2 too heavy.
    const sets = Array.from({ length: 8 }, () => set({ repsAsked: 12 }));
    const c = calibrate({ logs: [log(3, 'bench-press', 'Bankdrukken', sets)], today: TODAY });
    expect(c.prediction).toMatchObject({ sets: 8, hit: 0, meanDeviation: -2, verdict: 'nog_niet' });
    expect(c.lines.bias).toBe('Forge schreef gemiddeld 2 herhalingen te zwaar voor.');
    expect(c.allGood).toBe(false);
  });

  it('70 percent is the limit', () => {
    const mk = (hits: number) => [...Array.from({ length: hits }, () => set()), ...Array.from({ length: 10 - hits }, () => set({ reps: 7 }))];
    expect(calibrate({ logs: [log(3, 'bench-press', 'B', mk(7))], today: TODAY }).prediction.verdict).toBe('goed');
    expect(calibrate({ logs: [log(3, 'bench-press', 'B', mk(6))], today: TODAY }).prediction.verdict).toBe('nog_niet');
  });
});

describe('Bijgestuurd', () => {
  it('counts another weight, and for a ticked set without own RIR also other reps', () => {
    const sets = [
      set(),
      // Heavier by your own choice.
      set({ weightKg: 62.5 }),
      // Ticked as asked.
      set({ rir: 2, rirAssumed: true, reps: 10 }),
      // Ticked with other reps.
      set({ rir: 2, rirAssumed: true, reps: 8 }),
      // Other reps with an own RIR: that is the outcome, not an adjustment.
      set({ reps: 8 }),
      set(),
    ];
    const c = calibrate({ logs: [log(3, 'bench-press', 'Bankdrukken', sets)], today: TODAY });
    expect(c.adjust).toMatchObject({ sets: 6, adjusted: 2, verdict: 'nog_niet' });
    expect(c.lines.adjust).toBe('Bijgestuurd: 2 op de 6 sets');
  });

  it('less than 1 in 10 is good, and without adjusting there is no number 0', () => {
    const none = calibrate({ logs: [log(3, 'bench-press', 'Bankdrukken', Array.from({ length: 12 }, () => set()))], today: TODAY });
    expect(none.adjust.verdict).toBe('goed');
    expect(none.lines.adjust).toBe('Bijgestuurd: geen van de 12 sets');
    const one = calibrate({ logs: [log(3, 'bench-press', 'Bankdrukken', [set({ weightKg: 65 }), ...Array.from({ length: 11 }, () => set())])], today: TODAY });
    expect(one.adjust).toMatchObject({ adjusted: 1, sets: 12, verdict: 'goed' });
    expect(one.lines.adjust).toBe('Bijgestuurd: 1 op de 12 sets');
    const edge = calibrate({ logs: [log(3, 'bench-press', 'Bankdrukken', [set({ weightKg: 65 }), ...Array.from({ length: 9 }, () => set())])], today: TODAY });
    expect(edge.adjust.verdict).toBe('nog_niet');
  });
});

describe('Genoeg data', () => {
  it('too few sets: still too little data instead of a number', () => {
    const c = calibrate({ logs: [log(3, 'bench-press', 'Bankdrukken', Array.from({ length: MIN_SETS - 1 }, () => set()))], today: TODAY });
    expect(c.prediction.verdict).toBe('te_weinig');
    expect(c.adjust.verdict).toBe('te_weinig');
    expect(c.lines.prediction).toBe('Voorspelling: nog te weinig gegevens');
    expect(c.lines.adjust).toBe('Bijgestuurd: nog te weinig gegevens');
    expect(c.lines.bias).toBeUndefined();
    expect(c.allGood).toBe(false);
    expect(c.perExercise[0].enough).toBe(false);
    expect(exerciseLine(c.perExercise[0])).toBe('Nog te weinig sets (5 van 6)');
  });

  it('an exercise with too few sets does not count in the whole', () => {
    const rich = Array.from({ length: 6 }, () => set());
    const poor = Array.from({ length: 3 }, () => set({ reps: 5 }));
    const c = calibrate({ logs: [log(3, 'bench-press', 'Bankdrukken', rich), log(2, 'squat', 'Squat', poor)], today: TODAY });
    expect(c.prediction).toMatchObject({ sets: 6, hit: 6 });
    expect(c.perExercise.map((e) => e.enough)).toEqual([true, false]);
  });

  it('old logs without what Forge asked (also ticked sets from before rirAsked), logs outside the window and MacroFactor logs do not count', () => {
    const oldSets: SetLog[] = Array.from({ length: 8 }, () => ({ reps: 10, weightKg: 60, rir: 2, kind: 'work', rirAssumed: true, repsAsked: 10, weightKgAsked: 60 }));
    const outside = log(40, 'bench-press', 'Bankdrukken', Array.from({ length: 8 }, () => set()));
    const mf = { ...log(3, 'bench-press', 'Bankdrukken', Array.from({ length: 8 }, () => set())), source: 'macrofactor' as const };
    const c = calibrate({ logs: [log(3, 'bench-press', 'Bankdrukken', oldSets), outside, mf], today: TODAY });
    expect(c.perExercise).toEqual([]);
    expect(c.prediction.verdict).toBe('te_weinig');
  });

  it('a warm-up set, a hold and a band set do not count', () => {
    const sets = [set({ kind: 'warmup' }), set({ seconds: 30 }), set({ band: 'licht' }), set(), set(), set()];
    expect(calibrate({ logs: [log(3, 'bench-press', 'Bankdrukken', sets)], today: TODAY }).perExercise[0].sets).toBe(3);
  });
});

describe('Sterker', () => {
  // A bench session whose strength (Epley) grows with `kg`: always 5 reps with 0 left.
  const bench = (daysAgo: number, kg: number) => log(daysAgo, 'bench-press', 'Bankdrukken', [{ reps: 5, weightKg: kg, rir: 0, kind: 'work' }]);

  it('rises, stays the same or drops over 6 to 8 weeks', () => {
    const up = calibrate({ logs: [bench(55, 80), bench(35, 85), bench(14, 90), bench(2, 95)], today: TODAY });
    expect(up.strength.readings[0]).toMatchObject({ trend: 'stijgt' });
    expect(up.strength.verdict).toBe('goed');
    const flat = calibrate({ logs: [bench(55, 80), bench(35, 80), bench(14, 80), bench(2, 80)], today: TODAY });
    expect(flat.strength.readings[0].trend).toBe('gelijk');
    expect(flat.strength.verdict).toBe('goed');
    const down = calibrate({ logs: [bench(55, 95), bench(35, 90), bench(14, 85), bench(2, 80)], today: TODAY });
    expect(down.strength.readings[0].trend).toBe('daalt');
    expect(down.strength.verdict).toBe('nog_niet');
  });

  it('too few trainings or too short: still too little data', () => {
    expect(calibrate({ logs: [bench(55, 80), bench(2, 95)], today: TODAY }).strength.verdict).toBe('te_weinig');
    expect(calibrate({ logs: [bench(20, 80), bench(10, 85), bench(2, 95)], today: TODAY }).strength.verdict).toBe('te_weinig');
    expect(calibrate({ logs: [bench(20, 80), bench(10, 85), bench(2, 95)], today: TODAY }).lines.strength).toBe('Sterker: nog te weinig gegevens');
  });

  it('not a main exercise: an isolation exercise does not count', () => {
    const curl = (d: number) => log(d, 'biceps-curl', 'Biceps Curl', [{ reps: 10, weightKg: 15, rir: 1, kind: 'work' }]);
    expect(calibrate({ logs: [curl(55), curl(35), curl(14), curl(2)], today: TODAY }).strength.readings).toEqual([]);
  });

  it('the line names the names with their direction', () => {
    expect(strengthLine([{ key: 'a', name: 'Bankdrukken', trend: 'stijgt', change: 0.1, sessions: 4 }, { key: 'b', name: 'Squat', trend: 'stijgt', change: 0.1, sessions: 4 }])).toBe('Sterker: Bankdrukken en Squat stijgen');
    expect(strengthLine([{ key: 'a', name: 'Bankdrukken', trend: 'stijgt', change: 0.1, sessions: 4 }, { key: 'b', name: 'Squat', trend: 'gelijk', change: 0, sessions: 4 }, { key: 'c', name: 'Roeien', trend: 'daalt', change: -0.1, sessions: 4 }])).toBe('Sterker: Bankdrukken stijgt, Squat blijft gelijk, Roeien daalt');
    expect(trendOf(0.019)).toBe('gelijk');
    expect(trendOf(-0.03)).toBe('daalt');
  });
});

describe('all good', () => {
  it('is true when the three measures are good', () => {
    const sets = Array.from({ length: 10 }, () => set());
    const bench = (d: number, kg: number) => log(d, 'bench-press', 'Bankdrukken', [...sets, { reps: 5, weightKg: kg, rir: 0, kind: 'work' }]);
    const c = calibrate({ logs: [bench(50, 80), bench(30, 82.5), bench(14, 85), bench(2, 87.5)], today: TODAY });
    // Only the last 4 weeks count for prediction and adjusting: 20 sets from two trainings.
    expect(c.prediction.verdict).toBe('goed');
    expect(c.adjust.verdict).toBe('goed');
    expect(c.strength.verdict).toBe('goed');
    expect(c.allGood).toBe(true);
  });

  it('biasLine is silent with a small skew', () => {
    expect(biasLine(0.3)).toBeUndefined();
    expect(biasLine(-1.5)).toBe('Forge schreef gemiddeld 1,5 herhalingen te zwaar voor.');
    expect(biasLine(1)).toBe('Forge schreef gemiddeld 1 herhaling te licht voor.');
  });
});

describe('Gelaten doel counts as an answer', () => {
  // Six sets: four went as asked, two stayed below the asked reps with the target left in place (`rirAssumed`).
  const kept = (o: Partial<SetLog> = {}): SetLog => set({ rirAssumed: true, ...o });
  const sets = [set(), set(), set(), set(), kept({ reps: 8 }), kept({ reps: 7 })];
  const old = kept({ reps: 8, repsAsked: undefined, weightKgAsked: undefined, rirAsked: undefined });

  it('off: a left goal is no measurement; on: it is one, with the deviation in reps', () => {
    const logs = [log(3, 'bench-press', 'Bankdrukken', sets)];
    expect(calibrate({ logs, today: TODAY }).prediction.sets).toBe(4);
    const on = calibrate({ logs, today: TODAY, leftCounts: true });
    expect(on.prediction.sets).toBe(6);
    expect(on.prediction.hit).toBe(4);
    expect(on.prediction.meanDeviation).toBeCloseTo(-5 / 6, 9);
  });

  it('a set where everything was from Forge confirms the prediction: hit, without deviation', () => {
    const c = calibrate({ logs: [log(3, 'bench-press', 'Bankdrukken', Array.from({ length: 6 }, () => kept()))], today: TODAY, leftCounts: true });
    expect(c.prediction).toMatchObject({ sets: 6, hit: 6 });
    expect(c.prediction.meanDeviation).toBe(0);
  });

  it('a log without what Forge asked stays out of view, also with the setting on', () => {
    const c = calibrate({ logs: [log(3, 'bench-press', 'Bankdrukken', [...Array.from({ length: 6 }, () => set()), old])], today: TODAY, leftCounts: true });
    expect(c.prediction.sets).toBe(6);
  });

  it('the log does not change', () => {
    const logs = [log(3, 'bench-press', 'Bankdrukken', sets)];
    const before = JSON.stringify(logs);
    calibrate({ logs, today: TODAY, leftCounts: true });
    expect(JSON.stringify(logs)).toBe(before);
  });

  it('the line about what counts says that a left goal counts', () => {
    const c = calibrate({ logs: [log(3, 'bench-press', 'Bankdrukken', [...sets, kept({ rirAssumed: true, rir: undefined })])], today: TODAY, leftCounts: true });
    expect(scopeLines(c, MIN_SETS, false, true)[1]).toContain('ook waar je het doel liet staan');
    expect(scopeLines(c, MIN_SETS, false)[1]).not.toContain('ook waar je het doel liet staan');
  });
});

describe('What the heading lines are about', () => {
  it('names the exercise that counts and the threshold', () => {
    const six = Array.from({ length: 6 }, () => set());
    const c = calibrate({ logs: [log(3, 'bench-press', 'Bankdrukken', six), log(4, 'squat', 'Squat', six.slice(0, 5))], today: TODAY });
    expect(scopeLines(c)).toEqual(['Telt alleen Barbell Bench Press: minstens 6 sets in de laatste vier weken.']);
  });

  it('says that no exercise has enough sets yet', () => {
    const c = calibrate({ logs: [log(3, 'bench-press', 'Bankdrukken', [set(), set()])], today: TODAY });
    expect(scopeLines(c)).toEqual(['Nog geen oefening met minstens 6 sets in de laatste vier weken.']);
  });

  it('explains why prediction and adjusting count a different number of sets', () => {
    const sets = [...Array.from({ length: 6 }, () => set()), set({ rir: undefined, rirAssumed: true })];
    const c = calibrate({ logs: [log(3, 'bench-press', 'Bankdrukken', sets)], today: TODAY });
    expect(c.prediction.sets).toBe(6);
    expect(c.adjust.sets).toBe(7);
    expect(scopeLines(c)[1]).toBe('Voorspelling telt de 6 sets met wat je zelf over had, bijgestuurd alle 7 sets.');
    expect(scopeLines(c, MIN_SETS, true)[1]).toContain('je eigen RIR');
  });

  it('no second line if the numbers are equal, and nothing without sets', () => {
    const c = calibrate({ logs: [log(3, 'bench-press', 'Bankdrukken', Array.from({ length: 6 }, () => set()))], today: TODAY });
    expect(scopeLines(c)).toHaveLength(1);
    expect(scopeLines(calibrate({ logs: [], today: TODAY }))).toEqual([]);
  });
});

describe('Fatigue per set, read only', () => {
  const sets = [set(), set({ reps: 9, weightKg: 60 }), set({ reps: 8 }), set({ reps: 8 }), set({ reps: 7 }), set({ reps: 7 })];
  const logs = [log(3, 'bench-press', 'Bankdrukken', sets), log(6, 'bench-press', 'Bankdrukken', sets)];

  it('shows the learned number next to the default, only if Leren per oefening is on', () => {
    const on = calibrate({ logs, today: TODAY, learnedFatigue: { equalSets: false } }).perExercise[0];
    expect(on.fatigue?.pairs).toBeGreaterThan(0);
    expect(fatigueLine(on)).toMatch(/^Vermoeidheid per set: \d+(,\d)?%, standaard 3%$/);
    const off = calibrate({ logs, today: TODAY }).perExercise[0];
    expect(off.fatigue).toBeUndefined();
    expect(fatigueLine(off)).toBeUndefined();
  });

  it('no number below the threshold of sets', () => {
    const c = calibrate({ logs: [log(3, 'bench-press', 'Bankdrukken', sets.slice(0, 5))], today: TODAY, learnedFatigue: { equalSets: false } });
    expect(c.perExercise[0].enough).toBe(false);
    expect(c.perExercise[0].fatigue).toBeUndefined();
  });

  it('changes nothing in the measures themselves', () => {
    const a = calibrate({ logs, today: TODAY });
    const b = calibrate({ logs, today: TODAY, learnedFatigue: { equalSets: false } });
    expect(b.lines).toEqual(a.lines);
    expect(b.prediction).toEqual(a.prediction);
  });
});
