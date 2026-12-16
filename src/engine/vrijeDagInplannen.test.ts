// I-463: vrije dagen die je zelf instelde en een training die je al deed, bij het inplannen.
// Testdata is nagemaakt.
import { describe, it, expect, afterEach } from 'vitest';
import { computeStrengthPlacementPlanForCommittedRange } from './strengthScheduling';
import { setPlanLeave } from './leave';
import { reentryCatchUp } from './reentry';
import { repairWeeks, type CheckInput } from './weekValidator';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { TrainingAvailability } from '../models/goalEngineConfig';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import type { LeavePeriod } from '../models/leave';

const { templates } = buildDefaultProgramData();
const availability: TrainingAvailability = { allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], dailyTimeBudget: {}, longSessionDays: ['sun'], temporaryExceptions: [] };
const freeDay: LeavePeriod = { id: 'leave_a', kind: 'free_days', startDate: '2026-12-25', endDate: '2026-12-25' };
const strategy = (ids: string[]): StrengthProgramStrategy => ({
  id: 'blok', source: 'macrofactor_workouts', startDate: '2026-12-21', sessionsPerWeek: ids.length, splitType: 'upper_lower',
  sessionTemplateIds: ids, status: 'active', createdAt: '2026-12-14T00:00:00.000Z', updatedAt: '2026-12-14T00:00:00.000Z',
});

afterEach(() => setPlanLeave(undefined));

describe('krachtblok en een vrije dag', () => {
  // Alleen vrijdag 25 december is open: de rest van de week zit vol.
  const full: PlannedSession[] = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-26', '2026-12-27'].map((d, i) => (
    { id: `r${i}`, templateId: 'tpl_easy_run', scheduledDate: d, weekStartDate: '2026-12-21', status: 'planned' as const, order: 0 }));
  const run = () => computeStrengthPlacementPlanForCommittedRange(strategy(['tpl_upper_b']), full, templates, availability, [], '2026-12-16', [], null, undefined);

  it('zonder register is de dag nog gewoon open (zo was het lek)', () => {
    expect(JSON.stringify(run().changes)).toContain('2026-12-25');
  });
  it('met je vrije dag komt er niets op 25 december', () => {
    setPlanLeave([freeDay]);
    expect(JSON.stringify(run().changes)).not.toContain('2026-12-25');
  });
});

describe('krachtblok in een volle week met een vrije dag', () => {
  const row = (id: string, templateId: string, date: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: '2026-12-21', status: 'planned', order: 0 });
  // Een volle week: op elke dag een lange duurloop (die geeft het blok nooit op), behalve de vrije dag zelf met een
  // rustige loop. Het enige wat het blok nog kan ruilen staat dus op 25 december.
  const week = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-26', '2026-12-27'].map((d, i) => row(`r${i}`, 'tpl_long_run', d)).concat([row('vrij', 'tpl_easy_run', '2026-12-25')]);
  const four = ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b'];
  const run = () => computeStrengthPlacementPlanForCommittedRange(strategy(four), week, templates, availability, [], '2026-12-21', [], null, undefined);
  it('de terugval ruilt niets naar de vrije dag', () => {
    setPlanLeave([freeDay]);
    const hit = run().changes.filter((c) => c.toDate === '2026-12-25' || c.fromDate === '2026-12-25' || c.newSessionDraft?.scheduledDate === '2026-12-25');
    expect(hit).toEqual([]);
  });
  it('zonder register ruilt hij er wel naartoe (zo was het lek)', () => {
    const hit = run().changes.filter((c) => c.toDate === '2026-12-25' || c.newSessionDraft?.scheduledDate === '2026-12-25');
    expect(hit.length).toBeGreaterThan(0);
  });
});

describe('krachtblok en wat je die week al deed', () => {
  const upperOld: SessionTemplate = { ...templates.find((t) => t.id === 'tpl_upper_a')!, id: 'tpl_old_upper_a', name: 'Upper A' };
  const upperNew: SessionTemplate = { ...upperOld, id: 'tpl_new_upper_a', name: 'Upper A (3)' };
  const lowerNew: SessionTemplate = { ...templates.find((t) => t.id === 'tpl_lower_a')!, id: 'tpl_new_lower_a', name: 'Lower A (3)' };
  const all = [...templates, upperOld, upperNew, lowerNew];
  const done: PlannedSession = { id: 'oud', templateId: 'tpl_old_upper_a', scheduledDate: '2026-12-15', weekStartDate: '2026-12-14', status: 'planned', order: 0 };
  const log: SessionLog = { id: 'log1', plannedSessionId: 'oud', templateId: 'tpl_old_upper_a', type: 'strength', completedDate: '2026-12-15', completedAt: '', variant: 'full', durationMinutes: 60, source: 'manual' };
  const plan = () => computeStrengthPlacementPlanForCommittedRange(strategy(['tpl_new_upper_a', 'tpl_new_lower_a']), [done], all, availability, [log], '2026-12-16', [], null, undefined);

  it('de gelogde Upper A telt als die van het blok: alleen Lower A komt erbij', () => {
    const adds = plan().changes.filter((c) => c.action === 'add' && c.newSessionDraft?.weekStartDate === '2026-12-14');
    expect(adds.map((c) => c.newSessionDraft!.templateId)).toEqual(['tpl_new_lower_a']);
  });
});

describe('de planningsronde en een vrije dag', () => {
  const MONDAY = '2026-12-21';
  const row = (id: string, templateId: string, date: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: MONDAY, status: 'planned', order: 0 });
  const day = { preferredMinutes: 60, softFlexMinutes: 0 };
  // Twee trainingen op maandag boven je tijd: de reparatie zoekt een andere dag, de enige lege is de vrije dag.
  const sessions = [row('a', 'tpl_easy_run', MONDAY), row('b', 'tpl_upper_a', MONDAY), row('c', 'tpl_upper_b', '2026-12-22'), row('d', 'tpl_lower_a', '2026-12-23'), row('e', 'tpl_easy_run', '2026-12-24'), row('f', 'tpl_easy_run', '2026-12-26'), row('g', 'tpl_long_run', '2026-12-27')];
  const input = (leave?: LeavePeriod[]): CheckInput => ({
    sessions, logs: [], templates, today: '2026-12-16', restDay: 3, goalDay: '2027-08-01', leave,
    dailyTimeBudget: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day },
  });
  it('schuift nooit naar je vrije dag', () => {
    const r = repairWeeks(input([freeDay]));
    expect(r.repairs.some((x) => x.to === '2026-12-25')).toBe(false);
    expect(r.sessions.filter((s) => s.scheduledDate === '2026-12-25')).toEqual([]);
  });
});

describe('Rustiger instap en een vrije dag', () => {
  const row = (id: string, templateId: string, date: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: date < '2026-12-21' ? '2026-12-14' : '2026-12-21', status: 'planned', order: 0 });
  // Gemist: Bovenlichaam A op 17 december. Dinsdag tot donderdag zijn vol, vrijdag is je vrije dag, zaterdag is leeg.
  const sessions = [row('gemist', 'tpl_upper_a', '2026-12-17'), row('a', 'tpl_easy_run', '2026-12-21'), row('b', 'tpl_easy_run', '2026-12-22'), row('c', 'tpl_easy_run', '2026-12-23'), row('d', 'tpl_easy_run', '2026-12-24'), row('e', 'tpl_long_run', '2026-12-27')];
  const catchUp = (leave?: LeavePeriod[]) => reentryCatchUp({ week: { from: '2026-12-21', until: '2026-12-27', factor: 0.8 }, pauseFrom: '2026-12-14', today: '2026-12-21', plannedSessions: sessions, logs: [], templates, leave });
  it('zet de gemiste training niet op je vrije dag', () => {
    expect(catchUp([])?.toDate).toBe('2026-12-25');
    expect(catchUp([freeDay])?.toDate).toBe('2026-12-26');
  });
});
