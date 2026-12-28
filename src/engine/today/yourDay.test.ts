import { describe, it, expect } from 'vitest';
import { dayOpens, looseTrainingDone, standingLines, tomorrowEntry, tomorrowText, trainingRowState } from './yourDay';
import { deriveSessionStatus } from '../history/sessionStatus';
import { weekPlan } from '../week/dayPlan';
import { todayISO } from '../../utils/dates';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';

const { templates, program } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const ps = (id: string, templateId: string, date: string, status: PlannedSession['status'] = 'planned', order = 0): PlannedSession => ({
  id, templateId, scheduledDate: date, weekStartDate: '2026-11-02', status, order,
});

describe('dayOpens', () => {
  const day = (sessions: PlannedSession[]) => weekPlan({ weekStart: '2026-11-02', sessions, logs: [], templateById: byId, today: '2026-11-04' }).day('2026-11-05');

  it('one training or only a walk opens itself; two trainings, a rest day and an empty day go to Week', () => {
    expect(dayOpens(day([ps('a', 'tpl_upper_b', '2026-11-05')]))).toMatchObject({ name: 'Bovenlichaam B', session: { id: 'a' } });
    expect(dayOpens(day([ps('w', 'tpl_walk', '2026-11-05')]))).toMatchObject({ session: { id: 'w' } });
    expect(dayOpens(day([ps('a', 'tpl_easy_run', '2026-11-05'), ps('b', 'tpl_upper_b', '2026-11-05', 'planned', 1)]))).toBe('week');
    expect(dayOpens(day([ps('r', 'tpl_herstel', '2026-11-05')]))).toBe('week');
    expect(dayOpens(day([]))).toBe('week');
  });
});

describe('tomorrowEntry', () => {
  it('gives the training of tomorrow with its duration', () => {
    const e = tomorrowEntry('2026-11-04', [ps('a', 'tpl_upper_b', '2026-11-05')], byId, program);
    expect(e.kind).toBe('training');
    expect(e.names).toEqual(['Bovenlichaam B']);
    expect(tomorrowText(e)).toMatch(/^Bovenlichaam B, \d+ min$/);
  });

  it('names every training of tomorrow, in the order of the day plan, with the minutes of all of them', () => {
    const easy = ps('a', 'tpl_easy_run', '2026-11-05');
    const hills = ps('b', 'tpl_hill_intervals', '2026-11-05', 'planned', 2);
    const minutes = (s: PlannedSession) => tomorrowEntry('2026-11-04', [s], byId, program).minutes ?? 0;
    const e = tomorrowEntry('2026-11-04', [easy, hills], byId, program);
    // The hard run first, although it was planned second.
    expect(e.names).toEqual(['Heuvelintervallen', 'Rustige duurloop']);
    expect(tomorrowText(e)).toBe(`Heuvelintervallen en Rustige duurloop, samen ${minutes(easy) + minutes(hills)} min`);
  });

  it('a rest day is there only when there is nothing else', () => {
    expect(tomorrowEntry('2026-11-04', [ps('a', 'tpl_herstel', '2026-11-05')], byId, program).kind).toBe('rest');
    const both = tomorrowEntry('2026-11-04', [ps('a', 'tpl_herstel', '2026-11-05'), ps('b', 'tpl_easy_run', '2026-11-05', 'planned', 1)], byId, program);
    expect(both.kind).toBe('training');
  });

  it('what is skipped does not count; nothing planned says so', () => {
    const e = tomorrowEntry('2026-11-04', [ps('a', 'tpl_easy_run', '2026-11-05', 'skipped'), ps('b', 'tpl_easy_run', '2026-11-06')], byId, program);
    expect(e.kind).toBe('none');
    expect(tomorrowText(e)).toBe('Niets gepland');
    expect(tomorrowText({ kind: 'rest' })).toBe('Rustdag, wandelen mag');
  });
});

// The line about tomorrow reads the day view, like the strip: a training of tomorrow that was already done today is
// gone.
const logOn = (s: PlannedSession, completedDate: string): SessionLog => ({
  id: `log-${s.id}`, plannedSessionId: s.id, templateId: s.templateId, type: byId.get(s.templateId)!.type, completedDate, completedAt: `${completedDate}T07:00:00Z`, variant: 'full', durationMinutes: 45, source: 'manual',
} as SessionLog);

describe('tomorrowEntry from the day view', () => {
  it('the training of tomorrow that is logged today is not named by the Morgen line; a free day says Niets gepland', () => {
    const upper = ps('a', 'tpl_upper_a', '2026-11-05');
    const e = tomorrowEntry('2026-11-04', [upper], byId, program, [logOn(upper, '2026-11-04')]);
    expect(e.kind).toBe('none');
    expect(tomorrowText(e)).toBe('Niets gepland');
    // Without a log it simply stays tomorrow.
    expect(tomorrowEntry('2026-11-04', [upper], byId, program, []).names).toEqual(['Bovenlichaam A']);
  });

  it('with a second training tomorrow it names that one, and a rest day stays a rest day', () => {
    const upper = ps('a', 'tpl_upper_a', '2026-11-05');
    const run = ps('b', 'tpl_easy_run', '2026-11-05', 'planned', 1);
    expect(tomorrowEntry('2026-11-04', [upper, run], byId, program, [logOn(upper, '2026-11-04')]).names).toEqual([byId.get('tpl_easy_run')!.name]);
    const rest = ps('r', 'tpl_herstel', '2026-11-05', 'planned', 1);
    expect(tomorrowEntry('2026-11-04', [upper, rest], byId, program, [logOn(upper, '2026-11-04')]).kind).toBe('rest');
  });

  it('across the week boundary: Sunday looks at Monday, also what you already did on Sunday', () => {
    const monday = ps('m', 'tpl_upper_a', '2026-11-09');
    expect(tomorrowEntry('2026-11-08', [monday], byId, program, []).names).toEqual(['Bovenlichaam A']);
    expect(tomorrowEntry('2026-11-08', [monday], byId, program, [logOn(monday, '2026-11-08')]).kind).toBe('none');
  });
});

describe('trainingRowState', () => {
  it('a skipped training of today does not look like it is still to do', () => {
    const skipped = ps('a', 'tpl_easy_run', todayISO(), 'skipped');
    expect(trainingRowState(deriveSessionStatus(skipped, []).status, false)).toBe('skipped');
    // Also when it would be the training whose turn it is.
    expect(trainingRowState(deriveSessionStatus(skipped, []).status, true)).toBe('skipped');
  });

  it('done, now and still to do', () => {
    expect(trainingRowState('completed', true)).toBe('done');
    expect(trainingRowState('today', true)).toBe('now');
    expect(trainingRowState('today', false)).toBe('todo');
    expect(trainingRowState('planned', false)).toBe('todo');
  });
});

describe('standingLines', () => {
  it('leaves the legs out while the morning question or its answer is on screen', () => {
    const input = { legsWord: 'Fris', legsLevel: 0, loadJump: 0.3 };
    expect(standingLines(input).map((l) => l.key)).toEqual(['legs']);
    expect(standingLines({ ...input, legsElsewhere: true })).toEqual([]);
    expect(standingLines({ ...input, legsLevel: 2, legsElsewhere: true })).toEqual([]);
    expect(standingLines({ ...input, legsLevel: 2, legsElsewhere: true, trainedSinceAnswer: true }).map((l) => l.warn)).toEqual([true]);
  });
});

describe('looseTrainingDone', () => {
  const log = (templateId: string, over: Partial<SessionLog> = {}) => ({ id: 'l', templateId, completedDate: '2026-11-04', durationMinutes: 30, ...over }) as SessionLog;

  it('a training that hangs on nothing in the plan counts as done today', () => {
    expect(looseTrainingDone([log('tpl_easy_run')], byId)).toBe(true);
    expect(looseTrainingDone([log('tpl_upper_b')], byId)).toBe(true);
  });

  it('a linked training, a walk and recovery do not', () => {
    expect(looseTrainingDone([log('tpl_easy_run', { plannedSessionId: 'p' })], byId)).toBe(false);
    const other = templates.filter((t) => t.type === 'recovery');
    expect(other.length).toBeGreaterThan(0);
    for (const t of other) expect(looseTrainingDone([log(t.id)], byId), t.id).toBe(false);
    expect(looseTrainingDone([], byId)).toBe(false);
  });
});
