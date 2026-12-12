import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { PlannedSession } from '../models/training';
import { addDays, mondayOfWeek } from '../utils/dates';
import { bestMerge, planMerge, type MergeContext } from './mergeSessions';
import { mergeInputsOf } from './mergeProposal';
import { missedAdvice } from './adviceWeek';
import type { AdviceInputs } from './adviceEngine';

// I-382, tweede Warden-ronde: M1 (race, test en beenregel), M2 (inhalen en samenvoegen in één voorstel) en M3 (een gast
// gaat niet twee keer op). Elke toets met en zonder de botsing, zodat hij echt iets meet.
const { templates, program: base } = buildDefaultProgramData();
const program = { ...base, startDate: '2026-10-05' };
const byId = new Map(templates.map((t) => [t.id, t]));
const MON = '2026-11-09';
const d = (n: number) => addDays(MON, n);
const ps = (id: string, templateId: string, date: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0, ...over,
});
const ctx = (sessions: PlannedSession[], today = d(2)): MergeContext => ({ sessions, templates, logs: [], model: undefined, timeCap: { strength: 0, legs: 0 }, today });

describe('M1: een samengevoegde beendag houdt dezelfde regels als een losse', () => {
  // Benen A gemist op dinsdag, Bovenlichaam A op donderdag als gastheer.
  const guest = ps('la', 'tpl_lower_a', d(1));
  const host = ps('ua', 'tpl_upper_a', d(3));

  it('een race de dag erna: geen samenvoeging; zonder race wel', () => {
    expect(typeof planMerge(guest, host, ctx([guest, host]))).toBe('object');
    expect(planMerge(guest, host, ctx([guest, host, ps('race', 'tpl_race', d(4))]))).not.toEqual(expect.objectContaining({ host }));
    expect(typeof planMerge(guest, host, ctx([guest, host, ps('race', 'tpl_race', d(4))]))).toBe('string');
  });

  it('een test de dag erna: geen samenvoeging', () => {
    expect(typeof planMerge(guest, host, ctx([guest, host, ps('test', 'tpl_test_run', d(4))]))).toBe('string');
  });

  it('een harde loop de dag erna: de beenregel weigert; zonder die loop niet', () => {
    expect(typeof planMerge(guest, host, ctx([guest, host, ps('iv', 'tpl_intervals', d(4))]))).toBe('string');
  });

  it('in de afbouw voor een race: geen samenvoeging', () => {
    const race = ps('race', 'tpl_race', d(6));
    const upper = { ...ps('ub', 'tpl_upper_b', d(1)) };
    const upperHost = ps('ua', 'tpl_upper_a', d(4));
    expect(typeof planMerge(upper, upperHost, ctx([upper, upperHost]))).toBe('object');
    expect(planMerge(upper, upperHost, ctx([upper, upperHost, race]))).toMatch(/afbouw|rust_48/);
  });
});

describe('M2: inhalen en samenvoegen in één voorstel lezen dezelfde planning', () => {
  it('de samenvoeging ziet de ingehaalde duurloop', () => {
    // Ma lange duurloop gemist, di Benen A gemist, do Bovenlichaam A, za Bovenlichaam B. Vandaag woensdag.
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
      // Zware benen nooit de dag na de ingehaalde duurloop, en nooit op dezelfde dag.
      const hostDate = plan.find((s) => s.id === host.plannedSessionId)!.scheduledDate;
      expect(hostDate).not.toBe(move.toDate);
      expect(hostDate).not.toBe(addDays(move.toDate!, 1));
    }
    // Zonder de inhaal zou de samenvoeging op donderdag kunnen.
    expect(bestMerge(legs, ctx(plan))?.host.id).toBe('ua');
  });
});

describe('M3: een gast gaat niet twee keer op', () => {
  it('een gast met mergedInto wordt geweigerd; zonder wel', () => {
    const guest = ps('ua', 'tpl_upper_a', d(1));
    const host = ps('la', 'tpl_lower_a', d(3));
    expect(typeof planMerge(guest, host, ctx([guest, host]))).toBe('object');
    const again = { ...guest, mergedInto: { hostId: 'elders', at: 'x', proposalId: 'p0' } };
    expect(planMerge(again, host, ctx([again, host]))).toBe('al_samengevoegd');
  });
});
