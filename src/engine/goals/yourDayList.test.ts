import { describe, it, expect } from 'vitest';
import {
  arrangeYourDay, moreRowText, trainingRowsForYourDay, journeyRowOnToday, journeyWhenText, resolveJourneyOnToday,
  journeyNowLine, standingLines, type YourDayItem,
} from '../today/yourDay';
import { LOAD_JUMP } from './standing';
import { JOURNEY_TASKS } from '../../data/journeyTasks';
import { pickJourneyTask, journeyWeeksLeft, taskDates } from './journey';

const item = (kind: YourDayItem['kind'], done = false, extra: Partial<YourDayItem> = {}): YourDayItem => ({ key: `${kind}-${extra.word ?? ''}`, kind, done, word: kind, ...extra });
const kinds = (xs: YourDayItem[]) => xs.map((x) => x.key);

describe('arrangeYourDay', () => {
  it('an empty day gives nothing', () => {
    expect(arrangeYourDay([])).toEqual({ shown: [], more: [] });
  });

  it('training, stretching and weight: three rows, open first in the fixed order', () => {
    const r = arrangeYourDay([item('weight'), item('stretch', true), item('training', false, { word: 'Bovenlichaam B' })]);
    expect(kinds(r.shown)).toEqual(['training-Bovenlichaam B', 'weight-', 'stretch-']);
    expect(r.more).toEqual([]);
  });

  it('four rows fit exactly, without Nog', () => {
    const r = arrangeYourDay([item('journey'), item('weight'), item('stretch'), item('checkin')]);
    expect(r.shown).toHaveLength(4);
    expect(r.more).toHaveLength(0);
  });

  it('five or more: three rows and the rest behind Nog, done rows first behind it', () => {
    const r = arrangeYourDay([item('journey', false, { word: 'reis' }), item('weight'), item('stretch'), item('checkin'), item('training', true, { word: 'Duurloop' })]);
    expect(kinds(r.shown)).toEqual(['checkin-', 'stretch-', 'weight-']);
    expect(kinds(r.more)).toEqual(['journey-reis', 'training-Duurloop']);
    expect(moreRowText(r.more)).toEqual({ title: 'Nog 2', line: 'Reis, Duurloop' });
  });

  it('six things: the line below Nog names what is behind it', () => {
    const six = [item('checkin'), item('training', false, { word: 'Mobiliteit' }), item('stretch'), item('weight', false, { word: 'gewicht' }), item('journey', false, { word: 'reis' }), item('training', true, { word: 'Duurloop' })];
    const r = arrangeYourDay(six);
    expect(r.shown).toHaveLength(3);
    expect(moreRowText(r.more)).toEqual({ title: 'Nog 3', line: 'Gewicht, reis, Duurloop' });
  });

  it('the pain spot question never falls behind Nog, also not when it would be sorted as done', () => {
    const pain = item('checkin', false, { pain: true, word: 'pijnplek' });
    const r = arrangeYourDay([item('training', false, { word: 'A' }), item('training', false, { word: 'B' }), item('training', false, { word: 'C' }), item('stretch'), pain]);
    expect(r.shown).toContain(pain);
    expect(r.shown[0]).toBe(pain);
    // Also with a smaller maximum it stays.
    const tight = arrangeYourDay([item('training', false, { word: 'A' }), item('training', false, { word: 'B' }), pain], 2);
    expect(tight.shown).toContain(pain);
  });
});

describe('trainingRowsForYourDay', () => {
  const sessions = [{ id: 'eerste' }, { id: 'tweede' }];
  it('the training of the big card is not there, a second one is', () => {
    expect(trainingRowsForYourDay(sessions, 'eerste', () => 'planned').map((s) => s.id)).toEqual(['tweede']);
  });
  it('a done or skipped training stays as row, the way to its action sheet', () => {
    expect(trainingRowsForYourDay(sessions, 'eerste', (s) => (s.id === 'eerste' ? 'completed' : 'planned'))).toHaveLength(2);
    expect(trainingRowsForYourDay(sessions, 'eerste', (s) => (s.id === 'eerste' ? 'skipped' : 'planned'))).toHaveLength(2);
  });
  it('without training on the big card (rest day, all done) all rows stay', () => {
    expect(trainingRowsForYourDay(sessions, undefined, () => 'completed')).toHaveLength(2);
  });
});

describe('travel task on Vandaag', () => {
  const task = { window: [10, 6] as [number, number] };
  const todo = { task, state: 'todo' as const };

  it('the default is only in the last week; nonsense falls back to that', () => {
    expect(resolveJourneyOnToday(undefined)).toBe('last-week');
    expect(resolveJourneyOnToday('rommel')).toBe('last-week');
    expect(resolveJourneyOnToday('every-week')).toBe('every-week');
  });

  it('last week: only when the weeks to the goal are the end of the window', () => {
    expect(journeyRowOnToday(todo, 6, 'last-week')).toBe(true);
    expect(journeyRowOnToday(todo, 8, 'last-week')).toBe(false);
    expect(journeyRowOnToday(todo, 10, 'last-week')).toBe(false);
    // After the window it does not come on Vandaag; it stays in the Reisplanner.
    expect(journeyRowOnToday(todo, 5, 'last-week')).toBe(false);
  });

  it('every week as before; never is never', () => {
    expect(journeyRowOnToday(todo, 8, 'every-week')).toBe(true);
    expect(journeyRowOnToday(todo, 6, 'never')).toBe(false);
  });

  it('no goal or postponed: no row; done in the last week stays as done row', () => {
    expect(journeyRowOnToday(undefined, 6, 'last-week')).toBe(false);
    expect(journeyRowOnToday({ task, state: 'postponed' }, 6, 'last-week')).toBe(false);
    expect(journeyRowOnToday({ task, state: 'done' }, 6, 'last-week')).toBe(true);
  });

  it('the line next to it: can still until Sunday, can until a date, or nothing after the window', () => {
    const day = () => 'zondag';
    const date = () => '6 december';
    expect(journeyWhenText(task.window, 6, '2026-12-06', day, date)).toBe('kan nog tot zondag');
    expect(journeyWhenText(task.window, 8, '2026-12-06', day, date)).toBe('kan tot 6 december');
    expect(journeyWhenText(task.window, 5, '2026-12-06', day, date)).toBeUndefined();
  });

  it('with the real tasks: in the last week of the chosen task it is there, one week earlier not', () => {
    // Look for the week in which the task of that week has its last week.
    const goal = '2027-08-01';
    let found = false;
    for (let w = 40; w >= 2 && !found; w--) {
      const today = new Date(Date.parse(`${goal}T12:00:00Z`) - w * 7 * 86400000).toISOString().slice(0, 10);
      const pick = pickJourneyTask(JOURNEY_TASKS, undefined, today, goal);
      const left = journeyWeeksLeft(today, goal);
      if (pick && left === pick.task.window[1]) {
        expect(journeyRowOnToday(pick, left, 'last-week')).toBe(true);
        expect(taskDates(pick.task, goal).closesOn >= today).toBe(true);
        found = true;
      }
    }
    expect(found).toBe(true);
  });

  it('on Ascend the task of now is there, otherwise the count', () => {
    const progress = { done: 3, total: 20 };
    const day = () => 'zondag';
    const date = () => '6 december';
    const t = { title: 'Besluit hoeveel dagen je loopt', window: [10, 6] as [number, number] };
    expect(journeyNowLine({ task: t, state: 'todo' }, 8, '2026-12-06', progress, day, date)).toBe('Nu: Besluit hoeveel dagen je loopt · kan tot 6 december');
    expect(journeyNowLine({ task: t, state: 'todo' }, 4, '2026-12-06', progress, day, date)).toBe('Nu: Besluit hoeveel dagen je loopt');
    expect(journeyNowLine({ task: t, state: 'done' }, 8, '2026-12-06', progress, day, date)).toBe('3 van 20 taken gedaan');
    expect(journeyNowLine(undefined, 0, undefined, progress, day, date)).toBe('3 van 20 taken gedaan');
  });
});

describe('Stand and morgen', () => {
  const base = { legsWord: 'Fris', legsLevel: 0, loadJump: LOAD_JUMP };

  it('fresh: legs without dot, and morgen', () => {
    const lines = standingLines({ ...base, tomorrow: { kind: 'training', names: ['Bovenlichaam B'], minutes: 60 } });
    expect(lines.map((l) => [l.label, l.value, l.warn, l.to])).toEqual([
      ['Benen', 'Fris', false, '/stand/benen'],
      ['Morgen', 'Bovenlichaam B, 60 min', false, '/week'],
    ]);
  });

  it('tired: a dot, never a coloured word', () => {
    expect(standingLines({ ...base, legsWord: 'Vermoeid', legsLevel: 2 })[0]).toMatchObject({ label: 'Benen', value: 'Vermoeid', warn: true });
    expect(standingLines({ ...base, legsWord: 'Wat vermoeid', legsLevel: 1 })[0].warn).toBe(false);
  });

  it('a heavy week: a third line with dot, between legs and morgen', () => {
    const lines = standingLines({ ...base, load: { doneRatio: 1.35 }, tomorrow: { kind: 'rest' } });
    // The line Week opens the screen Belasting, not the top of "Je stand".
    expect(lines.find((l) => l.key === 'week')?.to).toBe('/stand/belasting');
    expect(lines.map((l) => l.key)).toEqual(['legs', 'week', 'tomorrow']);
    expect(lines[1]).toMatchObject({ value: '35% zwaarder dan de 4 weken ervoor', warn: true });
  });

  it('a normal week, or less than three weeks of data: no week line and no count', () => {
    expect(standingLines({ ...base, load: { doneRatio: 1.0 } }).map((l) => l.key)).toEqual(['legs']);
    expect(standingLines({ ...base, load: undefined }).map((l) => l.key)).toEqual(['legs']);
    expect(standingLines({ ...base, load: { doneRatio: 1.0 } }).some((l) => /van \d+ gedaan/.test(l.value))).toBe(false);
  });

  it('rest day tomorrow and nothing morgen; when the big card already says it, then no line', () => {
    expect(standingLines({ ...base, tomorrow: { kind: 'rest' } })[1].value).toBe('Rustdag, wandelen mag');
    expect(standingLines({ ...base, tomorrow: { kind: 'none' } })[1].value).toBe('Niets gepland');
    expect(standingLines({ ...base, tomorrow: undefined })).toHaveLength(1);
  });
});
