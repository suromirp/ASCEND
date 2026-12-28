import { describe, expect, it } from 'vitest';
import type { SessionLog, SessionTemplate } from '../../models/training';
import type { RouteTarget } from '../../models/route';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { DEFAULT_PACE_SEC_KM, hillRepeatsFor, isTrekDay, walkShortText, resolveRouteStyle, roundStart, routeTarget, searchesOnOpen, targetText, walkKind, wantsRoute, wantsRouteAt } from './routeTarget';
import { climbHikes } from '../../test/fixtures/climbLogs';
import { progressionTarget } from '../planning/programProgression';
import { resolveEffectiveFullDuration } from '../planning/substitutions';
import { askedRunMinutes, flatMeters } from './planner/runTime';
import { templateSport } from '../history/sports';
import { addDays } from '../../utils/dates';

const { templates } = buildDefaultProgramData();
const byId = (id: string) => templates.find((t) => t.id === id) as SessionTemplate;
const easy = byId('tpl_easy_run');

// A made-up run on a made-up day.
const run = (date: string, km: number, minutes: number): SessionLog => ({
  id: `log_${date}`, templateId: 'tpl_easy_run', completedDate: date, type: 'cardio', variant: 'full', durationMinutes: minutes,
  cardioData: { modality: 'running', durationMinutes: minutes, distanceKm: km },
} as unknown as SessionLog);

describe('routeTarget', () => {
  it('without runs and without a test: the duration at a calm standard pace, to half a kilometre', () => {
    const t = routeTarget({ template: easy, date: '2026-11-12' });
    expect(t).toEqual({ distanceKm: Math.round(((35 * 60) / DEFAULT_PACE_SEC_KM) * 2) / 2, ascentM: 0, overLimit: 0.03, run: { paceSecKm: DEFAULT_PACE_SEC_KM, flatKm: (35 * 60) / DEFAULT_PACE_SEC_KM, minutes: 35 } });
    expect(t.distanceKm).toBe(5.5);
  });

  it('calculates with the real pace of your last runs, and otherwise with the pace from your test', () => {
    // 5:00 per km
    const logs = [run('2026-11-05', 7, 35)];
    expect(routeTarget({ template: easy, date: '2026-11-12', logs }).distanceKm).toBe(7);
    expect(routeTarget({ template: easy, date: '2026-11-12', testPace: { fast: 330, slow: 370 } }).distanceKm).toBe(6);
    // Your own runs go before the test.
    expect(routeTarget({ template: easy, date: '2026-11-12', logs, testPace: { fast: 330, slow: 370 } }).distanceKm).toBe(7);
  });

  it('the pace is the median of the last runs, not the midpoint of fastest and slowest', () => {
    // 6:20, 7:45 and 8:30 per km, 6 km each.
    const three = [run('2026-11-01', 6, 38), run('2026-11-03', 6, 46.5), run('2026-11-05', 6, 51)];
    const pace = (logs: SessionLog[], testPace?: { fast: number; slow: number }) => routeTarget({ template: easy, date: '2026-11-12', logs, ...(testPace ? { testPace } : {}) }).run?.paceSecKm;
    expect(pace(three)).toBeCloseTo(465, 5);
    const long = { ...easy, id: 'tpl_easy_run', durationVariants: { ...easy.durationVariants, full: 75 } } as SessionTemplate;
    expect(routeTarget({ template: long, date: '2026-11-12', logs: three }).distanceKm).toBe(9.5);
    // Two runs: the mean; none: the test, then the default.
    expect(pace(three.slice(0, 2))).toBeCloseTo(422.5, 5);
    expect(pace([], { fast: 330, slow: 370 })).toBe(350);
    expect(pace([])).toBe(DEFAULT_PACE_SEC_KM);
  });

  it('a distance and elevation gain on the training itself go first', () => {
    const long = { ...easy, id: 'tpl_x', outdoorTarget: { targetDistanceKm: 14, targetElevationM: 300 } };
    expect(routeTarget({ template: long, date: '2026-11-12' })).toEqual({ distanceKm: 14, ascentM: 300, hillRepeats: false, overLimit: 0.03, run: { paceSecKm: DEFAULT_PACE_SEC_KM } });
  });

  it('a hill training without a number asks about three metres of climbing per minute', () => {
    const hills = { ...easy, id: 'tpl_y', roles: ['hills'] } as SessionTemplate;
    expect(routeTarget({ template: hills, date: '2026-11-12' }).ascentM).toBe(110);
  });

  it('stays between 2 and 40 km', () => {
    expect(routeTarget({ template: { ...easy, cardioTarget: { targetDistanceKm: 0.4 } }, date: '2026-11-12' }).distanceKm).toBe(2);
    expect(routeTarget({ template: { ...easy, cardioTarget: { targetDistanceKm: 80 } }, date: '2026-11-12' }).distanceKm).toBe(40);
  });
});

describe('a race is its own distance', () => {
  const race = byId('tpl_race');
  it('with the distance of the race goal the loop is that long, whatever the minutes of the template give', () => {
    // 60 minutes at the standard pace would give about 9 km.
    expect(routeTarget({ template: race, date: '2027-03-13' }).distanceKm).toBeLessThan(10);
    const t = routeTarget({ template: race, date: '2027-03-13', raceKm: 10 });
    expect(t.distanceKm).toBe(10);
    expect(t.run?.minutes).toBeUndefined();
    expect(routeTarget({ template: race, date: '2027-03-13', raceKm: 21.1 }).distanceKm).toBe(21);
  });
  it('another training never reads it, and a broken number does not count', () => {
    expect(routeTarget({ template: easy, date: '2026-11-12', raceKm: 10 })).toEqual(routeTarget({ template: easy, date: '2026-11-12' }));
    expect(routeTarget({ template: race, date: '2027-03-13', raceKm: 0 })).toEqual(routeTarget({ template: race, date: '2027-03-13' }));
  });
});

describe('wantsRoute, roundStart, resolveRouteStyle, targetText', () => {
  it('only a run training gets a route', () => {
    expect(wantsRoute(easy)).toBe(true);
    expect(wantsRoute(templates.find((t) => t.type === 'strength'))).toBe(false);
    expect(wantsRoute(undefined)).toBe(false);
  });

  it('the start point goes out the door rounded to two decimals', () => {
    expect(roundStart({ lat: 52.123456, lon: 5.654321 })).toEqual({ lat: 52.12, lon: 5.65 });
  });

  it('Avontuurlijk is the advice; something unknown too', () => {
    expect(resolveRouteStyle(undefined)).toBe('adventure');
    expect(resolveRouteStyle('simple')).toBe('simple');
    expect(resolveRouteStyle('onzin')).toBe('adventure');
  });

  it('says the training in words', () => {
    expect(targetText({ distanceKm: 9, ascentM: 300 })).toBe('9 km, 300 hoogtemeters');
    expect(targetText({ distanceKm: 5.5, ascentM: 0 })).toBe('5,5 km');
  });
});

describe('wantsRouteAt: a route only outdoors and on foot', () => {
  it('Loopband: no route; Buiten: a route', () => {
    expect(wantsRouteAt(easy, 'run_treadmill')).toBe(false);
    expect(wantsRouteAt(easy, 'run_outdoor')).toBe(true);
    expect(wantsRouteAt(easy, 'run_walk')).toBe(true);
  });
  it('indoors and on the bike: no walking loop', () => {
    expect(wantsRouteAt(easy, 'bike_indoor')).toBe(false);
    expect(wantsRouteAt(easy, 'bike_outdoor')).toBe(false);
  });
  it('without a choice or with a key the training does not know: the training itself, as before', () => {
    expect(wantsRouteAt(easy, undefined)).toBe(true);
    expect(wantsRouteAt(easy, 'bestaat_niet')).toBe(true);
  });
  it('strength never gets a loop; a walk outdoors does (Routes voor wandelen, step 2)', () => {
    expect(wantsRouteAt(byId('tpl_upper_a'), 'run_outdoor')).toBe(false);
    expect(wantsRouteAt(byId('tpl_ruck_walk'), 'loaded_hike')).toBe(true);
  });
});

// Routes for walking.

const { program } = buildDefaultProgramData();
// The target without rates (tested apart) and without the loop shape (routeLoopForm.test.ts).
const noRates = ({ rates: _rates, hillRepeats: _repeats, ...rest }: RouteTarget) => rest;

// Every day of the programme and the week after.
const programDays = (): string[] => {
  const weeks = program.phases.reduce((n, p) => n + p.weekCount, 0) + 1;
  return Array.from({ length: weeks * 7 }, (_, i) => addDays(program.startDate, i));
};

// The date of week `week` of phase `phaseId` (Saturday).
const dayIn = (phaseId: string, week: number): string => {
  let start = program.startDate;
  for (const p of program.phases) {
    if (p.id === phaseId) return addDays(start, (week - 1) * 7 + 5);
    start = addDays(start, p.weekCount * 7);
  }
  throw new Error(phaseId);
};

describe('run templates on every day of the programme', () => {
  const runs = templates.filter((t) => t.type !== 'strength' && templateSport(t) === 'running');
  it('there are run templates, and none of them is a walking training', () => {
    expect(runs.length).toBeGreaterThan(8);
    for (const t of runs) expect(walkKind(t)).toBeUndefined();
  });
  it('every day of the programme, without runs, with your last runs and with a test: the minutes Week shows', () => {
    const logs = [run('2026-11-05', 7, 35)];
    for (const template of runs) {
      for (const date of programDays()) {
        for (const extra of [{}, { logs }, { testPace: { fast: 330, slow: 370 } }]) {
          // With a body weight and choices too: a run does not read them.
          const now = routeTarget({ template, date, program, ...extra, bodyKg: 75, walkPace: 'norm', walkClash: 'ascent' });
          expect(now).toStrictEqual(routeTarget({ template, date, program, ...extra }));
          expect(now.overLimit).toBe(0.03);
          expect(askedRunMinutes(now)).toBe(Math.round(resolveEffectiveFullDuration(template, date, program)));
          // The rounded distance and the asked climb together take those minutes, to the half kilometre of the rounding.
          const flat = flatMeters({ distanceM: now.distanceKm * 1000, ascentM: now.ascentM }) / 1000;
          expect(Math.abs(flat - (now.run?.flatKm ?? 0))).toBeLessThanOrEqual(0.25 + 1e-9);
          if (now.ascentM >= 20) expect(now.hillRepeats).toBe(hillRepeatsFor(template));
          else expect(now.hillRepeats).toBeUndefined();
        }
      }
    }
  });
});

describe('walking templates per phase', () => {
  const mountain = byId('tpl_mountain_hike');
  const dayOne = byId('tpl_hike_day_one');
  const ruck = byId('tpl_ruck_walk');
  const climb = byId('tpl_bergconditie');
  const recovery = byId('tpl_herstel');
  const target = (template: SessionTemplate, date: string) => routeTarget({ template, date, program });

  it('five walking templates get a loop, Trap af does not', () => {
    for (const t of [mountain, dayOne, ruck, climb]) expect(walkKind(t)).toBe('walk');
    expect(walkKind(recovery)).toBe('recovery');
    for (const t of [mountain, dayOne, ruck, climb, recovery]) expect(wantsRoute(t)).toBe(true);
    const stairs = byId('tpl_stairs_down');
    expect(walkKind(stairs)).toBeUndefined();
    expect(wantsRoute(stairs)).toBe(false);
    // A stored stair descent from before the role: the roles of its id.
    expect(wantsRoute({ ...stairs, roles: [] })).toBe(false);
    // A recovery without the recovery walk choice (your own template) is no walk.
    expect(wantsRoute({ ...recovery, id: 'tpl_eigen_herstel' })).toBe(false);
  });

  it('Basis and Opbouw: the numbers of the template; the mountain trek of 3 hours with 500 m becomes 375 m and 8 km', () => {
    for (const phase of ['phase_1', 'phase_2']) {
      expect(target(mountain, dayIn(phase, 1))).toMatchObject({ distanceKm: 8, ascentM: 375, askedAscentM: 500, minutes: 180 });
      expect(noRates(target(recovery, dayIn(phase, 1)))).toStrictEqual({ distanceKm: 3, ascentM: 0, minutes: 45 });
    }
    expect(noRates(target(ruck, dayIn('phase_1', 1)))).toStrictEqual({ distanceKm: 4, ascentM: 0, minutes: 60, packKg: 5 });
    expect(noRates(target(climb, dayIn('phase_1', 1)))).toStrictEqual({ distanceKm: 2, ascentM: 90, minutes: 45, askedAscentM: 400 });
  });

  it('Bergcapaciteit and Expeditieklaar: the step of the ladder, with the backpack of the week', () => {
    expect(noRates(target(mountain, dayIn('phase_3', 1)))).toStrictEqual({ distanceKm: 5.5, ascentM: 250, minutes: 120, packKg: 11, askedAscentM: 400 });
    expect(noRates(target(mountain, dayIn('phase_4', 1)))).toStrictEqual({ distanceKm: 10.5, ascentM: 500, minutes: 240, packKg: 13, askedAscentM: 800 });
    expect(noRates(target(dayOne, dayIn('phase_4', 1)))).toStrictEqual({ distanceKm: 6.5, ascentM: 310, minutes: 150, packKg: 13, askedAscentM: 500 });
    expect(noRates(target(ruck, dayIn('phase_4', 1)))).toStrictEqual({ distanceKm: 5, ascentM: 0, minutes: 74, packKg: 13 });
  });

  it('every day: the duration is that of the step, and never more elevation gain than asked', () => {
    for (const template of [mountain, dayOne, ruck, climb, recovery]) {
      for (const date of programDays()) {
        const t = target(template, date);
        const step = progressionTarget(template, program, date);
        expect(t.minutes).toBe(step?.minutes ?? template.durationVariants.full);
        expect(t.ascentM).toBeLessThanOrEqual(t.askedAscentM ?? 0);
        expect(t.distanceKm).toBeGreaterThanOrEqual(2);
        for (const n of [t.distanceKm, t.ascentM, t.minutes!]) expect(Number.isFinite(n)).toBe(true);
      }
    }
  });

  it('elevation gain first keeps what the training asks; the walking norm and your own pace as a choice', () => {
    const date = dayIn('phase_1', 1);
    expect(routeTarget({ template: mountain, date, program, walkClash: 'ascent' })).toMatchObject({ ascentM: 500, askedAscentM: 500, minutes: 180 });
    const pace = { climbs: 8, trips: 4, upMph: 450, upSlow: 400, upFast: 500, descents: 5, downMph: 700, packKg: 6, gradeLow: 9, gradeHigh: 12, lastDate: '2026-10-01' };
    expect(routeTarget({ template: mountain, date, program, climb: { state: 'enough', pace } }).ascentM).toBe(500);
    expect(routeTarget({ template: mountain, date, program, climb: { state: 'enough', pace }, walkPace: 'norm' }).ascentM).toBe(375);
  });

  it('treadmill and indoors: no route', () => {
    expect(wantsRouteAt(mountain, 'mountain_hike_treadmill_stairs')).toBe(false);
    expect(wantsRouteAt(mountain, 'mountain_hike_outdoor')).toBe(true);
    expect(wantsRouteAt(ruck, 'incline_treadmill')).toBe(false);
    expect(wantsRouteAt(climb, 'stairmaster')).toBe(false);
    expect(wantsRouteAt(climb, 'bike_easy_friday')).toBe(false);
    expect(wantsRouteAt(climb, 'hill_hike')).toBe(true);
    expect(wantsRouteAt(recovery, 'rest')).toBe(false);
    expect(wantsRouteAt(recovery, 'gentle_mobility')).toBe(false);
    expect(wantsRouteAt(recovery, 'very_easy_bike')).toBe(false);
    expect(wantsRouteAt(recovery, 'recovery_walk')).toBe(true);
  });

  it('a recovery walk searches only after a tap; the rest as the Route zoeken setting says', () => {
    expect(searchesOnOpen(recovery)).toBe(false);
    expect(searchesOnOpen(recovery, { minutes: 45 }, 'onzin')).toBe(false);
    expect(searchesOnOpen(recovery, { minutes: 45 }, 'withRecovery')).toBe(true);
    for (const t of [mountain, dayOne, ruck, climb, easy]) expect(searchesOnOpen(t, routeTarget({ template: t, date: dayIn('phase_1', 1), program }))).toBe(true);
  });

  it('a walk over 3 hours does not search by itself, up to and including 180 minutes it does; a run does not know that limit', () => {
    expect(searchesOnOpen(mountain, { minutes: 180 })).toBe(true);
    expect(searchesOnOpen(mountain, { minutes: 181 })).toBe(false);
    expect(searchesOnOpen(mountain, { minutes: Number.NaN })).toBe(false);
    expect(searchesOnOpen(mountain, target(mountain, dayIn('phase_4', 1)))).toBe(false);
    expect(searchesOnOpen(easy, { minutes: 240 })).toBe(true);
  });

  it('a day of a trek in your planning is a trek day; the days around it are not', () => {
    const trek = [{ id: 'l1', kind: 'trek' as const, startDate: '2027-06-10', endDate: '2027-06-14' }];
    expect(isTrekDay(trek, '2027-06-10')).toBe(true);
    expect(isTrekDay(trek, '2027-06-14')).toBe(true);
    expect(isTrekDay(trek, '2027-06-15')).toBe(false);
    expect(isTrekDay([{ ...trek[0], kind: 'free_days' }], '2027-06-12')).toBe(false);
    expect(isTrekDay(undefined, '2027-06-12')).toBe(false);
  });

  it('a short walk gets no lower limit of 2 km, but one of 1 km', () => {
    const short = { ...recovery, durationVariants: { full: 20 } };
    expect(routeTarget({ template: short, date: dayIn('phase_1', 1) }).distanceKm).toBe(1.5);
    expect(routeTarget({ template: { ...recovery, durationVariants: { full: 5 } }, date: dayIn('phase_1', 1) }).distanceKm).toBe(1);
    // A run on time has the same floor; a run that asks a distance keeps 2 km.
    expect(routeTarget({ template: { ...easy, durationVariants: { full: 5 } }, date: dayIn('phase_1', 1) }).distanceKm).toBe(1);
  });

  it('targetText says the duration and what the training asks, not what fits in the duration', () => {
    const t = target(mountain, dayIn('phase_1', 1));
    expect(t.ascentM).toBe(375);
    expect(targetText(t)).toBe('3 uur met 500 hoogtemeters en 6 kg rugzak');
    expect(targetText({ ...t, packKg: undefined })).toBe('3 uur met 500 hoogtemeters');
    expect(targetText(target(ruck, dayIn('phase_1', 1)))).toBe('1 uur met 5 kg rugzak');
    expect(targetText(target(recovery, dayIn('phase_1', 1)))).toBe('45 minuten');
    expect(walkShortText(t)).toBe('3 uur, ongeveer 8 km');
    expect(walkShortText({ distanceKm: 8, ascentM: 0 })).toBeUndefined();
    // The pace comes along: the walking norm without rucksack.
    expect(t.rates).toMatchObject({ basis: 'norm', upMph: 300, downMph: 500, flatKmh: 4 });
  });

  it('the backpack carries through routeTarget, only with an own climbing pace and your body weight', () => {
    // Measured with 2 kg on your climbs; the training asks 14 kg.
    const heavy = { ...mountain, outdoorTarget: { targetElevationM: 500, backpackWeightKg: 14 } };
    const date = dayIn('phase_1', 1);
    const logs = climbHikes(2);
    const without = routeTarget({ template: heavy, date, logs });
    const withBody = routeTarget({ template: heavy, date, logs, bodyKg: 75 });
    expect(noRates(without)).toStrictEqual({ distanceKm: 8.5, ascentM: 500, minutes: 180, packKg: 14, askedAscentM: 500 });
    expect(noRates(withBody)).toStrictEqual({ distanceKm: 8, ascentM: 500, minutes: 180, packKg: 14, askedAscentM: 500 });
    expect(withBody.distanceKm).toBeLessThan(without.distanceKm);
    // Without own climbing pace body weight does nothing: the norm ignores the rucksack.
    expect(routeTarget({ template: heavy, date, bodyKg: 75 })).toStrictEqual(routeTarget({ template: heavy, date }));
    // Not with the walking norm choice either.
    expect(routeTarget({ template: heavy, date, logs, bodyKg: 75, walkPace: 'norm' })).toStrictEqual(routeTarget({ template: heavy, date }));
  });
});
