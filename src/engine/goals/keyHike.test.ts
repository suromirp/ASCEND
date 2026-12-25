import { describe, expect, it } from 'vitest';
import type { Program } from '../../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { addDays } from '../../utils/dates';
import { keyHikeOf, REHEARSAL_MIN_MINUTES, type KeyHikeInput } from './keyHike';

// A program without phases and with a pack weight of 12 kg, so the pack comes from the template.
const { templates: base } = buildDefaultProgramData();
const hike0 = base.find((t) => t.id === 'tpl_mountain_hike') as SessionTemplate;
const heavy: SessionTemplate = { ...hike0, outdoorTarget: { ...hike0.outdoorTarget, backpackWeightKg: 12 } };
const templates = base.map((t) => (t.id === heavy.id ? heavy : t));
const PROGRAM = { id: 'p', name: 'P', startDate: '2026-01-05', phases: [], packTargetKg: 12 } as unknown as Program;
const DATE = '2027-06-05';
const TODAY = '2027-06-01';
const TRIP = addDays(DATE, 30);

const plan = (id: string, date: string, minutes?: number, status: PlannedSession['status'] = 'planned') =>
  ({ id, templateId: heavy.id, scheduledDate: date, weekStartDate: date, status, ...(minutes ? { plannedMinutes: minutes } : {}) }) as PlannedSession;
const own = plan('ps_eigen', DATE, 300);

function input(over: Partial<KeyHikeInput> = {}): KeyHikeInput {
  return { template: heavy, date: DATE, today: TODAY, minutes: 300, tripDate: TRIP, program: null, sessionId: own.id, plannedSessions: [own], templates, logs: [], ...over };
}
const packLog = (date: string, kg: number) =>
  ({ id: `l-${date}`, templateId: heavy.id, type: 'hiking', completedDate: date, completedAt: `${date}T10:00:00.000Z`, variant: 'full', durationMinutes: 120, outdoorData: { durationMinutes: 120, backpackWeightKg: kg } }) as SessionLog;

describe('keyHikeOf: the dress rehearsal', () => {
  it('the longest walk from 8 weeks up to 10 days before the trek', () => {
    expect(keyHikeOf(input())).toEqual({ kind: 'rehearsal' });
  });
  it('not when a longer walk is planned in the window, or an equally long one earlier', () => {
    expect(keyHikeOf(input({ plannedSessions: [own, plan('ps_langer', addDays(DATE, 7), 330)] }))).toBeUndefined();
    expect(keyHikeOf(input({ plannedSessions: [own, plan('ps_eerder', addDays(DATE, -2), 300)] }))).toBeUndefined();
    // A skipped hike does not count, and neither does one outside the window.
    expect(keyHikeOf(input({ plannedSessions: [own, plan('ps_weg', addDays(DATE, 7), 330, 'skipped')] }))).toEqual({ kind: 'rehearsal' });
    expect(keyHikeOf(input({ plannedSessions: [own, plan('ps_afbouw', addDays(TRIP, -5), 400)] }))).toEqual({ kind: 'rehearsal' });
  });
  it('not outside the window, not shorter than a trek day, not without planning or trek', () => {
    expect(keyHikeOf(input({ tripDate: addDays(DATE, 70) }))).toBeUndefined();
    expect(keyHikeOf(input({ tripDate: addDays(DATE, 10) }))).toBeUndefined();
    expect(keyHikeOf(input({ minutes: REHEARSAL_MIN_MINUTES - 5 }))).toBeUndefined();
    expect(keyHikeOf(input({ plannedSessions: undefined }))).toBeUndefined();
    expect(keyHikeOf(input({ tripDate: undefined }))).toBeUndefined();
  });
  it('not when you already walked that long in the window', () => {
    const long = { ...packLog(addDays(DATE, -6), 0), durationMinutes: 300 };
    expect(keyHikeOf(input({ logs: [long] }))).toBeUndefined();
  });
  it('only a walk', () => {
    expect(keyHikeOf(input({ template: base.find((t) => t.id === 'tpl_long_run') as SessionTemplate }))).toBeUndefined();
  });
});

describe('keyHikeOf: the first time with the trek weight', () => {
  const first = (over: Partial<KeyHikeInput> = {}) => keyHikeOf(input({ tripDate: undefined, minutes: 120, program: PROGRAM, ...over }));
  it('the backpack of this trek reaches the backpack goal and no log carried it yet', () => {
    expect(first()).toEqual({ kind: 'firstPack', packKg: 12, tripPackKg: 12 });
  });
  it('not when a log already carried it, or an earlier planned walk asks for it', () => {
    expect(first({ logs: [packLog('2027-05-20', 12)] })).toBeUndefined();
    expect(first({ logs: [packLog('2027-05-20', 10)] })).toEqual({ kind: 'firstPack', packKg: 12, tripPackKg: 12 });
    expect(first({ plannedSessions: [own, plan('ps_eerder', addDays(DATE, -2))] })).toBeUndefined();
    // An earlier one that is logged already counts through its log.
    expect(first({ plannedSessions: [own, plan('ps_eerder', addDays(DATE, -2))], logs: [{ ...packLog(addDays(DATE, -2), 8), plannedSessionId: 'ps_eerder' }] })).toEqual({ kind: 'firstPack', packKg: 12, tripPackKg: 12 });
  });
  it('not without a backpack goal or with a lighter backpack', () => {
    expect(first({ program: null })).toBeUndefined();
    expect(first({ template: hike0, plannedSessions: [] })).toBeUndefined();
  });
  it('the dress rehearsal goes first', () => {
    expect(keyHikeOf(input({ program: PROGRAM }))).toEqual({ kind: 'rehearsal' });
  });
});
