import { afterEach, describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { recentSessionMaxima, resolveEffectiveFullDuration, setDurationAdjustments, setRecentSessionMaxima } from '../planning/substitutions';
import { addDays } from '../../utils/dates';
import { runMeasure, type RunLog } from './backToRunning';

const TODAY = '2027-03-01';
const log = (templateId: string, daysAgo: number, durationMinutes: number, type = 'cardio'): RunLog => ({ templateId, completedDate: addDays(TODAY, -daysAgo), durationMinutes, type });
const run = (daysAgo: number, minutes: number) => log('tpl_long_run', daysAgo, minutes);

describe('what your running of the past 30 days allows', () => {
  it('the longest run of any kind, up to and including thirty days back', () => {
    expect(runMeasure([run(50, 20), run(30, 80), log('tpl_easy_run', 3, 40)], TODAY)).toEqual({ longest: 80 });
    expect(runMeasure([run(31, 80), log('tpl_easy_run', 3, 40)], TODAY)).toEqual({ longest: 40 });
  });

  it.each([[31, 80, 40], [60, 120, 45], [45, 30, 20]])('no run for %i days after a longest of %i: start at %i', (daysAgo, longest, start) => {
    expect(runMeasure([run(daysAgo, longest)], TODAY)).toEqual({ start });
  });

  it('an older long run is stored as an outing without a sport, and is a run; walked it is none', () => {
    expect(runMeasure([run(50, 60), log('tpl_long_run', 5, 90, 'hiking')], TODAY)).toEqual({ longest: 90 });
    expect(runMeasure([{ ...log('tpl_long_run', 50, 90, 'hiking'), sport: 'hiking' }], TODAY)).toBeUndefined();
  });

  it('never a run, or only a race lately: nothing to measure against', () => {
    expect(runMeasure([], TODAY)).toBeUndefined();
    expect(runMeasure([log('tpl_upper_a', 2, 60, 'strength')], TODAY)).toBeUndefined();
    expect(runMeasure([run(5, 110)], TODAY, new Set([addDays(TODAY, -5)]))).toBeUndefined();
  });

  it('a log of less than a month says too little: the plan and your answer at the start decide', () => {
    expect(runMeasure([log('tpl_easy_run', 3, 30)], TODAY)).toBeUndefined();
    expect(runMeasure([run(29, 60), log('tpl_easy_run', 3, 30)], TODAY)).toBeUndefined();
  });

  it('hours of hiking in that month make 45 minutes no leap, a short walk does not', () => {
    expect(runMeasure([run(50, 60), log('tpl_mountain_hike', 4, 180, 'hiking')], TODAY)).toEqual({ longest: 45 });
    expect(runMeasure([run(50, 60), log('tpl_mountain_hike', 4, 60, 'hiking')], TODAY)).toEqual({ start: 30 });
  });
});

describe('the length of a run after a break', () => {
  const { templates, program: base } = buildDefaultProgramData();
  const program = { ...base, startDate: '2026-11-02' };
  const minutes = (id: string, day = addDays(TODAY, 6)) => resolveEffectiveFullDuration(templates.find((t) => t.id === id)!, day, program);
  const withLogs = (logs: RunLog[]) => setRecentSessionMaxima(recentSessionMaxima(logs, TODAY));
  afterEach(() => { setRecentSessionMaxima({ asOf: '', minutesByTemplate: {} }); setDurationAdjustments([]); });

  it('no run goes more than one step above the longest of the month, also not to the floor of 50', () => {
    withLogs([run(40, 60), run(20, 25)]);
    expect(minutes('tpl_long_run')).toBeLessThanOrEqual(30);
    expect(minutes('tpl_easy_run')).toBeLessThanOrEqual(30);
  });

  it('after a month without running it starts short', () => {
    withLogs([run(40, 80)]);
    expect(minutes('tpl_long_run')).toBeLessThanOrEqual(40);
    expect(minutes('tpl_easy_run')).toBeLessThanOrEqual(40);
  });

  it('who ran long keeps the plan', () => {
    const plain = minutes('tpl_long_run');
    withLogs([run(6, 120)]);
    expect(minutes('tpl_long_run')).toBeGreaterThanOrEqual(plain);
  });

  it('your answer at the start counts for more than one run of long ago', () => {
    withLogs([run(90, 40)]);
    const said = { ...program, startDate: TODAY, hourRunFrom: TODAY };
    expect(resolveEffectiveFullDuration(templates.find((t) => t.id === 'tpl_long_run')!, addDays(TODAY, 6), said)).toBe(resolveEffectiveFullDuration(templates.find((t) => t.id === 'tpl_long_run')!, addDays(TODAY, 20), { ...said, startDate: addDays(TODAY, 14) }));
  });

  it('a recovery walk during the break does not end it', () => {
    setDurationAdjustments([{ from: TODAY, until: addDays(TODAY, 6), factor: 0.5 }]);
    withLogs([run(40, 90), run(50, 90), run(90, 60)]);
    const plain = minutes('tpl_long_run');
    withLogs([run(40, 90), run(50, 90), run(90, 60), log('tpl_herstel', 5, 30, 'recovery')]);
    expect(minutes('tpl_long_run')).toBe(plain);
  });

  it('the short weeks are a share of the time before the break, never a share of a share', () => {
    setDurationAdjustments([0.5, 0.5, 0.75].map((factor, i) => ({ from: addDays(TODAY, 7 * i - 7), until: addDays(TODAY, 7 * i - 1), factor, reason: 'reentry' })));
    withLogs([run(50, 80), run(3, 25)]);
    const second = minutes('tpl_long_run', addDays(TODAY, 6));
    expect(second).toBeGreaterThanOrEqual(20);
    expect(second).toBeLessThanOrEqual(30);
  });
});
