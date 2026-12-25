// Made-up trainings. Runs in five time zones, because the day is the day of the phone.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { ExternalActivity } from '../integrations/activityImport/externalActivity';
import { activityToDraft, pairWithManualLogs } from '../integrations/activityImport/activityDraft';
import { proposeMatch } from '../integrations/activityImport/plannedMatch';
import { momentOfActivity, momentOfLog, isSameMoment } from '../integrations/sourcePrecedence';
import { finishCompletedAt, finishDayChoices, finishDayDefault } from '../forge/session/forgeSession';
import { toISODate } from '../../utils/dates';
import { migrateLogDayCorrection } from '../../storage/core/migrations';
import { logDay, plannedByIdOf } from './logDay';
import { autoTickMatch } from '../core/autoTick';
import { correctDay, dayChoices, dayNearest, isOnDay, undoDayCorrection } from './dayCorrection';
import { isNightAfter, sittingStart, trainingDay } from './trainingDay';

const dayOf = (ms: number) => toISODate(new Date(ms));
// without a Z: the time of the phone
const local = (s: string) => new Date(s).getTime();
const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
const ORIGINAL_TZ = env.TZ;

for (const zone of ['Europe/Amsterdam', 'Europe/Lisbon', 'Pacific/Auckland', 'America/Los_Angeles', 'Asia/Kolkata']) describe(`the day a training counts on (${zone})`, () => {
  beforeAll(() => { env.TZ = zone; });
  afterAll(() => { if (ORIGINAL_TZ === undefined) delete env.TZ; else env.TZ = ORIGINAL_TZ; });

  const day = (from: string, to: string, scheduledDate?: string) => trainingDay({ start: local(from), end: local(to), dayOf, ...(scheduledDate ? { scheduledDate } : {}) });

  it('begun before midnight and ended after it: the day it began', () => {
    expect(day('2026-11-18T23:20:00', '2026-11-19T00:03:00', '2026-11-18')).toBe('2026-11-18');
    expect(day('2026-11-18T23:20:00', '2026-11-19T00:03:00')).toBe('2026-11-18');
    expect(day('2026-11-18T23:20:00', '2026-11-19T00:03:00', '2026-11-16')).toBe('2026-11-18');
  });

  it('planned on the day it ended: that day, because the training touched it', () => {
    expect(day('2026-11-18T23:50:00', '2026-11-19T00:40:00', '2026-11-19')).toBe('2026-11-19');
  });

  it('begun just after midnight: the evening before only when it was planned there, until 04:00', () => {
    expect(day('2026-11-19T00:10:00', '2026-11-19T01:00:00', '2026-11-18')).toBe('2026-11-18');
    expect(day('2026-11-19T03:59:00', '2026-11-19T04:40:00', '2026-11-18')).toBe('2026-11-18');
    expect(day('2026-11-19T04:00:00', '2026-11-19T04:40:00', '2026-11-18')).toBe('2026-11-19');
    expect(day('2026-11-19T00:10:00', '2026-11-19T01:00:00')).toBe('2026-11-19');
    expect(day('2026-11-19T00:10:00', '2026-11-19T01:00:00', '2026-11-19')).toBe('2026-11-19');
    expect(day('2026-11-19T00:10:00', '2026-11-19T01:00:00', '2026-11-17')).toBe('2026-11-19');
  });

  it('the hour is the one on the clock in the nights the clock changes', () => {
    for (const d of ['2026-03-08', '2026-03-29', '2026-04-05', '2026-09-27', '2026-10-25', '2026-11-01']) {
      const before = toISODate(new Date(local(`${d}T12:00:00`) - 86_400_000));
      expect(day(`${d}T03:30:00`, `${d}T04:20:00`, before), d).toBe(before);
      expect(day(`${d}T04:10:00`, `${d}T05:00:00`, before), d).toBe(d);
      expect(day(`${before}T23:30:00`, `${d}T00:20:00`), d).toBe(before);
    }
  });

  it('a draft you go on with the next evening begins again', () => {
    const mon = local('2026-11-16T19:00:00');
    const tue = [local('2026-11-17T19:00:00'), local('2026-11-17T19:30:00')];
    expect(sittingStart([mon, ...tue], mon - 60_000)).toBe(tue[0]);
    expect(sittingStart([tue[1], tue[0]], tue[0] - 600_000)).toBe(tue[0] - 600_000);
    expect(sittingStart([])).toBeUndefined();
  });

  it('Afronden proposes that day, offers the others and gives a time on it', () => {
    const o = { today: '2026-11-19', plannedSessionId: 'p', scheduledDate: '2026-11-18', beganAt: local('2026-11-19T00:10:00'), lastTickAt: local('2026-11-19T00:50:00'), dayOf };
    expect(finishDayDefault(o)).toBe('2026-11-18');
    expect(finishDayChoices(o)).toEqual(['2026-11-18', '2026-11-19']);
    const at = finishCompletedAt({ doneOn: '2026-11-18', today: o.today, now: local('2026-11-19T00:55:00'), firstWorkAt: o.beganAt, dayOf });
    expect(new Date(at).getTime()).toBe(local('2026-11-18T23:59:00'));
  });

  const log = (over: Partial<SessionLog> = {}): SessionLog => ({
    id: 'k1', plannedSessionId: 'p', templateId: 'tpl_x', type: 'strength', completedDate: '2026-11-19', completedAt: new Date(local('2026-11-19T00:03:00')).toISOString(), variant: 'full', durationMinutes: 43, source: 'manual',
    strengthData: [{ exerciseId: 'a', exerciseName: 'A', sets: [{ reps: 8, at: new Date(local('2026-11-18T23:20:00')).toISOString() }, { reps: 8, at: new Date(local('2026-11-18T23:40:00')).toISOString() }, { reps: 8, at: new Date(local('2026-11-19T00:02:00')).toISOString() }] }],
    ...over,
  });
  const AT = '2026-11-19T10:00:00.000Z';

  it('Dag wijzigen: the time lies on the new day, a second change keeps the first day, and back is exactly as it was', () => {
    const wed = correctDay(log(), '2026-11-18', AT, '2026-11-19')!;
    expect(wed.completedDate).toBe('2026-11-18');
    expect(new Date(wed.completedAt).getTime()).toBe(local('2026-11-18T23:40:00'));
    const tue = correctDay(wed, '2026-11-17', AT, '2026-11-19')!;
    expect(dayOf(Date.parse(tue.completedAt))).toBe('2026-11-17');
    expect(tue.dayCorrection!.wasDate).toBe('2026-11-19');
    expect(undoDayCorrection(tue)).toEqual(log());
    expect(correctDay(wed, '2026-11-19', AT, '2026-11-19')).toEqual(log());
    expect('dayCorrection' in correctDay(wed, '2026-11-19', AT, '2026-11-19')!).toBe(false);
    expect(correctDay(log(), '2026-11-20', AT, '2026-11-19')).toBeUndefined();
    expect(correctDay(log(), '2026-11-19', AT, '2026-11-19')).toBeUndefined();
    const plain = log({ strengthData: undefined });
    expect(new Date(correctDay(plain, '2026-11-18', AT, '2026-11-19')!.completedAt).getTime()).toBe(local('2026-11-18T23:59:00'));
  });

  it('the choices name the planned day and the day it began, never a day ahead', () => {
    expect(dayChoices(log(), '2026-11-18', '2026-11-19')).toEqual([{ date: '2026-11-18', planned: true, beganAt: local('2026-11-18T23:20:00') }, { date: '2026-11-19', planned: false }]);
    expect(dayChoices(log({ strengthData: undefined }), undefined, '2026-11-25').map((c) => c.date)).toEqual(['2026-11-18', '2026-11-19', '2026-11-20']);
  });

  const run: ExternalActivity = { externalId: 'intervals.icu:i1', source: 'garmin', start: '2026-11-19T00:12:00', kind: 'run', durationSec: 2400, treadmill: false };
  const tpl = { id: 'tpl_easy_run', name: 'Rustig', type: 'cardio', sport: 'running', exercises: [], durationVariants: { full: 40, short: 30, minimum: 20 } } as unknown as SessionTemplate;
  const planned = (id: string, scheduledDate: string) => ({ id, templateId: tpl.id, scheduledDate, status: 'planned', order: 0 }) as unknown as PlannedSession;

  it('a run from the watch just after midnight goes to the open run of the evening before', () => {
    const sessions = [planned('wed', '2026-11-18'), planned('thu', '2026-11-19')];
    expect(proposeMatch(run, sessions, [tpl], [])?.session.id).toBe('wed');
    expect(proposeMatch(run, sessions, [tpl], [log({ plannedSessionId: 'wed' })])?.session.id).toBe('thu');
    expect(proposeMatch({ ...run, start: '2026-11-19T07:00:00' }, sessions, [tpl], [])?.session.id).toBe('thu');
    const draft = activityToDraft(run, tpl, sessions[0]);
    expect(draft.completedDate).toBe('2026-11-18');
    expect(dayOf(Date.parse(draft.completedAt))).toBe('2026-11-18');
    expect(undoDayCorrection({ id: 'x', ...draft })).toEqual({ id: 'x', ...activityToDraft(run, tpl, sessions[0]), completedDate: '2026-11-19', completedAt: new Date(local('2026-11-19T00:52:00')).toISOString(), dayCorrection: undefined });
    expect(activityToDraft(run, tpl, sessions[1]).dayCorrection).toBeUndefined();
    // Another source still sees the real moment.
    expect(isSameMoment(momentOfLog(draft)!, momentOfActivity({ ...run, externalId: 'health-connect:1' }))).toBe(true);
  });

  it('a hand log on another day is still the run of the watch', () => {
    const hand = correctDay({ ...log({ strengthData: undefined, type: 'cardio', sport: 'running', templateId: tpl.id, durationMinutes: 40 }) }, '2026-11-18', AT, '2026-11-19')!;
    expect(isOnDay(hand, '2026-11-19') && isOnDay(hand, '2026-11-18') && !isOnDay(hand, '2026-11-17')).toBe(true);
    expect(pairWithManualLogs([run], [hand])).toHaveLength(1);
  });

  const moved = (over: Partial<SessionLog> = {}) => correctDay(log({ strengthData: undefined, type: 'cardio', sport: 'running', templateId: tpl.id, durationMinutes: 40, completedAt: new Date(local('2026-11-19T20:00:00')).toISOString(), ...over }), '2026-11-18', AT, '2026-11-19')!;

  it('a moved hand log never takes another run of its old day, and one run at most', () => {
    const long: ExternalActivity = { ...run, externalId: 'intervals.icu:long', start: '2026-11-19T19:00:00', durationSec: 75 * 60 };
    const wed: ExternalActivity = { ...run, externalId: 'intervals.icu:wed', start: '2026-11-18T19:00:00', durationSec: 44 * 60 };
    const same: ExternalActivity = { ...run, externalId: 'intervals.icu:thu', start: '2026-11-19T19:00:00' };
    expect(pairWithManualLogs([long], [moved()])).toEqual([]);
    // The chosen day goes first, also when the old day fits better.
    expect(pairWithManualLogs([same, wed], [moved()]).map((p) => p.activity.externalId)).toEqual(['intervals.icu:wed']);
    // As before: the only run of a day goes with the only log of that day, whatever the length.
    expect(pairWithManualLogs([{ ...wed, durationSec: long.durationSec }], [moved()])).toHaveLength(1);
    // A log that stands on the old day itself is no longer in the way of the moved one, nor the other way round.
    const own = log({ id: 'own', strengthData: undefined, type: 'cardio', sport: 'running', templateId: tpl.id, durationMinutes: 75 });
    expect(pairWithManualLogs([long, wed], [moved(), own]).map((p) => `${p.activity.externalId} ${p.log.id}`).sort()).toEqual(['intervals.icu:long own', 'intervals.icu:wed k1']);
  });

  it('without a set on the new day the log keeps its time of day, never ahead of now', () => {
    const at = (l: SessionLog) => new Date(l.completedAt).getTime();
    expect(at(moved())).toBe(local('2026-11-18T20:00:00'));
    const morning = log({ strengthData: undefined, completedDate: '2026-11-18', completedAt: new Date(local('2026-11-18T08:40:00')).toISOString(), durationMinutes: 40 });
    expect(at(correctDay(morning, '2026-11-19', new Date(local('2026-11-19T21:00:00')).toISOString(), '2026-11-19')!)).toBe(local('2026-11-19T08:40:00'));
    const early = new Date(local('2026-11-19T06:00:00')).toISOString();
    expect(correctDay(morning, '2026-11-19', early, '2026-11-19')!.completedAt).toBe(early);
  });

  it('ticking off by itself stays out of it when a run of the night fits the evening before', () => {
    const sessions = [planned('wed', '2026-11-18'), planned('thu', '2026-11-19')];
    expect(autoTickMatch(run, sessions, [tpl], [], '2026-11-19')).toBeUndefined();
    expect(autoTickMatch(run, sessions, [tpl], [log({ plannedSessionId: 'wed' })], '2026-11-19')?.session.id).toBe('thu');
    expect(autoTickMatch({ ...run, start: '2026-11-19T07:00:00' }, sessions, [tpl], [], '2026-11-19')?.session.id).toBe('thu');
  });
});

describe('the edges', () => {
  it('isNightAfter needs a time', () => {
    expect(isNightAfter('2026-11-19T03:59:00', '2026-11-18')).toBe(true);
    expect(isNightAfter('2026-11-19T04:00:00', '2026-11-18')).toBe(false);
    expect(isNightAfter('2026-11-19', '2026-11-18')).toBe(false);
  });

  it('dayNearest takes the chosen day unless the old one lies nearer', () => {
    const l = { completedDate: '2026-11-15', completedAt: '', dayCorrection: { wasDate: '2026-11-16', wasAt: '', at: '' } };
    expect(['2026-11-14', '2026-11-15', '2026-11-16', '2026-11-18'].map((d) => dayNearest(l, d))).toEqual(['2026-11-15', '2026-11-15', '2026-11-16', '2026-11-16']);
  });

  it('a chosen day goes before the day of the plan', () => {
    const plan = plannedByIdOf([{ id: 'p', scheduledDate: '2026-11-19' }]);
    const l = { completedDate: '2026-11-18', plannedSessionId: 'p', source: 'macrofactor' as const };
    expect(logDay(l, plan)).toBe('2026-11-19');
    expect(logDay({ ...l, dayCorrection: { wasDate: '2026-11-17', wasAt: '2026-11-17T10:00:00.000Z', at: '2026-11-19T10:00:00.000Z' } }, plan)).toBe('2026-11-18');
  });

  it('a damaged correction loses only the field', () => {
    const base = { id: 'a', completedDate: '2026-11-18', completedAt: '2026-11-18T20:00:00.000Z' } as SessionLog;
    const good = { wasDate: '2026-11-19', wasAt: '2026-11-19T00:02:00.000Z', at: '2026-11-19T10:00:00.000Z' };
    expect(migrateLogDayCorrection(base)).toBe(base);
    expect(migrateLogDayCorrection({ ...base, dayCorrection: good })).toEqual({ ...base, dayCorrection: good });
    for (const bad of [null, 'x', {}, { ...good, wasDate: '2026-11-18' }, { ...good, wasDate: 'gisteren' }, { ...good, wasAt: 'x' }, { ...good, at: 5 }]) expect(migrateLogDayCorrection({ ...base, dayCorrection: bad as never })).toEqual(base);
  });
});
