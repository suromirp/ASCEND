import { describe, it, expect } from 'vitest';
import { replacedByPlanRows } from './replacedRows';
import { applyPlanChangeItems } from './proposalEngine';
import { leftOutOfCount } from './weekLogs';
import { weekProgress } from './weekProfile';
import { restDaysToBringBack } from './restDayBack';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../models/training';
import type { PlanChangeItem, PlanChangeProposal } from '../models/planChange';

// I-351 en I-356: een training die het plan zelf verving (een Akkoord of een nieuw krachtblok) en die nooit gedaan
// is, gaat uit de planning. Wat je zelf oversloeg of deed blijft altijd, net als elke rij die een regel nog leest.
// Alleen nagemaakte gegevens.

const { templates } = buildDefaultProgramData();
const ACCEPTED = '2026-12-01T09:00:00.000Z';
const row = (id: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId: 'tpl_upper_a', scheduledDate: date, weekStartDate: '2026-11-30', status: 'skipped', order: 1, ...extra,
});
const remove = (id: string, extra: Partial<PlanChangeItem> = {}): PlanChangeItem => ({ plannedSessionId: id, action: 'remove', generatedBy: ['engine/strengthScheduling.ts'], ...extra });
const proposal = (id: string, changes: PlanChangeItem[], extra: Partial<PlanChangeProposal> = {}): PlanChangeProposal => ({
  id, trigger: 'strength_program_changed', issue: 'Krachtblok', changes, alternatives: [], consequences: '', explanation: '',
  createdAt: ACCEPTED, resolvedAt: ACCEPTED, resolution: 'accepted', ...extra,
});
const log = (plannedSessionId: string, date = '2026-12-03', templateId = 'tpl_upper_a'): SessionLog => ({
  id: `log-${plannedSessionId}`, plannedSessionId, templateId, type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 50, source: 'manual',
} as SessionLog);
const replaced = (sessions: PlannedSession[], proposals: PlanChangeProposal[], logs: SessionLog[] = [], openDraft?: string) =>
  replacedByPlanRows(sessions, proposals, logs, templates, { openDraft });

describe('replacedByPlanRows', () => {
  it('een rij die een nieuw krachtblok verving (zonder slot) gaat weg, ook als zijn dag al voorbij is', () => {
    const sessions = [row('a', '2026-12-03'), row('b', '2026-11-20')];
    expect(replaced(sessions, [proposal('p1', [remove('a')])])).toEqual(['a']);
  });

  it('een rij die een voorstel met Akkoord verving gaat weg, alleen bij het voorstel van zijn slot', () => {
    const sessions = [
      row('a', '2026-12-04', { lock: { by: 'proposal', proposalId: 'p2', at: ACCEPTED } }),
      row('b', '2026-12-04', { lock: { by: 'proposal', proposalId: 'p-ander', at: ACCEPTED } }),
      row('c', '2026-12-04', { lock: { by: 'proposal', at: ACCEPTED } }),
    ];
    const proposals = [proposal('p-ander', [], { resolvedAt: '2026-11-30T09:00:00.000Z' }), proposal('p2', [remove('a'), remove('b'), remove('c')], { trigger: 'schedule_anomaly_detected' })];
    expect(replaced(sessions, proposals)).toEqual(['a']);
  });

  it('een rij met een log blijft altijd staan', () => {
    expect(replaced([row('a', '2026-12-03')], [proposal('p1', [remove('a')])], [log('a')])).toEqual([]);
  });

  it('wat je zelf oversloeg blijft staan, ook als een voorstel hem eerder noemde', () => {
    const sessions = [row('a', '2026-12-03', { lock: { by: 'user', at: '2026-12-02T10:00:00.000Z' } })];
    expect(replaced(sessions, [proposal('p1', [remove('a')])])).toEqual([]);
  });

  it('een rij van jou die een voorstel liet vervallen blijft staan (wasYours), en de reden blijft die van het voorstel', () => {
    const mine = row('a', '2026-12-03', { status: 'planned', lock: { by: 'user', at: '2026-11-29T10:00:00.000Z' } });
    const lock = { by: 'proposal' as const, proposalId: 'p1', at: ACCEPTED };
    const after = applyPlanChangeItems([remove('a')], [mine], undefined, lock).sessions;
    expect(after[0].lock).toEqual({ ...lock, wasYours: true });
    expect(replaced(after, [proposal('p1', [remove('a')], { trigger: 'schedule_anomaly_detected' })])).toEqual([]);
    // Een verplaatste rij met een voorstelslot: ook van jou geweest, of niet te zien. Blijft.
    const moved = row('b', '2026-12-03', { movedFromDate: '2026-12-02', lock: { by: 'proposal', proposalId: 'p2', at: ACCEPTED } });
    expect(replaced([moved], [proposal('p2', [remove('b')], { trigger: 'schedule_anomaly_detected' })])).toEqual([]);
  });

  it('een gemiste training die ASCEND zelf oversloeg (geen voorstel) blijft staan', () => {
    expect(replaced([row('a', '2026-11-20')], [])).toEqual([]);
  });

  it('jouw overslaan of missen via een voorstel (Volle week, inhalen) blijft staan, net als in de telling', () => {
    const sessions = [row('a', '2026-12-03'), row('b', '2026-12-03')];
    const proposals = [proposal('p1', [remove('a')], { trigger: 'session_skipped' }), proposal('p2', [remove('b')], { trigger: 'session_missed' as PlanChangeProposal['trigger'] })];
    expect(replaced(sessions, proposals)).toEqual([]);
  });

  it('een voorstel dat een voorbije training opruimt laat hem staan: dat is gemist, niet vervangen', () => {
    expect(replaced([row('a', '2026-11-28')], [proposal('p1', [remove('a')], { trigger: 'schedule_anomaly_detected' })])).toEqual([]);
  });

  it('ziek, pijn en periodes laten hun rijen staan', () => {
    const sessions = [row('z', '2026-12-03'), row('p', '2026-12-03'), row('v', '2026-12-03'), row('m', '2026-12-03', { leave: { periodId: 'v1', role: 'dropped', from: '2026-12-03' } })];
    const proposals = [
      proposal('pz', [remove('z')], { trigger: 'illness_reported' }),
      proposal('pp', [remove('p')], { trigger: 'injury_added' }),
      proposal('pv', [remove('v')], { trigger: 'leave_added' }),
      proposal('pm', [remove('m')]),
    ];
    expect(replaced(sessions, proposals)).toEqual([]);
  });

  it('Minder, een test, een wedstrijd, Herstel en een onbekend sjabloon blijven staan', () => {
    const sessions = [
      row('minder', '2026-12-03', { amount: { kind: 'strength', change: 'left_out' } }),
      row('test', '2026-12-03', { templateId: 'tpl_test_run' }),
      row('race', '2026-12-03', { templateId: 'tpl_race' }),
      row('herstel', '2026-12-03', { templateId: 'tpl_herstel' }),
      row('weg', '2026-12-03', { templateId: 'tpl_bestaat_niet' }),
    ];
    expect(replaced(sessions, [proposal('p1', sessions.map((s) => remove(s.id)))])).toEqual([]);
  });

  it('een rij met een open concept in Forge blijft staan', () => {
    expect(replaced([row('a', '2026-12-03')], [proposal('p1', [remove('a')])], [], 'a')).toEqual([]);
  });

  it('een afgewezen, ongedaan gemaakt of onbeslist voorstel telt niet', () => {
    const sessions = [row('a', '2026-12-03'), row('b', '2026-12-03'), row('c', '2026-12-03')];
    const proposals = [
      proposal('p1', [remove('a')], { resolution: 'rejected' }),
      proposal('p2', [remove('b')]),
      { ...proposal('undo', []), revertsProposalId: 'p2', resolution: 'rejected' as const },
      proposal('p3', [remove('c')], { resolution: undefined, resolvedAt: undefined }),
    ];
    expect(replaced(sessions, proposals)).toEqual([]);
  });

  it('een discard, een rij die nog gepland staat of een onleesbaar moment blijft buiten schot', () => {
    const sessions = [row('a', '2026-12-03', { status: 'planned' }), row('b', '2026-12-03')];
    const proposals = [proposal('p1', [remove('a'), remove('b', { discard: true })], { resolvedAt: '2026-11-30T09:00:00.000Z' }), proposal('p2', [remove('b')], { resolvedAt: 'x', createdAt: 'x' })];
    expect(replaced(sessions, proposals)).toEqual([]);
  });

  it('keten: krachtblok haalt weg, een voorstel zet terug, daarna slaat ASCEND hem zelf over: de rij blijft', () => {
    const start = row('a', '2026-12-05', { status: 'planned' });
    const block = proposal('p-blok', [remove('a')], { resolvedAt: '2026-12-01T09:00:00.000Z' });
    let sessions = applyPlanChangeItems(block.changes, [start]).sessions;
    expect(replaced(sessions, [block])).toEqual(['a']);
    const back = proposal('p-terug', [{ plannedSessionId: 'a', action: 'add', restore: true, newSessionDraft: { templateId: 'tpl_upper_a', scheduledDate: '2026-12-05', weekStartDate: '2026-11-30' } }], { trigger: 'goal_changed', resolvedAt: '2026-12-02T09:00:00.000Z' });
    sessions = applyPlanChangeItems(back.changes, sessions).sessions;
    expect(sessions[0].status).toBe('planned');
    // Overgeslagen zonder voorstel (Niet gedaan? vanzelf): geen slot, geen nieuw record.
    sessions = sessions.map((s) => ({ ...s, status: 'skipped' as const }));
    expect(replaced(sessions, [block, back])).toEqual([]);
  });

  it('een Herstel-rij die een voorstel liet vervallen blijft, zodat REST-BACK hem terug kan zetten', () => {
    // Maandag 7 december is de rustdag; zondag 6 december is getraind. Een voorstel haalde Herstel op maandag weg.
    const herstel = row('herstel', '2026-12-07', { templateId: 'tpl_herstel', weekStartDate: '2026-12-07', lock: { by: 'proposal', proposalId: 'p-rust', at: ACCEPTED } });
    const proposals = [proposal('p-rust', [remove('herstel', { reason: 'Rustdag niet nodig.' })], { trigger: 'new_training_data' })];
    const logs = [log('zondag', '2026-12-06', 'tpl_long_run')];
    expect(replaced([herstel], proposals, logs)).toEqual([]);
    expect(restDaysToBringBack({ plannedSessions: [herstel], logs, templates, today: '2026-12-05', restDay: 1 }).map((s) => s.id)).toEqual(['herstel']);
  });

  it('weghalen verandert de telling niet: elke rij die gaat telde al niet mee', () => {
    const week = [
      row('gedaan1', '2026-11-23', { status: 'planned', weekStartDate: '2026-11-23' }),
      row('gedaan2', '2026-11-24', { status: 'planned', weekStartDate: '2026-11-23' }),
      row('gedaan3', '2026-11-25', { status: 'planned', weekStartDate: '2026-11-23' }),
      row('vol', '2026-11-26', { weekStartDate: '2026-11-23' }),
      row('gemist', '2026-11-27', { status: 'planned', weekStartDate: '2026-11-23' }),
      row('blok', '2026-11-28', { weekStartDate: '2026-11-23' }),
    ];
    const proposals = [
      proposal('p-vol', [remove('vol')], { trigger: 'session_skipped', resolvedAt: '2026-11-22T09:00:00.000Z' }),
      proposal('p-blok', [remove('blok')], { resolvedAt: '2026-11-22T09:00:00.000Z' }),
    ];
    const logs = [log('gedaan1', '2026-11-23'), log('gedaan2', '2026-11-24'), log('gedaan3', '2026-11-25')];
    const byId = new Map(templates.map((t) => [t.id, t]));
    const count = (list: PlannedSession[]) => weekProgress(list, logs, byId, leftOutOfCount(list, proposals, undefined, '2026-12-01', undefined, { loggedIds: new Set(logs.map((l) => l.plannedSessionId)) }));
    const gone = new Set(replacedByPlanRows(week, proposals, logs, templates));
    expect([...gone]).toEqual(['blok']);
    expect(count(week)).toEqual({ done: 3, total: 5 });
    expect(count(week.filter((s) => !gone.has(s.id)))).toEqual({ done: 3, total: 5 });
  });
});
