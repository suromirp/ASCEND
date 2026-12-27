import { describe, expect, it } from 'vitest';
import { buildTemplates } from '../../../data/defaultProgram';
import type { TrainingGoal } from '../../../models/goals';
import type { PlannedSession, SessionLog } from '../../../models/training';
import { raceEasingOn } from './raceEasing';
import { climbGoalOf, runKindsOfWeek, twoGoals } from './whyMore';

const TEMPLATES = buildTemplates();
const TODAY = '2027-03-10';
const goal = (id: string, kind: string, targetDate: string, more: object = {}) => ({ id, name: id, kind, targetDate, status: 'active', requirements: [], ...more }) as unknown as TrainingGoal;
const planned = (date: string, templateId: string, more: object = {}) => ({ id: `${date} ${templateId}`, templateId, scheduledDate: date, status: 'planned', ...more }) as PlannedSession;
const race = goal('10 km', 'run_race', '2027-04-18', { priority: 'top' });
const trek = goal('trek', 'trek_hut', '2027-06-20');

describe('the runs of a week', () => {
  it('every counted run stands in a row, also a test, and a skipped one in none', () => {
    const { rows, runs } = runKindsOfWeek(TODAY, { sessions: [planned('2027-03-08', 'tpl_easy_run'), planned('2027-03-09', 'tpl_test_run'), planned('2027-03-13', 'tpl_long_run', { status: 'skipped' }), planned('2027-03-15', 'tpl_long_run')], logs: [], templates: TEMPLATES, today: '2027-03-08' });
    expect(runs).toBe(2);
    expect(rows.filter((r) => r.times > 0).map((r) => r.kind)).toEqual(['easy', 'test']);
    expect(rows).toHaveLength(9);
  });

  it('a missed run is no run of this week, and one done on another day counts there', () => {
    const missed = { sessions: [planned('2027-03-08', 'tpl_tempo_run'), planned('2027-03-12', 'tpl_easy_run')], logs: [], templates: TEMPLATES, today: TODAY };
    expect(runKindsOfWeek(TODAY, missed).runs).toBe(1);
    const log = { plannedSessionId: '2027-03-08 tpl_tempo_run', completedDate: '2027-03-09' } as unknown as SessionLog;
    expect(runKindsOfWeek(TODAY, { ...missed, logs: [log] }).runs).toBe(2);
  });

  it('knows the kind of every running template, so the count and the rows agree', () => {
    for (const t of TEMPLATES) {
      const { rows, runs } = runKindsOfWeek(TODAY, { sessions: [planned(TODAY, t.id)], logs: [], templates: TEMPLATES, today: TODAY });
      expect(rows.reduce((n, r) => n + r.times, 0), t.id).toBe(runs);
    }
  });
});

describe('two goals together', () => {
  const input = { goals: [trek, race], today: TODAY, sessions: [planned('2027-03-14', 'tpl_long_run', { plannedMinutes: 65, fixed: true }), planned('2027-03-20', 'tpl_mountain_hike', { plannedMinutes: 180, fixed: true })], logs: [], templates: TEMPLATES, program: undefined };

  it('stands in the order of the days, with the longest run and hike of each week', () => {
    const both = twoGoals(input);
    expect(both?.goals.map((g) => g.name)).toEqual(['10 km', 'trek']);
    expect(both?.weeks.slice(0, 2)).toMatchObject([{ run: 65, hike: 0 }, { run: 0, hike: 180 }]);
    expect(both).toMatchObject({ planUntil: '2027-03-21', apartWeeks: 9 });
    expect(twoGoals({ ...input, goals: [{ ...race, targetDate: '2027-03-14' }, { ...trek, targetDate: '2027-03-20' }] })?.apartWeeks).toBe(0);
  });

  it('needs a race and a trek that are both ahead', () => {
    expect(twoGoals({ ...input, goals: [race] })).toBeUndefined();
    expect(twoGoals({ ...input, goals: [trek, { ...race, targetDate: '2027-03-01' }] })).toBeUndefined();
  });
});

describe('climbing and the last days before a race', () => {
  it('opens on the goal you have', () => {
    expect(climbGoalOf([race], TODAY, false)).toBe('flat');
    expect(climbGoalOf([race, trek], TODAY, false)).toBe('trek');
    expect(climbGoalOf([goal('trail', 'trail', '2027-05-01')], TODAY, false)).toBe('hilly');
    expect(climbGoalOf([trek], TODAY, false)).toBe('trek');
    expect(climbGoalOf([], TODAY, true)).toBe('trek');
  });

  it('a race eases the days before it, not the weeks before that, and one run as a training eases none', () => {
    const milestones = [{ goalId: race.id }];
    expect(raceEasingOn('2027-04-15', [race], milestones)).toBe('2027-04-18');
    expect(raceEasingOn('2027-03-10', [race], milestones)).toBeUndefined();
    expect(raceEasingOn('2027-04-15', [{ ...race, priority: 'verkenning' }], [])).toBeUndefined();
  });
});
