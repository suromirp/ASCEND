import { describe, expect, it } from 'vitest';
import { doneRoad, roadUnitOf, type RoadInput } from './doneRoad';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { TrainingGoal } from '../../../models/goals';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import type { PlannedSession, SessionLog } from '../../../models/training';
import { addDays, mondayOfWeek } from '../../../utils/dates';
import { buildWeekReview } from '../../week/weekReview';

// Everything here is made up. A Wednesday.
const TODAY = '2026-10-21';
const { templates, program } = buildDefaultProgramData();
let n = 0;
const log = (templateId: string, date: string, extra: Partial<SessionLog> = {}): SessionLog => ({
  id: `l${n++}`, templateId, type: templates.find((t) => t.id === templateId)?.type ?? 'cardio', completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: 60, source: 'manual', ...extra,
});
const run = (date: string, km: number, extra: Partial<SessionLog> = {}) => log('tpl_easy_run', date, { durationMinutes: km * 6, cardioData: { durationMinutes: km * 6, distanceKm: km, source: 'manual' }, ...extra });
const plan = (id: string, templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0, ...extra });
const tenK: TrainingGoal = {
  id: 'g1', name: '10 km', status: 'active', targetDate: '2026-12-06', createdAt: '', updatedAt: '',
  requirements: [{ id: 'r', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' }],
};
const trek: TrainingGoal = {
  id: 'g2', name: 'Bergweek', status: 'active', targetDate: '2027-03-20', createdAt: '', updatedAt: '',
  requirements: [{ id: 'r', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 20, unit: 'km' }, discipline: 'hiking' }],
};
const road = (l: SessionLog, over: Partial<RoadInput> = {}) => doneRoad({
  log: l, logs: [l], templates, plannedSessions: [], goals: [], goalMilestones: [], goalMilestoneProgress: [], today: TODAY, program, strategies: [], counting: { program: null, planChangeLog: [], illnessEpisodes: undefined, leavePeriods: undefined, openDraft: undefined }, ...over,
});

describe('the road to a run', () => {
  const now = run(TODAY, 8, { plannedSessionId: 'p1' });
  const logs = [run('2026-09-30', 5), run('2026-10-07', 10), log('tpl_upper_a', '2026-10-08'), now];
  const plannedSessions = [
    plan('p1', 'tpl_easy_run', TODAY), plan('p2', 'tpl_long_run', '2026-10-24'), plan('gone', 'tpl_easy_run', '2026-10-13'),
    plan('p3', 'tpl_test_run', '2026-11-04'), plan('p4', 'tpl_upper_a', '2026-11-12'), plan('p5', 'tpl_easy_run', '2026-11-18', { status: 'skipped' }),
  ];
  const r = road(now, { logs, plannedSessions, goals: [tenK] });

  it('counts the weeks and the trainings of this week', () => {
    expect(r?.title).toBe('Je weg naar 10 km');
    expect(r?.left).toEqual({ value: '7 weken', unit: 'te gaan' });
    expect(r?.count).toEqual({ value: '1 van 2', unit: 'deze week', done: 1, total: 2 });
  });
  it('has a bar per week from your first training to the goal', () => {
    const bars = r?.bars;
    expect(bars?.unit).toBe('km per week');
    expect(bars?.list[0].week).toBe('2026-09-28');
    // An older strength training counts no km, so it does not open the row.
    expect(road(now, { logs: [log('tpl_upper_a', '2026-08-26'), ...logs], goals: [tenK] })?.bars?.list[0].week).toBe('2026-09-28');
    expect(bars?.list.at(-1)?.week).toBe('2026-11-30');
    expect(bars?.list.filter((b) => b.now)).toHaveLength(1);
    expect(bars?.flag?.text).toContain('10 km');
  });
  it('done is done, planned is what still stands, and strength counts no km', () => {
    const byWeek = new Map(r?.bars?.list.map((b) => [b.week, b]));
    expect(byWeek.get('2026-10-05')?.done).toBeCloseTo((byWeek.get('2026-09-28')?.done ?? 0) * 2);
    const thisWeek = byWeek.get('2026-10-19');
    expect(thisWeek?.done).toBeGreaterThan(0);
    expect(thisWeek?.planned).toBeGreaterThan(0);
    // A planned run that was missed, a strength training and a skipped run.
    for (const week of ['2026-10-12', '2026-11-09', '2026-11-16']) expect(byWeek.get(week)).toMatchObject({ done: 0, planned: 0 });
  });
  it('marks the week of a test, ahead or done', () => {
    expect(r?.bars?.list.find((b) => b.week === '2026-11-02')?.test).toBe('ahead');
    expect(r?.bars?.hasTests).toBe(true);
    const done = road(now, { logs: [...logs, log('tpl_test_run', '2026-10-01', { durationMinutes: 40 })], plannedSessions, goals: [tenK] });
    expect(done?.bars?.list[0].test).toBe('done');
  });
  it('no two labels under the bars touch', () => {
    const at = r?.bars?.axis.map((a) => a.at) ?? [];
    expect(at.length).toBeGreaterThan(0);
    at.slice(1).forEach((a, i) => expect(a - at[i]).toBeGreaterThanOrEqual(0.13));
  });
  it('a run without a distance still gives a bar, in hours', () => {
    const bare = log('tpl_easy_run', TODAY);
    expect(road(bare, { goals: [tenK] })?.bars?.unit).toBe('uren per week');
  });
  it('a goal very far away has no flag at the end', () => {
    const far = road(now, { logs, goals: [{ ...tenK, targetDate: '2028-10-01' }] });
    expect(far?.bars?.flag).toBeUndefined();
    expect(far?.bars?.list.length).toBeLessThanOrEqual(44);
  });
});

describe('other roads', () => {
  it('a trek counts hours, and names the camp that comes next', () => {
    const l = log('tpl_mountain_hike', TODAY, { durationMinutes: 240 });
    const r = road(l, { goals: [trek], goalMilestones: [{ id: 'm1', goalId: 'g2', order: 1, title: 'Eerste tocht', requirement: { kind: 'manual' } }] });
    expect(roadUnitOf(trek)).toBe('hours');
    expect(r?.bars?.unit).toBe('uren per week');
    expect(r?.notes).toContain('Je volgende kamp is Eerste tocht.');
  });
  it('a strength training stands on its block', () => {
    const start = '2026-10-05';
    const block = { id: 's', source: 'ascend', startDate: start, plannedBlockWeeks: 6, sessionsPerWeek: 2, splitType: 'upper_lower', sessionTemplateIds: ['tpl_upper_a'], status: 'active' } as unknown as StrengthProgramStrategy;
    const l = log('tpl_upper_a', TODAY, { strengthData: [{ exerciseId: 'a', exerciseName: 'Bankdrukken', sets: [{ reps: 8, weightKg: 60 }] }] });
    const r = road(l, { strategies: [block], plannedSessions: [plan('p', 'tpl_upper_a', addDays(TODAY, 7))] });
    expect(r?.title).toBe('Je krachtblok');
    expect(r?.bars?.list).toHaveLength(6);
    expect(r?.bars?.unit).toBe('sets per week');
    expect(r?.bars?.axis[0].text).toBe('week 1');
    expect(r?.bars?.flag?.text).toMatch(/^blok klaar/);
    // What comes after the block only near its end.
    const after = (weeks: number, templateId: string) => road(l, { strategies: [{ ...block, plannedBlockWeeks: weeks }], plannedSessions: [plan('p', templateId, addDays(start, weeks * 7 + 1))] })?.notes;
    expect(after(6, 'tpl_upper_a')?.join(' ')).not.toContain('Na dit blok');
    expect(after(4, 'tpl_upper_a')).toContain('Na dit blok lopen je krachttrainingen door tot je een nieuw blok kiest.');
    expect(after(4, 'tpl_upper_b')).toContain('Na dit blok staan er andere krachttrainingen klaar, tot je een nieuw blok kiest.');
  });
  it('counts only its own trainings, also what you skipped, and not the runs of that week', () => {
    const block = { id: 's', source: 'ascend', startDate: '2026-10-05', plannedBlockWeeks: 6, sessionsPerWeek: 4, splitType: 'upper_lower', sessionTemplateIds: ['tpl_upper_a'], status: 'active' } as unknown as StrengthProgramStrategy;
    const l = log('tpl_upper_a', TODAY, { plannedSessionId: 'a' });
    const runs = [plan('r1', 'tpl_easy_run', TODAY), plan('r2', 'tpl_long_run', '2026-10-25')];
    const lifts = [plan('a', 'tpl_upper_a', TODAY), plan('b', 'tpl_lower_a', '2026-10-20', { status: 'skipped' }), plan('c', 'tpl_upper_b', '2026-10-23'), plan('d', 'tpl_lower_b', '2026-10-24')];
    expect(road(l, { strategies: [block], plannedSessions: [...runs, ...lifts] })?.count).toEqual({ value: '1 van 4', unit: 'deze week', done: 1, total: 4 });
    // An extra strength training in a week with only runs: the week was not empty.
    const extra = road(log('tpl_upper_a', TODAY), { strategies: [block], plannedSessions: runs });
    expect(extra?.count).toBeUndefined();
    expect(extra?.notes).toEqual(['Deze training stond niet in je planning.']);
  });
  it('a block that starts on a Thursday keeps its last week, with this training in it', () => {
    // Six weeks from a Thursday: the last day is today, a Wednesday in the seventh calendar week.
    const block = { id: 's', source: 'ascend', startDate: '2026-09-10', plannedBlockWeeks: 6, sessionsPerWeek: 2, splitType: 'upper_lower', sessionTemplateIds: ['tpl_upper_a'], status: 'active' } as unknown as StrengthProgramStrategy;
    const l = log('tpl_upper_a', TODAY, { strengthData: [{ exerciseId: 'a', exerciseName: 'Bankdrukken', sets: [{ reps: 8, weightKg: 60 }] }] });
    const list = road(l, { strategies: [block] })?.bars?.list ?? [];
    expect(list).toHaveLength(7);
    expect(list.at(-1)).toMatchObject({ week: '2026-10-19', now: true, done: 1 });
  });
  it('leaves what comes after the block out of the last bar, and gives that part week no number', () => {
    // Four weeks from a Tuesday: the block ends before the Tuesday of the fifth calendar week.
    const start = addDays(mondayOfWeek(TODAY), -13);
    const end = addDays(start, 28);
    const block = { id: 's', source: 'ascend', startDate: start, plannedBlockWeeks: 4, sessionsPerWeek: 2, splitType: 'upper_lower', sessionTemplateIds: ['tpl_upper_a'], status: 'active' } as unknown as StrengthProgramStrategy;
    const lifts = [plan('a', 'tpl_upper_a', addDays(end, -1)), plan('b', 'tpl_upper_a', end), plan('c', 'tpl_upper_a', addDays(end, 3))];
    const bars = road(log('tpl_upper_a', TODAY), { strategies: [block], plannedSessions: lifts })?.bars;
    const one = road(log('tpl_upper_a', TODAY), { strategies: [block], plannedSessions: lifts.slice(0, 1) })?.bars;
    expect(bars?.list).toHaveLength(5);
    expect(bars?.list.at(-1)?.planned).toBe(one?.list.at(-1)?.planned);
    expect(bars?.axis.map((a) => a.text)).toEqual(['week 1', 'week 3']);
  });
  it('counts the sets a training gets on top, like the card that names them', () => {
    const block = { id: 's', source: 'ascend', startDate: mondayOfWeek(TODAY), plannedBlockWeeks: 4, sessionsPerWeek: 2, splitType: 'upper_lower', sessionTemplateIds: ['tpl_upper_a'], status: 'active' } as unknown as StrengthProgramStrategy;
    const forgeAdd = { kind: 'topup' as const, proposalId: 'p', at: '2026-10-20T10:00:00.000Z', from: ['missed'], add: [{ exerciseId: 'back-squat', sets: 4 }] };
    const lifts = [plan('a', 'tpl_upper_a', addDays(TODAY, 7)), plan('b', 'tpl_upper_a', addDays(TODAY, 14), { forgeAdd })];
    const list = road(log('tpl_upper_a', TODAY), { strategies: [block], plannedSessions: [plan('missed', 'tpl_lower_a', TODAY, { status: 'skipped' }), ...lifts] })!.bars!.list;
    expect(list[2].planned).toBeGreaterThan(list[1].planned);
  });
  it('without a goal only the week, as dots', () => {
    const l = run(TODAY, 5, { plannedSessionId: 'p1' });
    const r = road(l, { plannedSessions: [plan('p1', 'tpl_easy_run', TODAY), plan('p2', 'tpl_long_run', '2026-10-24')] });
    expect(r).toEqual({ title: 'Je week', count: { value: '1 van 2', unit: 'deze week', done: 1, total: 2 }, notes: [] });
  });
  it('an extra training, one outside the plan and a loose sport say so', () => {
    expect(road(run(TODAY, 5))?.notes).toEqual(['Er stond deze week niets gepland, dit is een extra training.']);
    expect(road(run(TODAY, 5), { plannedSessions: [plan('p2', 'tpl_long_run', '2026-10-24')] })?.notes).toEqual(['Deze training stond niet in je planning.']);
    expect(road(run('2026-10-13', 5))?.notes[0]).toContain('die week');
    expect(road(log('sport_swimming', TODAY, { type: 'cardio', countedSport: 'swimming' as never }))?.notes[0]).toContain('telt niet mee');
  });
  it('a week that does not count is not an empty week', () => {
    const ill = { plannedSessions: [plan('p1', 'tpl_easy_run', '2026-10-20')], counting: { program: null, planChangeLog: [], illnessEpisodes: [{ id: 'i', startDate: '2026-10-19', endDate: '2026-10-20' }] as never, leavePeriods: undefined, openDraft: undefined } };
    expect(road(run(TODAY, 5), ill)?.count).toBeUndefined();
    expect(road(run(TODAY, 5), ill)?.notes).toEqual(['Deze training stond niet in je planning.']);
    // Planned and done before the program began: it was planned.
    const early = { ...ill, plannedSessions: [plan('p1', 'tpl_easy_run', TODAY)], counting: { ...ill.counting, program: { startDate: '2026-12-01' } as never } };
    expect(road(run(TODAY, 5, { plannedSessionId: 'p1' }), early)).toBeUndefined();
  });
  it('a goal in the past has no bars', () => {
    expect(road(run(TODAY, 5), { goals: [{ ...tenK, targetDate: '2026-10-01' }] })?.bars).toBeUndefined();
  });
});

describe('the count of the week', () => {
  // A week behind you: four done, one skipped, one missed, one that ASCEND took out, and a rest day.
  const DAY = '2026-10-18';
  const done = ['tpl_lower_a', 'tpl_upper_a', 'tpl_easy_run', 'tpl_long_run'].map((id, i) => plan(`d${i}`, id, addDays('2026-10-12', i * 2)));
  const plannedSessions = [...done, plan('s', 'tpl_hill_intervals', '2026-10-17', { status: 'skipped' }), plan('m', 'tpl_upper_b', '2026-10-17'), plan('x', 'tpl_easy_run', '2026-10-15', { status: 'skipped' }), plan('rest', 'tpl_herstel', '2026-10-16')];
  const logs = done.map((s) => log(s.templateId, s.scheduledDate, { plannedSessionId: s.id }));
  const planChangeLog = [{ id: 'c', trigger: 'plan_check', resolution: 'accepted', changes: [{ action: 'remove', plannedSessionId: 'x' }] }] as unknown as RoadInput['counting']['planChangeLog'];
  const counting = { program: null, planChangeLog, illnessEpisodes: undefined, leavePeriods: undefined, openDraft: undefined };

  it('is the one of the weekly review and Ritme: skipped and missed count as not done', () => {
    const last = logs[3];
    expect(last.completedDate).toBe(DAY);
    const review = buildWeekReview({ weekStart: '2026-10-12', plannedSessions, logs, templates, program: null, planChangeLog: [...planChangeLog], asOf: TODAY });
    expect(review?.plannedWeek).toEqual({ done: 4, planned: 6 });
    expect(road(last, { logs, plannedSessions, counting, goals: [tenK] })?.count).toEqual({ value: '4 van 6', unit: 'die week', done: 4, total: 6 });
  });
  it('a day you were ill is no missed training', () => {
    const ill = { ...counting, illnessEpisodes: [{ id: 'i', kind: 'above_neck', startDate: '2026-10-17', endDate: '2026-10-17' }] as never };
    expect(road(logs[3], { logs, plannedSessions, counting: ill, goals: [tenK] })?.count?.total).toBeLessThan(6);
  });
});

describe('the months under the road', () => {
  const MONTHS = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
  // The bars of a road from the first run on `from` to a goal `weeks` after `today`.
  const axisOf = (today: string, from: string, weeks: number) => {
    const last = run(today, 8);
    const goal = { ...tenK, targetDate: addDays(today, weeks * 7) };
    const bars = road(last, { today, logs: [run(from, 8), last], goals: [goal] })?.bars;
    return { weeks: bars?.list.map((b) => b.week) ?? [], axis: (bars?.axis ?? []).map((a) => ({ text: a.text, index: Math.round(a.at * (bars?.list.length ?? 0)) })) };
  };
  const texts = (a: ReturnType<typeof axisOf>) => a.axis.map((x) => x.text).join(' ');

  it('names every month that starts inside the road, at the week that holds its first day, across a new year', () => {
    // Monday to Sunday as today and as first run.
    for (const shift of [0, 1, 2, 3, 4, 5, 6]) {
      for (const weeks of [10, 12, 18]) {
        const today = addDays('2026-10-19', shift);
        const { weeks: mondays, axis } = axisOf(today, addDays('2026-09-07', shift), weeks);
        const end = addDays(mondays[mondays.length - 1], 6);
        for (let m = 0; m < 12; m++) {
          const first = `${m < 6 ? 2027 : 2026}-${String(m + 1).padStart(2, '0')}-01`;
          if (first < mondays[0] || first > end) continue;
          const index = mondays.findIndex((w) => w <= first && first <= addDays(w, 6));
          expect(axis, `${today} ${weeks} ${first}`).toContainEqual({ text: MONTHS[m], index });
        }
      }
    }
  });
  it('leaves none out in the middle', () => {
    expect(texts(axisOf('2026-10-21', '2026-09-07', 18))).toBe('sep okt nov dec jan feb');
    expect(texts(axisOf('2026-10-21', '2026-09-07', 12))).toBe('sep okt nov dec jan');
    expect(texts(axisOf('2026-10-31', '2026-09-07', 10))).toBe('sep okt nov dec jan');
    // A long road, with the narrowest bars.
    expect(texts(axisOf('2026-10-21', '2026-08-31', 34))).toBe('sep okt nov dec jan feb mrt apr mei jun');
  });
  it('drops the short month at the start when its label would touch the next one', () => {
    // The road starts one week before the week of the next month.
    expect(texts(axisOf('2026-10-07', '2026-09-23', 18))).toBe('okt nov dec jan feb');
  });
  it('keeps a name near the end inside the card, on the longest roads', () => {
    let atEnd = 0;
    for (const weeks of [44, 60]) {
      for (let shift = 0; shift < 35; shift += 1) {
        const today = addDays('2026-10-19', shift);
        const last = run(today, 8);
        const bars = road(last, { today, logs: [run(addDays(today, -44), 8), last], goals: [{ ...tenK, targetDate: addDays(today, weeks * 7) }] })?.bars;
        expect(bars?.list).toHaveLength(44);
        for (const a of bars?.axis ?? []) expect(a.end === true, `${today} ${weeks} ${a.text}`).toBe(a.at > 0.9);
        atEnd += bars?.axis.filter((a) => a.end).length ?? 0;
      }
    }
    expect(atEnd).toBeGreaterThan(0);
  });
});
