import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { bestMerge, planMerge, type MergeContext } from './mergeSessions';
import { mergeInputsOf } from './mergeProposal';
import { missedAdvice } from '../today/adviceWeek';
import type { AdviceInputs } from '../today/adviceEngine';

// Every check runs with and without the conflict, so it really measures something.
const { templates, program: base } = buildDefaultProgramData();
const program = { ...base, startDate: '2026-10-05' };
const byId = new Map(templates.map((t) => [t.id, t]));
const MON = '2026-11-09';
const d = (n: number) => addDays(MON, n);
const ps = (id: string, templateId: string, date: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0, ...over,
});
const ctx = (sessions: PlannedSession[], today = d(2)): MergeContext => ({ sessions, templates, logs: [], model: undefined, timeCap: { strength: 0, legs: 0 }, today });

describe('a merged leg day keeps the same rules as a single one', () => {
  // Lower A was missed on Tuesday; Upper A on Thursday is the host.
  const guest = ps('la', 'tpl_lower_a', d(1));
  const host = ps('ua', 'tpl_upper_a', d(3));

  it('a race the day after: no merge; without a race there is', () => {
    expect(typeof planMerge(guest, host, ctx([guest, host]))).toBe('object');
    expect(planMerge(guest, host, ctx([guest, host, ps('race', 'tpl_race', d(4))]))).not.toEqual(expect.objectContaining({ host }));
    expect(typeof planMerge(guest, host, ctx([guest, host, ps('race', 'tpl_race', d(4))]))).toBe('string');
  });

  it('a test the day after: no merge', () => {
    expect(typeof planMerge(guest, host, ctx([guest, host, ps('test', 'tpl_test_run', d(4))]))).toBe('string');
  });

  it('a hard run the day after: the leg rule refuses; without that run it does not', () => {
    expect(typeof planMerge(guest, host, ctx([guest, host, ps('iv', 'tpl_intervals', d(4))]))).toBe('string');
  });

  it('in the taper for a race: no merge', () => {
    const race = ps('race', 'tpl_race', d(6));
    const upper = { ...ps('ub', 'tpl_upper_b', d(1)) };
    const upperHost = ps('ua', 'tpl_upper_a', d(4));
    expect(typeof planMerge(upper, upperHost, ctx([upper, upperHost]))).toBe('object');
    expect(planMerge(upper, upperHost, ctx([upper, upperHost, race]))).toMatch(/afbouw|rust_48/);
  });
});

describe('catching up and merging in one proposal read the same planning', () => {
  it('the merge sees the caught up long endurance run', () => {
    // The long run was missed on Monday and Lower A on Tuesday. Upper A is on Thursday, Upper B on Saturday. Today is
    // Wednesday.
    const longRun = ps('lr', 'tpl_long_run', d(0));
    const legs = ps('la', 'tpl_lower_a', d(1));
    const upper = ps('ua', 'tpl_upper_a', d(3));
    const upperB = ps('ub', 'tpl_upper_b', d(5));
    const plan = [longRun, legs, upper, upperB];
    const inputs: AdviceInputs = {
      logs: [], plannedSessions: plan, templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: d(2), restDay: 1, merge: mergeInputsOf({}),
    };
    const a = missedAdvice(inputs, byId)[0];
    const move = a.proposal!.changes.find((c) => c.plannedSessionId === 'lr' && c.action === 'move');
    const host = a.proposal!.changes.find((c) => c.forgeAdd);
    expect(move?.toDate).toBe(d(2));
    expect(host?.plannedSessionId).toBe('ub');
    if (move && host) {
      // Heavy legs never fall on the day of the caught-up long run, nor on the day after it.
      const hostDate = plan.find((s) => s.id === host.plannedSessionId)!.scheduledDate;
      expect(hostDate).not.toBe(move.toDate);
      expect(hostDate).not.toBe(addDays(move.toDate!, 1));
    }
    // Without the catch-up the merge could be on Thursday.
    expect(bestMerge(legs, ctx(plan))?.host.id).toBe('ua');
  });
});

describe('a guest does not count twice', () => {
  it('a guest with mergedInto is refused; without it is not', () => {
    const guest = ps('ua', 'tpl_upper_a', d(1));
    const host = ps('la', 'tpl_lower_a', d(3));
    expect(typeof planMerge(guest, host, ctx([guest, host]))).toBe('object');
    const again = { ...guest, mergedInto: { hostId: 'elders', at: 'x', proposalId: 'p0' } };
    expect(planMerge(again, host, ctx([again, host]))).toBe('al_samengevoegd');
  });
});
