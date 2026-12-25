import { describe, it, expect, afterEach } from 'vitest';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { applyPlanChangeItems } from './proposalEngine';
import { setFreshnessContext, setLongRunThenLegs } from './scheduler';
import type { PlannedSession, SessionLog } from '../../models/training';

const { templates } = buildDefaultProgramData();
const TODAY = '2026-11-04';
const row = (id: string, templateId: string, scheduledDate: string, weekStartDate: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate, status: 'planned', order: 0, ...extra });
const testLog = (): SessionLog => ({
  id: 'log-test', plannedSessionId: 'p-tue', templateId: 'tpl_test_run', type: 'cardio', completedDate: '2026-11-03', completedAt: '2026-11-03T10:00:00Z', variant: 'full', durationMinutes: 38, rpe: 9, source: 'manual',
  cardioData: { durationMinutes: 38, distanceKm: 6.1, source: 'manual' },
  bestEffort: { km: 5, minutes: 27.25, wholeKm: 6.1, wholeMinutes: 38, accepted: true, v: 2, stops: 4, stoppedSec: 124 },
} as SessionLog);
// Made-up week: leg day A is fixed on Thursday and the long run on Sunday.
const week = (): PlannedSession[] => [
  row('p-tue', 'tpl_test_run', '2026-11-03', '2026-11-02'),
  row('p-thu', 'tpl_lower_a', '2026-11-05', '2026-11-02', { lock: { by: 'user', at: '2026-10-27T10:00:00Z' } }),
  row('p-sat', 'tpl_hill_intervals', '2026-11-07', '2026-11-02'),
  row('p-sun', 'tpl_long_run', '2026-11-08', '2026-11-02'),
  row('p-mon', 'tpl_herstel', '2026-11-09', '2026-11-09'),
  row('p-thu2', 'tpl_easy_run', '2026-11-12', '2026-11-09'),
];
const inputs = (plannedSessions: PlannedSession[], restDay?: number): AdviceInputs => ({
  logs: [testLog()], plannedSessions, templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: TODAY,
  ...(restDay ? { extraSession: { restDay } as never } : {}),
});

afterEach(() => setFreshnessContext(undefined));

describe('TEST-RETRY checks its own final state', () => {
  for (const restDay of [undefined, 4]) {
    it(`rest day ${restDay ?? 'standaard'}: no new advice about the affected sessions after Akkoord`, () => {
      const before = computeAdvice(inputs(week(), restDay));
      const retry = before.find((a) => a.ruleId === 'TEST-RETRY');
      const knownIds = new Set(before.map((a) => a.id));
      const proposals = retry ? [retry.proposal!, ...(retry.options?.map((o) => o.proposal) ?? [])] : [];
      for (const p of proposals) {
        const after = applyPlanChangeItems(p.changes, week(), undefined, { by: 'proposal', proposalId: p.id, at: `${TODAY}T08:00:00Z` }).sessions;
        const touched = new Set(p.changes.map((c) => c.plannedSessionId));
        const fresh = computeAdvice(inputs(after, restDay)).filter((a) => !knownIds.has(a.id) && [a.proposal, ...(a.options?.map((o) => o.proposal) ?? [])].some((q) => q?.changes.some((c) => touched.has(c.plannedSessionId!))));
        expect(fresh.map((a) => `${a.ruleId} ${a.title}`)).toEqual([]);
      }
    });
  }

  // The plan keeps 48 hours between the long run and leg day A, and the advice follows the plan.
  const longThenLegs = () => week().map((s) => (s.id === 'p-sun' ? { ...s, scheduledDate: '2026-11-09', weekStartDate: '2026-11-09' } : s.id === 'p-thu' ? { ...s, scheduledDate: '2026-11-10', weekStartDate: '2026-11-09' } : s.id === 'p-mon' ? { ...s, status: 'skipped' as const } : s));
  it('the long endurance run and Benen A on two consecutive days give advice, just as in the planning', () => {
    const fresh = computeAdvice(inputs(longThenLegs())).filter((a) => a.ruleId === 'SAME-MUSCLE-SPACING');
    expect(fresh.length).toBe(1);
  });

  it('with Beenkracht on the day after the long endurance run they give no advice', () => {
    setLongRunThenLegs(true);
    try {
      expect(computeAdvice(inputs(longThenLegs())).filter((a) => a.ruleId === 'SAME-MUSCLE-SPACING')).toEqual([]);
    } finally {
      setLongRunThenLegs(false);
    }
  });
});
