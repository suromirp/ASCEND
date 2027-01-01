import { describe, it, expect, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { racePaces } from '../running/racePaces';
import { buildWatchWorkout, selectWatchWorkouts, shortTestManualFor, WATCH_DAYS } from './watchWorkout';
import { buildWorkoutPlan } from '../forge/session/workoutPlan';
import { resolveWatchHr } from './watchHeartRate';
import { watchSheet } from './watchSheet';
import { resolveWatchModel } from './watchFields';
import { shortTestBriefing, shortTestRunMinutes, shortTestSessionIds, watchShortTest } from '../running/shortTest';
import { watchStatusFor } from './watchStatus';
import { addDays } from '../../utils/dates';
import { resolvePlace } from '../route/trainingPlace';

// With the short test only the easy run that carries it changes. It stays a heart rate workout as a whole, because heart rate
// and pace are never mixed: the pace of the test stands in the cue.
vi.hoisted(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-21T08:00:00'));
});

const { templates, program, plannedSessions } = buildDefaultProgramData();
const paces = racePaces([{ date: '2026-10-29', km: 5, minutes: 29 + 5 / 60 }]);
const series = { answer: 'accepted' as const, date: program.startDate, paceSecKm: 380 };
const ids = shortTestSessionIds(plannedSessions, series, true);
const shortTest = { ids, paceSecKm: 380 };
const tpl = (id: string) => templates.find((t) => t.id === id)!;

describe('the short test on the watch', () => {
  it('every week it is on one easy run', () => {
    expect(ids.size).toBeGreaterThan(0);
    for (const id of ids) expect(plannedSessions.find((s) => s.id === id)!.templateId).toBe('tpl_easy_run');
  });

  it('warming up, the test with its pace in words, standing still and the rest in its zone', () => {
    const s = plannedSessions.find((p) => ids.has(p.id))!;
    const w = buildWatchWorkout(s, tpl('tpl_easy_run'), program, paces, { namePrefix: 'none', shortTest })!;
    expect(w.target).toBe('HR');
    const lines = w.description.split('\n').filter((l) => l.startsWith('- '));
    expect(lines[0]).toBe('- Inlopen 10m');
    expect(lines[1]).toBe('- Korte test zes twintig 4m');
    expect(lines[2]).toBe('- Stilstaan 1m');
    expect(lines[3]).toMatch(/^- Hardlopen \d+m Z2 HR$/);
    expect(w.description).not.toContain('Pace');
  });

  // The rest is the easy run it was, whatever the heart rate settings are.
  const lthr = { lthr: 170 };
  it.each([
    ['the beats of ASCEND', resolveWatchHr({}, lthr, lthr), /^\d+-\d+% LTHR$/, true],
    ['only an upper limit', resolveWatchHr({ calmRun: true }, lthr, lthr), /^\d+-\d+% LTHR$/, true],
    ['the zones of intervals.icu', resolveWatchHr({ mode: 'intervals' }, lthr, lthr), /^Z2 HR$/, false],
    ['an unknown threshold in intervals.icu', resolveWatchHr({}, lthr, undefined), /^Z2 HR$/, false],
    ['no heart rate settings', resolveWatchHr({}, undefined, lthr), /^Z2 HR$/, false],
  ])('the rest has the same target and the same beats to check as the plain run: %s', (_name, hr, form, checked) => {
    const s = plannedSessions.find((p) => ids.has(p.id))!;
    const plain = buildWatchWorkout(s, tpl('tpl_easy_run'), program, paces, { hr })!;
    const w = buildWatchWorkout(s, tpl('tpl_easy_run'), program, paces, { hr, shortTest })!;
    const goal = (text: string) => text.match(/- Hardlopen \S+ (.+)$/)![1];
    expect(goal(w.description)).toMatch(form);
    expect(goal(w.description)).toBe(goal(plain.description));
    expect(w.beats).toEqual(plain.beats);
    expect(!!w.beats).toBe(checked);
  });

  it('every other workout stays exactly the same, its fingerprint too', () => {
    const days = 7 * 8;
    const before = selectWatchWorkouts({ sessions: plannedSessions, logs: [], templates, program, paces, today: program.startDate, days });
    const after = selectWatchWorkouts({ sessions: plannedSessions, logs: [], templates, program, paces, today: program.startDate, days, options: { shortTest } });
    expect(after.length).toBe(before.length);
    let changed = 0;
    for (let i = 0; i < before.length; i++) {
      if (ids.has(before[i].plannedId)) {
        changed++;
        expect(after[i].fingerprint).not.toBe(before[i].fingerprint);
      } else {
        expect(after[i]).toEqual(before[i]);
      }
    }
    expect(changed).toBeGreaterThan(0);
  });

  it('after sending the easy run with the test is on sent', () => {
    const today = program.startDate;
    const done = { today, logged: new Set<string>() };
    const st = watchShortTest({ shortTestSeries: series }, plannedSessions, done)!;
    const hr = resolveWatchHr({}, { lthr: 170 }, { lthr: 172 });
    const s = plannedSessions.find((p) => st.ids.has(p.id) && p.scheduledDate <= addDays(today, WATCH_DAYS - 1))!;
    expect(s).toBeDefined();
    // What sending wrote: the same workout as storage/integrations/watchWorkouts.ts builds.
    const sent = selectWatchWorkouts({ sessions: plannedSessions, logs: [], templates, program, paces, today, options: { shortTest: st, hr } }).find((w) => w.plannedId === s.id)!;
    const items = { [s.id]: { externalId: sent.externalId, date: sent.date, fingerprint: sent.fingerprint, sentAt: `${today}T08:00:00.000Z` } };
    const ctx = { linked: true, items, today, program, paces, logged: new Set<string>(), hr };
    expect(watchStatusFor(s, tpl('tpl_easy_run'), { ...ctx, shortTest: st }).kind).toBe('sent');
    // Without the short test in the state it would wait for a change forever.
    expect(watchStatusFor(s, tpl('tpl_easy_run'), ctx).kind).toBe('stale');
  });

  // The briefing and the watch read the same conditions (shortTestFits, shortTestWay): every way of doing the easy run
  // on both sides, also with "Eigen workout bij een andere manier" off.
  const ways: [string | undefined, boolean][] = [
    [undefined, true], ['run_outdoor', true], ['run_treadmill', true], ['run_walk', true],
    ['bike_outdoor', false], ['bike_indoor', false], ['stairmaster', true],
  ];
  for (const [way, test] of ways) {
    for (const placeWorkout of [undefined, false]) {
      it(`manier ${way ?? 'standaard'}${placeWorkout === false ? ', eigen workout uit' : ''}: ${test ? 'test' : 'geen test'} in Briefing and on the watch, and after sending sent`, () => {
        const today = program.startDate;
        const done = { today, logged: new Set<string>() };
        const st = watchShortTest({ shortTestSeries: series }, plannedSessions, done)!;
        const s = plannedSessions.find((p) => st.ids.has(p.id) && p.scheduledDate <= addDays(today, WATCH_DAYS - 1))!;
        const places = way ? { [s.id]: way } : undefined;
        const options = { shortTest: st, ...(places ? { places } : {}), ...(placeWorkout === false ? { placeWorkout } : {}) };
        const sent = selectWatchWorkouts({ sessions: plannedSessions, logs: [], templates, program, paces, today, options }).find((w) => w.plannedId === s.id)!;
        const onWatch = sent.description.includes('Korte test');
        // The briefing gets the way as TrainingBriefing reads it (engine/today/briefing/briefing.ts: resolvePlace); a way the
        // easy run does not know (StairMaster) becomes the default, running.
        const brief = shortTestBriefing({ session: s, minutes: sent.movingTimeSec / 60, sessions: plannedSessions, on: true, series, paces, today, logged: done.logged, place: resolvePlace(tpl('tpl_easy_run'), way) });
        expect(onWatch).toBe(test);
        expect(brief?.kind === 'brief').toBe(test);
        const items = { [s.id]: { externalId: sent.externalId, date: sent.date, fingerprint: sent.fingerprint, sentAt: `${today}T08:00:00.000Z` } };
        const ctx = { linked: true, items, today, program, paces, logged: new Set<string>(), shortTest: st, ...(places ? { places } : {}), ...(placeWorkout === false ? { placeWorkout } : {}) };
        expect(watchStatusFor(s, tpl('tpl_easy_run'), ctx).kind).toBe('sent');
      });
    }
  }

  // One rule for the 25 minutes (shortTestRunMinutes), with the same outcome on both sides.
  for (const [plannedMinutes, test] of [[undefined, true], [20, false], [24, false], [25, true], [90, true]] as [number | undefined, boolean][]) {
    it(`fixed duration ${plannedMinutes ?? 'geen'}: ${test ? 'test' : 'geen test'} in Briefing and on the watch`, () => {
      const today = program.startDate;
      const first = plannedSessions.find((p) => ids.has(p.id))!;
      const s = { ...first, ...(plannedMinutes !== undefined ? { plannedMinutes } : {}) };
      const sessions = plannedSessions.map((p) => (p.id === s.id ? s : p));
      const w = buildWatchWorkout(s, tpl('tpl_easy_run'), program, paces, { shortTest })!;
      const minutes = shortTestRunMinutes(s, buildWorkoutPlan(tpl('tpl_easy_run'), s.scheduledDate, program));
      const brief = shortTestBriefing({ session: s, minutes, sessions, on: true, series, paces, today, logged: new Set<string>() });
      expect(w.description.includes('Korte test')).toBe(test);
      expect(brief?.kind === 'brief').toBe(test);
    });
  }

  it('without a fixed duration the one line changes nothing: no planned training in the demo programme has one', () => {
    expect(plannedSessions.some((p) => p.plannedMinutes !== undefined)).toBe(false);
    const s = plannedSessions.find((p) => ids.has(p.id))!;
    const w = buildWatchWorkout(s, tpl('tpl_easy_run'), program, paces, { shortTest })!;
    expect(shortTestRunMinutes(s, buildWorkoutPlan(tpl('tpl_easy_run'), s.scheduledDate, program))).toBe(w.movingTimeSec / 60);
  });

  describe('building it yourself in the sheet Je horloge', () => {
    const easy = tpl('tpl_easy_run');
    const s = plannedSessions.find((p) => ids.has(p.id))!;
    const plan = buildWorkoutPlan(easy, s.scheduledDate, program)!;
    const total = plan.timeline.reduce((sum, step) => sum + step.seconds, 0);

    it('the same four steps as the workout that is sent', () => {
      const manual = shortTestManualFor(s, easy, plan, undefined, undefined, shortTest)!;
      expect(manual.sport).toBe('Hardlopen');
      expect(manual.lines).toEqual([
        'Warming-up · 10:00 · geen doel',
        'Hardlopen · 4:00 · doel: tempo 6:12 tot 6:28 per km',
        'Herstel · 1:00 · stilstaan',
        `Hardlopen · ${Math.floor((total - 900) / 60)}:00 · doel: hartslag zone 2`,
      ]);
      expect(manual.note).toBe('Met de korte test aan het begin: 4 minuten op 6:20 per km, daarna 1 minuut rechtop stilstaan.');
      // The steps add up to the duration of the workout.
      const w = buildWatchWorkout(s, easy, program, paces, { shortTest })!;
      expect(600 + 240 + 60 + (total - 900)).toBe(w.movingTimeSec);
    });

    it('the row says the short test is in it', () => {
      const manual = shortTestManualFor(s, easy, plan, undefined, undefined, shortTest)!;
      const base = { template: easy, showStatus: true, fieldsShown: false, model: resolveWatchModel(undefined), hasZonesNote: false, brand: 'garmin' as const };
      const part = watchSheet({ ...base, garmin: manual }).workout.parts.find((p) => p.kind === 'manual')!;
      expect(part).toMatchObject({ title: 'Zelf nabouwen in Garmin Connect', sub: 'Hardlopen, 4 stappen, met de korte test' });
      // Without the test the row has no mention of it.
      const plain = watchSheet({ ...base, garmin: plan.garmin }).workout.parts.find((p) => p.kind === 'manual')!;
      expect(plain).toMatchObject({ sub: 'Hardlopen, 1 stap' });
    });

    it('only where the watch gets the test too', () => {
      // An easy run that does not carry the test of its week.
      const other = { ...s, id: 'andere_rustige_loop' };
      for (const [session, stored, placeWorkout, st] of [
        [s, undefined, undefined, shortTest], [s, 'run_treadmill', undefined, shortTest], [s, 'bike_indoor', undefined, shortTest], [s, 'bike_outdoor', false, shortTest],
        [other, undefined, undefined, shortTest], [s, undefined, undefined, undefined], [{ ...s, plannedMinutes: 20 }, undefined, undefined, shortTest],
      ] as const) {
        const onWatch = buildWatchWorkout(session, easy, program, paces, { shortTest: st, ...(stored ? { places: { [session.id]: stored } } : {}), ...(placeWorkout === false ? { placeWorkout } : {}) })!.description.includes('Korte test');
        const sessionPlan = buildWorkoutPlan(easy, session.scheduledDate, program);
        expect(!!shortTestManualFor(session, easy, sessionPlan, stored, placeWorkout, st)).toBe(onWatch);
      }
      expect(shortTestManualFor(undefined, easy, plan, undefined, undefined, shortTest)).toBeUndefined();
      // Never another training than the easy run.
      expect(shortTestManualFor(s, tpl('tpl_intervals'), buildWorkoutPlan(tpl('tpl_intervals'), s.scheduledDate, program), undefined, undefined, shortTest)).toBeUndefined();
    });
  });

  it('only the easy run with the test and a way that is not running gets another fingerprint', () => {
    const days = 7 * 8;
    const today = program.startDate;
    // Every training on the bike where that is a choice; the rest stays running.
    const places = Object.fromEntries(plannedSessions.filter((p) => p.templateId === 'tpl_easy_run').map((p) => [p.id, 'bike_indoor']));
    const plain = selectWatchWorkouts({ sessions: plannedSessions, logs: [], templates, program, paces, today, days, options: { places } });
    const withTest = selectWatchWorkouts({ sessions: plannedSessions, logs: [], templates, program, paces, today, days, options: { places, shortTest } });
    expect(withTest).toEqual(plain);
    // Without a chosen way the easy run with the test does get it.
    const run = selectWatchWorkouts({ sessions: plannedSessions, logs: [], templates, program, paces, today, days, options: { shortTest } });
    expect(run.filter((w) => w.description.includes('Korte test')).length).toBe([...ids].filter((id) => run.some((w) => w.plannedId === id)).length);
  });
});
