import { describe, it, expect } from 'vitest';
import { replacedByPlanRows } from './replacedRows';
import type { PlannedSession, SessionLog } from '../models/training';
import type { PlanChangeItem, PlanChangeProposal } from '../models/planChange';

// I-351 en I-356: een training die het plan zelf verving (een Akkoord of een nieuw krachtblok) en die nooit gedaan
// is, gaat uit de planning. Wat je zelf oversloeg of deed blijft altijd. Alleen nagemaakte gegevens.

const ACCEPTED = '2026-12-01T09:00:00.000Z';
const row = (id: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId: 'tpl_upper_a', scheduledDate: date, weekStartDate: '2026-11-30', status: 'skipped', order: 1, ...extra,
});
const remove = (id: string, extra: Partial<PlanChangeItem> = {}): PlanChangeItem => ({ plannedSessionId: id, action: 'remove', generatedBy: ['engine/strengthScheduling.ts'], ...extra });
const proposal = (id: string, changes: PlanChangeItem[], extra: Partial<PlanChangeProposal> = {}): PlanChangeProposal => ({
  id, trigger: 'strength_program_changed', issue: 'Krachtblok', changes, alternatives: [], consequences: '', explanation: '',
  createdAt: ACCEPTED, resolvedAt: ACCEPTED, resolution: 'accepted', ...extra,
});
const log = (plannedSessionId: string): SessionLog => ({
  id: `log-${plannedSessionId}`, plannedSessionId, templateId: 'tpl_upper_a', type: 'strength', completedDate: '2026-12-03', completedAt: '2026-12-03T18:00:00.000Z', variant: 'full', durationMinutes: 50, source: 'manual',
} as SessionLog);

describe('replacedByPlanRows', () => {
  it('een rij die een nieuw krachtblok verving (zonder slot) gaat weg, ook als zijn dag al voorbij is', () => {
    const sessions = [row('a', '2026-12-03'), row('b', '2026-11-20')];
    const proposals = [proposal('p1', [remove('a')])];
    expect(replacedByPlanRows(sessions, proposals, [])).toEqual(['a']);
  });

  it('een rij die een voorstel met Akkoord verving gaat weg, alleen bij het voorstel van zijn slot', () => {
    const sessions = [
      row('a', '2026-12-04', { lock: { by: 'proposal', proposalId: 'p2', at: ACCEPTED } }),
      row('b', '2026-12-04', { lock: { by: 'proposal', proposalId: 'p-ander', at: ACCEPTED } }),
      row('c', '2026-12-04', { lock: { by: 'proposal', at: ACCEPTED } }),
    ];
    const proposals = [proposal('p2', [remove('a'), remove('b'), remove('c')], { trigger: 'schedule_anomaly_detected' }), proposal('p-ander', [])];
    expect(replacedByPlanRows(sessions, proposals, [])).toEqual(['a']);
  });

  it('een rij met een log blijft altijd staan', () => {
    const sessions = [row('a', '2026-12-03')];
    expect(replacedByPlanRows(sessions, [proposal('p1', [remove('a')])], [log('a')])).toEqual([]);
  });

  it('wat je zelf oversloeg blijft staan, ook als een voorstel hem eerder noemde', () => {
    const sessions = [row('a', '2026-12-03', { lock: { by: 'user', at: '2026-12-02T10:00:00.000Z' } })];
    expect(replacedByPlanRows(sessions, [proposal('p1', [remove('a')])], [])).toEqual([]);
  });

  it('een gemiste training die ASCEND zelf oversloeg (geen voorstel) blijft staan', () => {
    expect(replacedByPlanRows([row('a', '2026-11-20')], [], [])).toEqual([]);
  });

  it('een voorstel dat een voorbije training opruimt laat hem staan: dat is gemist, niet vervangen', () => {
    const sessions = [row('a', '2026-11-28')];
    expect(replacedByPlanRows(sessions, [proposal('p1', [remove('a')], { trigger: 'schedule_anomaly_detected' })], [])).toEqual([]);
  });

  it('ziek, pijn en periodes laten hun rijen staan', () => {
    const sessions = [row('z', '2026-12-03'), row('p', '2026-12-03'), row('v', '2026-12-03'), row('m', '2026-12-03', { leave: { periodId: 'v1', role: 'dropped', from: '2026-12-03' } })];
    const proposals = [
      proposal('pz', [remove('z')], { trigger: 'illness_reported' }),
      proposal('pp', [remove('p')], { trigger: 'injury_added' }),
      proposal('pv', [remove('v')], { trigger: 'leave_added' }),
      proposal('pm', [remove('m')]),
    ];
    expect(replacedByPlanRows(sessions, proposals, [])).toEqual([]);
  });

  it('een rij die Minder liet vervallen, en een test of wedstrijd blijven staan', () => {
    const sessions = [
      row('minder', '2026-12-03', { amount: { kind: 'strength', change: 'left_out' } as PlannedSession['amount'] }),
      row('test', '2026-12-03', { templateId: 'tpl_test_run' }),
      row('race', '2026-12-03', { templateId: 'tpl_race' }),
    ];
    const proposals = [proposal('p1', [remove('minder'), remove('test'), remove('race')])];
    expect(replacedByPlanRows(sessions, proposals, [])).toEqual([]);
  });

  it('een afgewezen, ongedaan gemaakt of onbeslist voorstel telt niet', () => {
    const sessions = [row('a', '2026-12-03'), row('b', '2026-12-03'), row('c', '2026-12-03')];
    const proposals = [
      proposal('p1', [remove('a')], { resolution: 'rejected' }),
      proposal('p2', [remove('b')]),
      { ...proposal('undo', []), revertsProposalId: 'p2', resolution: 'rejected' as const },
      proposal('p3', [remove('c')], { resolution: undefined, resolvedAt: undefined }),
    ];
    expect(replacedByPlanRows(sessions, proposals, [])).toEqual([]);
  });

  it('een rij die al met het voorstel wegging of nog gepland staat, of een onleesbaar moment, blijft buiten schot', () => {
    const sessions = [row('a', '2026-12-03', { status: 'planned' }), row('b', '2026-12-03')];
    const proposals = [proposal('p1', [remove('a'), remove('b', { discard: true })]), proposal('p2', [remove('b')], { resolvedAt: 'x', createdAt: 'x' })];
    expect(replacedByPlanRows(sessions, proposals, [])).toEqual([]);
  });
});
