import { describe, it, expect } from 'vitest';
import { classifyChangeImpact, needsConfirmation, describeChanges, noticeLines, askBeforeApplying } from './changeImpact';
import { computeScheduleFit } from './scheduleFit';
import type { PlannedSession, SessionTemplate } from '../../models/training';

// A Tuesday, so the forecast begins on the second Monday after it.
const asOf = '2026-09-29';
const session = (id: string, date: string, weekStart: string, templateId = 'tpl_a', order = 0): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: weekStart, status: 'planned', order });
const tpl = (id: string, name: string, minutes = 45): SessionTemplate => ({ id, name, type: 'cardio', durationVariants: { full: minutes } });

describe('classifyChangeImpact', () => {
  const sessions = [session('near', '2026-10-01', '2026-09-28'), session('far', '2026-10-21', '2026-10-19')];

  it('nothing to change is only a hint', () => {
    expect(classifyChangeImpact([], sessions, asOf)).toBe('hint');
  });

  it('a forecast-only move is a notice', () => {
    expect(classifyChangeImpact([{ plannedSessionId: 'far', action: 'move', fromDate: '2026-10-21', toDate: '2026-10-22' }], sessions, asOf)).toBe('notice');
  });

  it('a training that comes on top is a decision, however far ahead', () => {
    const add = { action: 'add' as const, newSessionDraft: { templateId: 'tpl_a', scheduledDate: '2026-10-22', weekStartDate: '2026-10-19' } };
    expect(classifyChangeImpact([add], sessions, asOf)).toBe('decision');
    expect([undefined, 'auto_small', 'always_ask', 'auto_all'].map((mode) => askBeforeApplying([add], sessions, asOf, mode as never))).toEqual([true, true, true, false]);
  });

  it('anything in this or next week, or any removal, is a decision', () => {
    expect(classifyChangeImpact([{ plannedSessionId: 'near', action: 'move', fromDate: '2026-10-01', toDate: '2026-10-02' }], sessions, asOf)).toBe('decision');
    expect(classifyChangeImpact([{ plannedSessionId: 'far', action: 'remove' }], sessions, asOf)).toBe('decision');
  });
});

describe('describeChanges: another training on its day', () => {
  it('says what it becomes, or that only the length changes', () => {
    const planned = [session('l', '2026-10-25', '2026-10-19', 'tpl_a')];
    const templates = [tpl('tpl_a', 'Lange duurloop'), tpl('tpl_b', 'Bergtocht')];
    expect(describeChanges([{ plannedSessionId: 'l', action: 'move', fromDate: '2026-10-25', toDate: '2026-10-25', templateId: 'tpl_b' }], planned, templates)).toEqual(['Lange duurloop op zo 25 oktober wordt Bergtocht']);
    expect(describeChanges([{ plannedSessionId: 'l', action: 'move', fromDate: '2026-10-25', toDate: '2026-10-25', plannedMinutes: 30 }], planned, templates)).toEqual(['Lange duurloop op zo 25 oktober: andere lengte']);
  });
});

describe('describeChanges: a training you moved yourself loses the mark of a period', () => {
  it('says that it stays, so the notice is never empty; a plain keep says nothing', () => {
    const planned = [session('l', '2026-10-25', '2026-10-19', 'tpl_a')];
    const templates = [tpl('tpl_a', 'Lange duurloop')];
    expect(describeChanges([{ plannedSessionId: 'l', action: 'keep', leave: null }], planned, templates)).toEqual(['Lange duurloop op zo 25 oktober blijft staan']);
    expect(describeChanges([{ plannedSessionId: 'l', action: 'keep' }], planned, templates)).toEqual([]);
  });
});

describe('askBeforeApplying: one rule for every automatic change (Warden Logica punt 3)', () => {
  const sessions = [session('near', '2026-10-01', '2026-09-28'), session('far', '2026-10-21', '2026-10-19')];
  it('Kleine wijzigingen automatisch: removing always asks first, also far away', () => {
    expect(askBeforeApplying([{ plannedSessionId: 'far', action: 'remove' }], sessions, asOf, 'auto_small')).toBe(true);
    expect(askBeforeApplying([{ plannedSessionId: 'far', action: 'move', fromDate: '2026-10-21', toDate: '2026-10-22' }], sessions, asOf, 'auto_small')).toBe(false);
    // Without a stored choice the advice counts: small changes go automatically.
    expect(askBeforeApplying([{ plannedSessionId: 'far', action: 'remove' }], sessions, asOf, undefined)).toBe(true);
  });
  it('Altijd eerst vragen: everything waits, Alles automatisch: nothing waits', () => {
    expect(askBeforeApplying([{ plannedSessionId: 'far', action: 'move', fromDate: '2026-10-21', toDate: '2026-10-22' }], sessions, asOf, 'always_ask')).toBe(true);
    expect(askBeforeApplying([{ plannedSessionId: 'near', action: 'remove' }], sessions, asOf, 'auto_all')).toBe(false);
    expect(askBeforeApplying([], sessions, asOf, 'always_ask')).toBe(false);
  });
});

describe('needsConfirmation', () => {
  it('follows the "Wijzigingen toepassen" setting', () => {
    expect(needsConfirmation('notice', 'always_ask')).toBe(true);
    expect(needsConfirmation('notice', 'auto_small')).toBe(false);
    expect(needsConfirmation('decision', 'auto_small')).toBe(true);
    expect(needsConfirmation('decision', 'auto_all')).toBe(false);
    expect(needsConfirmation('hint', 'always_ask')).toBe(false);
  });
});

describe('computeScheduleFit', () => {
  const templates = [tpl('tpl_a', 'Easy Run', 45), tpl('tpl_b', 'Upper A', 60)];
  const week = '2026-10-19';
  const planned = [session('s1', '2026-10-20', week, 'tpl_a', 0), session('s2', '2026-10-20', week, 'tpl_b', 1)];

  it('a stricter pairing preference moves only the session that no longer fits, within its week', () => {
    const { proposal } = computeScheduleFit({ plannedSessions: planned, templates, sessionLogs: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'never', asOf, settingLabel: 'Meerdere trainingen op één dag' });
    expect(proposal.changes).toHaveLength(1);
    expect(proposal.changes[0]).toMatchObject({ plannedSessionId: 's2', action: 'move', fromDate: '2026-10-20' });
    expect(proposal.changes[0].toDate).not.toBe('2026-10-20');
    expect(describeChanges(proposal.changes, planned, templates)[0]).toMatch(/^Upper A: di 20 oktober → /);
  });

  it('a relaxed setting changes nothing that is already planned, and says so', () => {
    const { proposal } = computeScheduleFit({ plannedSessions: planned, templates, sessionLogs: [], program: null, dailyTimeBudget: { tue: { preferredMinutes: 120, softFlexMinutes: 18 } }, sameDayPairingPreference: 'always', asOf, settingLabel: 'Meerdere trainingen op één dag' });
    expect(proposal.changes).toEqual([]);
    expect(proposal.consequences).toContain('past al');
  });
});

describe('computeSportEnableProposal', () => {
  it('puts a switched-on sport back on its usual day in upcoming weeks that miss it', async () => {
    const { computeSportEnableProposal } = await import('./scheduleFit');
    const run: SessionTemplate = { id: 'tpl_run', name: 'Easy Run', type: 'cardio', durationVariants: { full: 30 }, defaultDayOfWeek: 2 };
    const upper = tpl('tpl_b', 'Upper A', 60);
    const planned = [session('u1', '2026-10-21', '2026-10-19', 'tpl_b')];
    const { proposal } = computeSportEnableProposal([run], 'Hardlopen', planned, [run, upper], null, {}, 'automatic', asOf);
    expect(proposal.changes).toEqual([expect.objectContaining({ action: 'add', newSessionDraft: { templateId: 'tpl_run', scheduledDate: '2026-10-20', weekStartDate: '2026-10-19' } })]);
  });
});

describe('noticeLines: a rest row is an empty day', () => {
  const templates = [tpl('tpl_herstel', 'Herstelwandeling'), tpl('tpl_a', 'Kracht')].map((t) => (t.id === 'tpl_herstel' ? { ...t, type: 'recovery' as const } : t));
  const rows = [session('rust', '2026-09-29', '2026-09-28', 'tpl_herstel'), session('kracht', '2026-09-30', '2026-09-28')];

  it('only a rest row: one sentence, never "0 trainingen"', () => {
    expect(noticeLines([{ plannedSessionId: 'rust', action: 'remove', reason: '' }], rows, templates)).toEqual(['Je planning hoefde niet te veranderen.']);
  });

  it('beside a training only the training, and a training in its place comes in by its own name', () => {
    expect(noticeLines([{ plannedSessionId: 'rust', action: 'remove', reason: '' }, { plannedSessionId: 'kracht', action: 'remove', reason: '' }], rows, templates)).toHaveLength(1);
    const [line] = noticeLines([{ plannedSessionId: 'rust', action: 'swap', templateId: 'tpl_a', fromDate: '2026-09-29', toDate: '2026-09-29', reason: '' }], rows, templates);
    expect(line).toContain('Kracht toegevoegd op');
    expect(line).not.toContain('Herstelwandeling');
  });
});
