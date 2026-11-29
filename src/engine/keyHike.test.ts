import { describe, expect, it } from 'vitest';
import type { Program } from '../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { buildDefaultProgramData } from '../data/defaultProgram';
import { addDays } from '../utils/dates';
import { keyHikeOf, REHEARSAL_MIN_MINUTES, type KeyHikeInput } from './keyHike';

// Nagemaakt: een programma zonder fases met een rugzakdoel van 12 kg; de rugzak komt dan uit het sjabloon.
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

describe('keyHikeOf: de generale repetitie', () => {
  it('de langste wandeling van 8 weken tot 10 dagen voor de tocht', () => {
    expect(keyHikeOf(input())).toEqual({ kind: 'rehearsal' });
  });
  it('niet als een langere wandeling in het venster gepland staat, of een even lange eerder', () => {
    expect(keyHikeOf(input({ plannedSessions: [own, plan('ps_langer', addDays(DATE, 7), 330)] }))).toBeUndefined();
    expect(keyHikeOf(input({ plannedSessions: [own, plan('ps_eerder', addDays(DATE, -2), 300)] }))).toBeUndefined();
    // Overgeslagen telt niet, buiten het venster telt niet.
    expect(keyHikeOf(input({ plannedSessions: [own, plan('ps_weg', addDays(DATE, 7), 330, 'skipped')] }))).toEqual({ kind: 'rehearsal' });
    expect(keyHikeOf(input({ plannedSessions: [own, plan('ps_afbouw', addDays(TRIP, -5), 400)] }))).toEqual({ kind: 'rehearsal' });
  });
  it('niet buiten het venster, niet korter dan een tochtdag, niet zonder planning of tocht', () => {
    expect(keyHikeOf(input({ tripDate: addDays(DATE, 70) }))).toBeUndefined();
    expect(keyHikeOf(input({ tripDate: addDays(DATE, 10) }))).toBeUndefined();
    expect(keyHikeOf(input({ minutes: REHEARSAL_MIN_MINUTES - 5 }))).toBeUndefined();
    expect(keyHikeOf(input({ plannedSessions: undefined }))).toBeUndefined();
    expect(keyHikeOf(input({ tripDate: undefined }))).toBeUndefined();
  });
  it('niet als je in het venster al zo lang wandelde', () => {
    const long = { ...packLog(addDays(DATE, -6), 0), durationMinutes: 300 };
    expect(keyHikeOf(input({ logs: [long] }))).toBeUndefined();
  });
  it('alleen een wandeling', () => {
    expect(keyHikeOf(input({ template: base.find((t) => t.id === 'tpl_long_run') as SessionTemplate }))).toBeUndefined();
  });
});

describe('keyHikeOf: de eerste keer met het tochtgewicht', () => {
  const first = (over: Partial<KeyHikeInput> = {}) => keyHikeOf(input({ tripDate: undefined, minutes: 120, program: PROGRAM, ...over }));
  it('de rugzak van deze tocht haalt het rugzakdoel en geen log droeg het al', () => {
    expect(first()).toEqual({ kind: 'firstPack', packKg: 12, tripPackKg: 12 });
  });
  it('niet als een log het al droeg, of een eerdere geplande wandeling het vraagt', () => {
    expect(first({ logs: [packLog('2027-05-20', 12)] })).toBeUndefined();
    expect(first({ logs: [packLog('2027-05-20', 10)] })).toEqual({ kind: 'firstPack', packKg: 12, tripPackKg: 12 });
    expect(first({ plannedSessions: [own, plan('ps_eerder', addDays(DATE, -2))] })).toBeUndefined();
    // Een eerdere die al gelogd is, telt via het log.
    expect(first({ plannedSessions: [own, plan('ps_eerder', addDays(DATE, -2))], logs: [{ ...packLog(addDays(DATE, -2), 8), plannedSessionId: 'ps_eerder' }] })).toEqual({ kind: 'firstPack', packKg: 12, tripPackKg: 12 });
  });
  it('niet zonder rugzakdoel of met een lichtere rugzak', () => {
    expect(first({ program: null })).toBeUndefined();
    expect(first({ template: hike0, plannedSessions: [] })).toBeUndefined();
  });
  it('de generale repetitie gaat voor', () => {
    expect(keyHikeOf(input({ program: PROGRAM }))).toEqual({ kind: 'rehearsal' });
  });
});
