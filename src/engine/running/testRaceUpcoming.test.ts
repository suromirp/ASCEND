import { describe, it, expect } from 'vitest';
import { hasTestOrRaceThatDay, movedTestOrRace, nextTestOrRace, testOrRaceKind } from './testRaceUpcoming';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionTemplate } from '../../models/training';

const { templates } = buildDefaultProgramData();
const ps = (id: string, templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId, scheduledDate: date, weekStartDate: '2026-10-19', status: 'planned', order: 0, ...extra,
});

describe('movedTestOrRace', () => {
  const sessions = [ps('e', 'tpl_easy_run', '2026-10-23'), ps('t', 'tpl_test_run', '2026-10-28')];
  const move = (plannedSessionId: string, templateId?: string) => ({ action: 'move' as const, plannedSessionId, toDate: '2026-10-30', reason: '', ...(templateId ? { templateId } : {}) });

  it('finds a test that moves, and not another training', () => {
    expect(movedTestOrRace([move('e'), move('t')], sessions, templates)).toEqual({ toDate: '2026-10-30', kind: 'test' });
    expect(movedTestOrRace([move('e')], sessions, templates)).toBeUndefined();
  });

  it('a test that becomes another training is no test on its new day', () => {
    expect(movedTestOrRace([move('t', 'tpl_easy_run')], sessions, templates)).toBeUndefined();
    expect(movedTestOrRace([move('t'), { action: 'replace', plannedSessionId: 't', newTemplateId: 'tpl_easy_run', reason: '' } as never], sessions, templates)).toBeUndefined();
  });
});

describe('nextTestOrRace', () => {
  const sessions = [ps('a', 'tpl_easy_run', '2026-10-23'), ps('t', 'tpl_test_run', '2026-10-28'), ps('r', 'tpl_race', '2026-11-02')];

  it('finds the next test or race within two weeks', () => {
    expect(nextTestOrRace(sessions, [], '2026-10-22', templates)).toMatchObject({ kind: 'test', session: { id: 't' } });
  });

  it('skips a skipped or already run test', () => {
    expect(nextTestOrRace([ps('t', 'tpl_test_run', '2026-10-28', { status: 'skipped' }), sessions[2]], [], '2026-10-22', templates)).toMatchObject({ kind: 'race' });
    expect(nextTestOrRace(sessions, [{ plannedSessionId: 't' }], '2026-10-22', templates)).toMatchObject({ kind: 'race' });
  });

  it('looks at the role on the template, not at the id', () => {
    const custom: SessionTemplate = { ...templates.find((t) => t.id === 'tpl_easy_run')!, id: 'mijn_proef', roles: ['test'] };
    expect(nextTestOrRace([ps('x', 'mijn_proef', '2026-10-25')], [], '2026-10-22', [...templates, custom])).toMatchObject({ kind: 'test' });
    expect(testOrRaceKind('mijn_proef', [...templates, { ...custom, roles: ['race'] }])).toBe('race');
  });

  it('gives nothing back without a test or race nearby', () => {
    expect(nextTestOrRace(sessions, [], '2026-10-01', templates)).toBeUndefined();
  });
});

describe('hasTestOrRaceThatDay', () => {
  it('does not count a test that lapses', () => {
    expect(hasTestOrRaceThatDay([{ templateId: 'tpl_test_run' }], templates)).toBe(true);
    expect(hasTestOrRaceThatDay([{ templateId: 'tpl_test_run', change: 'vervalt' }, { templateId: 'tpl_easy_run' }], templates)).toBe(false);
  });
});
