import { describe, expect, it } from 'vitest';
import type { PlannedSession, SessionLog } from '../../models/training';
import { addDays } from '../../utils/dates';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { raceForecast, runHabit, type ForecastInput } from './raceForecast';
import { raceOutlook } from './racePaces';

// Made-up numbers.
const TODAY = '2026-09-01';
const RACE = '2026-12-01'; // 13 weeks.
const base: ForecastInput = { expectedMinutes: 60, targetMinutes: 50, km: 10, raceDate: RACE, today: TODAY, testDate: '2026-08-20', habit: { done: 3, planned: 3 } };
const at = (over: Partial<ForecastInput>) => raceForecast({ ...base, ...over })!;

describe('what the app expects on race day', () => {
  it('gives a range from the outlook of the card, and says when the goal time is not realistic', () => {
    const f = at({});
    expect(f.fast).toBeCloseTo(raceOutlook(60, 50, 13).atRaceDay, 5);
    expect(f.range).toBe('Op 1 december: ongeveer 55 tot 58 minuten.');
    expect(f.verdict).toBe('beyond');
    expect(f.goal).toBe('50:00 is dan niet realistisch: dat vraagt ongeveer 33 weken werk en je hebt er 13.');
  });

  it('says for every goal time where it stands, in order and never against the outlook', () => {
    const order = ['beyond', 'edge', 'withAll', 'solid'];
    let last = 0;
    for (let target = 45; target <= 66; target += 0.25) {
      const f = at({ targetMinutes: target });
      expect(order.indexOf(f.verdict)).toBeGreaterThanOrEqual(last);
      last = order.indexOf(f.verdict);
      expect(f.verdict === 'beyond').toBe(!raceOutlook(60, target, 13).holds);
      if (f.verdict === 'solid') expect(target).toBeGreaterThanOrEqual(f.slow);
    }
    expect(last).toBe(3);
  });

  it('who runs less than the plan gets a slower far end and hears that running more often helps most', () => {
    const f = at({ habit: { done: 1.5, planned: 3 } });
    expect(f.fast).toBe(at({}).fast);
    expect(f.slow).toBeGreaterThan(at({}).slow);
    expect(f.restsOn).toContain('zoals nu');
    expect(f.help).toBe('Het meest helpt vaker lopen: je schema vraagt 3 keer per week, je deed het gemiddeld 1,5 keer.');
  });

  it('an old test asks for a new one, and without known runs nothing is said about them', () => {
    expect(at({ testDate: '2026-06-01' }).help).toContain('nieuwe testloop');
    expect(at({}).help).toContain('Blijf je loopjes doen');
    const unknown = at({ habit: undefined });
    expect(unknown.help).toBeUndefined();
    expect(unknown.restsOn).not.toContain('zoals nu');
  });

  it('advises nothing in the last three weeks, and says there that the range is only the spread of a test', () => {
    for (const over of [{ testDate: '2026-06-01' }, { habit: { done: 1.5, planned: 3 } }]) {
      const f = at({ ...over, today: '2026-11-28' });
      expect(f.help).toBeUndefined();
      expect(f.restsOn).toContain('testlopen vlak na elkaar');
    }
  });

  it('never says a goal time comes by itself to who hardly runs, or when it does not know how often you run', () => {
    expect(at({ targetMinutes: 62 }).goal).toBe('1:02:00 is realistisch, ook als je blijft lopen zoals nu.');
    expect(at({ targetMinutes: 62, habit: { done: 0, planned: 3 } }).goal).toBe('1:02:00 is realistisch als je je loopjes haalt.');
    expect(at({ targetMinutes: 62, habit: undefined }).goal).toBe('1:02:00 is realistisch.');
  });

  it('a range above the hour is in hours, like the goal time beside it', () => {
    expect(at({ km: 21.1, expectedMinutes: 124, targetMinutes: 115 }).range).toMatch(/^Op 1 december: ongeveer 1:5\d tot (1:5\d|2:0\d) uur\.$/);
  });

  it('a short race is on the clock, the range is never empty, and on race day there is nothing left to expect', () => {
    expect(at({ km: 5, expectedMinutes: 25, targetMinutes: 24 }).range).toMatch(/^Op 1 december: ongeveer \d\d:\d0 tot \d\d:\d0\.$/);
    for (const growth of ['average', 'careful'] as const) for (const today of ['2026-06-01', '2026-11-30']) {
      const f = at({ growth, today });
      expect(f.slow).toBeGreaterThan(f.fast * 1.02);
    }
    expect(raceForecast({ ...base, today: RACE })).toBeUndefined();
  });
});

describe('how often you run beside the plan', () => {
  const run = (date: string): SessionLog => ({ id: date, templateId: 'tpl_easy_run', type: 'cardio', completedDate: date, completedAt: `${date}T18:00:00`, variant: 'full', durationMinutes: 40, source: 'manual' } as SessionLog);
  const { templates } = buildDefaultProgramData();
  const plan = Array.from({ length: 6 }, (_, w) => [1, 3, 5].map((d) => ({ id: `p${w}${d}`, templateId: 'tpl_easy_run', scheduledDate: addDays('2026-09-07', w * 7 + d), weekStartDate: addDays('2026-09-07', w * 7), status: 'planned', order: 0 } as PlannedSession))).flat();

  it('counts the last eight weeks, or fewer since the first run', () => {
    const twice = Array.from({ length: 12 }, (_, w) => [run(addDays(TODAY, -7 * w - 1)), run(addDays(TODAY, -7 * w - 4))]).flat();
    expect(runHabit(twice, plan, templates, RACE, TODAY)).toEqual({ done: 2, planned: 3 });
    const fresh = [run(addDays(TODAY, -27)), run(addDays(TODAY, -20)), run(addDays(TODAY, -13)), run(addDays(TODAY, -6))];
    expect(runHabit(fresh, plan, templates, RACE, TODAY)!.done).toBeCloseTo(1, 5);
  });

  it('says nothing with less than three weeks of runs, without runs or without a plan', () => {
    expect(runHabit([run(addDays(TODAY, -10))], plan, templates, RACE, TODAY)).toBeUndefined();
    expect(runHabit([], plan, templates, RACE, TODAY)).toBeUndefined();
    expect(runHabit([run(addDays(TODAY, -60)), run(addDays(TODAY, -3))], [], templates, RACE, TODAY)).toBeUndefined();
  });
});
