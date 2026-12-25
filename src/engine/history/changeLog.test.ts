(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';

import { describe, expect, it } from 'vitest';
import { ADJUST_WINDOW_DAYS, adjustedIdsOf, adjustmentsSub, decidedLine, weekAdjustments } from './changeLog';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import type { PlannedSession, SessionTemplate } from '../../models/training';

const WEEK = '2026-11-09';
const TODAY = '2026-11-12';
const tpl = (id: string, name: string, type: SessionTemplate['type'] = 'cardio') => ({ id, name, type }) as SessionTemplate;
const templates = [tpl('long', 'Lange duurloop'), tpl('hills', 'Heuvelintervallen'), tpl('bw', 'Eigen gewicht', 'strength'), tpl('tempo', 'Tempoloop'), tpl('rest', 'Rustdag', 'recovery')];
const ps = (id: string, templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: WEEK, status: 'planned', order: 0, ...extra });

let n = 0;
function proposal(changes: PlanChangeItem[], extra: Partial<PlanChangeProposal> = {}): PlanChangeProposal {
  n += 1;
  const createdAt = extra.createdAt ?? `2026-11-1${Math.min(n, 2)}T08:00:0${n % 10}.000Z`;
  return { id: `p${n}`, trigger: 'plan_check', issue: 'Te veel zware dagen achter elkaar.', changes, alternatives: [], consequences: '', explanation: '', createdAt, resolvedAt: createdAt, resolution: 'accepted', ...extra };
}
const lockOf = (p: PlanChangeProposal) => ({ by: 'proposal' as const, proposalId: p.id, at: p.createdAt });
const lines = (list: ReturnType<typeof weekAdjustments>) => list.map((a) => `${a.name}: ${a.what}`);

describe('Aangepast door ASCEND, the examples', () => {
  it('Week replanning that puts a long endurance run back on the same day: no line', () => {
    const replan = proposal(
      [
        { plannedSessionId: 'old', action: 'remove', discard: true, generatedBy: ['engine/replanWeek.ts'] },
        { action: 'add', newSessionDraft: { templateId: 'long', scheduledDate: '2026-11-15', weekStartDate: WEEK }, restore: true, generatedBy: ['engine/replanWeek.ts'] },
      ],
      { id: 'replan_1', trigger: 'session_moved', issue: 'Week opnieuw gepland' },
    );
    const sessions = [ps('new', 'long', '2026-11-15')];
    expect(weekAdjustments([replan], sessions, templates, WEEK, TODAY)).toEqual([]);
  });

  it('the same addition and removal on one day by the app itself: no line either', () => {
    const p = proposal([
      { plannedSessionId: 'old', action: 'remove', reason: 'x' },
      { action: 'add', newSessionDraft: { templateId: 'long', scheduledDate: '2026-11-15', weekStartDate: WEEK }, replacesSessionId: 'old' },
    ], { trigger: 'weekly_prescription_computed' });
    const sessions = [ps('old', 'long', '2026-11-15', { status: 'skipped', lock: lockOf(p) }), ps('new', 'long', '2026-11-15', { lock: lockOf(p) })];
    expect(weekAdjustments([p], sessions, templates, WEEK, TODAY)).toEqual([]);
  });

  it('an addition next to a removal that can no longer be read: when in doubt no line', () => {
    const p = proposal([
      { plannedSessionId: 'gone', action: 'remove', discard: true },
      { action: 'add', newSessionDraft: { templateId: 'long', scheduledDate: '2026-11-15', weekStartDate: WEEK } },
    ]);
    expect(weekAdjustments([p], [ps('new', 'long', '2026-11-15', { lock: lockOf(p) })], templates, WEEK, TODAY)).toEqual([]);
  });

  const friToSat = proposal([{ plannedSessionId: 'h', action: 'move', fromDate: '2026-11-13', toDate: '2026-11-14', reason: 'Meer ruimte na je beendag.' }]);

  it('a proposal that moves from Friday to Saturday: one line', () => {
    const sessions = [ps('h', 'hills', '2026-11-14', { status: 'moved', lock: lockOf(friToSat) })];
    const out = weekAdjustments([friToSat], sessions, templates, WEEK, TODAY);
    expect(lines(out)).toEqual(['Heuvelintervallen: van vr 13 naar za 14']);
    expect(out[0].reason).toBe('Meer ruimte na je beendag.');
  });

  it('then back to Friday by yourself: no line', () => {
    const sessions = [ps('h', 'hills', '2026-11-13', { status: 'moved', lock: { by: 'user', at: '2026-11-12T09:00:00.000Z' } })];
    expect(weekAdjustments([friToSat], sessions, templates, WEEK, TODAY)).toEqual([]);
  });

  it('away by yourself and back to Saturday again: no line, because you placed it last', () => {
    // The lock on the row is yours, so the log no longer proves that ASCEND put it there.
    const sessions = [ps('h', 'hills', '2026-11-14', { status: 'moved', lock: { by: 'user', at: '2026-11-12T09:30:00.000Z' } })];
    expect(weekAdjustments([friToSat], sessions, templates, WEEK, TODAY)).toEqual([]);
  });

  it('a really extra training: one line "erbij"', () => {
    const p = proposal([{ action: 'add', newSessionDraft: { templateId: 'bw', scheduledDate: '2026-11-15', weekStartDate: WEEK }, reason: 'Je hebt ruimte voor een korte extra.' }], { trigger: 'session_completed' });
    const out = weekAdjustments([p], [ps('x', 'bw', '2026-11-15', { lock: lockOf(p) })], templates, WEEK, TODAY);
    expect(lines(out)).toEqual(['Eigen gewicht: erbij op zo 15']);
  });

  it('Ongedaan maken: no line', () => {
    const p = proposal([{ plannedSessionId: 'h', action: 'move', fromDate: '2026-11-13', toDate: '2026-11-14' }]);
    const undo = proposal([], { resolution: 'rejected', revertsProposalId: p.id, issue: 'Ongedaan gemaakt' });
    // Also when the row is still on Saturday: the proposal is reverted.
    const sessions = [ps('h', 'hills', '2026-11-14', { status: 'moved', lock: lockOf(p) })];
    expect(weekAdjustments([p, undo], sessions, templates, WEEK, TODAY)).toEqual([]);
  });

  it('a week in the future: the line is in the week where the training is now', () => {
    const p = proposal([{ plannedSessionId: 'f', action: 'move', fromDate: '2026-11-27', toDate: '2026-11-28' }]);
    const sessions = [ps('f', 'tempo', '2026-11-28', { weekStartDate: '2026-11-23', status: 'moved', lock: lockOf(p) })];
    expect(lines(weekAdjustments([p], sessions, templates, '2026-11-23', TODAY))).toEqual(['Tempoloop: van vr 27 naar za 28']);
    expect(weekAdjustments([p], sessions, templates, WEEK, TODAY)).toEqual([]);
  });
});

describe('Aangepast door ASCEND, the words', () => {
  it('lighter, different content, drops out and back in the plan again', () => {
    const p = proposal([
      { plannedSessionId: 'a', action: 'reduce' },
      { plannedSessionId: 'b', action: 'replace' },
      { plannedSessionId: 'c', action: 'remove' },
      { plannedSessionId: 'd', action: 'add', toDate: '2026-11-15', newSessionDraft: { templateId: 'long', scheduledDate: '2026-11-15', weekStartDate: WEEK } },
    ], { trigger: 'illness_resolved' });
    const sessions = [
      ps('a', 'tempo', '2026-11-11', { lock: lockOf(p) }),
      ps('b', 'long', '2026-11-10', { lock: lockOf(p) }),
      ps('c', 'bw', '2026-11-12', { status: 'skipped', lock: lockOf(p) }),
      ps('d', 'long', '2026-11-15', { lock: lockOf(p) }),
    ];
    expect(lines(weekAdjustments([p], sessions, templates, WEEK, TODAY))).toEqual([
      'Lange duurloop: andere invulling op di 10',
      'Tempoloop: lichter op wo 11',
      'Eigen gewicht: vervalt op do 12',
      'Lange duurloop: weer op zo 15',
    ]);
  });

  it('one line per training: the last change counts', () => {
    const a = proposal([{ plannedSessionId: 'h', action: 'move', fromDate: '2026-11-11', toDate: '2026-11-13' }], { createdAt: '2026-11-10T08:00:00.000Z' });
    const b = proposal([{ plannedSessionId: 'h', action: 'move', fromDate: '2026-11-13', toDate: '2026-11-14' }], { createdAt: '2026-11-11T08:00:00.000Z' });
    const sessions = [ps('h', 'hills', '2026-11-14', { status: 'moved', lock: lockOf(b) })];
    expect(lines(weekAdjustments([a, b], sessions, templates, WEEK, TODAY))).toEqual(['Heuvelintervallen: van vr 13 naar za 14']);
  });

  it('by ASCEND there and back to the old day: nothing on balance, no line', () => {
    const a = proposal([{ plannedSessionId: 'h', action: 'move', fromDate: '2026-11-13', toDate: '2026-11-14' }], { createdAt: '2026-11-10T08:00:00.000Z' });
    const b = proposal([{ plannedSessionId: 'h', action: 'move', fromDate: '2026-11-14', toDate: '2026-11-13' }], { createdAt: '2026-11-11T08:00:00.000Z' });
    const sessions = [ps('h', 'hills', '2026-11-13', { status: 'moved', lock: lockOf(b) })];
    expect(weekAdjustments([a, b], sessions, templates, WEEK, TODAY)).toEqual([]);
  });

  it('another proposal placed the row afterwards: the earlier one no longer says anything', () => {
    const a = proposal([{ plannedSessionId: 'h', action: 'reduce' }], { createdAt: '2026-11-10T08:00:00.000Z' });
    const sessions = [ps('h', 'hills', '2026-11-13', { lock: { by: 'proposal', proposalId: 'iets_anders', at: '2026-11-11T08:00:00.000Z' } })];
    expect(weekAdjustments([a], sessions, templates, WEEK, TODAY)).toEqual([]);
  });

  it('when and how it was decided, only if the log says so for certain', () => {
    expect(decidedLine({ at: '2026-11-10T09:00:00.000Z', how: 'akkoord' })).toBe('Dinsdag 10 november, na jouw Akkoord');
    expect(decidedLine({ at: '2026-11-10T09:00:00.000Z', how: 'vanzelf' })).toBe('Dinsdag 10 november, vanzelf met een melding');
    expect(decidedLine({ at: '2026-11-10T09:00:00.000Z' })).toBe('Dinsdag 10 november');
    const quick = proposal([{ plannedSessionId: 'h', action: 'reduce' }], { trigger: 'plan_check', createdAt: '2026-11-10T08:00:00.000Z', resolvedAt: '2026-11-10T08:00:00.000Z' });
    const asked = proposal([{ plannedSessionId: 'i', action: 'reduce' }], { trigger: 'session_skipped', createdAt: '2026-11-10T08:00:00.000Z', resolvedAt: '2026-11-10T08:01:00.000Z' });
    const unsure = proposal([{ plannedSessionId: 'j', action: 'reduce' }], { trigger: 'session_skipped', createdAt: '2026-11-10T08:00:00.000Z', resolvedAt: '2026-11-10T08:00:03.000Z' });
    const out = weekAdjustments([quick, asked, unsure], [ps('h', 'hills', '2026-11-13'), ps('i', 'tempo', '2026-11-13'), ps('j', 'long', '2026-11-13')], templates, WEEK, TODAY);
    expect(Object.fromEntries(out.map((a) => [a.sessionId, a.how]))).toEqual({ h: 'vanzelf', i: 'akkoord', j: undefined });
  });

  it('a week check you gave Akkoord on within 3 seconds is not called "vanzelf": only the date', () => {
    const tapped = proposal([{ plannedSessionId: 'h', action: 'move', fromDate: '2026-11-13', toDate: '2026-11-14' }], { trigger: 'plan_check', createdAt: '2026-11-10T08:00:00.000Z', resolvedAt: '2026-11-10T08:00:03.000Z' });
    const strength = proposal([{ plannedSessionId: 'a', action: 'reduce' }], { trigger: 'strength_program_changed', createdAt: '2026-11-10T08:00:00.000Z', resolvedAt: '2026-11-10T08:00:03.000Z' });
    const out = weekAdjustments([tapped, strength], [ps('h', 'hills', '2026-11-14', { status: 'moved', lock: lockOf(tapped) }), ps('a', 'tempo', '2026-11-12', { lock: lockOf(strength) })], templates, WEEK, TODAY);
    expect(out.map((a) => [a.sessionId, a.how])).toEqual([['a', undefined], ['h', undefined]]);
    expect(decidedLine(out[1])).toBe('Dinsdag 10 november');
  });

  it('the second line of the row counts trainings', () => {
    expect(adjustmentsSub(1, true)).toBe('1 training deze week');
    expect(adjustmentsSub(2, true)).toBe('2 trainingen deze week');
    expect(adjustmentsSub(3, false)).toBe('3 trainingen');
  });

  it('the week planning that fills in the content is not an adjustment; a move by that round is', () => {
    const p = proposal([
      { plannedSessionId: 'a', action: 'replace' },
      { plannedSessionId: 'b', action: 'reduce' },
      { plannedSessionId: 'h', action: 'move', fromDate: '2026-11-13', toDate: '2026-11-14' },
    ], { trigger: 'weekly_prescription_computed' });
    const sessions = [ps('a', 'long', '2026-11-15'), ps('b', 'tempo', '2026-11-12'), ps('h', 'hills', '2026-11-14')];
    expect(lines(weekAdjustments([p], sessions, templates, WEEK, TODAY))).toEqual(['Heuvelintervallen: van vr 13 naar za 14']);
  });

  it('a swap: both trainings get a line', () => {
    const p = proposal([
      { plannedSessionId: 'h', action: 'swap', fromDate: '2026-11-13', toDate: '2026-11-14', pairedWithSessionId: 't' },
      { plannedSessionId: 't', action: 'swap', fromDate: '2026-11-14', toDate: '2026-11-13', pairedWithSessionId: 'h' },
    ]);
    const sessions = [ps('h', 'hills', '2026-11-14', { status: 'moved', lock: lockOf(p) }), ps('t', 'tempo', '2026-11-13', { status: 'moved', lock: lockOf(p) })];
    expect(lines(weekAdjustments([p], sessions, templates, WEEK, TODAY))).toEqual(['Tempoloop: van za 14 naar vr 13', 'Heuvelintervallen: van vr 13 naar za 14']);
  });

  it('an addition with two equal trainings on that day: the slot points it out, otherwise when in doubt no line', () => {
    const p = proposal([{ action: 'add', newSessionDraft: { templateId: 'bw', scheduledDate: '2026-11-15', weekStartDate: WEEK } }]);
    const locked = [ps('x', 'bw', '2026-11-15'), ps('y', 'bw', '2026-11-15', { lock: lockOf(p) })];
    expect(weekAdjustments([p], locked, templates, WEEK, TODAY).map((a) => a.sessionId)).toEqual(['y']);
    const unsure = [ps('x', 'bw', '2026-11-15'), ps('y', 'bw', '2026-11-15', { lock: { by: 'proposal', proposalId: 'ander', at: 'x' } })];
    expect(weekAdjustments([p], unsure, templates, WEEK, TODAY)).toEqual([]);
  });

  it('the window counts from the decision, not from the calculation', () => {
    const p = proposal([{ plannedSessionId: 'a', action: 'reduce' }], { createdAt: '2026-10-27T08:00:00.000Z', resolvedAt: '2026-10-30T08:00:00.000Z' });
    expect(weekAdjustments([p], [ps('a', 'tempo', '2026-11-13')], templates, WEEK, TODAY)).toHaveLength(1);
  });

  it('the first build of your plan for a new goal is not an adjustment', () => {
    const p = proposal([{ action: 'add', restore: true, newSessionDraft: { templateId: 'long', scheduledDate: '2026-11-15', weekStartDate: WEEK } }], { trigger: 'goal_created', issue: 'Zo ziet je eerste week eruit' });
    expect(weekAdjustments([p], [ps('x', 'long', '2026-11-15')], templates, WEEK, TODAY)).toEqual([]);
  });
});

describe('Aangepast door ASCEND, the edge cases', () => {
  it('the day itself: a change today counts, one exactly the window ago too, one day earlier does not', () => {
    const today = proposal([{ plannedSessionId: 'a', action: 'reduce' }], { createdAt: '2026-11-12T07:00:00.000Z' });
    const edge = proposal([{ plannedSessionId: 'b', action: 'reduce' }], { createdAt: '2026-10-29T12:00:00.000Z' });
    const old = proposal([{ plannedSessionId: 'c', action: 'reduce' }], { createdAt: '2026-10-28T12:00:00.000Z' });
    expect(ADJUST_WINDOW_DAYS).toBe(14);
    const sessions = [ps('a', 'tempo', '2026-11-12'), ps('b', 'long', '2026-11-13'), ps('c', 'hills', '2026-11-14')];
    expect(weekAdjustments([today, edge, old], sessions, templates, WEEK, TODAY).map((a) => a.sessionId)).toEqual(['a', 'b']);
  });

  it('midnight in Europe/Amsterdam: 23:30 UTC is already the next day', () => {
    // 23:30 UTC is 00:30 the next day in Amsterdam: exactly 14 days before today.
    const p = proposal([{ plannedSessionId: 'a', action: 'reduce' }], { createdAt: '2026-10-28T23:30:00.000Z' });
    expect(weekAdjustments([p], [ps('a', 'tempo', '2026-11-12')], templates, WEEK, TODAY)).toHaveLength(1);
    const before = proposal([{ plannedSessionId: 'a', action: 'reduce' }], { createdAt: '2026-10-28T22:30:00.000Z' });
    expect(weekAdjustments([before], [ps('a', 'tempo', '2026-11-12')], templates, WEEK, TODAY)).toEqual([]);
  });

  it('a week boundary: from Sunday to Monday the line is only in the new week', () => {
    const p = proposal([{ plannedSessionId: 'l', action: 'move', fromDate: '2026-11-15', toDate: '2026-11-16' }]);
    const sessions = [ps('l', 'long', '2026-11-16', { weekStartDate: '2026-11-16', status: 'moved', lock: lockOf(p) })];
    expect(weekAdjustments([p], sessions, templates, WEEK, TODAY)).toEqual([]);
    expect(lines(weekAdjustments([p], sessions, templates, '2026-11-16', TODAY))).toEqual(['Lange duurloop: van zo 15 naar ma 16']);
  });

  it('a vacation or trek in the week: what made way counts, what the band explains does not', () => {
    const leave = { periodId: 'v1', kind: 'holiday' };
    const p = proposal([
      { plannedSessionId: 'moved', action: 'move', fromDate: '2026-11-12', toDate: '2026-11-15', leave: { ...leave, role: 'moved' } as never },
      { plannedSessionId: 'dropped', action: 'remove', leave: { ...leave, role: 'dropped' } as never },
    ], { trigger: 'leave_added', issue: 'Vakantie' });
    const sessions = [
      ps('moved', 'tempo', '2026-11-15', { status: 'moved', lock: lockOf(p), leave: { ...leave, role: 'moved' } as never }),
      ps('dropped', 'hills', '2026-11-13', { status: 'skipped', lock: lockOf(p), leave: { ...leave, role: 'dropped' } as never }),
    ];
    expect(lines(weekAdjustments([p], sessions, templates, WEEK, TODAY))).toEqual(['Tempoloop: van do 12 naar zo 15']);
  });

  it('a row you fixed yourself: no line, not for lighter either', () => {
    const p = proposal([{ plannedSessionId: 'a', action: 'reduce' }]);
    expect(weekAdjustments([p], [ps('a', 'tempo', '2026-11-13', { lock: { by: 'user', at: '2026-11-12T10:00:00.000Z' } })], templates, WEEK, TODAY)).toEqual([]);
  });

  it('a row that Week does not show gets no line: the old row of a catch up and a skipped rest day', () => {
    const p = proposal([{ plannedSessionId: 'old', action: 'remove' }, { plannedSessionId: 'r', action: 'remove' }]);
    const sessions = [
      ps('old', 'tempo', '2026-11-10', { status: 'skipped', lock: lockOf(p) }),
      ps('new', 'tempo', '2026-11-13', { catchUp: { fromId: 'old', fromDate: '2026-11-10' }, lock: { by: 'user', at: 'x' } }),
      ps('r', 'rest', '2026-11-11', { status: 'skipped', lock: lockOf(p) }),
    ];
    expect(weekAdjustments([p], sessions, templates, WEEK, TODAY)).toEqual([]);
  });

  it('the number, the lines and the day rows with the word come from the same outcome', () => {
    const p = proposal([
      { plannedSessionId: 'h', action: 'move', fromDate: '2026-11-13', toDate: '2026-11-14' },
      { plannedSessionId: 'a', action: 'reduce' },
    ]);
    const sessions = [ps('h', 'hills', '2026-11-14', { status: 'moved', lock: lockOf(p) }), ps('a', 'tempo', '2026-11-11', { lock: lockOf(p) }), ps('z', 'long', '2026-11-15')];
    const out = weekAdjustments([p], sessions, templates, WEEK, TODAY);
    expect(adjustedIdsOf(out)).toEqual(new Set(['h', 'a']));
    expect(adjustedIdsOf(out).size).toBe(out.length);
  });
});
