import { describe, expect, it } from 'vitest';
import { buildProgram, buildTemplates } from '../../../data/defaultProgram';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { addDays } from '../../../utils/dates';
import { formatNumberNL } from '../../../utils/number';
import { progressionTarget } from '../../planning/programProgression';
import planner from '../../planning/substitutions.ts?raw';
import { whyTraining, type WhyInput, type WhyQuestion } from './whyTraining';

const TEMPLATES = buildTemplates();
const TODAY = '2027-03-10';
const template = (id: string): SessionTemplate => {
  const found = TEMPLATES.find((t) => t.id === id);
  if (!found) throw new Error(id);
  return found;
};
const planned = (id: string, date: string, templateId: string, minutes?: number) =>
  ({ id, templateId, scheduledDate: date, status: 'planned', ...(minutes ? { plannedMinutes: minutes, fixed: true } : {}) }) as PlannedSession;
const log = (date: string, minutes: number, templateId = 'tpl_easy_run') =>
  ({ id: `log ${date}`, templateId, completedDate: date, durationMinutes: minutes, type: 'cardio', sport: 'running' }) as unknown as SessionLog;

function ask(templateId: string, minutes: number, more: Partial<WhyInput> = {}): WhyQuestion[] | undefined {
  const own = planned('own', more.date ?? TODAY, templateId, minutes);
  return whyTraining({ template: template(templateId), date: TODAY, today: TODAY, minutes, program: undefined, logs: [], templates: TEMPLATES, ...more, sessionId: 'own', sessions: [own, ...(more.sessions ?? [])] });
}
const question = (list: WhyQuestion[] | undefined, id: WhyQuestion['id']) => {
  const found = list?.find((q) => q.id === id);
  if (!found) throw new Error(`no question ${id}`);
  return found;
};

describe('why this many minutes', () => {
  const longest = [log('2027-03-01', 60)];

  it('a little above your longest run fits the research, and the origin holds the numbers', () => {
    const q = question(ask('tpl_long_run', 65, { logs: longest }), 'length');
    expect(q).toMatchObject({ rule: 'longestRun', mark: 'fits', origin: { longest: 60, limit: 66, minutes: 65 } });
    expect(q.picture).toMatchObject({ kind: 'growth', limit: 66 });
  });

  it('exactly the limit is under it, one minute more is not and loses the mark', () => {
    expect(question(ask('tpl_long_run', 66, { logs: longest }), 'length').mark).toBe('fits');
    for (const [minutes, word] of [[67, 'paar minuten eerder'], [68, 'paar minuten eerder'], [69, 'meer dan een tiende']] as const) {
      const over = question(ask('tpl_long_run', minutes, { logs: longest }), 'length');
      expect(over).toMatchObject({ rule: 'longestRun', mark: 'choice' });
      expect(over.origin).toBeUndefined();
      expect(over.say).toContain('66');
      expect(over.say).toContain(word);
    }
  });

  it('uses the limit of the planner itself', () => {
    expect(planner).toContain('const SESSION_SPIKE_LIMIT = 1.1;');
  });

  it('far under your longest run the length itself is a choice', () => {
    expect(question(ask('tpl_easy_run', 40, { logs: longest }), 'length')).toMatchObject({ rule: 'exactLength', mark: 'choice' });
  });

  it('a run of more than 30 days ago does not count, nor does a race', () => {
    expect(question(ask('tpl_long_run', 65, { logs: [log('2027-02-07', 60)] }), 'length').rule).toBe('exactLength');
    expect(question(ask('tpl_long_run', 65, { logs: [log('2027-02-08', 60)] }), 'length').rule).toBe('longestRun');
    expect(question(ask('tpl_long_run', 65, { logs: [log('2027-03-01', 60, 'tpl_race')] }), 'length').rule).toBe('exactLength');
    expect(question(ask('tpl_long_run', 65, { logs: longest, raceDates: new Set(['2027-03-01']) }), 'length').rule).toBe('exactLength');
  });

  it('for a day ahead the runs still planned count, and the sentence says they are to come', () => {
    const q = question(ask('tpl_long_run', 70, { date: '2027-03-20', logs: longest, sessions: [planned('next', '2027-03-14', 'tpl_long_run', 65)] }), 'length');
    expect(q.origin).toMatchObject({ longest: 65, limit: 71 });
    expect(q.say).toContain('nog een van 65 minuten in je plan');
  });

  it('a race that is near or a return after a pause is the reason before the limit is', () => {
    const before = [log('2027-03-01', 60, 'tpl_long_run')];
    expect(question(ask('tpl_long_run', 40, { logs: before, taperRace: '2027-03-14' }), 'length')).toMatchObject({ rule: 'taper', mark: 'backed' });
    // Another training was longer, this one stays as it was: nothing got shorter.
    expect(question(ask('tpl_easy_run', 40, { logs: [...before, log('2027-03-03', 40)], taperRace: '2027-03-14' }), 'length').rule).toBe('exactLength');
    expect(question(ask('tpl_long_run', 62, { logs: longest, taperRace: '2027-03-14' }), 'length').rule).toBe('longestRun');
    expect(question(ask('tpl_long_run', 45, { logs: longest, returning: 'break' }), 'length')).toMatchObject({ rule: 'afterBreak', mark: 'choice' });
    expect(question(ask('tpl_long_run', 45, { logs: longest, returning: 'illness' }), 'length').say).toContain('huisarts');
    expect(question(ask('tpl_long_run', 90, { logs: longest, returning: 'break' }), 'length').rule).toBe('longestRun');
    expect(question(ask('tpl_long_run', 90, { logs: longest, returning: 'illness' }), 'length').picture).toMatchObject({ limit: 66 });
  });

  it('the picture always holds the longest run the sentence names', () => {
    const logs = [log('2027-02-20', 60), ...['01', '03', '05', '07', '09'].map((d) => log(`2027-03-${d}`, 30))];
    const { picture } = question(ask('tpl_easy_run', 58, { logs }), 'length');
    if (picture.kind !== 'growth') throw new Error('growth');
    expect(picture.bars.map((b) => b.value)).toEqual([60, 30, 30, 30, 58]);
  });
});

describe('why easy or hard', () => {
  it('only a week that is mostly easy gets the mark', () => {
    expect(question(ask('tpl_easy_run', 40), 'effort').mark).toBe('fits');
    expect(question(ask('tpl_hill_intervals', 35), 'effort')).toMatchObject({ mark: expect.any(String), rule: 'mostlyEasy' });
  });

  it('says nothing of a week with a race, and leaves out a hard run that passed without a log', () => {
    expect(ask('tpl_easy_run', 30, { sessions: [planned('race', '2027-03-14', 'tpl_race')] })?.some((q) => q.id === 'effort')).toBe(false);
    expect(ask('tpl_easy_run', 30, { raceDates: new Set(['2027-03-14']) })?.some((q) => q.id === 'effort')).toBe(false);
    expect(question(ask('tpl_easy_run', 30, { sessions: [planned('tempo', '2027-03-09', 'tpl_tempo_run', 45)] }), 'effort').picture).toMatchObject({ parts: [{ tone: 'easy' }] });
  });

  it('asks about blocks only where there is rest between them', () => {
    expect(ask('tpl_progression_run', 45)?.some((q) => q.id === 'blocks')).toBe(false);
  });

  it('intervals of minutes fit the research, tempo blocks and hills are a choice', () => {
    expect(question(ask('tpl_intervals', 55), 'blocks')).toMatchObject({ rule: 'intervals', mark: 'fits' });
    expect(question(ask('tpl_tempo_run', 45), 'blocks').mark).toBe('choice');
    expect(question(ask('tpl_hill_intervals', 35), 'blocks').mark).toBe('choice');
  });
});

describe('why on this day', () => {
  it('counts the days since heavy legs that were really trained, and marks them in the week', () => {
    const legs = { ...log('2027-03-08', 60, 'tpl_lower_a'), type: 'strength', sport: undefined } as unknown as SessionLog;
    const q = question(ask('tpl_easy_run', 40, { logs: [legs] }), 'day');
    expect(q.say).toContain('2 dagen');
    expect(q.picture).toMatchObject({ kind: 'week', today: 2, heavyDay: 0 });
  });

  it('never calls a day free when heavy legs and a long run are within two days', () => {
    const free = question(ask('tpl_easy_run', 40), 'day').say;
    for (const [own, other, date] of [['tpl_long_run', 'tpl_lower_a', '2027-03-11'], ['tpl_lower_a', 'tpl_long_run', '2027-03-12'], ['tpl_lower_a', 'tpl_intervals', '2027-03-11']]) {
      const say = question(ask(own, 60, { sessions: [planned('other', date, other, 60)] }), 'day').say;
      expect(say, `${own} ${other}`).not.toBe(free);
      expect(say).toContain('twee dagen ertussen');
    }
    expect(question(ask('tpl_long_run', 60, { sessions: [planned('other', '2027-03-13', 'tpl_lower_a', 60)] }), 'day').say).toBe(free);
    expect(question(ask('tpl_long_run', 60, { sessions: [planned('other', '2027-03-11', 'tpl_hill_intervals', 40)] }), 'day').say).toBe(free);
  });

  it('heavy legs and a long run on one day say so, and the picture then points at no earlier leg day', () => {
    for (const [own, other] of [['tpl_long_run', 'tpl_lower_a'], ['tpl_lower_a', 'tpl_long_run']]) {
      expect(question(ask(own, 60, { sessions: [planned('other', TODAY, other, 90)] }), 'day').say).toContain('Op deze dag');
    }
    const legs = { ...log('2027-03-08', 60, 'tpl_lower_a'), type: 'strength', sport: undefined } as unknown as SessionLog;
    const q = question(ask('tpl_long_run', 60, { logs: [legs], sessions: [planned('other', '2027-03-12', 'tpl_lower_b', 60)] }), 'day');
    expect(q.say).toContain('Vlak erna');
    expect(q.picture).not.toHaveProperty('heavyDay');
  });

  it('counts heavy legs on the day they were done, not on the day they were planned', () => {
    const done = { ...log('2027-03-10', 60, 'tpl_lower_a'), type: 'strength', sport: undefined, plannedSessionId: 'legs' } as unknown as SessionLog;
    const q = question(ask('tpl_easy_run', 40, { date: '2027-03-13', logs: [done], sessions: [planned('legs', '2027-03-12', 'tpl_lower_a', 60)] }), 'day');
    expect(q.say).toContain('3 dagen');
    if (q.picture.kind !== 'week') throw new Error('week');
    expect(q.picture.days.map((d) => d.length)).toEqual([0, 0, 1, 0, 0, 1, 0]);
  });

  it('a planned leg day that passed without a log is no reason', () => {
    expect(question(ask('tpl_easy_run', 40, { sessions: [planned('legs', '2027-03-08', 'tpl_lower_a')] }), 'day').picture).not.toHaveProperty('heavyDay');
  });
});

describe('strength, hikes and what has no reasons', () => {
  it('strength speaks of running only in a week that has a run', () => {
    expect(ask('tpl_upper_a', 60)).toBeUndefined();
    expect(question(ask('tpl_upper_a', 60, { sessions: [planned('run', '2027-03-12', 'tpl_easy_run', 40)] }), 'strength').mark).toBe('backed');
  });

  it('a first hike shows the ones to come, and one that is not longer never says it grows', () => {
    const later = [planned('b', '2027-03-20', 'tpl_mountain_hike', 200)];
    const first = question(ask('tpl_mountain_hike', 180, { sessions: later }), 'length');
    expect(first.picture).toMatchObject({ bars: [{ value: 180, now: true }, { value: 200, ahead: true }] });
    expect(first.say).toContain('stap voor stap');
    expect(question(ask('tpl_mountain_hike', 180), 'length').say).not.toContain('stap voor stap');
  });

  it('the kilos and metres of the question are those of this day, also with heavier hikes to come', () => {
    const program = { ...buildProgram(), startDate: '2027-03-01' };
    const dates = Array.from({ length: 30 }, (_, i) => addDays('2027-03-14', i * 7));
    const plan = dates.map((d) => planned(d, d, 'tpl_mountain_hike'));
    let seen = 0;
    for (const [i, date] of dates.entries()) {
      const kg = progressionTarget(template('tpl_mountain_hike'), program, date)?.step.backpackKg;
      if (!kg) continue;
      const list = whyTraining({ template: template('tpl_mountain_hike'), date, today: TODAY, minutes: 180, program, logs: [], templates: TEMPLATES, sessions: plan, sessionId: dates[i], trek: true });
      expect(question(list, 'pack').ask, date).toContain(` ${formatNumberNL(kg, 1)} kg`);
      seen += 1;
    }
    expect(seen).toBeGreaterThan(3);
  });

  it('a race, a test and rest have none', () => {
    for (const id of ['tpl_race', 'tpl_test_run', 'tpl_herstel', 'tpl_walk', 'tpl_bike']) expect(ask(id, 30), id).toBeUndefined();
  });
});
