import { describe, it, expect, afterEach } from 'vitest';
import { PHASE_BASE, PHASE_BUILD, layoutPhasesForGoal } from './programLayout';
import { readRunBuild } from './programProgression';
import { recentSessionMaxima, resolveEffectiveFullDuration, setDurationAdjustments, setRecentSessionMaxima } from './substitutions';
import { programRunBuild } from '../running/runGrowth';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { Program } from '../../models/program';
import type { TrainingGoal } from '../../models/goals';
import { addDays } from '../../utils/dates';

// The long run grows gradually toward a race, never in one jump to the peak or the limit of 110%. Made-up program:
// four weeks of basis, sixteen of building, and a half marathon with a peak of 120 minutes in week 21.
const { templates } = buildDefaultProgramData();
const longRun = templates.find((t) => t.id === 'tpl_long_run')!;
const START = '2026-10-26';
const phases = layoutPhasesForGoal(START, addDays(START, 7 * 30), { [PHASE_BASE]: 4, [PHASE_BUILD]: 16 })!;
const RACE_WEEK = 21;
const BUILD_START = 5;
const raceGoal = (date: string): TrainingGoal => ({
  id: 'race', name: 'Wedstrijd', status: 'active', targetDate: date, createdAt: '', updatedAt: '',
  requirements: [{ id: 'r', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 21.1, unit: 'km' }, discipline: 'running' }],
}) as TrainingGoal;
const programFor = (growth: Parameters<typeof programRunBuild>[3]): Program => {
  const base: Program = { id: 'p', name: 'P', startDate: START, phases };
  const runBuild = programRunBuild([raceGoal(addDays(START, 7 * (RACE_WEEK - 1) + 5))], undefined, START, growth);
  return runBuild ? { ...base, runBuild } : base;
};
const sunday = (week: number) => addDays(START, (week - 1) * 7 + 6);
const series = (program: Program, from = 1, to = 24) => Array.from({ length: to - from + 1 }, (_, i) => resolveEffectiveFullDuration(longRun, sunday(from + i), program));
const isLight = (week: number) => week >= BUILD_START && (week - BUILD_START) % 4 === 3;

afterEach(() => {
  setRecentSessionMaxima({ asOf: '', minutesByTemplate: {} });
  setDurationAdjustments([]);
});

describe('every week at most 10% above the previous build week, never to the peak in one go', () => {
  const weekly = series(programFor('weekly'));
  const at = (week: number) => weekly[week - 1];

  it('Volgens het onderzoek: every build week at most 10% above the previous build week', () => {
    let lastBuild = 70;
    for (let week = BUILD_START; week < RACE_WEEK; week++) {
      if (isLight(week)) continue;
      expect(at(week), `week ${week}`).toBeLessThanOrEqual(Math.floor(lastBuild * 1.1));
      // The week after a peak stands at 80% of it, so it does not count as a new build week.
      if (at(week) === 96) continue;
      expect(at(week), `week ${week}`).toBeGreaterThanOrEqual(lastBuild);
      lastBuild = at(week);
    }
    // The first build week does not jump to the peak of 120.
    expect(at(BUILD_START)).toBeLessThanOrEqual(77);
  });

  it('the lighter week of the wave stays: lower than the week before and after', () => {
    for (let week = BUILD_START; week < RACE_WEEK - 1; week++) {
      if (!isLight(week)) continue;
      expect(at(week), `week ${week}`).toBeLessThan(at(week - 1));
      expect(at(week + 1), `week ${week + 1}`).toBeGreaterThan(at(week));
    }
  });

  it('reaches the peak of 120 and then alternates: never two weeks in a row at the peak', () => {
    const onPeak = weekly.map((m, i) => ({ week: i + 1, m })).filter(({ m }) => m >= 120);
    expect(onPeak.length).toBeGreaterThan(0);
    for (let week = BUILD_START; week < RACE_WEEK; week++) expect(at(week) >= 120 && at(week + 1) >= 120, `week ${week}`).toBe(false);
    expect(weekly.slice(0, RACE_WEEK).some((m) => m === 96)).toBe(true);
  });

  it('Stevig: the same steps, but the peak may be there every week', () => {
    const firm = series(programFor('firm'));
    expect(firm.slice(0, 8)).toEqual(weekly.slice(0, 8));
    expect(firm.slice(0, RACE_WEEK).some((m, i) => m >= 120 && firm[i + 1] >= 120)).toBe(true);
  });

  it('Rustiger is slower than the advice and Heel rustig is the old behaviour', () => {
    const calm = series(programFor('biweekly'));
    const old = series(programFor('wave'));
    // Very calm: no gradual growth, which `readRunBuild` ignores, and no alternation on the peak.
    expect(readRunBuild(programFor('wave').runBuild)).toMatchObject({ taperOnly: true });
    expect(programFor('wave').runBuild?.alternatePeak).toBe(false);
    for (let week = BUILD_START; week <= 11; week++) expect(calm[week - 1]).toBeLessThanOrEqual(at(week));
    expect(calm[BUILD_START - 1]).toBeLessThan(calm[BUILD_START + 1]);
    expect(Math.max(...old.slice(0, RACE_WEEK))).toBeLessThan(Math.max(...weekly.slice(0, RACE_WEEK)));
  });
});

describe('Heel rustig, the stop at the race and the start of the build', () => {
  it('Heel rustig does not let the peak alternate (the old behaviour), the other choices do', () => {
    const wave = series(programFor('wave'), 1, 40);
    for (let i = 0; i + 1 < wave.length; i++) expect(wave[i] === 96, `week ${i + 1}`).toBe(false);
    expect(series(programFor('weekly'), 1, 20).some((m) => m === 96)).toBe(true);
  });

  it('from the week of the race the long run no longer grows gradually', () => {
    const weekly = series(programFor('weekly'), 1, 26);
    const usual = series(programFor('wave'), 1, 26);
    for (let week = RACE_WEEK; week <= 26; week++) expect(weekly[week - 1], `week ${week}`).toBe(usual[week - 1]);
  });

  it('the build starts from the highest non-light week of the last four weeks', () => {
    const program = programFor('weekly');
    const before = series(program, 1, BUILD_START - 1);
    // The light week does not count; the longest of the weeks before it is the measure.
    const base = Math.max(...before.slice(0, 3));
    expect(series(program, BUILD_START, BUILD_START)[0]).toBeLessThanOrEqual(Math.floor(base * 1.1));
    expect(series(program, BUILD_START, BUILD_START)[0]).toBeGreaterThanOrEqual(base);
  });

  it('a rest week trained through earlier in the build counts as a build week, not as a light week', () => {
    const program = programFor('weekly');
    const lightWeek = 8;
    const skipped: Program = { ...program, skippedRestWeeks: [addDays(START, 7 * (lightWeek - 1))] };
    expect(series(skipped, lightWeek + 1, lightWeek + 1)[0]).not.toBe(series(program, lightWeek + 1, lightWeek + 1)[0]);
  });
});

describe('taper before the race (derived rule)', () => {
  const tenK = (): Program => {
    const base: Program = { id: 'p', name: 'P', startDate: START, phases };
    const race = addDays(START, 7 * (RACE_WEEK - 1) + 5);
    const runBuild = programRunBuild([{ ...raceGoal(race), requirements: [{ id: 'r', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' }], details: { variant: '10k' } } as unknown as TrainingGoal], undefined, START, 'weekly');
    return { ...base, runBuild };
  };
  const race = addDays(START, 7 * (RACE_WEEK - 1) + 5);
  it('the last 14 days at most the race peak, the last 7 days at most 70% of it', () => {
    const p = tenK();
    expect(p.runBuild?.peakMinutes).toBe(75);
    for (let back = 1; back <= 14; back++) {
      const d = addDays(race, -back);
      const m = resolveEffectiveFullDuration(longRun, d, p);
      expect(m, d).toBeLessThanOrEqual(back <= 7 ? Math.round(75 * 0.7) : 75);
    }
  });
  it('outside that the ordinary growth stays, and a programme without a race peak is not limited', () => {
    const p = tenK();
    expect(resolveEffectiveFullDuration(longRun, addDays(race, -21), p)).toBeGreaterThan(75);
    const none: Program = { ...p, runBuild: { ...p.runBuild!, peakMinutes: 0 } };
    expect(resolveEffectiveFullDuration(longRun, addDays(race, -6), none)).toBeGreaterThan(Math.round(75 * 0.7));
  });
});

describe('the brake counts with what you really ran', () => {
  // One Sunday per week: the long run is done as planned or skipped.
  function walk(program: Program, skip: number[], from = 5, to = 16) {
    const done: { templateId: string; completedDate: string; durationMinutes: number }[] = [];
    const planned: number[] = [];
    for (let week = from; week <= to; week++) {
      // As the app sees it right before the week: the longest run of the last 30 days.
      setRecentSessionMaxima(recentSessionMaxima(done, addDays(START, (week - 1) * 7)));
      const minutes = resolveEffectiveFullDuration(longRun, sunday(week), program);
      planned.push(minutes);
      if (!skip.includes(week)) done.push({ templateId: 'tpl_long_run', completedDate: sunday(week), durationMinutes: minutes });
    }
    return { planned, done };
  }
  const program = programFor('weekly');
  // The cap rounds to 5 minutes, so at most 10% above what was really done plus that rounding.
  const limit = (done: { durationMinutes: number; completedDate: string }[], week: number) => {
    const asOf = addDays(START, (week - 1) * 7);
    const longest = Math.max(0, ...done.filter((d) => d.completedDate >= addDays(asOf, -30) && d.completedDate <= asOf).map((d) => d.durationMinutes));
    return longest ? Math.round((longest * 1.1) / 5) * 5 : Infinity;
  };

  it('a series of twelve weeks without skipping follows the plan within the brake', () => {
    const { planned, done } = walk(program, []);
    expect(planned).toHaveLength(12);
    planned.forEach((m, i) => expect(m, `week ${5 + i}`).toBeLessThanOrEqual(Math.max(limit(done, 5 + i), 77)));
    // Gradual: every step up is small.
    for (let i = 1; i < planned.length; i++) if (planned[i] > planned[i - 1]) expect(planned[i] / planned[i - 1]).toBeLessThan(1.8);
  });

  it('two skipped long runs: the next grows from what you really did, not from the plan', () => {
    const plan = walk(program, []).planned;
    const { planned, done } = walk(program, [8, 9, 10], 5, 16);
    // Weeks 5 to 7 are done and then nothing until week 11, so the cap follows what was done.
    planned.forEach((m, i) => {
      const week = 5 + i;
      expect(m, `week ${week}`).toBeLessThanOrEqual(Math.max(limit(done.filter((d) => d.completedDate < sunday(week)), week), 77));
    });
    expect(planned[6]).toBeLessThanOrEqual(plan[6]);
    expect(planned[planned.length - 1]).toBeLessThanOrEqual(plan[plan.length - 1]);
    expect(planned.slice(3).every((m) => m <= Math.round((Math.max(...done.map((d) => d.durationMinutes)) * 1.1) / 5) * 5)).toBe(true);
  });

  it('after a pause the existing restart applies and the steps sink along', () => {
    const base = series(program, 9, 16);
    setDurationAdjustments([{ from: sunday(9), until: sunday(16), factor: 0.7 }]);
    const lowered = series(program, 9, 16);
    setDurationAdjustments([]);
    lowered.forEach((m, i) => expect(m).toBeLessThan(base[i]));
    lowered.forEach((m, i) => expect(Math.abs(m - Math.max(15, Math.round((base[i] * 0.7) / 5) * 5))).toBeLessThanOrEqual(5));
  });
});

describe('Sneller dan het onderzoek', () => {
  it('grows harder every week, but the lighter week stays and the brake is 120% of what you really ran', () => {
    const fast = programFor('fast');
    const weekly = programFor('weekly');
    expect(fast.runBuild).toMatchObject({ stepPercent: 20, spikeLimit: 1.2, alternatePeak: false });
    const f = series(fast);
    const w = series(weekly);
    expect(f[BUILD_START - 1]).toBeGreaterThan(w[BUILD_START - 1]);
    for (let week = BUILD_START; week <= RACE_WEEK; week++) expect(f[week - 1]).toBeGreaterThanOrEqual(w[week - 1]);
    for (let week = BUILD_START; week < RACE_WEEK; week++) if (isLight(week)) expect(f[week - 1]).toBeLessThan(f[week - 2]);
    // 60 minutes done gives 70 (120%, rounded to 5) instead of 65 (110%).
    setRecentSessionMaxima(recentSessionMaxima([{ templateId: 'tpl_long_run', completedDate: addDays(sunday(9), -3), durationMinutes: 60 }], addDays(sunday(9), -3)));
    expect(resolveEffectiveFullDuration(longRun, sunday(9), fast)).toBeLessThanOrEqual(70);
    expect(resolveEffectiveFullDuration(longRun, sunday(9), fast)).toBeGreaterThan(resolveEffectiveFullDuration(longRun, sunday(9), weekly));
  });

  it('the brake of 110% only changes through this choice', () => {
    for (const growth of ['weekly', 'firm', 'biweekly', 'wave'] as const) {
      setRecentSessionMaxima(recentSessionMaxima([{ templateId: 'tpl_long_run', completedDate: addDays(sunday(9), -3), durationMinutes: 60 }], addDays(sunday(9), -3)));
      expect(resolveEffectiveFullDuration(longRun, sunday(9), programFor(growth)), growth).toBeLessThanOrEqual(65);
    }
  });
});

describe('taper: edge cases and Heel rustig', () => {
  const race = addDays(START, 7 * (RACE_WEEK - 1) + 5);
  const withPeak = (growth: Parameters<typeof programRunBuild>[3]): Program => {
    const base: Program = { id: 'p', name: 'P', startDate: START, phases };
    const goal = { ...raceGoal(race), requirements: [{ id: 'r', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' }], details: { variant: '10k' } } as unknown as TrainingGoal;
    return { ...base, runBuild: programRunBuild([goal], undefined, START, growth) };
  };
  const at = (p: Program, daysBefore: number) => resolveEffectiveFullDuration(longRun, addDays(race, -daysBefore), p);

  it('day 15 is not limited, day 14 and day 8 are at the peak, day 7 at 70%', () => {
    const p = withPeak('weekly');
    expect(at(p, 15)).toBeGreaterThan(75);
    expect(at(p, 14)).toBeLessThanOrEqual(75);
    expect(at(p, 8)).toBeLessThanOrEqual(75);
    expect(at(p, 8)).toBeGreaterThan(Math.round(75 * 0.7));
    expect(at(p, 7)).toBeLessThanOrEqual(Math.round(75 * 0.7));
  });

  it('Heel rustig gets the taper too, and keeps the old growth', () => {
    const p = withPeak('wave');
    const old: Program = { ...p, runBuild: undefined };
    for (let back = 1; back <= 14; back++) expect(at(p, back), `dag ${back}`).toBeLessThanOrEqual(back <= 7 ? Math.round(75 * 0.7) : 75);
    for (let back = 15; back <= 60; back++) expect(at(p, back), `dag ${back}`).toBe(at(old, back));
  });
});

describe('the weekly growth applies up to the race peak, above it the ordinary build', () => {
  const tenKProgram = (growth: Parameters<typeof programRunBuild>[3] = 'weekly'): Program => {
    const base: Program = { id: 'p', name: 'P', startDate: START, phases };
    const race = addDays(START, 7 * (RACE_WEEK - 1) + 5);
    const goal = { ...raceGoal(race), requirements: [{ id: 'r', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' }], details: { variant: '10k' } } as unknown as TrainingGoal;
    return { ...base, runBuild: programRunBuild([goal], undefined, START, growth) };
  };
  const usual: Program = { id: 'p', name: 'P', startDate: START, phases };

  it('a 10 km (peak 75) grows at most to 75 and above that follows the ordinary build, never lower than it', () => {
    const ten = series(tenKProgram());
    const plain = series(usual);
    for (let week = BUILD_START; week < RACE_WEEK - 2; week++) {
      expect(ten[week - 1], `week ${week}`).toBeGreaterThanOrEqual(plain[week - 1]);
      if (ten[week - 1] > 75) expect(ten[week - 1], `week ${week}`).toBe(plain[week - 1]);
    }
  });

  it('a half marathon (peak 120) grows as before to 120', () => {
    expect(Math.max(...series(programFor('weekly'), 1, RACE_WEEK - 1))).toBe(120);
  });
});
