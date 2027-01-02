import { describe, it, expect } from 'vitest';
import { describeCounts, diffHorizon, NO_PLAN_CHANGE } from './horizonChange';
import { applyPlanChangeItems } from '../planning/proposalEngine';
import type { PlannedSession, SessionTemplate } from '../../models/training';

const TODAY = '2026-10-21';
const tpl = (id: string, name: string): SessionTemplate => ({ id, name, type: 'hiking', durationVariants: { full: 60, short: 30 } } as SessionTemplate);
const templates = [tpl('tpl_long_run', 'Lange duurloop'), tpl('tpl_mountain_hike', 'Bergtocht'), tpl('tpl_easy_run', 'Rustige duurloop')];
const s = (id: string, templateId: string, date: string, over: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: '2026-10-19', status: 'planned', order: 0, ...over });

describe('diffHorizon', () => {
  it('gives what shifts, what becomes another training, what drops and what is added', () => {
    const before = [
      s('a', 'tpl_long_run', '2026-10-25'),
      s('b', 'tpl_easy_run', '2026-10-22'),
      s('c', 'tpl_easy_run', '2027-02-02'),
      s('past', 'tpl_easy_run', '2026-10-20'),
    ];
    const after = [
      { ...before[0], templateId: 'tpl_mountain_hike' },
      { ...before[1], scheduledDate: '2026-10-23' },
      before[3],
      s('n', 'tpl_easy_run', '2026-11-03'),
    ];
    const diff = diffHorizon({ before, after, logs: [], templates, today: TODAY, goalDay: '2027-01-15', reason: 'Volgt je nieuwe doeldatum.' });
    expect(diff.counts).toEqual({ moved: 1, changed: 1, added: 1, removed: 1 });
    const byId = new Map(diff.items.map((i) => [i.plannedSessionId ?? 'new', i]));
    expect(byId.get('a')).toMatchObject({ action: 'move', templateId: 'tpl_mountain_hike', restore: true, fromDate: '2026-10-25', toDate: '2026-10-25' });
    expect(byId.get('b')).toMatchObject({ action: 'move', toDate: '2026-10-23', restore: true });
    expect(byId.get('c')).toMatchObject({ action: 'remove', discard: true, restore: true });
    expect(byId.get('c')?.reason).toContain('hoofddoel');
    expect(byId.get('new')).toMatchObject({ action: 'add', restore: true, newSessionDraft: { templateId: 'tpl_easy_run', scheduledDate: '2026-11-03' } });
    expect(byId.has('past')).toBe(false);
    expect(diff.consequences).toContain('1 training vervalt');

    // Applied, it gives exactly the plan after the planning pass, without a lock.
    const applied = applyPlanChangeItems(diff.items, before, () => 'n2', { by: 'proposal', at: 'x' }).sessions;
    expect(applied.find((x) => x.id === 'a')).toMatchObject({ templateId: 'tpl_mountain_hike', status: 'planned' });
    expect(applied.find((x) => x.id === 'a')?.lock).toBeUndefined();
    expect(applied.some((x) => x.id === 'c')).toBe(false);
  });

  it('gives a skipped row that comes back its length', () => {
    const before = [s('a', 'tpl_long_run', '2026-10-25', { status: 'skipped' })];
    const { items } = diffHorizon({ before, after: [{ ...before[0], status: 'planned', plannedMinutes: 45 }], logs: [], templates, today: TODAY, goalDay: '2027-01-15', reason: '' });
    expect(items).toMatchObject([{ action: 'add', plannedSessionId: 'a', plannedMinutes: 45 }]);
    expect(applyPlanChangeItems(items, before, () => 'n', { by: 'proposal', at: 'x' }).sessions).toMatchObject([{ id: 'a', status: 'planned', plannedMinutes: 45 }]);
  });

  it('takes the mark of a period off a skipped row that comes back', () => {
    const before = [s('a', 'tpl_long_run', '2026-10-25', { status: 'skipped', leave: { periodId: 'gone', role: 'dropped', from: '2026-10-25' } })];
    const { items } = diffHorizon({ before, after: [{ ...before[0], status: 'planned' }], logs: [], templates, today: TODAY, goalDay: '2027-01-15', reason: '' });
    expect(applyPlanChangeItems(items, before, () => 'n', { by: 'proposal', at: 'x' }).sessions[0].leave).toBeUndefined();
  });

  it('names what you fixed that stays after the new goal day', () => {
    const mine = s('mine', 'tpl_easy_run', '2027-03-01', { lock: { by: 'user', at: '' } });
    const diff = diffHorizon({ before: [mine], after: [mine], logs: [], templates, today: TODAY, goalDay: '2027-01-15', reason: '' });
    expect(diff.items).toEqual([]);
    expect(diff.notes[0]).toContain('Rustige duurloop');
    expect(diff.notes[0]).toContain('zelf');
  });

  it('leaves logged trainings out of it', () => {
    const done = s('done', 'tpl_easy_run', '2026-10-21');
    const diff = diffHorizon({ before: [done], after: [], logs: [{ plannedSessionId: 'done' }], templates, today: TODAY, reason: '' });
    expect(diff.items).toEqual([]);
  });
});

describe('the heading of a proposal', () => {
  const none = { moved: 0, changed: 0, removed: 0, added: 0 };
  it('counts what only gets another length, and apart what only gets another climb or pack', () => {
    expect(describeCounts(none, 4, 2)).toMatch(/^4 trainingen krijgen een andere lengte en 2 trainingen krijgen andere hoogtemeters of een andere rugzak\. /);
    expect(describeCounts({ ...none, moved: 1 }, 5)).toMatch(/^6 trainingen verschuiven of krijgen een andere lengte\. /);
    expect(describeCounts(none, 0, 1)).toMatch(/^1 training krijgt andere hoogtemeters/);
    expect(describeCounts(none)).toBe(NO_PLAN_CHANGE);
  });
});

describe('diffHorizon: a stored rest row is an empty day', () => {
  const all = [...templates, { ...tpl('tpl_herstel', 'Herstelwandeling'), type: 'recovery' as const }];
  const diff = (before: PlannedSession[], after: PlannedSession[]) => diffHorizon({ before, after, logs: [], templates: all, today: TODAY, goalDay: '2027-01-15', reason: '' });

  it('goes along with Akkoord, but no sentence counts it', () => {
    const r = diff([s('rust', 'tpl_herstel', '2026-10-26'), s('a', 'tpl_easy_run', '2026-10-27')], [s('rust2', 'tpl_herstel', '2026-10-28')]);
    expect(r.items).toHaveLength(3);
    expect(r.trainings.map((i) => i.plannedSessionId)).toEqual(['a']);
    expect(r.consequences).toMatch(/^1 training vervalt\. /);
    expect(diff([s('rust', 'tpl_herstel', '2026-10-26')], []).consequences).toBe(NO_PLAN_CHANGE);
  });

  it('a training in its place comes in, and the other way round it goes', () => {
    const rest = s('x', 'tpl_herstel', '2026-10-26');
    const run = s('x', 'tpl_easy_run', '2026-10-26');
    expect(diff([rest], [run]).counts).toEqual({ moved: 0, changed: 0, added: 1, removed: 0 });
    expect(diff([run], [rest]).counts).toEqual({ moved: 0, changed: 0, added: 0, removed: 1 });
  });
});
