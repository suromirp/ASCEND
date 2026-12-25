// Free days that you set yourself, and a training that you already did, when something is planned.
import { describe, it, expect, afterEach } from 'vitest';
import { computeStrengthPlacementPlanForCommittedRange } from '../forge/program/strengthScheduling';
import { setPlanLeave } from './leave';
import { reentryCatchUp } from '../body/reentry';
import type { CheckInput } from './weekValidator';
import { repairWeeks } from './weekRepair';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { TrainingAvailability } from '../../models/goalEngineConfig';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import type { LeavePeriod } from '../../models/leave';

const { templates } = buildDefaultProgramData();
const availability: TrainingAvailability = { allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], dailyTimeBudget: {}, longSessionDays: ['sun'], temporaryExceptions: [] };
const freeDay: LeavePeriod = { id: 'leave_a', kind: 'free_days', startDate: '2026-12-25', endDate: '2026-12-25' };
const strategy = (ids: string[]): StrengthProgramStrategy => ({
  id: 'blok', source: 'macrofactor_workouts', startDate: '2026-12-21', sessionsPerWeek: ids.length, splitType: 'upper_lower',
  sessionTemplateIds: ids, status: 'active', createdAt: '2026-12-14T00:00:00.000Z', updatedAt: '2026-12-14T00:00:00.000Z',
});

afterEach(() => setPlanLeave(undefined));

describe('strength block and a free day', () => {
  // Only Friday the 25th is open: the rest of the week is full.
  const full: PlannedSession[] = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-26', '2026-12-27'].map((d, i) => (
    { id: `r${i}`, templateId: 'tpl_easy_run', scheduledDate: d, weekStartDate: '2026-12-21', status: 'planned' as const, order: 0 }));
  const run = () => computeStrengthPlacementPlanForCommittedRange(strategy(['tpl_upper_b']), full, templates, availability, [], '2026-12-16', [], null, undefined);

  it('without a register the day is still just open (that was the leak)', () => {
    expect(JSON.stringify(run().changes)).toContain('2026-12-25');
  });
  it('with your free day nothing comes on 25 December', () => {
    setPlanLeave([freeDay]);
    expect(JSON.stringify(run().changes)).not.toContain('2026-12-25');
  });
});

describe('strength block in a full week with a free day', () => {
  const row = (id: string, templateId: string, date: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: '2026-12-21', status: 'planned', order: 0 });
  // A full week with a long run on every day, which the block never gives up, except an easy run on the free day
  // itself. So the only thing the block could still trade is on the 25th.
  const week = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-26', '2026-12-27'].map((d, i) => row(`r${i}`, 'tpl_long_run', d)).concat([row('vrij', 'tpl_easy_run', '2026-12-25')]);
  const four = ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b'];
  const run = () => computeStrengthPlacementPlanForCommittedRange(strategy(four), week, templates, availability, [], '2026-12-21', [], null, undefined);
  it('the fallback swaps nothing to the free day', () => {
    setPlanLeave([freeDay]);
    const hit = run().changes.filter((c) => c.toDate === '2026-12-25' || c.fromDate === '2026-12-25' || c.newSessionDraft?.scheduledDate === '2026-12-25');
    expect(hit).toEqual([]);
  });
  it('without a register it does swap there (that was the leak)', () => {
    const hit = run().changes.filter((c) => c.toDate === '2026-12-25' || c.newSessionDraft?.scheduledDate === '2026-12-25');
    expect(hit.length).toBeGreaterThan(0);
  });
});

describe('strength block and what you already did that week', () => {
  const upperOld: SessionTemplate = { ...templates.find((t) => t.id === 'tpl_upper_a')!, id: 'tpl_old_upper_a', name: 'Upper A' };
  const upperNew: SessionTemplate = { ...upperOld, id: 'tpl_new_upper_a', name: 'Upper A (3)' };
  const lowerNew: SessionTemplate = { ...templates.find((t) => t.id === 'tpl_lower_a')!, id: 'tpl_new_lower_a', name: 'Lower A (3)' };
  const all = [...templates, upperOld, upperNew, lowerNew];
  const done: PlannedSession = { id: 'oud', templateId: 'tpl_old_upper_a', scheduledDate: '2026-12-15', weekStartDate: '2026-12-14', status: 'planned', order: 0 };
  const log: SessionLog = { id: 'log1', plannedSessionId: 'oud', templateId: 'tpl_old_upper_a', type: 'strength', completedDate: '2026-12-15', completedAt: '', variant: 'full', durationMinutes: 60, source: 'manual' };
  const plan = () => computeStrengthPlacementPlanForCommittedRange(strategy(['tpl_new_upper_a', 'tpl_new_lower_a']), [done], all, availability, [log], '2026-12-16', [], null, undefined);

  it('the logged Upper A counts as the one of the block: only Lower A is added', () => {
    const adds = plan().changes.filter((c) => c.action === 'add' && c.newSessionDraft?.weekStartDate === '2026-12-14');
    expect(adds.map((c) => c.newSessionDraft!.templateId)).toEqual(['tpl_new_lower_a']);
  });
});

describe('the planning round and a free day', () => {
  const MONDAY = '2026-12-21';
  const row = (id: string, templateId: string, date: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: MONDAY, status: 'planned', order: 0 });
  const day = { preferredMinutes: 60, softFlexMinutes: 0 };
  // Two trainings on Monday are over your time: the repair looks for another day, and the only empty one is the free
  // day.
  const sessions = [row('a', 'tpl_easy_run', MONDAY), row('b', 'tpl_upper_a', MONDAY), row('c', 'tpl_upper_b', '2026-12-22'), row('d', 'tpl_lower_a', '2026-12-23'), row('e', 'tpl_easy_run', '2026-12-24'), row('f', 'tpl_easy_run', '2026-12-26'), row('g', 'tpl_long_run', '2026-12-27')];
  const input = (leave?: LeavePeriod[]): CheckInput => ({
    sessions, logs: [], templates, today: '2026-12-16', restDay: 3, goalDay: '2027-08-01', leave,
    dailyTimeBudget: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day },
  });
  it('never moves to your free day', () => {
    const r = repairWeeks(input([freeDay]));
    expect(r.repairs.some((x) => x.to === '2026-12-25')).toBe(false);
    expect(r.sessions.filter((s) => s.scheduledDate === '2026-12-25')).toEqual([]);
  });
});

describe('Rustiger instap and a free day', () => {
  const row = (id: string, templateId: string, date: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: date < '2026-12-21' ? '2026-12-14' : '2026-12-21', status: 'planned', order: 0 });
  // Bovenlichaam A of the 17th was missed. Tuesday to Thursday are full, Friday is your free day and Saturday is
  // empty.
  const sessions = [row('gemist', 'tpl_upper_a', '2026-12-17'), row('a', 'tpl_easy_run', '2026-12-21'), row('b', 'tpl_easy_run', '2026-12-22'), row('c', 'tpl_easy_run', '2026-12-23'), row('d', 'tpl_easy_run', '2026-12-24'), row('e', 'tpl_long_run', '2026-12-27')];
  const catchUp = (leave?: LeavePeriod[]) => reentryCatchUp({ week: { from: '2026-12-21', until: '2026-12-27', factor: 0.8 }, pauseFrom: '2026-12-14', today: '2026-12-21', plannedSessions: sessions, logs: [], templates, leave });
  it('does not put the missed training on your free day', () => {
    expect(catchUp([])?.toDate).toBe('2026-12-25');
    expect(catchUp([freeDay])?.toDate).toBe('2026-12-26');
  });
});
