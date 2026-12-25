// A run done on the StairMaster goes to the watch as a walking workout; without that choice nothing changes.
import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { getModalities, isFlatWay } from '../../data/modalities';
import { addDays } from '../../utils/dates';
import type { PlannedSession } from '../../models/training';
import { racePaces } from '../running/racePaces';
import { buildWatchWorkout, planWatchSync, selectWatchWorkouts, watchManualFor, watchPlaceOf, watchSportFor, watchSportOf, type TrackedWorkout } from './watchWorkout';
import { buildWorkoutPlan } from '../forge/session/workoutPlan';
import { watchStatusFor, type WatchStatusContext } from './watchStatus';

const { templates, program } = buildDefaultProgramData();
const tpl = (id: string) => templates.find((t) => t.id === id)!;
const today = addDays(program.startDate, 8);
// Made up: 5 km in 29:05.
const PACES = racePaces([{ date: addDays(today, -10), km: 5, minutes: 29 + 5 / 60 }])!;
const session = (templateId: string, over: Partial<PlannedSession> = {}): PlannedSession => ({ id: `ps_${templateId}`, templateId, scheduledDate: today, weekStartDate: program.startDate, status: 'planned', order: 0, ...over });
const HILLS = tpl('tpl_hill_intervals');
const hills = session('tpl_hill_intervals');
const STAIR = { [hills.id]: 'stairmaster_intervals' };

describe('a training without a walking choice stays exactly as now', () => {
  it('the fingerprint is equal without a choice, with an empty list, with the default and with another way of running', () => {
    let checked = 0;
    for (const t of templates) {
      for (const days of [0, 7, 14, 21]) {
        const s = session(t.id, { scheduledDate: addDays(today, days) });
        for (const paces of [undefined, PACES]) {
          const before = buildWatchWorkout(s, t, program, paces);
          expect(buildWatchWorkout(s, t, program, paces, { places: {} })).toEqual(before);
          for (const m of getModalities(t.id) ?? []) {
            // The flat version has names of its own (engine/running/flatVersion.test.ts).
            if (watchPlaceOf(t, m.key) || isFlatWay(m.key)) continue;
            expect(buildWatchWorkout(s, t, program, paces, { places: { [s.id]: m.key } }), `${t.id} ${m.key}`).toEqual(before);
            checked++;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(50);
  });

  it('the setting off: the workout of the training, also with the StairMaster chosen', () => {
    expect(buildWatchWorkout(hills, HILLS, program, PACES, { places: STAIR, placeWorkout: false })).toEqual(buildWatchWorkout(hills, HILLS, program, PACES));
    expect(watchSportFor(HILLS, 'stairmaster_intervals', false)).toBe('Run');
  });

  it('a broken or unknown choice, or a choice of another training: the workout of the training', () => {
    for (const stored of ['bestaat_niet', 'long_hike_outdoor', 42, null]) expect(watchPlaceOf(HILLS, stored)).toBeUndefined();
  });
});

describe('which ways get their own walking workout', () => {
  it('only the StairMaster for a running training: a fixed list', () => {
    const own = templates.flatMap((t) => (getModalities(t.id) ?? []).filter((m) => watchPlaceOf(t, m.key)).map((m) => `${t.id} ${m.key}`));
    expect(own.sort()).toEqual(['tpl_hill_intervals stairmaster_intervals', 'tpl_hills_descent stairmaster_intervals']);
  });
  it('the long endurance run as a walk outdoors stays the running workout: no own workout without a decision', () => {
    const long = tpl('tpl_long_run');
    const s = session('tpl_long_run');
    expect(watchPlaceOf(long, 'long_hike_outdoor')).toBeUndefined();
    expect(buildWatchWorkout(s, long, program, PACES, { places: { [s.id]: 'long_hike_outdoor' } })).toEqual(buildWatchWorkout(s, long, program, PACES));
  });
  it('every other way that is walking or cycling for a running training: the workout of the training', () => {
    for (const t of templates) {
      if (watchSportOf(t) !== 'Run') continue;
      for (const m of getModalities(t.id) ?? []) if (m.garminProfile !== 'Stair Stepper') expect(watchPlaceOf(t, m.key), `${t.id} ${m.key}`).toBeUndefined();
    }
  });
});

describe('hill intervals on the StairMaster', () => {
  const run = buildWatchWorkout(hills, HILLS, program, PACES)!;
  const walk = buildWatchWorkout(hills, HILLS, program, PACES, { places: STAIR })!;

  it('a walking workout with the same build in time, without pace', () => {
    expect(run.type).toBe('Run');
    expect(walk.type).toBe('Walk');
    expect(walk.movingTimeSec).toBe(run.movingTimeSec);
    expect(walk.externalId).toBe(run.externalId);
    expect(walk.name).toBe(run.name);
    expect(walk.target).toBe('HR');
    expect(walk.description).not.toMatch(/\/km|Pace/);
    expect(walk.fingerprint).not.toBe(run.fingerprint);
    // The same steps and durations; only the names follow the way of training.
    const steps = (text: string) => text.split('\n').filter((l) => l.startsWith('- ') || /^Herhalingen/.test(l)).map((l) => l.replace('Hard bergop', 'Stevig traplopen').replace('Terug naar beneden', 'Rustig doorstappen'));
    expect(steps(walk.description)).toEqual(steps(run.description));
  });

  it('the workout as it goes to intervals.icu', () => {
    // Without the prefix, so without the line with the date; week 2 of the phase, 40 minutes.
    const w = buildWatchWorkout(hills, HILLS, program, PACES, { places: STAIR, namePrefix: 'none' })!;
    expect({ type: w.type, name: w.name, moving_time: w.movingTimeSec, target: w.target }).toEqual({ type: 'Walk', name: 'Heuvelintervallen', moving_time: 2400, target: 'HR' });
    expect(w.description).toBe(
      [
        'Traplopen, StairMaster. Op gevoel en hartslag, geen tempo. De stevige blokken: RPE 8-9.',
        '',
        'Warming-up',
        '- Opwarmen 11m',
        '',
        'Herhalingen 6x',
        '- Stevig traplopen 1m',
        '- Rustig doorstappen 2m',
        '',
        'Cooling-down',
        '- Uitlopen 11m',
      ].join('\n'),
    );
  });

  it('also with hill sprints and descending, and without a prefix', () => {
    const s = session('tpl_hills_descent');
    const w = buildWatchWorkout(s, tpl('tpl_hills_descent'), program, PACES, { places: { [s.id]: 'stairmaster_intervals' }, namePrefix: 'none' })!;
    expect(w.type).toBe('Walk');
    expect(w.description.startsWith('Traplopen, StairMaster.')).toBe(true);
    expect(w.description).toContain('Stevig traplopen');
  });

  it('the choice changes: one update on the same training, never a second', () => {
    const tracked: Record<string, TrackedWorkout> = { [hills.id]: { externalId: run.externalId, date: run.date, fingerprint: run.fingerprint, eventId: 7, type: 'Run' } };
    const toStairs = planWatchSync(selectWatchWorkouts({ sessions: [hills], logs: [], templates, program, paces: PACES, today, options: { places: STAIR } }), tracked, today, new Set());
    expect(toStairs.create).toEqual([]);
    expect(toStairs.remove).toEqual([]);
    expect(toStairs.update.map((u) => [u.workout.type, u.tracked.eventId])).toEqual([['Walk', 7]]);
    // Back outside: the running workout again, and nothing to do when it is still there.
    const back = planWatchSync(selectWatchWorkouts({ sessions: [hills], logs: [], templates, program, paces: PACES, today, options: { places: { [hills.id]: 'hill_repeats_outdoor' } } }), tracked, today, new Set());
    expect([back.create, back.update, back.remove]).toEqual([[], [], []]);
  });
});

describe('the state per training', () => {
  const ctx = (over: Partial<WatchStatusContext> = {}): WatchStatusContext => ({ linked: true, items: {}, today, program, paces: PACES, logged: new Set(), ...over });
  const run = buildWatchWorkout(hills, HILLS, program, PACES)!;
  const walk = buildWatchWorkout(hills, HILLS, program, PACES, { places: STAIR })!;
  const sentRun: TrackedWorkout = { externalId: run.externalId, date: run.date, fingerprint: run.fingerprint, eventId: 7, sentAt: '2026-11-11T07:00:00.000Z' };
  const sentWalk: TrackedWorkout = { ...sentRun, fingerprint: walk.fingerprint, type: 'Walk' };

  it('chosen before sending: waits, and wants a walking workout', () => {
    expect(watchStatusFor(hills, HILLS, ctx({ places: STAIR }))).toEqual({ kind: 'pending', wants: 'Walk' });
  });
  it('chosen after sending: the running workout is still on it, the walking workout waits', () => {
    expect(watchStatusFor(hills, HILLS, ctx({ places: STAIR, items: { [hills.id]: sentRun } }))).toEqual({ kind: 'stale', wants: 'Walk', wrote: 'Run' });
    // A stored record without a kind always was the workout of the training itself.
    expect(watchStatusFor(hills, HILLS, ctx({ places: STAIR, items: { [hills.id]: { ...sentRun, type: undefined } } })).wrote).toBe('Run');
  });
  it('sent: the walking workout is on it', () => {
    expect(watchStatusFor(hills, HILLS, ctx({ places: STAIR, items: { [hills.id]: sentWalk } }))).toEqual({ kind: 'sent', sentAt: sentWalk.sentAt, wants: 'Walk', wrote: 'Walk' });
  });
  it('sending failed: the old one stays, with the reason', () => {
    expect(watchStatusFor(hills, HILLS, ctx({ places: STAIR, items: { [hills.id]: sentRun }, lastError: 'Geen verbinding met intervals.icu.' }))).toEqual({ kind: 'failed', reason: 'geen verbinding', wants: 'Walk', wrote: 'Run' });
  });
  it('back to outdoors: the walking workout stays on it until the next round', () => {
    expect(watchStatusFor(hills, HILLS, ctx({ places: { [hills.id]: 'hill_repeats_outdoor' }, items: { [hills.id]: sentWalk } }))).toEqual({ kind: 'stale', wants: 'Run', wrote: 'Walk' });
  });
  it('the evening before and further away: the same line, later it goes when its day is near', () => {
    const tomorrow = session('tpl_hill_intervals', { scheduledDate: addDays(today, 1) });
    expect(watchStatusFor(tomorrow, HILLS, ctx({ places: { [tomorrow.id]: 'stairmaster_intervals' } }))).toEqual({ kind: 'pending', wants: 'Walk' });
    const far = session('tpl_hill_intervals', { scheduledDate: addDays(today, 9) });
    expect(watchStatusFor(far, HILLS, ctx({ places: { [far.id]: 'stairmaster_intervals' } }))).toMatchObject({ kind: 'later', wants: 'Walk' });
  });
  it('sending to the watch is off: not connected, nothing comes', () => {
    expect(watchStatusFor(hills, HILLS, ctx({ places: STAIR, linked: false }))).toEqual({ kind: 'unlinked' });
  });
  it('without a choice: the state as it always was, without a kind', () => {
    expect(watchStatusFor(hills, HILLS, ctx({ items: { [hills.id]: sentRun } }))).toEqual({ kind: 'sent', sentAt: sentRun.sentAt });
  });
});

describe('the sheet Je horloge with the StairMaster', () => {
  const plan = buildWorkoutPlan(HILLS, today, program)!;
  it('the step names of the way and the line about feel and heart rate, no Hard bergop or Hardlopen', () => {
    const manual = watchManualFor(HILLS, plan, 'stairmaster_intervals')!;
    expect(manual.sport).toBe('Wandelen');
    expect(manual.note).toBe('Op gevoel en hartslag, geen tempo. De stevige blokken: RPE 8-9.');
    expect(manual.lines).toEqual(['Opwarmen · 11:00', 'Herhaal 6×', '   Stevig traplopen · 1:00', '   Rustig doorstappen · 2:00', 'Uitlopen · 11:00']);
    expect(manual.lines.join(' ')).not.toMatch(/Hard bergop|Hardlopen|Terug naar beneden/);
    // The same names as the workout that goes to the watch.
    const sent = buildWatchWorkout(hills, HILLS, program, PACES, { places: STAIR })!.description;
    for (const name of ['Stevig traplopen', 'Rustig doorstappen']) expect(sent).toContain(name);
    expect(sent).toContain(manual.note!);
  });
  it('without that choice or with the setting off: the sheet of the training, unchanged', () => {
    expect(watchManualFor(HILLS, plan, undefined)).toBe(plan.garmin);
    expect(watchManualFor(HILLS, plan, 'incline_treadmill_intervals')).toBe(plan.garmin);
    expect(watchManualFor(HILLS, plan, 'stairmaster_intervals', false)).toBe(plan.garmin);
    expect(watchManualFor(HILLS, undefined, 'stairmaster_intervals')).toBeUndefined();
  });
});
