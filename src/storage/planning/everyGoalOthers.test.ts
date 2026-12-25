import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { everyGoal } from '../../test/everyGoal';
import { NO_BUILD_UP, NO_DATE, RACES } from '../../test/everyGoalCases';
import { judge } from '../../test/goalReplayChecks';
import { replay, type Replay } from '../../test/goalReplayKit';
import type { Row } from '../../test/goalReplayRows';
import { addDays } from '../../utils/dates';

everyGoal('a goal without a date keeps its plan as agreed', NO_DATE);
everyGoal('a sport without a build-up says so', NO_BUILD_UP, (r) => {
  for (const a of r.added) expect(a.noBuildUp).toMatch(/nog geen opbouw/);
});

describe('the checks themselves notice a plan that got worse', () => {
  let good: Replay;
  let raceDay = '';
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    good = await replay(RACES[0]);
    raceDay = good.goals[0].targetDate!;
  }, 60_000);
  afterAll(() => { vi.useRealTimers(); });
  const found = (r: Partial<Replay>) => Object.keys(judge({ ...good, ...r }, good.templates, RACES[0].level));
  const extra = (daysFromRace: number, template: string, minutes: number): Row[] =>
    [...good.done, { id: 'extra', date: addDays(raceDay, daysFromRace), template, minutes, rest: false }].sort((a, b) => a.date.localeCompare(b.date));

  it('finds nothing in the plan as it is', () => expect(found({})).toEqual([]));
  it('a long run on the day before the race', () => expect(found({ done: extra(-1, 'tpl_long_run', 45) })).toContain('the day before'));
  it('heavy leg training two days before the race', () => expect(found({ done: extra(-2, 'tpl_lower_a', 75) })).toContain('heavy just before'));
  it('strength on the day after the race', () => expect(found({ done: extra(1, 'tpl_upper_a', 75) })).toContain('first two days after'));
  it('a race that left its day', () => expect(found({ done: good.done.filter((x) => x.template !== 'tpl_race') })).toContain('no race on its day'));
  it('a run far longer than any before it', () => expect(found({ done: extra(-5, 'tpl_long_run', 150) })).toContain('run jump'));
  it('a training that left the plan without a word', () => {
    const [a] = good.added;
    const row = good.done.find((x) => a.after.some((y) => y.id === x.id))!;
    expect(found({ changes: [{ day: row.date, what: 'gone', was: row }] })).toContain('unasked');
  });
  it('an Akkoord that did more than the proposal said', () => {
    const [a] = good.added;
    const row = a.after.find((x) => !x.rest)!;
    expect(found({ added: [{ ...a, before: a.after, after: a.after.map((x) => (x === row ? { ...x, minutes: x.minutes + 20 } : x)), sheet: { ...a.sheet, near: [], lengths: [], later: [] } }] })).toContain('sheet');
  });
});
