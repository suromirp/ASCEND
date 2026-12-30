import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlanChangeProposal } from '../../models/planChange';
import type { PlannedSession, SessionLog } from '../../models/training';
import { loadInEnglish } from '../../test/english';
import { mondayOfWeek } from '../../utils/dates';
import { applyPlanChangeItems } from '../planning/proposalEngine';
import { newConcernLines } from './weekDrag';
import { weekConcerns } from './weekConcerns';
import { planWeekFix, weekNotice } from './weekFixProposal';
import { repairWeeks } from './weekRepair';
import { validateWeeks, type CheckInput } from './weekValidator';

// Two long runs of different weeks close together, and the test week of a full plan: the test trades days with strength
// and never with the long run when that puts two long runs in three days. Made-up plan.
const { templates } = buildDefaultProgramData();
const MON = '2027-04-12';
const lock = { by: 'user' as const, at: '2027-04-01T08:00:00Z' };
const row = (id: string, templateId: string, scheduledDate: string, over: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate: mondayOfWeek(scheduledDate), status: 'planned', order: 0, ...over });
const input = (sessions: PlannedSession[], over: Partial<CheckInput> = {}): CheckInput => ({ sessions, logs: [], templates, today: '2027-04-05', restDay: 5, goalDay: '2027-08-18', ...over });
const log = (day: string, over: Partial<SessionLog> = {}) => ({ id: 'log', templateId: 'tpl_long_run', plannedSessionId: 'l1', type: 'cardio', completedDate: day, completedAt: `${day}T08:00:00Z`, variant: 'full', durationMinutes: 80, source: 'manual', ...over }) as SessionLog;
const agreed = (sessions: PlannedSession[], p: PlanChangeProposal) => applyPlanChangeItems(p.changes, sessions, undefined, { by: 'proposal', at: 'x' }).sessions;
const at = (sessions: PlannedSession[], id: string) => sessions.find((s) => s.id === id)?.scheduledDate;
const apart = (i: CheckInput, week = MON) => weekConcerns(i, week).filter((c) => c.rule === 'LONG-APART');

describe('LONG-APART: two long runs across the border of the week', () => {
  const pair = (second: string, over: Partial<PlannedSession> = {}) => [row('l1', 'tpl_long_run', '2027-04-11'), row('l2', 'tpl_long_run', second, over)];

  it('names two long runs up to three days apart, and four days is fine', () => {
    expect(apart(input(pair('2027-04-13')))[0]).toMatchObject({
      headline: 'Twee lange trainingen staan dicht op elkaar.',
      fact: 'Lange duurloop staat op zondag 11 en op dinsdag 13, 2 dagen later. Liefst is dat minstens vier dagen later.',
    });
    expect(apart(input(pair('2027-04-14')))).toHaveLength(1);
    expect(apart(input(pair('2027-04-15')))).toEqual([]);
  });

  it('leaves a short long run and a missed one alone, and counts a done one on its own day', () => {
    expect(apart(input(pair('2027-04-13', { plannedMinutes: 45 })))).toEqual([]);
    expect(apart(input(pair('2027-04-13'), { today: '2027-04-12' }))).toEqual([]);
    expect(apart(input(pair('2027-04-13'), { today: '2027-04-12', logs: [log('2027-04-11')] }))).toHaveLength(1);
    expect(apart(input(pair('2027-04-13'), { today: '2027-04-12', logs: [log('2027-04-09')] }))).toEqual([]);
  });

  it('leaves a long run that was done short alone, and counts one done without a planned row', () => {
    const monday = { today: '2027-04-12' };
    expect(apart(input(pair('2027-04-14'), { ...monday, logs: [log('2027-04-11', { variant: 'short', durationMinutes: 30 })] }))).toEqual([]);
    expect(apart(input(pair('2027-04-14'), { ...monday, logs: [log('2027-04-11', { durationMinutes: 30 })] }))).toEqual([]);
    const loose = apart(input([row('l2', 'tpl_long_run', '2027-04-13')], { ...monday, logs: [log('2027-04-11', { plannedSessionId: undefined })] }));
    expect(loose[0].fact).toContain('Lange duurloop staat op zondag 11 en op dinsdag 13');
  });

  it('counts an import from a watch, and the same run twice in the log once', () => {
    const watch = log('2027-04-11', { variant: 'custom' });
    const copy = log('2027-04-11', { id: 'copy', variant: 'custom', plannedSessionId: undefined });
    for (const logs of [[watch], [copy], [watch, copy], [copy, watch]]) expect(apart(input(pair('2027-04-13'), { today: '2027-04-12', logs }))).toHaveLength(1);
  });

  it('counts a long run of last week that was done in this one', () => {
    expect(apart(input(pair('2027-04-14'), { today: '2027-04-13', logs: [log('2027-04-12')] }))).toHaveLength(1);
  });

  it('stores the proposal in Dutch while the app is in English', async () => {
    const plan = input(pair('2027-04-13', { lock, status: 'moved' }));
    const app = await loadInEnglish(async () => ({ ...(await import('./weekConcerns')), ...(await import('./weekFixProposal')) }));
    const concern = app.weekConcerns(plan, MON).find((c) => c.rule === 'LONG-APART')!;
    expect(concern.headline).toBe('Two long trainings are close together.');
    const { proposal } = app.planWeekFix(plan, concern, MON)!;
    expect(proposal!.issue).toBe('Meer dagen tussen je lange trainingen');
    expect(proposal!.changes[0].reason).toBe('Twee lange trainingen staan dicht op elkaar.');
  });

  it('offers nothing that leaves a new point once the lock of Akkoord is on it', () => {
    const rows = [row('l1', 'tpl_long_run', '2027-04-11'), row('l2', 'tpl_long_run', '2027-04-13'), row('test', 'tpl_test_run', '2027-04-15'), row('u1', 'tpl_upper_b', '2027-04-17'), row('u2', 'tpl_upper_a', '2027-04-18')];
    const plan = input(rows, { today: '2027-04-12', logs: [log('2027-04-11')] });
    const old = weekConcerns(plan, MON).map((c) => c.key);
    const fix = planWeekFix(plan, apart(plan)[0], MON);
    for (const p of fix ? [fix.proposal!, ...(fix.options ?? []).map((o) => o.proposal)] : []) {
      expect(weekConcerns({ ...plan, sessions: agreed(rows, p) }, MON).filter((c) => !old.includes(c.key))).toEqual([]);
    }
  });

  it('is only for Week: the planning run finds and moves nothing', () => {
    const plan = input(pair('2027-04-13'));
    expect(validateWeeks(plan).filter((f) => f.rule === 'LONG-APART')).toEqual([]);
    expect(repairWeeks(plan).repairs).toEqual([]);
  });

  it('offers another day or a shorter run, and the point is gone after Akkoord', () => {
    const plan = input(pair('2027-04-13', { lock, status: 'moved' }));
    const fix = planWeekFix(plan, apart(plan)[0], MON)!;
    const options = [fix.proposal!, ...(fix.options ?? []).map((o) => o.proposal)];
    expect(options.length).toBeGreaterThan(1);
    for (const p of options) {
      expect(p.changes.every((c) => c.action === 'move')).toBe(true);
      expect(apart(input(applyPlanChangeItems(p.changes, plan.sessions, undefined, { by: 'proposal', at: 'x' }).sessions))).toEqual([]);
    }
  });

  it('says it while you drag a long run there', () => {
    const plan = input([row('l1', 'tpl_long_run', '2027-04-11'), row('l2', 'tpl_long_run', '2027-04-18')]);
    expect(newConcernLines(plan, MON, 'l2', '2027-04-13')).toContain('Twee lange trainingen staan dicht op elkaar.');
    expect(newConcernLines(plan, MON, 'l2', '2027-04-17')).toEqual([]);
  });
});

describe('a test two days after the long run, in a full week', () => {
  const plan = (legs = 'tpl_lower_a') => [
    row('before', 'tpl_long_run', '2027-04-11'),
    row('test', 'tpl_test_run', '2027-04-13', { lock, status: 'moved' }),
    row('legs', legs, '2027-04-14'),
    row('upper', 'tpl_upper_b', '2027-04-15'),
    row('rest', 'tpl_herstel', '2027-04-16'),
    row('strides', 'tpl_strides_run', '2027-04-17'),
    row('long', 'tpl_long_run', '2027-04-18'),
  ];

  it('puts the test a day later, the legs after it and the upper body before it', () => {
    const notice = weekNotice(input(plan()), MON, true);
    const concern = notice.concerns.find((c) => c.rule === 'TEST-REST')!;
    const fix = notice.fixes[concern.key];
    expect(fix.rule).toBe('testRest');
    const { sessions } = applyPlanChangeItems(fix.proposal!.changes, plan(), undefined, { by: 'proposal', at: 'x' });
    expect(['test', 'legs', 'upper', 'long'].map((id) => at(sessions, id))).toEqual(['2027-04-14', '2027-04-15', '2027-04-13', '2027-04-18']);
    expect(weekConcerns(input(sessions), MON)).toEqual([]);
    for (const p of [fix.proposal!, ...(fix.options ?? []).map((o) => o.proposal)]) expect(p.changes.some((c) => c.plannedSessionId === 'long')).toBe(false);
  });

  it('keeps the long run away from one that was logged without a planned row', () => {
    const rows = plan().filter((s) => s.id !== 'before').map((s) => (s.id === 'long' || s.id === 'test' ? s : { ...s, lock }));
    const loose = input(rows, { today: '2027-04-12', logs: [log('2027-04-11', { variant: 'custom', plannedSessionId: undefined })] });
    const concern = weekConcerns(loose, MON).find((c) => c.rule === 'TEST-REST')!;
    const fix = planWeekFix(loose, concern, MON);
    const changes = fix ? [fix.proposal!, ...(fix.options ?? []).map((o) => o.proposal)].flatMap((p) => p.changes) : [];
    expect(changes.filter((c) => c.plannedSessionId === 'long' && (c.toDate ?? '') < '2027-04-15')).toEqual([]);
  });

  it('never offers the trade that puts two long runs in three days, also when nothing else fits', () => {
    const fixed = plan().map((s) => (s.id === 'legs' || s.id === 'upper' || s.id === 'strides' ? { ...s, lock } : s));
    const notice = weekNotice(input(fixed), MON, true);
    const concern = notice.concerns.find((c) => c.rule === 'TEST-REST')!;
    const fix = notice.fixes[concern.key];
    const changes = fix ? [fix.proposal!, ...(fix.options ?? []).map((o) => o.proposal)].flatMap((p) => p.changes) : [];
    expect(changes.some((c) => c.plannedSessionId === 'long' && c.toDate === '2027-04-13')).toBe(false);
  });
});
