import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import { suggestMoveDates, type MoveSuggestion } from '../week/moveSuggestions';
import { feverTraining, type FeverFacts } from './feverMove';
import { setOpenDays } from '../week/openDays';
import { planIllnessChange } from './illness';

const { templates } = buildDefaultProgramData();
const TODAY = '2026-10-06';
const row = (id: string, templateId: string, scheduledDate: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate: '2026-10-05', status: 'planned', order: 0, ...extra });
const day = (date: string, extra: Partial<MoveSuggestion> = {}): MoveSuggestion => ({ date, free: true, note: '', proposal: { changes: [{ sessionId: 'x', templateId: '', templateName: '', fromDate: TODAY, toDate: date }], reason: '', resolved: true }, ...extra });
const DAYS = ['2026-10-08', '2026-10-09', '2026-10-10', '2026-10-11', '2026-10-12'].map((d) => day(d));
const facts = (sessions: PlannedSession[], over: Partial<FeverFacts> = {}): FeverFacts => ({ kind: 'below_neck', sessions, templateById: new Map(templates.map((t) => [t.id, t])), logs: [], today: TODAY, suggest: () => DAYS, ...over });

describe('your training when you report a fever', () => {
  it('moves an easy training three days on, and a heavy one five', () => {
    expect(feverTraining(facts([row('e', 'tpl_easy_run', TODAY)]))).toMatchObject({ kind: 'move', sessionId: 'e', to: '2026-10-09' });
    expect(feverTraining(facts([row('l', 'tpl_lower_a', TODAY)]))).toMatchObject({ kind: 'move', sessionId: 'l', to: '2026-10-11' });
  });
  it('does not move a training that soon comes back by itself, but names the day', () => {
    expect(feverTraining(facts([row('e', 'tpl_easy_run', TODAY), row('e2', 'tpl_easy_run', '2026-10-11')]))).toMatchObject({ kind: 'again', to: '2026-10-11' });
    // Far enough before it there is room for both.
    expect(feverTraining(facts([row('e', 'tpl_easy_run', TODAY), row('e2', 'tpl_easy_run', '2026-10-13')]))).toMatchObject({ kind: 'move', to: '2026-10-09' });
  });
  it('takes only a free day without another question', () => {
    expect(feverTraining(facts([row('e', 'tpl_easy_run', TODAY)], { suggest: () => [day('2026-10-09', { free: false }), day('2026-10-10', { twice: 'al een' })] }))).toBeUndefined();
  });
  it('names no day before you can have built back up, because that one may leave the plan too', () => {
    expect(feverTraining(facts([row('l', 'tpl_lower_a', TODAY), row('l2', 'tpl_lower_a', '2026-10-09')]))).toBeUndefined();
  });
  it('with the real days: never beside a test, on a day you do not train, or in the week before a race', () => {
    const real = (sessions: PlannedSession[]) => feverTraining(facts(sessions, { suggest: (id) => suggestMoveDates(sessions, templates, id, [], undefined, undefined, 'never', TODAY, 14, {}) }));
    const easy = row('e', 'tpl_easy_run', TODAY);
    expect(real([easy])).toMatchObject({ kind: 'move', to: '2026-10-09' });
    expect(real([easy, row('t', 'tpl_test_run', '2026-10-10')])).toMatchObject({ to: '2026-10-12' });
    expect(real([easy, row('r', 'tpl_race', '2026-10-12')])).toBeUndefined();
    setOpenDays({ allowedDays: ['tue', 'sat'], temporaryExceptions: [] });
    try { expect(real([easy])).toMatchObject({ to: '2026-10-10' }); } finally { setOpenDays(undefined); }
  });
  it('says nothing for a cold, a test, a race, a fixed appointment or a rest day', () => {
    expect(feverTraining(facts([row('e', 'tpl_easy_run', TODAY)], { kind: 'above_neck' }))).toBeUndefined();
    for (const r of [row('t', 'tpl_test_run', TODAY), row('r', 'tpl_race', TODAY), row('h', 'tpl_herstel', TODAY), row('f', 'tpl_easy_run', TODAY, { fixed: true } as never)]) expect(feverTraining(facts([r]))).toBeUndefined();
  });
  it('the proposal moves that one and takes the other off', () => {
    const sessions = [row('e', 'tpl_easy_run', TODAY), row('l', 'tpl_lower_a', '2026-10-07')];
    const plan = planIllnessChange({ action: 'report', kind: 'below_neck', move: { sessionId: 'e', to: '2026-10-09' } }, [], sessions, templates, [], TODAY)!;
    expect(plan.proposal.changes.map((c) => [c.plannedSessionId, c.action, c.toDate])).toEqual([['e', 'move', '2026-10-09'], ['l', 'remove', undefined]]);
  });
});
