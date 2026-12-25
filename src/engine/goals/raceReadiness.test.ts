import { describe, it, expect } from 'vitest';
import { computeRaceReadiness, resolveReadinessWeighting, raceWeightSentence, RACE_SPEED_WEIGHTS, NO_TEST_LINE, WAITING_LINE } from './raceReadiness';
import { computeGoalReadiness, readinessInputOf } from './goalReadiness';
import type { TrainingGoal } from '../../models/goals';
import type { SessionLog } from '../../models/training';

// A made-up race of 10 km with a goal time, and a test run of 5 km.
const TODAY = '2026-10-09';
const naming = { the: 'je wedstrijd', your: 'je wedstrijd' };
const goal = (details: Record<string, unknown> = { distanceKm: 10, targetMinutes: 47 }, createdAt = '2026-07-18T10:00:00Z'): TrainingGoal => ({
  id: 'race', name: 'Hardloopwedstrijd', status: 'active', targetDate: '2027-03-06', createdAt, updatedAt: createdAt,
  kind: 'run_race', details, requirements: [],
} as TrainingGoal);

let n = 0;
const run = (date: string, minutes: number, km: number, extra: Partial<SessionLog> = {}): SessionLog => ({
  id: `l${n++}`, templateId: 'tpl_easy_run', type: 'cardio', sport: 'running', completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full',
  durationMinutes: minutes, source: 'manual', cardioData: { modality: 'run', durationMinutes: minutes, distanceKm: km, source: 'manual' },
  ...extra,
} as SessionLog);
const test = (date: string, minutes: number, km = 5, extra: Partial<SessionLog> = {}) => run(date, minutes, km, { templateId: 'tpl_test_run', ...extra });

// Longest run 8.6 km, 12.6 km a week over four weeks (50.4 km in total).
const training = [
  run('2026-10-06', 60, 8.6), run('2026-09-29', 40, 6), run('2026-09-22', 45, 7), run('2026-09-16', 60, 8.6), run('2026-09-14', 40, 6), run('2026-10-02', 70, 14.2),
];
const accepted = test('2026-09-26', 27.5, 5);
// The worked example: longest run 8.6 of 10 km and 12.6 of 22.5 km a week. The test run counts for the volume.
const exampleTraining = [
  run('2026-10-06', 60, 8.6), run('2026-09-29', 60, 8.6), run('2026-09-22', 60, 8.6), run('2026-09-16', 60, 8.6), run('2026-09-14', 60, 8.6), run('2026-10-02', 20, 2.4),
];

describe('Klaar voor je doel for a race with a goal time', () => {
  it('calculates speed as the gap in weeks of work, not as a time ratio', () => {
    const r = computeRaceReadiness(goal(), [accepted, ...training], TODAY, { naming })!;
    const speed = r.meters.find((m) => m.key === 'verwachteTijd')!;
    expect(speed.label).toBe('Snelheid');
    const expectedMin = 27.5 * Math.pow(2, 1.06);
    const weeks = Math.log(expectedMin / 47) / -Math.log(1 - 0.0055);
    expect(speed.share).toBeCloseTo(10 / (10 + weeks), 3);
    expect(speed.share).toBeCloseTo(0.217, 2);
    expect(speed.text).toBe('57:20, doel 47:00');
    const fast = computeRaceReadiness(goal({ distanceKm: 10, targetMinutes: 70 }), [accepted, ...training], TODAY, { naming })!;
    expect(fast.meters.find((m) => m.key === 'verwachteTijd')!.share).toBe(1);
  });

  it('weighs speed 60% and the two other meters 20%', () => {
    expect(RACE_SPEED_WEIGHTS).toEqual({ verwachteTijd: 0.6, langsteLoop: 0.2, weekvolume: 0.2, volhouden: 0 });
    const r = computeRaceReadiness(goal(), [accepted, ...training], TODAY, { naming })!;
    const by = Object.fromEntries(r.meters.map((m) => [m.key, m.share]));
    const expected = Math.round((0.6 * by.verwachteTijd + 0.2 * by.langsteLoop + 0.2 * by.weekvolume) * 100);
    expect(r.percent).toBe(expected);
    expect(r.sentence).toContain('Snelheid telt voor 60% mee');
  });

  it('keeps speed at 60% also with four measured meters (Volhouden weighs 0)', () => {
    const four = computeGoalReadiness(readinessInputOf(goal())!, [accepted, ...training], TODAY, {
      naming,
      external: (id) => (id === 'verwachteTijd' ? { share: 0.5, text: 'x' } : id === 'volhouden' ? { share: 0.1, text: 'y' } : undefined),
      weights: RACE_SPEED_WEIGHTS,
    });
    expect(four.meters.map((m) => m.key)).toEqual(expect.arrayContaining(['verwachteTijd', 'langsteLoop', 'weekvolume', 'volhouden']));
    const by = Object.fromEntries(four.meters.map((m) => [m.key, m.share]));
    expect(four.percent).toBe(Math.round((0.6 * by.verwachteTijd + 0.2 * by.langsteLoop + 0.2 * by.weekvolume) * 100));
    expect(raceWeightSentence()).toBe('Snelheid telt voor 60% mee, je langste loop en je weekvolume voor 20% elk. Elke meter stopt bij 100%.');
  });

  it('does not name Volhouden when it is missing', () => {
    const r = computeRaceReadiness(goal(), [accepted, ...training], TODAY, { naming })!;
    expect(r.missingSentence).toBeUndefined();
  });

  it('says the distance to the goal in whole seconds, never 0:60', () => {
    // The expected time is well above the goal, with a gap per km that rounds to about a whole minute.
    for (const target of [44.99, 45, 45.01, 30, 30.008]) {
      const r = computeRaceReadiness(goal({ distanceKm: 10, targetMinutes: target }), [accepted, ...training], TODAY, { naming })!;
      expect(r.race?.nowLine).not.toMatch(/:60/);
    }
  });

  it('says you are already under it', () => {
    const r = computeRaceReadiness(goal({ distanceKm: 10, targetMinutes: 70 }), [accepted, ...training], TODAY, { naming })!;
    expect(r.race?.nowLine).toBe('Verwacht nu 57:20, doel 1:10:00. Je zit er al onder.');
  });

  it('weighs everything equally when you choose that', () => {
    const r = computeRaceReadiness(goal(), [accepted, ...training], TODAY, { naming, weighting: 'equal' })!;
    const mean = r.meters.reduce((s, m) => s + m.share, 0) / r.meters.length;
    expect(r.percent).toBe(Math.round(mean * 100));
  });

  it('names the meter with the largest weighted gap at "Hier is het meeste te winnen"', () => {
    const r = computeRaceReadiness(goal(), [accepted, ...training], TODAY, { naming })!;
    const gap = (m: { key: string; share: number }) => (RACE_SPEED_WEIGHTS[m.key] ?? 0.2) * (1 - m.share);
    const biggest = [...r.meters].sort((a, b) => gap(b) - gap(a))[0];
    expect(r.weakest?.key).toBe(biggest.key);
    expect(r.weakest?.key).toBe('verwachteTijd');
    expect(r.weakestSentence).toBe('Hier is nog het meeste te winnen: snelheid.');
  });

  it('the example: 41% with speed 22%, longest run 86% and week volume 56%', () => {
    const r = computeRaceReadiness(goal(), [accepted, ...exampleTraining], TODAY, { naming })!;
    const by = Object.fromEntries(r.meters.map((m) => [m.key, Math.round(m.share * 100)]));
    expect(by).toMatchObject({ verwachteTijd: 22, langsteLoop: 86, weekvolume: 56 });
    expect(r.percent).toBe(41);
    expect(r.race?.weeksOfWork).toBeCloseTo(36.0, 0);
  });

  it('with Gelijk the same example comes to 55%', () => {
    const r = computeRaceReadiness(goal(), [accepted, ...exampleTraining], TODAY, { naming, weighting: 'equal' })!;
    expect(r.percent).toBe(55);
  });

  it('a goal time of 55:30 fits within the weeks: 63%, 66% and "je doel valt erbinnen"', () => {
    const r = computeRaceReadiness(goal({ distanceKm: 10, targetMinutes: 55.5 }), [accepted, ...exampleTraining], TODAY, { naming })!;
    expect(Math.round(r.meters.find((m) => m.key === 'verwachteTijd')!.share * 100)).toBe(63);
    expect(r.percent).toBe(66);
    expect(r.race?.bandLine).toBe('Op 6 maart: ongeveer 51 tot 54 minuten. 55:30 is realistisch.');
  });

  it('a goal time of 58:00 is speed 100%, number 88% and the most to gain is week volume', () => {
    const r = computeRaceReadiness(goal({ distanceKm: 10, targetMinutes: 58 }), [accepted, ...exampleTraining], TODAY, { naming })!;
    expect(r.meters.find((m) => m.key === 'verwachteTijd')!.share).toBe(1);
    expect(r.percent).toBe(88);
    expect(r.weakest?.key).toBe('weekvolume');
  });

  it('a goal time that asks more than average growth names the weeks, also when it falls within the band', () => {
    const r = computeRaceReadiness(goal({ distanceKm: 10, targetMinutes: 49 }), [accepted, ...exampleTraining], TODAY, { naming })!;
    expect(r.race?.bandLine).toBe('Op 6 maart: ongeveer 51 tot 54 minuten. 49:00 is dan niet realistisch: dat vraagt ongeveer 28 weken werk en je hebt er 22.');
  });

  it('number, meter and line say the same: when it does not fit, speed is below half', () => {
    for (const target of [40, 44, 45, 47, 47.75, 49, 50, 52, 54, 55, 56, 58]) {
      const r = computeRaceReadiness(goal({ distanceKm: 10, targetMinutes: target }), [accepted, ...training], TODAY, { naming })!;
      const share = r.meters.find((m) => m.key === 'verwachteTijd')!.share;
      const work = r.race?.weeksOfWork ?? 0;
      expect(share).toBeCloseTo(10 / (10 + work), 6);
      if (/vraagt ongeveer/.test(r.race?.bandLine ?? '')) {
        const [, need, left] = r.race!.bandLine!.match(/ongeveer (\d+) weken werk en je hebt er (\d+)/)!;
        expect(Number(need)).toBeGreaterThan(Number(left));
      } else if (/ is realistisch/.test(r.race?.bandLine ?? '')) {
        expect(work).toBeLessThanOrEqual(21.2);
      }
    }
  });

  it('shows the distance to the goal as work, and says plainly whether the goal time is realistic', () => {
    const r = computeRaceReadiness(goal(), [accepted, ...training], TODAY, { naming })!;
    expect(r.race?.status).toBe('counted');
    expect(r.race?.nowLine).toBe('Verwacht nu 57:20, doel 47:00. Nog 10:20, ongeveer 1:02 per km.');
    expect(r.race?.bandLine).toBe('Op 6 maart: ongeveer 51 tot 54 minuten. 47:00 is dan niet realistisch: dat vraagt ongeveer 36 weken werk en je hebt er 22.');
    expect(r.race?.basisLine).toContain('hele loop van 5 km');
    // The goal card: the same range and answer, without the weeks.
    expect(r.race?.cardLine).toBe('Verwacht 6 maart: 51 tot 54 minuten. 47:00 is niet realistisch.');
    const all = `${r.race?.nowLine} ${r.race?.bandLine} ${r.race?.cardLine} ${r.sentence}`.toLowerCase();
    for (const word of ['achter', 'te ver', 'op koers', 'ambitieus', 'haalbaar']) expect(all).not.toContain(word);
    expect(all).not.toMatch(/[–—]/);
  });

  it('says the feasibility as dry fact: within and above the band', () => {
    const inside = computeRaceReadiness(goal({ distanceKm: 10, targetMinutes: 52 }), [accepted, ...training], TODAY, { naming })!;
    expect(inside.race?.bandLine).toContain('52:00 is realistisch als je je loopjes haalt.');
    const above = computeRaceReadiness(goal({ distanceKm: 10, targetMinutes: 70 }), [accepted, ...training], TODAY, { naming })!;
    expect(above.race?.bandLine).toContain('1:10:00 is realistisch.');
  });

  it('cautious growth: more weeks of work, a lower meter and a slower range', () => {
    const avg = computeRaceReadiness(goal(), [accepted, ...training], TODAY, { naming })!;
    const careful = computeRaceReadiness(goal(), [accepted, ...training], TODAY, { naming, growth: 'careful' })!;
    expect(careful.race!.weeksOfWork!).toBeGreaterThan(avg.race!.weeksOfWork!);
    expect(careful.meters.find((m) => m.key === 'verwachteTijd')!.share).toBeLessThan(avg.meters.find((m) => m.key === 'verwachteTijd')!.share);
    expect(careful.race!.bandLine).toContain('ongeveer 53 tot 56 minuten');
  });

  it('the goal time from the proposal fits on the card: the line says it fits within', () => {
    const before = computeRaceReadiness(goal(), [accepted, ...training], TODAY, { naming })!;
    // The fast end of the range is 51:01. The suggestion is the whole minute that fits.
    const suggested = Number(/ongeveer (\d+) tot/.exec(before.race!.bandLine!)![1]) + 1;
    const after = computeRaceReadiness(goal({ distanceKm: 10, targetMinutes: suggested }), [accepted, ...training], TODAY, { naming })!;
    expect(after.race!.bandLine).toContain('is realistisch');
  });

  it('the day after an Akkoord on the proposal the card still says it fits, and a 5 km gets a clock', () => {
    const before = computeRaceReadiness(goal(), [accepted, ...training], TODAY, { naming })!;
    const suggested = Number(/ongeveer (\d+) tot/.exec(before.race!.bandLine!)![1]) + 1;
    for (const days of [1, 2, 7, 14]) {
      const day = new Date(Date.parse(`${TODAY}T12:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
      const next = computeRaceReadiness(goal({ distanceKm: 10, targetMinutes: suggested }), [accepted, ...training], day, { naming })!;
      expect(next.race!.bandLine).toMatch(/(is realistisch|lukt alleen)/);
      expect(next.race!.bandLine).not.toContain('vraagt');
    }
    const five = computeRaceReadiness(goal({ distanceKm: 5, targetMinutes: 20 }), [accepted, ...training], TODAY, { naming })!;
    expect(five.race!.bandLine).toMatch(/Op 6 maart: ongeveer \d+:\d{2} tot \d+:\d{2}\./);
  });

  it('does not say the number with the lowest meter', () => {
    const r = computeRaceReadiness(goal(), [accepted, ...training], TODAY, { naming })!;
    expect(r.weakestSentence).toMatch(/^Hier is nog het meeste te winnen: [a-z ]+\.$/);
  });

  it('says the basis when the fastest 5 km counts', () => {
    const effort = test('2026-09-26', 36, 6, { bestEffort: { km: 5, minutes: 27.5, wholeKm: 6, wholeMinutes: 36, accepted: true } } as Partial<SessionLog>);
    const r = computeRaceReadiness(goal(), [effort, ...training], TODAY, { naming })!;
    expect(r.race?.basisLine).toBe('Uit je snelste 5 km van 26 sep (27:30).');
  });

  it('says the test run waits for Akkoord instead of "nog niets gemeten"', () => {
    const waiting = test('2026-09-26', 36, 6, { bestEffort: { km: 5, minutes: 27.5, wholeKm: 6, wholeMinutes: 36 } } as Partial<SessionLog>);
    const r = computeRaceReadiness(goal(), [waiting, ...training], TODAY, { naming })!;
    expect(r.race?.status).toBe('waiting');
    expect(r.race?.statusLine).toBe(WAITING_LINE);
    expect(r.meters.some((m) => m.key === 'verwachteTijd')).toBe(false);
    expect(r.missingSentence ?? '').not.toContain('snelheid');
  });

  it('says it also without test run, and then does not count speed', () => {
    const r = computeRaceReadiness(goal(), training, TODAY, { naming })!;
    expect(r.race?.status).toBe('none');
    expect(r.race?.statusLine).toBe(NO_TEST_LINE);
    const plain = computeGoalReadiness(readinessInputOf(goal())!, training, TODAY, { naming });
    expect(r.percent).toBe(plain.percent);
  });

  it('without goal time everything stays as it was', () => {
    const g = goal({ distanceKm: 10 });
    const r = computeRaceReadiness(g, [accepted, ...training], TODAY, { naming })!;
    const plain = computeGoalReadiness(readinessInputOf(g)!, [accepted, ...training], TODAY, { naming: { the: 'je wedstrijd', your: 'je wedstrijd' }, since: '2026-07-18' });
    expect(r.percent).toBe(plain.percent);
    expect(r.race).toBeUndefined();
  });

  it('shows the change only when there was a value four weeks back', () => {
    // The goal was just made, so there is nothing to compare with.
    const fresh = computeRaceReadiness(goal(undefined, '2026-10-06T10:00:00Z'), [accepted, ...training], TODAY, { naming })!;
    expect(fresh.change).toBeUndefined();
    // The goal is months old, but four weeks ago there was no run yet: no jump from 0.
    const empty = computeRaceReadiness(goal(), [run('2026-10-06', 60, 8.6)], TODAY, { naming })!;
    expect(empty.change).toBeUndefined();
    // A test run between then and now: then without speed, now with it. That difference is not real, so there is no
    // change.
    const old = [run('2026-08-27', 60, 8.6), run('2026-08-29', 40, 6), ...training];
    const between = computeRaceReadiness(goal(), [accepted, ...old], TODAY, { naming })!;
    expect(between.change).toBeUndefined();
    // A test run from before the starting point: the same meters, so there is a difference.
    const before = test('2026-08-25', 27, 5);
    const same = computeRaceReadiness(goal(), [before, ...old, accepted], TODAY, { naming })!;
    expect(same.change).toBeTypeOf('number');
  });

  it('resolves the setting: absent or unknown is speed', () => {
    expect(resolveReadinessWeighting(undefined)).toBe('speed');
    expect(resolveReadinessWeighting('zomaar')).toBe('speed');
    expect(resolveReadinessWeighting('equal')).toBe('equal');
  });
});

describe('the weighting in the settings', () => {
  it('names the same numbers as RACE_SPEED_WEIGHTS', async () => {
    const { settingsHelp } = await import('../../data/settingsHelp');
    const { CHOICES } = await import('../../data/settingsChoices');
    const pct = (k: string) => `${Math.round(RACE_SPEED_WEIGHTS[k] * 100)}%`;
    const help = JSON.stringify(settingsHelp('klaarWeging'));
    const note = JSON.stringify(CHOICES.klaarWeging);
    for (const text of [help, note]) {
      expect(text).toContain(pct('verwachteTijd'));
      expect(text).toContain(pct('langsteLoop'));
    }
  });
});
