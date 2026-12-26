// The race around midnight is in raceDay.midnight.test.ts, which needs a time zone of its own.
import { racePrepText } from '../../text/racePrep';
import { describe, expect, it } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { ladderText } from '../../text/ladder';
import type { WeatherForecast, WeatherHour } from '../../models/weather';
import { RACE_DAY_TEXT, RACE_START_HOUR, isTenKmGoal, looseRunOn, raceDayForApp, raceDayMoment, raceDayOn, raceDayView, raceLogFor, raceTimeOf, type RaceDayAppInput } from './raceDay';

// A Saturday.
const RACE = '2027-03-06';

function goal(over: Partial<{ km: number; target: number; date: string; status: TrainingGoal['status']; kind: TrainingGoal['kind'] }> = {}): TrainingGoal {
  const km = over.km ?? 10;
  return {
    id: 'g_race', name: 'Stadsloop 10 km', status: over.status ?? 'active', targetDate: over.date ?? RACE, kind: over.kind ?? 'run_race',
    requirements: [
      { kind: 'distance', discipline: 'running', target: { amount: km, unit: 'km' } },
      ...(over.target ? [{ kind: 'targetTime' as const, discipline: 'running' as const, target: { amount: over.target, unit: 'min' as const } }] : []),
    ],
    createdAt: '2026-09-17', updatedAt: '2026-09-17',
  } as TrainingGoal;
}

function hour(time: string, tempC: number): WeatherHour {
  return { time, tempC, feelsC: tempC - 2, precipMm: 0, precipProb: 10, windKmh: 10, gustKmh: 18, code: 1 };
}
const forecast: WeatherForecast = {
  fetchedAt: '2027-03-04T07:00:00.000Z',
  place: { name: 'Thuis', lat: 52.1, lon: 5.1 },
  hours: [hour(`${RACE}T09:00`, 7), hour(`${RACE}T10:00`, 8), hour(`${RACE}T11:00`, 9)],
  days: [{ date: RACE, sunrise: `${RACE}T06:55`, sunset: `${RACE}T19:05` }],
};

const log = (over: Partial<SessionLog> = {}): SessionLog => ({
  id: 'l_race', plannedSessionId: 'p_race', templateId: 'tpl_race', type: 'cardio', completedDate: RACE, completedAt: `${RACE}T10:52:00.000Z`,
  variant: 'full', durationMinutes: 49, rpe: 9, source: 'import',
  cardioData: { durationMinutes: 49, distanceKm: 10.05, source: 'import' },
  ...over,
} as SessionLog);
const planned: PlannedSession[] = [{ id: 'p_race', templateId: 'tpl_race', scheduledDate: RACE, weekStartDate: '2027-03-01', status: 'planned', order: 0 } as PlannedSession];

const allText = (v: ReturnType<typeof raceDayView>) => [v.row.title, v.row.line, v.sheet.line, ...v.sheet.sections.flatMap((s) => [s.label, ...s.lines])].join('\n');

describe('when the sheet is there', () => {
  it('race today', () => {
    const m = raceDayMoment([goal({ target: 50 })], RACE);
    expect(m?.phase).toBe('today');
    expect(raceDayView({ moment: m!, forecast }).row.line).toBe('Vandaag · weer, inlopen en je tempo');
  });

  it('race tomorrow', () => {
    const m = raceDayMoment([goal({ target: 50 })], '2027-03-05');
    expect(m?.phase).toBe('before');
    expect(raceDayView({ moment: m! }).row.line).toBe('Morgen · weer, inlopen en je tempo');
  });

  it('over 7 days yes, over 8 days nothing', () => {
    expect(raceDayMoment([goal()], '2027-02-27')?.days).toBe(7);
    expect(raceDayMoment([goal()], '2027-02-26')).toBeUndefined();
  });

  it('the day after a review when the goal is already closed, two days after nothing', () => {
    expect(raceDayMoment([goal({ status: 'completed' })], '2027-03-07')?.phase).toBe('after');
    expect(raceDayMoment([goal()], '2027-03-08')).toBeUndefined();
  });

  it('when the goal waits for closing, the row Afsluiten is in that place: never two rows', () => {
    expect(raceDayMoment([goal()], '2027-03-07')).toBeUndefined();
  });

  it('already closed with the sheet: the day after no review, the result is on Ascend', () => {
    const closed = { ...goal({ status: 'completed' }), closing: { outcome: 'done', minutes: 49, next: 'later', closedAt: '2027-03-06T12:00:00.000Z' } } as TrainingGoal;
    expect(raceDayMoment([closed], '2027-03-07')).toBeUndefined();
  });

  it('a goal that is not 10 km: nothing', () => {
    expect(raceDayMoment([goal({ km: 5 })], RACE)).toBeUndefined();
    expect(raceDayMoment([goal({ km: 21.1 })], RACE)).toBeUndefined();
    expect(raceDayMoment([goal({ kind: 'trek_hut' })], RACE)).toBeUndefined();
    expect(isTenKmGoal(goal({ km: 10 }))).toBe(true);
  });

  it('an archived goal: nothing', () => {
    expect(raceDayMoment([goal({ status: 'archived' })], RACE)).toBeUndefined();
  });

  it('the title is the name of the goal; the name of the kind or no name becomes Je 10 km', () => {
    const named = (name: string) => raceDayView({ moment: raceDayMoment([{ ...goal(), name } as TrainingGoal], RACE)! }).sheet.title;
    expect(named('Stadsloop 10 km')).toBe('Stadsloop 10 km');
    expect(named('Hardloopwedstrijd')).toBe('Je 10 km');
    expect(named('  ')).toBe('Je 10 km');
  });

  it('the setting is on by default', () => {
    expect(raceDayOn(undefined)).toBe(true);
    expect(raceDayOn({})).toBe(true);
    expect(raceDayOn({ raceDay: false })).toBe(false);
  });
});

describe('the sheet before the race', () => {
  it('the texts for an example race', () => {
    const v = raceDayView({ moment: raceDayMoment([goal({ target: 50 })], '2027-03-03')!, expectedMinutes: 51.5, forecast });
    expect(v.sheet.line).toBe('Over 3 dagen, zaterdag 6 maart');
    expect(v.sheet.sections.map((s) => s.label)).toEqual(['Start', 'Weer thuis rond 10:00', 'Inlopen', 'Tempo per km']);
    expect(v.sheet.sections[0].lines).toEqual(['10 km. Gerekend met een start om 10:00.']);
    expect(v.sheet.sections[1].lines[0]).toMatch(/^8 graden/);
    expect(v.sheet.sections[2].lines).toEqual([
      '10 tot 15 minuten rustig joggen.',
      'Daarna 3 tot 4 versnellingen van 15 seconden.',
      'Begin rond 09:35, klaar 5 tot 10 minuten voor de start.',
    ]);
    expect(v.sheet.sections[3].lines).toEqual([
      'Doeltijd 50:00: 5:00 per km.',
      'Verwacht 51:30: ongeveer 5:10 per km.',
      racePrepText.startCalmer,
    ]);
  });

  it('starts at the goal pace, unless the goal time is too fast for the last test', () => {
    const last = (target: number, expectedMinutes?: number, today = '2027-03-03') =>
      raceDayView({ moment: raceDayMoment([goal({ target })], today)!, expectedMinutes }).sheet.sections.find((s) => s.label === 'Tempo per km')!.lines.at(-1);
    const atGoal = 'Loop de eerste kilometer niet sneller dan je doeltempo.';
    expect(last(50)).toBe(atGoal);
    expect(last(50, 48)).toBe(atGoal);
    expect(last(50, 50.5)).toBe(atGoal);
    expect(last(50, 56)).toBe(racePrepText.startCalmer);
    // On the day itself nothing is left to gain.
    expect(last(50, 56, RACE)).toBe(racePrepText.startCalmer);
  });

  it('somebody who still builds up from walking and jogging saves the legs and may walk', () => {
    const v = raceDayView({ moment: raceDayMoment([goal()], '2027-03-03')!, gentle: true });
    expect(v.sheet.sections.map((s) => s.label)).toEqual(['Start', 'Weer thuis rond 10:00', 'Inlopen', 'Onderweg', 'Tempo per km']);
    expect(v.sheet.sections[2].lines).toEqual([...ladderText.raceDay.warmup, 'Begin rond 09:45, klaar 5 tot 10 minuten voor de start.']);
    expect(allText(v)).not.toMatch(/10 tot 15 minuten|versnellingen van/);
    expect(v.sheet.sections[3].lines).toEqual([ladderText.raceDay.walk]);
  });

  it('without goal time: one line, the expected time stays', () => {
    const v = raceDayView({ moment: raceDayMoment([goal()], RACE)!, expectedMinutes: 52 });
    const pace = v.sheet.sections.find((s) => s.label === 'Tempo per km')!;
    expect(pace.lines[0]).toBe(RACE_DAY_TEXT.noTarget);
    expect(pace.lines[1]).toBe('Verwacht 52:00: ongeveer 5:10 per km.');
  });

  it('without goal time and without test: no line about the first kilometre', () => {
    const v = raceDayView({ moment: raceDayMoment([goal()], RACE)! });
    expect(v.sheet.sections.find((s) => s.label === 'Tempo per km')!.lines).toEqual([RACE_DAY_TEXT.noTarget, RACE_DAY_TEXT.noExpected]);
  });

  it('no weather (offline): one honest line, no empty box', () => {
    const v = raceDayView({ moment: raceDayMoment([goal({ target: 50 })], RACE)! });
    expect(v.sheet.sections[1].lines).toEqual([RACE_DAY_TEXT.noForecast]);
  });

  it('a forecast that does not reach race day yet', () => {
    const early = { ...forecast, hours: [hour('2027-02-27T10:00', 6)] };
    const v = raceDayView({ moment: raceDayMoment([goal({ target: 50 })], '2027-02-27')!, forecast: early });
    expect(v.sheet.sections[1].lines).toEqual([RACE_DAY_TEXT.notYet]);
  });

  it('does not judge the goal time', () => {
    const text = allText(raceDayView({ moment: raceDayMoment([goal({ target: 40 })], RACE)!, expectedMinutes: 55, forecast }));
    expect(text).not.toMatch(/te snel|te traag|haalbaar|past niet|ambitieus/i);
  });

  it('no dash characters and nothing below the rules of the voice', () => {
    const text = allText(raceDayView({ moment: raceDayMoment([goal({ target: 50 })], RACE)!, expectedMinutes: 51.5, forecast }));
    expect(text).not.toMatch(/[–—!]/);
  });
});

// A run in detail as the app stores it, with the totals of the log as its fingerprint.
const runDetail = (over: Partial<{ wholeKm: number; wholeMinutes: number; movingSec: number; pauseSec: number }> = {}) =>
  ({ version: 1, wholeKm: 10.05, wholeMinutes: 49, builtAt: '', totalM: 10050, movingSec: 2930, pauseSec: 22, kms: [], ...over }) as unknown as SessionLog['runDetail'];

describe('the review', () => {
  it('a log as the import makes it (whole minutes): no mm:ss, pace with ongeveer', () => {
    const m = raceDayMoment([goal({ target: 50, status: 'completed' })], '2027-03-07')!;
    const v = raceDayView({ moment: m, raceLog: raceLogFor([log()], planned, m.raceDate) });
    expect(v.row).toEqual({ eyebrow: 'Terugblik', title: 'Stadsloop 10 km', line: 'Gisteren, 49 minuten' });
    expect(v.sheet.sections).toEqual([{ label: 'Je race', lines: ['Je liep 10,1 km in 49 minuten, ongeveer 4:55 per km.', 'Je doeltijd was 50:00, 5:00 per km.', 'Zwaarte: 9 van 10.'] }]);
    expect(v.review).toBe(true);
  });

  it('with run in detail: the clock time to the second (moving plus standing still)', () => {
    const m = raceDayMoment([goal({ target: 50, status: 'completed' })], '2027-03-07')!;
    const v = raceDayView({ moment: m, raceLog: log({ runDetail: runDetail() }) });
    expect(v.row.line).toBe('Gisteren, 49:12');
    expect(v.sheet.sections[0].lines[0]).toBe('Je liep 10,1 km in 49:12, 4:54 per km.');
  });

  it('a run in detail that does not fit the log does not count; then the profile, then the fastest distance, then whole minutes', () => {
    const stale = log({ runDetail: runDetail({ wholeMinutes: 52 }) });
    expect(raceTimeOf(stale, 10)).toEqual({ seconds: 2940, exact: false });
    expect(raceTimeOf(log({ detail: { movingSec: 2941 } as SessionLog['detail'] }), 10)).toEqual({ seconds: 2941, exact: true });
    expect(raceTimeOf(log({ bestEffort: { km: 10, minutes: 49.1 } }), 10)).toEqual({ seconds: 2946, exact: true });
    expect(raceTimeOf(log({ bestEffort: { km: 5, minutes: 24 } }), 10)).toEqual({ seconds: 2940, exact: false });
  });

  it('own numbers put back: your minutes, not the moving time or best effort of the source (I-624)', () => {
    const back = (over: Partial<SessionLog>) => log({ source: 'manual', durationMinutes: 52, ...over });
    const profile = { detail: { movingSec: 2941 } as SessionLog['detail'], bestEffort: { km: 10, minutes: 49.1 } };
    expect(raceTimeOf(back(profile), 10)).toEqual({ seconds: 3120, exact: false });
    expect(raceTimeOf(back({ ...profile, runDetail: runDetail() }), 10)).toEqual({ seconds: 3120, exact: false });
    // The source again: its seconds count.
    expect(raceTimeOf(back({ ...profile, externalId: 'x' }), 10)).toEqual({ seconds: 2941, exact: true });
  });

  it('without log: says the log is still coming', () => {
    const m = raceDayMoment([goal({ target: 50, status: 'completed' })], '2027-03-07')!;
    expect(raceLogFor([], planned, m.raceDate)).toBeUndefined();
    const v = raceDayView({ moment: m });
    expect(v.row.line).toBe('Gisteren, nog zonder log');
    expect(v.sheet.sections[0].lines).toEqual([RACE_DAY_TEXT.noLog]);
  });

  it('a loose watch run on race day: points to linking', () => {
    const loose = log({ id: 'l_los', plannedSessionId: undefined, templateId: 'adhoc_run', sport: 'running' });
    expect(raceLogFor([loose], planned, RACE)).toBeUndefined();
    expect(looseRunOn([loose], RACE)?.id).toBe('l_los');
    const v = raceDayView({ moment: raceDayMoment([goal({ status: 'completed' })], '2027-03-07')!, looseRun: loose });
    expect(v.row.line).toBe('Gisteren, nog niet gekoppeld');
    expect(v.sheet.sections[0].lines).toEqual([RACE_DAY_TEXT.looseRun]);
  });

  it('already on race day as soon as the race log is there; without log still the sheet before the race', () => {
    const m = raceDayMoment([goal({ target: 50 })], RACE)!;
    expect(raceDayView({ moment: m, raceLog: log({ runDetail: runDetail() }) })).toMatchObject({ review: true, row: { line: 'Vandaag, 49:12' } });
    expect(raceDayView({ moment: m }).review).toBe(false);
  });
});

describe('which log and which goal (mutations)', () => {
  it('only a log of race day itself', () => {
    expect(raceLogFor([log({ completedDate: '2027-03-05' })], planned, RACE)).toBeUndefined();
  });

  it('a log on the planned race counts, also with another template; a loose run not', () => {
    expect(raceLogFor([log({ plannedSessionId: undefined, templateId: 'tpl_easy_run' })], planned, RACE)).toBeUndefined();
    expect(raceLogFor([log({ templateId: 'adhoc_run' })], planned, RACE)?.id).toBe('l_race');
  });

  it('with two race logs the longest', () => {
    expect(raceLogFor([log({ id: 'kort', durationMinutes: 12 }), log({ id: 'lang', durationMinutes: 49 })], planned, RACE)?.id).toBe('lang');
    expect(raceLogFor([log({ id: 'lang', durationMinutes: 49 }), log({ id: 'kort', durationMinutes: 12 })], planned, RACE)?.id).toBe('lang');
  });

  it('a completed goal counts on race day and the day after, not before', () => {
    expect(raceDayMoment([goal({ status: 'completed' })], RACE)?.phase).toBe('today');
    expect(raceDayMoment([goal({ status: 'completed' })], '2027-03-05')).toBeUndefined();
  });

  it('two 10 km goals: the next one, and a coming race goes before a review', () => {
    const near = { ...goal({ date: '2027-03-02' }), id: 'near' } as TrainingGoal;
    const far = { ...goal({ date: '2027-03-06' }), id: 'far' } as TrainingGoal;
    expect(raceDayMoment([far, near], '2027-03-01')?.goal.id).toBe('near');
    expect(raceDayMoment([near, far], '2027-03-03')?.goal.id).toBe('far');
  });

  it('only an expected time: the line about the first kilometre is there', () => {
    const pace = raceDayView({ moment: raceDayMoment([goal()], RACE)!, expectedMinutes: 52 }).sheet.sections.find((s) => s.label === 'Tempo per km')!;
    expect(pace.lines.at(-1)).toBe('Loop de eerste kilometer niet sneller dan je verwachte tempo.');
  });
});

describe('the weather and the start hour', () => {
  it('without a place for the weather its own line', () => {
    const v = raceDayView({ moment: raceDayMoment([goal({ target: 50 })], RACE)!, weatherPlace: false });
    expect(v.sheet.sections[1].lines).toEqual([RACE_DAY_TEXT.noPlace]);
  });

  it('the start hour follows the hour of the planned race; without planned race 10:00', () => {
    const tpl = { id: 'tpl_race', name: 'Wedstrijd', type: 'cardio', roles: ['race'] } as unknown as SessionTemplate;
    const base: RaceDayAppInput = { on: true, goals: [goal({ target: 50 })], today: '2027-03-03', logs: [], planned, templates: [tpl], forecast, weatherPlace: true, expectedMinutes: () => 51.5 };
    // Saturday without logs of your own: the weekend hour of usualStartHour, the same as in the Briefing.
    expect(raceDayForApp(base)!.sheet.sections[0].lines[0]).toBe('10 km. Gerekend met een start om 10:00.');
    expect(raceDayForApp({ ...base, planned: [] })!.sheet.sections[0].lines[0]).toBe(`10 km. Gerekend met een start om ${String(RACE_START_HOUR).padStart(2, '0')}:00.`);
    const morningRuns = [1, 2, 3].map((i) => log({ id: `r${i}`, templateId: 'tpl_easy_run', plannedSessionId: undefined, sport: 'running', completedDate: `2027-02-${i * 2 + 15}`, completedAt: new Date(2027, 1, i * 2 + 15, 8, 45).toISOString(), durationMinutes: 45 }));
    const v = raceDayForApp({ ...base, logs: morningRuns })!;
    expect(v.sheet.sections[0].lines[0]).toBe('10 km. Gerekend met een start om 08:00.');
    expect(v.sheet.sections[2].lines[2]).toBe('Begin rond 07:35, klaar 5 tot 10 minuten voor de start.');
  });
});

describe('raceDayForApp (the hook useRaceDay)', () => {
  const base: RaceDayAppInput = { on: true, goals: [goal({ target: 50 })], today: '2027-03-03', logs: [], planned: [], templates: [], weatherPlace: true, expectedMinutes: () => 51.5 };
  it('setting off: nothing', () => {
    expect(raceDayForApp(base)).toBeDefined();
    expect(raceDayForApp({ ...base, on: false })).toBeUndefined();
  });
  it('goalId: only that goal', () => {
    expect(raceDayForApp({ ...base, goalId: 'g_race' })?.row.title).toBe('Stadsloop 10 km');
    expect(raceDayForApp({ ...base, goalId: 'ander' })).toBeUndefined();
  });
  it('the expected time comes from the caller (expectedRaceTime), for the distance of the goal', () => {
    const asked: number[] = [];
    raceDayForApp({ ...base, expectedMinutes: (km) => { asked.push(km); return undefined; } });
    expect(asked).toEqual([10]);
  });
});
