import { describe, expect, it } from 'vitest';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { ScheduleProposal } from '../planning/scheduleProposals';
import { afterProposal, trainAnywayOptions, type TrainAnywayFacts } from './trainAnyway';

// A Friday without a training.
const TODAY = '2026-11-20';
const template = (id: string, name: string, type = 'run', extra = {}) => ({ id, name, type, durationMinutes: 40, blocks: [], ...extra }) as unknown as SessionTemplate;
const templates = [template('easy', 'Rustige duurloop'), template('legs', 'Benen', 'strength'), template('long', 'Lange duurloop'), template('rest', 'Rust', 'recovery'), template('test', 'Testloop', 'run', { roles: ['test'] })];
const row = (id: string, templateId: string, scheduledDate: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate: '2026-11-16', status: 'planned', order: 0, ...extra });
const moved = (sessions: PlannedSession[], more: Record<string, Partial<ScheduleProposal>> = {}) => (id: string, date: string): ScheduleProposal => {
  const s = sessions.find((x) => x.id === id)!;
  return { changes: [{ sessionId: id, templateId: s.templateId, templateName: s.templateId, fromDate: s.scheduledDate, toDate: date }], reason: '', resolved: true, ...more[id] };
};
const facts = (sessions: PlannedSession[], over: Partial<TrainAnywayFacts> = {}): TrainAnywayFacts => ({
  today: TODAY, sessions, logs: [], templateById: new Map(templates.map((t) => [t.id, t])), context: {}, propose: moved(sessions), ...over,
});
const ids = (f: TrainAnywayFacts) => trainAnywayOptions(f).map((o) => o.session.id);

describe('"Toch trainen" on an empty day', () => {
  const week = [row('a', 'easy', '2026-11-21'), row('b', 'long', '2026-11-22')];

  it('offers the trainings of the coming days, the nearest first, and says what their day becomes', () => {
    const options = trainAnywayOptions(facts(week));
    expect(options.map((o) => o.session.id)).toEqual(['a', 'b']);
    expect(options[0].line).toBe('Zaterdag wordt dan leeg.');
  });

  it('names what stays on the day it comes from', () => {
    expect(trainAnywayOptions(facts([...week, row('c', 'legs', '2026-11-21', { order: 1 })]))[0].line).toBe('Op zaterdag houd je Benen.');
  });

  it('leaves out a test, a rest day, a done or skipped training and a day too far away', () => {
    expect(ids(facts([row('t', 'test', '2026-11-21'), row('r', 'rest', '2026-11-21'), row('s', 'easy', '2026-11-22', { status: 'skipped' }), row('far', 'easy', '2026-11-28')]))).toEqual([]);
    expect(ids(facts(week, { logs: [{ id: 'l', plannedSessionId: 'a', date: TODAY }] as never }))).toEqual(['b']);
  });

  it('leaves out what lands too close to another heavy training', () => {
    expect(ids(facts(week, { propose: moved(week, { a: { resolved: false } }) }))).toEqual(['b']);
  });

  it('offers nothing with a fever, and does train on a holiday', () => {
    expect(ids(facts(week, { context: { illness: [{ id: 'i', kind: 'below_neck', startDate: TODAY }] as never } }))).toEqual([]);
    expect(ids(facts(week, { context: { leave: [{ id: 'h', kind: 'off', startDate: TODAY, endDate: TODAY }] as never } }))).toEqual(['a', 'b']);
  });

  it('draws the week with the move, and leaves the plan itself alone', () => {
    const after = afterProposal(week, moved(week)('a', TODAY));
    expect(after[0].scheduledDate).toBe(TODAY);
    expect(week[0].scheduledDate).toBe('2026-11-21');
  });
});
