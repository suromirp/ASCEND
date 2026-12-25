import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import { planActivityFile, type ActivityFileInput } from './activityFilePlan';
import type { ExternalActivity } from './activityImport/externalActivity';
import { offeredActivities } from './sourcePrecedence';
import { applyAlignment, planAlignment, restoreManual } from './watchAlign';

// Made-up activities and logs only.
const DAY = '2026-06-06';
const { templates } = buildDefaultProgramData();
const file = (extra: Partial<ExternalActivity> = {}): ExternalActivity => ({
  externalId: `file:${DAY}T09:00:00`, source: 'import', start: `${DAY}T09:00:00`, kind: 'run', durationSec: 40 * 60, elapsedSec: 42 * 60, distanceM: 6000, avgHeartRate: 140, treadmill: false, ...extra,
});
const fromWatch = (extra: Partial<ExternalActivity> = {}) => file({ externalId: 'intervals.icu:i1', source: 'garmin', start: `${DAY}T09:00:20`, ...extra });
const log = (extra: Partial<SessionLog> = {}): SessionLog => ({
  id: 'l1', templateId: 'tpl_easy_run', type: 'cardio', sport: 'running', completedDate: DAY, completedAt: `${DAY}T19:30:00.000Z`, variant: 'full', durationMinutes: 41, source: 'manual',
  cardioData: { durationMinutes: 41, distanceKm: 5.8, source: 'manual' }, ...extra,
});
const planned = (extra: Partial<PlannedSession> = {}) => ({ id: 'p1', templateId: 'tpl_easy_run', scheduledDate: DAY, status: 'planned', order: 0, plannedMinutes: 40, ...extra }) as PlannedSession;
const plan = (extra: Partial<ActivityFileInput> = {}) => planActivityFile({ activity: file(), known: [], planned: [], templates, logs: [], today: DAY, ...extra });

describe('what a picked file means for the logbook', () => {
  it('belongs to the planned training of that day, or stands loose', () => {
    expect(plan({ planned: [planned()] })).toMatchObject({ kind: 'new', proposal: { match: { session: { id: 'p1' } } } });
    const loose = plan();
    expect(loose).toMatchObject({ kind: 'new', proposal: { template: { id: 'tpl_easy_run' } } });
    expect(loose.kind === 'new' && loose.proposal.match).toBeFalsy();
  });

  it('gives its numbers to the training you typed in, with the way out beside it', () => {
    const p = plan({ logs: [log()] });
    expect(p).toMatchObject({ kind: 'align', item: { log: { id: 'l1' } }, other: { template: { id: 'tpl_easy_run' } } });
    expect(p.kind === 'align' && p.item.changes.map((c) => c.field)).toEqual(['durationMinutes', 'distanceKm', 'avgHeartRate']);
    expect(plan({ logs: [log({ durationMinutes: 40, cardioData: { durationMinutes: 40, distanceKm: 6, avgHeartRate: 140, source: 'manual' } })] }).kind).toBe('equal');
  });

  it('leaves a typed-in training to the other run of that day when that one fits better', () => {
    const evening = fromWatch({ externalId: 'intervals.icu:i2', start: `${DAY}T19:00:00`, durationSec: 41 * 60 });
    expect(plan({ activity: file({ durationSec: 30 * 60, elapsedSec: undefined }), known: [evening], logs: [log()] }).kind).toBe('new');
  });

  it('never adds the same training twice', () => {
    expect(plan({ logs: [log({ externalId: file().externalId, source: 'import' })] }).kind).toBe('already');
    // Logged from the watch at the same moment.
    const end = new Date(new Date(`${DAY}T09:00:20`).getTime() + 41 * 60_000).toISOString();
    expect(plan({ logs: [log({ externalId: 'intervals.icu:i1', source: 'garmin', completedAt: end })] }).kind).toBe('already');
    // Typed in, then given the numbers of the watch: completedAt is the moment of typing.
    const aligned = applyAlignment(log(), fromWatch(), new Date(`${DAY}T20:00:00Z`));
    expect(plan({ logs: [aligned], known: [fromWatch()] }).kind).toBe('already');
    expect(plan({ logs: [aligned] }).kind).toBe('already');
    // Another run on that day.
    expect(plan({ activity: file({ durationSec: 15 * 60, elapsedSec: undefined }), logs: [aligned] }).kind).toBe('new');
  });

  it('a second run of the same length on that day is no double', () => {
    const now = new Date(`${DAY}T20:00:00Z`);
    const evening = file({ externalId: `file:${DAY}T19:07:00`, start: `${DAY}T19:07:00` });
    // The morning log took over the numbers of a file, or of the watch that still lists it.
    expect(plan({ activity: evening, logs: [applyAlignment(log(), file(), now)] }).kind).toBe('new');
    expect(plan({ activity: evening, logs: [applyAlignment(log(), fromWatch(), now)], known: [fromWatch()] }).kind).toBe('new');
    // With the evening run typed in as well, that one gets the numbers.
    expect(plan({ activity: evening, logs: [applyAlignment(log(), file(), now), log({ id: 'l2' })] })).toMatchObject({ kind: 'align', item: { log: { id: 'l2' } } });
    // The watch no longer lists it, so nothing tells them apart: the way out stays open.
    expect(plan({ activity: evening, logs: [applyAlignment(log(), fromWatch(), now)] })).toMatchObject({ kind: 'already', other: { template: { id: 'tpl_easy_run' } } });
    expect(plan({ logs: [applyAlignment(log(), file(), now)] })).not.toHaveProperty('other');
  });

  it('strength of about the same length may be a second session', () => {
    const typed = log({ templateId: 'tpl_upper_a', type: 'strength', sport: undefined, cardioData: undefined });
    expect(plan({ activity: file({ kind: 'strength', distanceM: undefined }), logs: [typed] })).toMatchObject({ kind: 'already', other: { activity: { kind: 'strength' } } });
  });

  it('a file of quite another length is no typed-in training of that day', () => {
    const p = plan({ activity: file({ durationSec: 20 * 60, elapsedSec: undefined, distanceM: 3600 }), logs: [log({ durationMinutes: 56 })] });
    expect(p).toMatchObject({ kind: 'new', proposal: { similarLog: { id: 'l1' } } });
  });

  it('knows the same file read on the clock of another place', () => {
    const logged = log({ externalId: file().externalId, source: 'import', durationMinutes: 40, cardioData: { durationMinutes: 40, distanceKm: 6, source: 'import' } });
    const abroad = file({ externalId: `file:${DAY}T03:00:00`, start: `${DAY}T03:00:00` });
    expect(plan({ activity: abroad, logs: [logged] })).toMatchObject({ kind: 'already', other: {} });
    expect(plan({ activity: { ...abroad, distanceM: 6200 }, logs: [logged] }).kind).toBe('new');
    expect(plan({ activity: { ...abroad, start: `${DAY}T03:07:00` }, logs: [logged] }).kind).toBe('new');
  });

  it('says so when there is nothing to log it on', () => {
    expect(plan({ activity: file({ kind: 'other', otherType: 'Workout' }) }).kind).toBe('no-place');
    expect(plan({ activity: file({ kind: 'other', countedSport: 'padel' }) }).kind).toBe('no-place');
    expect(plan({ today: '2026-06-01' }).kind).toBe('future');
  });
});

describe('the watch after a file', () => {
  it('does not offer the training that came from the file', () => {
    const end = new Date(new Date(`${DAY}T09:00:00`).getTime() + 40 * 60_000).toISOString();
    const logged = log({ externalId: file().externalId, source: 'import', durationMinutes: 40, completedAt: end });
    expect(offeredActivities([fromWatch()], [], [logged])).toEqual([]);
    expect(offeredActivities([], [fromWatch({ externalId: 'health-connect:x', durationSec: 42 * 60 })], [logged])).toEqual([]);
    expect(offeredActivities([fromWatch({ start: `${DAY}T19:00:00` })], [], [logged])).toHaveLength(1);
  });

  it('also not when a typed-in training took over the numbers', () => {
    const aligned = applyAlignment(log(), file(), new Date(`${DAY}T20:00:00Z`));
    expect(aligned.manualMeasured?.values).toMatchObject({ durationMinutes: 41, distanceKm: 5.8 });
    expect(offeredActivities([fromWatch()], [], [aligned])).toEqual([]);
  });

  it('never gives the run of a file to another typed-in training', () => {
    const end = new Date(new Date(`${DAY}T09:00:00`).getTime() + 40 * 60_000).toISOString();
    const morning = log({ id: 'morning', externalId: file().externalId, source: 'import', durationMinutes: 40, completedAt: end });
    const evening = log({ id: 'evening', durationMinutes: 25 });
    expect(planAlignment([fromWatch()], [morning, evening])).toEqual([]);
    expect(planAlignment([fromWatch()], [evening])).toHaveLength(1);
  });

  it('leaves your own numbers alone once you put them back', () => {
    const back = restoreManual(applyAlignment(log(), file(), new Date(`${DAY}T20:00:00Z`)));
    expect(planAlignment([fromWatch()], [back], { declined: [file().externalId] })).toEqual([]);
    expect(planAlignment([fromWatch({ start: `${DAY}T19:00:00` })], [back], { declined: [file().externalId] })).toHaveLength(1);
  });
});
