import { afterEach, describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { TrainingGoal } from '../../models/goals';
import { addDays } from '../../utils/dates';
import { aroundRaceDay, racePause, raceRecoveryDays, raceReturnOn, raceReturns, raceTestWeeks, taperLongCap, taperRaceOf, topTaper } from './raceBuildUp';
import { raceBuildUpOffer } from './raceBuildUpOffer';
import { raceBlocks, templateForRaceBlock, testWeeksOf } from './raceBlock';
import { afterGoalWindows } from './afterGoalWindows';
import { programRunBuild } from './runGrowth';
import { readRunBuild } from '../planning/programProgression';
import { planUpdateAdvice, planUpdateProposal } from '../planning/planUpdateOffer';
import { PHASE_BASE, PHASE_BUILD, layoutPhasesForGoal } from '../planning/programLayout';
import type { Program } from '../../models/program';
import { recentSessionMaxima, resolveEffectiveFullDuration, setRecentSessionMaxima, withDurationScope } from '../planning/substitutions';

// Made-up races. TODAY is a Monday.
const TODAY = '2027-01-04';
const sunday = (week: number) => addDays(TODAY, 7 * week - 1);
const run = (id: string, km: number, date: string, over: Partial<TrainingGoal> = {}): TrainingGoal & { targetDate: string } => ({
  id, name: id, kind: 'run_race', status: 'active', targetDate: date, createdAt: '', updatedAt: '',
  requirements: [{ id: `${id}-r`, kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: km, unit: 'km' }, discipline: 'running' }],
  ...over,
}) as TrainingGoal & { targetDate: string };
const AGREED = { raceBuildUp: 'agreed' } as const;
const { templates } = buildDefaultProgramData();

afterEach(() => setRecentSessionMaxima(recentSessionMaxima([], TODAY)));

describe('the days another race leaves alone', () => {
  it('its own week, and every week that still has recovery in it', () => {
    const races = [{ date: sunday(10), recoveryDays: 6 }];
    expect(racePause(addDays(sunday(10), -7), races)).toBeUndefined();
    expect(racePause(addDays(sunday(10), -3), races)).toBe('race');
    expect(racePause(addDays(sunday(10), 7), races)).toBe('recovery');
    expect(racePause(addDays(sunday(10), 8), races)).toBeUndefined();
  });

  it('holds no test, and two tests never stand in weeks that follow each other', () => {
    const goals = [run('Tien', 10, sunday(12)), run('Halve', 21.1, sunday(16))];
    const weeks = (settings?: object) => [...testWeeksOf(raceBlocks(goals, undefined, undefined, TODAY, settings))].sort();
    // Four weeks before the half marathon is the week of the 10 km itself.
    expect(weeks()).toContain(addDays(sunday(12), -6));
    expect(weeks(AGREED)).not.toContain(addDays(sunday(12), -6));
    const close = raceTestWeeks([{ raceDate: 'a', raceWeek: addDays(TODAY, 70) }, { raceDate: 'b', raceWeek: addDays(TODAY, 77) }], [4], []);
    expect([...close]).toEqual([addDays(TODAY, 42)]);
  });

  it('has a quiet run and no tempo or intervals after a race, and the same as before without the consent', () => {
    // The day after a 10 km with a half marathon five weeks later, inside the block of that half.
    const goals = [run('Tien', 10, sunday(12)), run('Halve', 21.1, sunday(17))];
    const today = addDays(sunday(12), 1);
    const on = (tpl: string, day: number, settings?: object) =>
      templateForRaceBlock(tpl, addDays(sunday(12), day), raceBlocks(goals, undefined, undefined, today, settings), undefined, undefined, afterGoalWindows(goals, undefined, undefined, today, settings));
    expect(on('tpl_easy_run', 4)).toMatch(/tempo|test/);
    expect(on('tpl_easy_run', 4, AGREED)).toBe('tpl_easy_run');
    expect(on('tpl_easy_run', 11, AGREED)).toMatch(/tempo|test/);
  });
});

describe('the taper', () => {
  it('of a Top is never later than that of a Voortop, for every distance and weekday', () => {
    for (const km of [5, 10, 21.1, 42.2]) for (let d = 0; d < 7; d++) {
      const [top] = raceBlocks([run('a', km, addDays(sunday(20), d), { priority: 'top' })], undefined, undefined, TODAY, AGREED);
      const [lower] = raceBlocks([run('a', km, addDays(sunday(20), d), { priority: 'voortop' })], undefined, undefined, TODAY, AGREED);
      expect(top.taperStart! <= lower.taperStart!, `${km} km, day ${d}`).toBe(true);
      expect(top.easeFrom! <= top.taperStart!).toBe(true);
    }
  });

  it('of a marathon as Top begins 18 days before, and stays the race week without the consent', () => {
    const goal = run('Marathon', 42.2, sunday(30), { priority: 'top' });
    expect(topTaper(goal)).toEqual({ easeFrom: addDays(sunday(30), -18), shortFrom: addDays(sunday(30), -7) });
    const [old] = raceBlocks([goal], undefined, undefined, TODAY);
    expect(old).toMatchObject({ taperStart: addDays(sunday(30), -6), recoveryDays: 10 });
    expect(old.easeFrom).toBeUndefined();
  });

  it('measures the last long runs by what you reached, not by the peak of the distance', () => {
    const top = taperRaceOf(run('a', 42.2, sunday(30)), true, 180, 240);
    expect(taperLongCap(sunday(27), [top], () => 150)).toBeUndefined();
    expect(taperLongCap(sunday(28), [top], () => 150)).toBe(90);
    expect(taperLongCap(sunday(28), [top], () => 300)).toBe(108);
    const half = taperRaceOf(run('b', 21.1, sunday(8)), false, 120, 120);
    expect(taperLongCap(sunday(6), [half], () => 100)).toBe(120);
    expect(taperLongCap(sunday(7), [half], () => 100)).toBe(70);
    expect(taperLongCap(sunday(9), [half], () => 100)).toBeUndefined();
  });
});

describe('the build-up', () => {
  const goals = [run('Halve', 21.1, sunday(20)), run('Marathon', 42.2, sunday(30))];

  it('goes on to the longest race, and to the next one without the consent', () => {
    expect(programRunBuild(goals, undefined, TODAY)).toEqual({ raceDate: sunday(20), stepWeeks: 1, peakMinutes: 120 });
    const build = programRunBuild(goals, undefined, TODAY, undefined, true);
    expect(build).toMatchObject({ raceDate: sunday(30), peakMinutes: 180 });
    expect(build!.races!.map((r) => r.date)).toEqual([sunday(20), sunday(30)]);
    expect(readRunBuild(build)).toEqual(build);
  });

  it('drops a damaged race from a stored plan', () => {
    const build = programRunBuild(goals, undefined, TODAY, undefined, true)!;
    const read = readRunBuild({ ...build, races: [build.races![0], { date: 'soon' }, null] } as never);
    expect(read!.races ?? []).not.toContainEqual({ date: 'soon' });
  });
});

describe('after a race', () => {
  const race = sunday(16);
  const marathon = [run('a', 42.2, race)];
  const long = (day: number, durationMinutes: number) => ({ templateId: 'tpl_long_run', type: 'run', completedDate: addDays(race, day), durationMinutes });
  const ran = { templateId: 'tpl_race', type: 'run', completedDate: race, durationMinutes: 250 };
  const before = [long(-14, 180), long(-7, 45), ran, long(7, 45)];
  const at = (day: number, logs = before, goals: TrainingGoal[] = marathon) => {
    const now = addDays(race, day);
    return raceReturnOn(now, raceReturns(goals, logs, now), now);
  };

  it('a marathon asks for 14 days, and for 10 without the consent; other distances stay the same', () => {
    expect([true, false].map((careful) => raceRecoveryDays(run('a', 42.2, race), careful))).toEqual([14, 10]);
    expect([true, false].map((careful) => raceRecoveryDays(run('a', 21.1, race), careful))).toEqual([6, 6]);
  });

  it('the long run comes back in steps from the one before the taper', () => {
    const second = [...before, long(21, 90)];
    const third = [...second, long(28, 135)];
    expect(at(14)).toBeUndefined();
    expect(at(21)).toEqual({ minutes: 90, lifts: true, holds: true });
    expect(at(28, second)).toEqual({ minutes: 135, lifts: true, holds: true });
    expect(at(35, third)).toEqual({ minutes: 180, lifts: true, holds: false });
    // After four weeks the ordinary limit is enough, and after eight nothing holds.
    expect(at(43, third)).toMatchObject({ lifts: false, holds: false });
    expect(at(71)).toBeUndefined();
  });

  it('the first step is never below a long run you did while you recovered', () => {
    expect(at(21, [long(-14, 75), ran, long(7, 45)])).toMatchObject({ minutes: 45 });
    expect(at(21, [long(-14, 75), ran])).toMatchObject({ minutes: 40 });
  });

  it('a run far shorter than its step is no step, and somebody who stood still stays at half', () => {
    const short = [21, 28, 35].map((day) => long(day, 20));
    for (const day of [28, 35, 42]) {
      expect(at(day, [...before, ...short]), `day ${day}`).toMatchObject({ minutes: 90, holds: true });
      expect(at(day), `day ${day}`).toMatchObject({ minutes: 90, holds: true });
    }
  });

  it('counts only a race you ran of a half marathon or longer, also when its goal is archived', () => {
    expect(at(21, before.filter((l) => l !== ran))).toBeUndefined();
    expect(at(21, before.map((l) => (l === ran ? { ...ran, type: 'strength' } : l)))).toBeUndefined();
    expect(at(21, before, [run('a', 10, race)])).toBeUndefined();
    expect(at(21, before, [{ ...marathon[0], status: 'archived' }])).toMatchObject({ minutes: 90 });
    expect(at(7, before, [run('a', 21.1, race)])).toMatchObject({ minutes: 90 });
  });

  it('a race logged as a long run is neither the measure nor a step', () => {
    const goals = [...marathon, run('b', 10, addDays(race, 21))];
    expect(raceReturns(goals, [...before, long(0, 250), long(21, 90)], addDays(race, 25))).toEqual([{ date: race, recoveryDays: 14, minutes: 180, done: 0, least: 45 }]);
  });

  it('in the plan: never above its step, also with a long run of the last 30 days, and only inside the scope', () => {
    const goals = [run('b', 42.2, sunday(36))];
    const program = { id: 'p', name: 'P', startDate: TODAY, phases: layoutPhasesForGoal(TODAY, addDays(TODAY, 7 * 40), { [PHASE_BASE]: 4, [PHASE_BUILD]: 32 })!, runBuild: programRunBuild(goals, undefined, addDays(race, 21), undefined, true) } as Program;
    const template = templates.find((t) => t.id === 'tpl_long_run')!;
    const minutes = (day: number, logs: typeof before, consent: boolean) => {
      const now = addDays(race, day);
      setRecentSessionMaxima(recentSessionMaxima(logs, now, new Set([race])));
      return withDurationScope({ raceReturns: consent ? raceReturns(marathon, logs, now) : [] }, () => resolveEffectiveFullDuration(template, now, program));
    };
    const still = [long(-14, 180), ran];
    expect(minutes(21, still, false)).toBeGreaterThan(90);
    for (const day of [21, 28, 42]) expect(minutes(day, still, true), `day ${day}`).toBeLessThanOrEqual(90);
    const recent = [long(-21, 180), long(-7, 126), ran];
    expect(minutes(21, recent, false)).toBeGreaterThan(90);
    expect(minutes(21, recent, true)).toBe(90);
    // The scope is gone again after the preview.
    expect(minutes(21, recent, false)).toBeGreaterThan(90);
  });

  it('many races in a row stay quick to count', () => {
    const goals = Array.from({ length: 12 }, (_, i) => run(`r${i}`, 10, sunday(8 + 2 * i), { priority: 'top' }));
    const program = { id: 'p', name: 'P', startDate: TODAY, phases: layoutPhasesForGoal(TODAY, addDays(TODAY, 7 * 40), { [PHASE_BASE]: 4, [PHASE_BUILD]: 32 })!, runBuild: programRunBuild(goals, undefined, TODAY, undefined, true) } as Program;
    const long = templates.find((t) => t.id === 'tpl_long_run')!;
    const started = performance.now();
    for (let w = 1; w <= 32; w++) resolveEffectiveFullDuration(long, sunday(w), program);
    // Without remembering the weeks one length took seconds.
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it('shows the steps ahead as the plan has them', () => {
    const now = addDays(race, 15);
    const returns = raceReturns(marathon, before, now);
    expect([21, 28, 35].map((day) => raceReturnOn(addDays(race, day), returns, now)?.minutes)).toEqual([90, 135, 180]);
  });

  it('short strength around a race teaches nothing about its length', () => {
    const goals = [run('a', 42.2, race, { priority: 'top' })];
    expect([-19, -18, 0, 14, 15].map((day) => aroundRaceDay(addDays(race, day), goals))).toEqual([false, true, true, true, false]);
    expect(aroundRaceDay(race, [{ ...goals[0], status: 'archived' }])).toBe(false);
  });
});

describe('the offer to a plan from before it', () => {
  const program = { id: 'p', name: 'P', startDate: TODAY, phases: layoutPhasesForGoal(TODAY, addDays(TODAY, 7 * 40), { [PHASE_BASE]: 4, [PHASE_BUILD]: 32 })! } as Program;
  const facts = (goals: TrainingGoal[], settings: object = {}) => ({ settings, goals, milestones: [], today: TODAY, logs: [], templates, program, sessions: [], planned: [] });

  it('says only what really changes, and nothing after Akkoord', () => {
    const goals = [run('Halve', 21.1, sunday(20)), run('Marathon', 42.2, sunday(30))];
    const lines = raceBuildUpOffer(facts(goals));
    expect(lines).toContain('Je lange loop groeit door naar Marathon, ook met een kortere wedstrijd ervoor.');
    expect(lines).toContain('Na Marathon herstel je 14 dagen in plaats van 10: alleen rustig lopen, een korte lange loop en hooguit korte beentraining.');
    const [advice] = planUpdateAdvice({ ...facts(goals), responded: () => false });
    expect(advice).toMatchObject({ id: 'race-build-up', title: 'Je wedstrijden passen beter bij elkaar', planUpdate: 'races' });
    expect(`${advice.brief} ${advice.effect} ${advice.why}`).not.toMatch(/[\u2013\u2014]/);
    // The lines of the proposal come from the planning run.
    expect(planUpdateProposal('races', facts(goals)).notes).toEqual([]);
    expect(planUpdateAdvice({ ...facts(goals, AGREED), responded: () => false })).toEqual([]);
    expect(planUpdateAdvice({ ...facts(goals), responded: () => true })).toEqual([]);
  });

  it('says nothing of a growing long run with the calm build-up, which does not grow', () => {
    const goals = [run('Halve', 21.1, sunday(20)), run('Marathon', 42.2, sunday(30))];
    expect(raceBuildUpOffer(facts(goals, { longRunGrowth: 'wave' })).join(' ')).not.toContain('groeit door');
  });

  it('names the leg training only when a leg training gets shorter', () => {
    const goals = [run('Marathon', 42.2, sunday(8), { priority: 'top' })];
    const legs = templates.find((t) => t.id === 'tpl_lower_a')!;
    const row = (day: number) => ({ id: `s${day}`, templateId: legs.id, scheduledDate: addDays(sunday(8), day), weekStartDate: '', status: 'planned', order: 0 }) as never;
    expect(raceBuildUpOffer(facts(goals)).join(' ')).toMatch(/, met een kortere lange loop/);
    expect(raceBuildUpOffer({ ...facts(goals), sessions: [row(-16), row(30)] }).join(' ')).toMatch(/, met korte beentraining|en korte beentraining/);
  });

  it('speaks of one race with one race, and stays away when nothing changes', () => {
    const [advice] = planUpdateAdvice({ ...facts([run('Marathon', 42.2, sunday(30), { priority: 'top' })]), responded: () => false });
    expect(advice.title).toBe('Je opbouw past beter bij je wedstrijd');
    expect(raceBuildUpOffer(facts([run('Tien', 10, sunday(20), { priority: 'voortop' })]))).toEqual([]);
    expect(raceBuildUpOffer(facts([]))).toEqual([]);
    expect(raceBuildUpOffer(facts([run('Oud', 42.2, '2026-10-04')]))).toEqual([]);
  });
});
