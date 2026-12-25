// The row of a rest day does not say it is quiet next to an open training, and counts a loose training.
import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../../models/training';
import { weekPlan } from '../../week/dayPlan';
import { restRowText } from './restRow';

const { templates } = buildDefaultProgramData();
const templateById = new Map(templates.map((t) => [t.id, t]));
const MONDAY = '2026-11-16';
const TUE = '2026-11-17';
const row = (id: string, templateId: string, scheduledDate: string, over: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate: MONDAY, status: 'planned', order: 0, ...over });
const logFor = (s: PlannedSession, completedDate: string): SessionLog => ({
  id: `log-${s.id}`, plannedSessionId: s.id, templateId: s.templateId, type: templateById.get(s.templateId)!.type, completedDate, completedAt: `${completedDate}T07:00:00Z`, variant: 'full', durationMinutes: 40, source: 'manual',
} as SessionLog);
const loose = (templateId: string, completedDate: string): SessionLog => ({ ...logFor(row('x', templateId, completedDate), completedDate), id: 'los', plannedSessionId: undefined } as SessionLog);
const dayOf = (sessions: PlannedSession[], logs: SessionLog[]) => weekPlan({ weekStart: MONDAY, sessions, logs, templateById, today: TUE }).day(TUE);

describe('restRowText', () => {
  const rest = row('rest', 'tpl_herstel', TUE);
  const easy = row('easy', 'tpl_easy_run', TUE, { order: 1 });
  const upper = row('upper', 'tpl_upper_a', TUE, { order: 2 });

  it('without a training: deliberate recovery', () => {
    expect(restRowText(dayOf([rest], []), [], templateById)).toBe('bewust herstel');
  });

  it('an open training next to the rest day: not deliberate recovery', () => {
    expect(restRowText(dayOf([rest, easy], []), [], templateById)).toBe('Rustige duurloop staat nog open');
    expect(restRowText(dayOf([rest, easy, upper], []), [], templateById)).toBe('2 trainingen staan nog open');
  });

  it('done and open together', () => {
    const day = dayOf([rest, easy, upper], [logFor(easy, TUE)]);
    expect(restRowText(day, [], templateById)).toBe('Rustige duurloop gedaan, 1 nog open');
  });

  it('done: a training on the rest day itself, and two trainings', () => {
    expect(restRowText(dayOf([rest, easy], [logFor(easy, TUE)]), [], templateById)).toBe('Rustige duurloop gedaan');
    const upperFri = row('upper', 'tpl_upper_a', '2026-11-20');
    expect(restRowText(dayOf([rest, easy, upperFri], [logFor(easy, TUE), logFor(upperFri, TUE)]), [], templateById)).toBe('2 trainingen gedaan');
  });

  it('a training of another day you did on the rest day: it names that one, and it stays on its planned day', () => {
    const tempo = row('tempo', 'tpl_tempo_run', '2026-11-19');
    const plan = weekPlan({ weekStart: MONDAY, sessions: [rest, tempo], logs: [logFor(tempo, TUE)], templateById, today: TUE });
    expect(restRowText(plan.day(TUE), [], templateById)).toBe('Tempoloop gedaan');
    expect(plan.day('2026-11-19').sessions.map((s) => s.id)).toEqual(['tempo']);
  });

  it('a loose training that day counts, one of another day does not', () => {
    const day = dayOf([rest], []);
    const logs = [loose('tpl_easy_run', TUE)];
    expect(restRowText(day, logs, templateById)).toBe('Rustige duurloop gedaan');
    expect(restRowText(day, [loose('tpl_easy_run', '2026-11-18')], templateById)).toBe('bewust herstel');
    expect(restRowText(dayOf([rest, easy], [logFor(easy, TUE)]), logs, templateById)).toBe('2 trainingen gedaan');
  });
});
