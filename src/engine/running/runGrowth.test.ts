import { describe, it, expect, afterEach } from 'vitest';
import { longRunCapAfterRace, programRunBuild, resolveLongRunGrowth } from './runGrowth';
import { PHASE_BASE, PHASE_BUILD, layoutPhasesForGoal } from '../planning/programLayout';
import { progressionTarget, readRunBuild } from '../planning/programProgression';
import { recentSessionMaxima, resolveEffectiveFullDuration, setRecentSessionMaxima } from '../planning/substitutions';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { TrainingGoal } from '../../models/goals';
import type { Program } from '../../models/program';
import { addDays } from '../../utils/dates';

const { templates } = buildDefaultProgramData();
const longRun = templates.find((t) => t.id === 'tpl_long_run')!;
const mountain = templates.find((t) => t.id === 'tpl_mountain_hike')!;
const easyRun = templates.find((t) => t.id === 'tpl_easy_run')!;

const TODAY = '2026-10-12';
const run = (id: string, km: number, date: string, over: Partial<TrainingGoal> = {}): TrainingGoal => ({
  id, name: id, status: 'active', targetDate: date, createdAt: '', updatedAt: '',
  requirements: [{ id: `${id}-r`, kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: km, unit: 'km' }, discipline: 'running' }],
  ...over,
}) as TrainingGoal;

describe('Program.runBuild: when the long run grows faster', () => {
  it('with a running goal as Top or Voortop, towards the next race, with the peak of the distance', () => {
    expect(programRunBuild([run('a', 10, '2027-04-17'), run('b', 21.1, '2027-02-27')], undefined, TODAY))
      .toEqual({ raceDate: '2027-02-27', stepWeeks: 1, peakMinutes: 120 });
    expect(programRunBuild([run('a', 42.2, '2027-04-17', { priority: 'top' })], undefined, TODAY)?.peakMinutes).toBe(180);
    expect(programRunBuild([run('a', 10, '2027-04-17')], undefined, TODAY)?.peakMinutes).toBe(75);
  });

  it('not for a Verkenning and not for a race that is over', () => {
    expect(programRunBuild([run('a', 10, '2027-04-17', { priority: 'verkenning' })], undefined, TODAY)).toBeUndefined();
    expect(programRunBuild([run('a', 10, '2026-08-18')], undefined, TODAY)).toBeUndefined();
    expect(programRunBuild([run('a', 10, '2027-04-17', { status: 'paused' } as Partial<TrainingGoal>)], undefined, TODAY)).toBeUndefined();
  });
});

describe('Program.runBuild: also in a programme towards a trek', () => {
  const main = (id: string, kind: TrainingGoal['kind'], date: string): TrainingGoal => ({ id, name: id, status: 'active', targetDate: date, kind, requirements: [], createdAt: '', updatedAt: '' }) as TrainingGoal;

  it('a Voortop next to a trek as main goal also makes the long run grow faster', () => {
    for (const kind of ['trek_hut', 'trek_tent', 'day_hike', 'mountaineering', 'stronger'] as const) {
      expect(programRunBuild([main('m', kind, '2027-07-11'), run('a', 10, '2027-04-17')], 'm', TODAY)?.raceDate, kind).toBe('2027-04-17');
    }
    expect(programRunBuild([main('m', 'trek_hut', '2027-07-11'), run('a', 10, '2027-04-17', { priority: 'verkenning' })], 'm', TODAY)).toBeUndefined();
    // A running race as the main goal is the Top the build goes toward.
    expect(programRunBuild([run('m', 21.1, '2027-04-17')], 'm', TODAY)).toMatchObject({ raceDate: '2027-04-17', peakMinutes: 120 });
  });
});

describe('Groei van de lange loop (setting)', () => {
  const goals = [run('a', 10, '2027-04-17')];

  it('every week is the advice, every two weeks is calmer, per block of four weeks is the old behaviour without runBuild', () => {
    expect(programRunBuild(goals, undefined, TODAY)?.stepWeeks).toBe(1);
    expect(programRunBuild(goals, undefined, TODAY, 'weekly')?.stepWeeks).toBe(1);
    expect(programRunBuild(goals, undefined, TODAY, 'biweekly')?.stepWeeks).toBe(2);
    expect(programRunBuild(goals, undefined, TODAY, 'wave')).toMatchObject({ raceDate: '2027-04-17', peakMinutes: 75, alternatePeak: false, taperOnly: true });
    expect(programRunBuild(goals, undefined, TODAY, 'wave')?.alternatePeak).toBe(false);
  });

  it('without a race Heel rustig, Stevig and Sneller give the mark without alternation, the others nothing', () => {
    for (const g of ['wave', 'firm', 'fast'] as const) {
      const marker = programRunBuild([], undefined, TODAY, g);
      expect(marker?.alternatePeak, g).toBe(false);
      expect(readRunBuild(marker), g).toBeUndefined();
    }
    expect(programRunBuild([], undefined, TODAY, 'weekly')).toBeUndefined();
    expect(programRunBuild([], undefined, TODAY, 'biweekly')).toBeUndefined();
  });

  it('an unknown value becomes the advice', () => {
    for (const bad of [undefined, null, 'snel', 3, {}]) expect(resolveLongRunGrowth(bad)).toBe('weekly');
    expect(programRunBuild(goals, undefined, TODAY, 'snel')?.stepWeeks).toBe(1);
  });
});

describe('the long run grows every two weeks instead of every block of four weeks', () => {
  // Base 4 weeks, then 16 weeks of build.
  const START = '2026-10-12';
  const phases = layoutPhasesForGoal(START, addDays(START, 7 * 24), { [PHASE_BASE]: 4, [PHASE_BUILD]: 16 })!;
  const base: Program = { id: 'p', name: 'P', startDate: START, phases };
  const weekDate = (n: number) => addDays(START, (n - 1) * 7);
  const minutes = (program: Program, template = longRun, week = 5) => progressionTarget(template, program, weekDate(week))?.minutes;
  const raceDate = addDays(START, 7 * 14);
  const fast: Program = { ...base, runBuild: { raceDate, stepWeeks: 2, peakMinutes: 180 } };

  it('without runBuild nothing changes', () => {
    const build = phases.findIndex((p) => p.id === PHASE_BUILD);
    expect(build).toBeGreaterThanOrEqual(0);
    expect(minutes(base, longRun, 5)).toBe(minutes({ ...base, runBuild: undefined }, longRun, 5));
  });

  it('in the second half of a block the long run is higher than in the ordinary plan, and never lower', () => {
    for (let week = 5; week <= 20; week++) expect(minutes(fast, longRun, week)!).toBeGreaterThanOrEqual(minutes(base, longRun, week)!);
    // Week 7 and 8 of build: two steps beyond the first wave.
    expect(minutes(fast, longRun, 7)!).toBeGreaterThan(minutes(base, longRun, 7)!);
  });

  it('every week grows faster than every two weeks, and never lower', () => {
    const weekly: Program = { ...base, runBuild: { raceDate, stepWeeks: 1, peakMinutes: 180 } };
    for (let week = 5; week <= 20; week++) expect(minutes(weekly, longRun, week)!).toBeGreaterThanOrEqual(minutes(fast, longRun, week)!);
    expect([5, 6, 7, 8, 9, 10].some((w) => minutes(weekly, longRun, w)! > minutes(fast, longRun, w)!)).toBe(true);
  });

  it('the cap is the peak of the distance', () => {
    const peak = 180;
    for (let week = 5; week <= 24; week++) expect(minutes(fast, longRun, week)!).toBeLessThanOrEqual(Math.max(peak, minutes(base, longRun, week)!) + 1);
  });

  it('after the race the fast build does not grow further', () => {
    const atRace: Program = { ...base, runBuild: { raceDate: addDays(START, 7 * 8), stepWeeks: 2, peakMinutes: 180 } };
    const weeks = [11, 12, 13, 14, 15, 16];
    expect(weeks.every((w) => minutes(atRace, longRun, w)! <= minutes(fast, longRun, w)!)).toBe(true);
    expect(weeks.some((w) => minutes(atRace, longRun, w)! < minutes(fast, longRun, w)!)).toBe(true);
  });

  it('a race that already falls before the Opbouw changes nothing', () => {
    const early: Program = { ...base, runBuild: { raceDate: addDays(START, 7), stepWeeks: 2, peakMinutes: 180 } };
    for (let week = 1; week <= 24; week++) expect(minutes(early, longRun, week)).toBe(minutes(base, longRun, week));
  });

  it('a damaged runBuild (NaN, a date that is not a date, a step of zero) falls back on the ordinary growth', () => {
    const bad: unknown[] = [
      { raceDate, stepWeeks: 2, peakMinutes: Number.NaN },
      { raceDate: '2027-13-45', stepWeeks: 2, peakMinutes: 180 },
      { raceDate: 'morgen', stepWeeks: 2, peakMinutes: 180 },
      { raceDate: undefined, stepWeeks: 2, peakMinutes: 180 },
      { raceDate, stepWeeks: Number.NaN, peakMinutes: 180 },
      { raceDate, stepWeeks: 0, peakMinutes: 180 },
      'rommel',
    ];
    for (const runBuild of bad) {
      const broken = { ...base, runBuild } as unknown as Program;
      for (let week = 1; week <= 24; week++) {
        const m = minutes(broken, longRun, week);
        expect(Number.isFinite(m), `week ${week} ${JSON.stringify(runBuild)}`).toBe(true);
        // NaN as peak counts as no peak: the peak of 120 minutes stays.
        if (!(runBuild && (runBuild as { peakMinutes?: number }).peakMinutes !== undefined && Number.isNaN((runBuild as { peakMinutes: number }).peakMinutes))) expect(m).toBe(minutes(base, longRun, week));
      }
    }
  });

  it('only the long run: the mountain trek and the easy run grow as always', () => {
    for (const t of [mountain, easyRun]) {
      for (const week of [5, 8, 12, 16]) expect(minutes(fast, t, week)).toBe(minutes(base, t, week));
    }
  });
});

describe('after a race', () => {
  afterEach(() => setRecentSessionMaxima({ asOf: '', minutesByTemplate: {} }));

  it('the first week back the long run is at most half the race, after that no longer limited by the race', () => {
    const race = { completedDate: '2027-02-27', durationMinutes: 50 };
    expect(longRunCapAfterRace(race, '2027-02-28')).toBe(30);
    expect(longRunCapAfterRace(race, '2027-03-06')).toBe(30);
    expect(longRunCapAfterRace(race, '2027-03-07')).toBeUndefined();
    expect(longRunCapAfterRace(race, '2027-02-27')).toBeUndefined();
    expect(longRunCapAfterRace({ completedDate: '2027-02-27' }, '2027-02-28')).toBeUndefined();
  });

  it('a run on the goal date of a running goal is the race, also under another template; strength training never', () => {
    const logs = [
      { templateId: 'tpl_easy_run', completedDate: '2027-02-27', durationMinutes: 50, sport: 'running' },
      { templateId: 'tpl_upper_a', completedDate: '2027-02-27', durationMinutes: 55, type: 'strength' },
      { templateId: 'tpl_long_run', completedDate: '2027-02-15', durationMinutes: 90 },
    ];
    const maxima = recentSessionMaxima(logs, '2027-02-28', new Set(['2027-02-27']));
    expect(maxima.minutesByTemplate).toEqual({ tpl_upper_a: 55, tpl_long_run: 90 });
    expect(maxima.afterRace).toEqual([{ date: '2027-02-27', durationMinutes: 50 }]);
    // Without the goal dates the run simply counts.
    expect(recentSessionMaxima(logs, '2027-02-28').minutesByTemplate.tpl_easy_run).toBe(50);
  });

  it('the race itself is no reference for the 110%, and limits the long run in the first week', () => {
    const logs = [
      { templateId: 'tpl_race', completedDate: '2027-02-27', durationMinutes: 50 },
      { templateId: 'tpl_long_run', completedDate: '2027-02-15', durationMinutes: 90 },
    ];
    const maxima = recentSessionMaxima(logs, '2027-02-28');
    expect(maxima.minutesByTemplate).toEqual({ tpl_long_run: 90 });
    expect(maxima.afterRace).toEqual([{ date: '2027-02-27', durationMinutes: 50 }]);

    setRecentSessionMaxima(maxima);
    const START = '2026-10-12';
    const program: Program = { id: 'p', name: 'P', startDate: START, phases: layoutPhasesForGoal(START, addDays(START, 7 * 30))! };
    const firstWeek = resolveEffectiveFullDuration(longRun, '2027-02-28', program);
    expect(firstWeek).toBeLessThanOrEqual(30);
    // A week later the ordinary 110% on the longest run (90 minutes) holds, not the race.
    const laterWeek = resolveEffectiveFullDuration(longRun, '2027-03-07', program);
    expect(laterWeek).toBeGreaterThan(30);
    expect(laterWeek).toBeLessThanOrEqual(99);
  });
});
