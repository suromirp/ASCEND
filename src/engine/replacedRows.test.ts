import { describe, it, expect, vi } from 'vitest';
import { replacedByPlanRows } from './replacedRows';
import { catchUpRows, droppedCatchUps } from './catchUp';
import { computeCurrentStreak } from './streak';
import { buildWeekReview } from './weekReview';
import { applyPlanChangeItems } from './proposalEngine';
import { restoredRow, movedRow, backOnOwnDayRow } from './testMoveRestore';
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

  it('I-371: Toch doen, wegslepen en terug naar de eigen dag laat de rij van jou staan als ASCEND hem daarna overslaat', () => {
    const p1 = proposal('p1', [remove('a')]);
    const planLock = { by: 'proposal' as const, proposalId: 'p1', at: ACCEPTED };
    const removed = row('a', '2026-12-03', { lock: planLock });
    const userLock = { by: 'user' as const, at: '2026-12-02T10:00:00.000Z' };
    const doneAgain = restoredRow(removed, '2026-12-03', userLock);
    const away = movedRow(doneAgain, '2026-12-04', userLock);
    const back = backOnOwnDayRow(away, '2026-12-03');
    // De planning slaat hem daarna zelf over, zonder nieuw slot.
    const skippedAgain = { ...back, status: 'skipped' as const };
    expect(replaced([skippedAgain], [p1])).toEqual([]);
    // Een gewone rij die je verplaatste en terugsleepte is daarna weer van het plan.
    const plain = backOnOwnDayRow(movedRow(row('b', '2026-12-03', { status: 'planned' }), '2026-12-04', userLock), '2026-12-03');
    expect(plain.lock).toBeUndefined();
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

// I-374: een inhaal die het plan daarna verving. De bronrij werd door een nieuw krachtblok weggehaald, kreeg daarna
// jouw slot van de inhaal, en de inhaalrij ging weg met het volgende krachtblok. Beide stonden nog grijs in Week.
// Nagespeeld met nagemaakte ids en tijden.
describe('replacedByPlanRows: de keten van een inhaal (I-374)', () => {
  const P1_AT = '2026-12-09T18:30:00.000Z';
  const INHAAL_AT = '2026-12-09T23:09:41.000Z';
  const P2_AT = '2026-12-09T23:12:44.000Z';
  const lower = (id: string, date: string, extra: Partial<PlannedSession> = {}) => row(id, date, { templateId: 'tpl_lower_a', weekStartDate: '2026-12-07', ...extra });
  const p1 = proposal('p-blok-1', [remove('bron', { fromDate: '2026-12-09' })], { createdAt: P1_AT, resolvedAt: P1_AT });
  const p2 = proposal('p-blok-2', [remove('inhaal', { fromDate: '2026-12-10' })], { createdAt: P2_AT, resolvedAt: P2_AT });
  const userLock = { by: 'user' as const, at: INHAAL_AT };

  // De inhaal schrijft beide rijen met één slot van jou (state/moveActions.ts#applyProposal via
  // storage/catchUpApply.ts#writeCatchUp); het krachtblok past toe zonder slot (state/strengthAndReplan.ts), dus de
  // inhaalrij houdt dat slot.
  function chain(): PlannedSession[] {
    const { skipped, added } = catchUpRows(lower('bron', '2026-12-09', { status: 'planned' }), '2026-12-10', userLock, 'inhaal');
    const after = applyPlanChangeItems(p2.changes, [skipped, added]).sessions;
    expect(after.find((s) => s.id === 'inhaal')).toMatchObject({ status: 'skipped', lock: userLock, catchUp: { fromId: 'bron', fromDate: '2026-12-09' } });
    expect(after.find((s) => s.id === 'bron')).toMatchObject({ status: 'skipped', lock: userLock });
    return after;
  }

  it('bronrij en inhaalrij gaan samen weg als het plan beide verving', () => {
    expect(replaced(chain(), [p1, p2]).sort()).toEqual(['bron', 'inhaal']);
  });

  it('na Ongedaan maken van de opruiming blijven ze staan (jouw slot is dan nieuwer dan het voorstel)', () => {
    const undoLock = { by: 'user' as const, at: '2026-12-10T06:07:02.000Z' };
    const back = chain().map((s) => ({ ...s, lock: undoLock }));
    expect(replaced(back, [p1, p2])).toEqual([]);
  });

  it('een inhaal die geen voorstel weghaalde blijft, ook als je de inhaalrij zelf oversloeg', () => {
    const own = chain().map((s) => (s.id === 'inhaal' ? { ...s, lock: { by: 'user' as const, at: '2026-12-10T08:00:00.000Z' } } : s));
    expect(replaced(own, [p1])).toEqual([]);
    expect(replaced(own, [p1, p2])).toEqual([]);
  });

  it('alleen hetzelfde slot van jou op beide rijen: een eigen slot tussendoor of een voorstelslot laat de keten staan', () => {
    const between = '2026-12-09T23:10:00.000Z';
    const ownSkip = chain().map((s) => (s.id === 'inhaal' ? { ...s, lock: { by: 'user' as const, at: between } } : s));
    expect(replaced(ownSkip, [p1, p2])).toEqual([]);
    const proposalLock = chain().map((s) => ({ ...s, lock: { by: 'proposal' as const, proposalId: 'p-ander', at: INHAAL_AT } }));
    expect(replaced(proposalLock, [p1, p2])).toEqual([]);
  });

  it('wijst nog een andere rij naar de bronrij, dan blijft de keten (geen wees die Week weer toont)', () => {
    // Bron naar c1, c1 zelf overgeslagen, daarna bron naar c2, en het krachtblok haalt c2 weg.
    const c1 = lower('c1', '2026-12-10', { lock: { by: 'user', at: '2026-12-09T22:00:00.000Z' }, catchUp: { fromId: 'bron', fromDate: '2026-12-09' } });
    const sessions = [...chain(), c1];
    expect(replaced(sessions, [p1, p2])).toEqual([]);
    // Met de bronrij erbij blijft c1 verborgen; zonder zou Week hem weer tonen.
    expect(droppedCatchUps(sessions).hidden.has('c1')).toBe(true);
    expect(droppedCatchUps(sessions.filter((s) => s.id !== 'bron')).hidden.has('c1')).toBe(false);
  });

  it('een gemiste training die je inhaalde blijft staan als geen voorstel de bronrij weghaalde', () => {
    expect(replaced(chain(), [p2])).toEqual([]);
  });

  it('jouw slot van voor het voorstel op de bronrij: je sloeg hem zelf over, de keten blijft', () => {
    const early = { by: 'user' as const, at: '2026-12-09T17:00:00.000Z' };
    expect(replaced(chain().map((s) => ({ ...s, lock: early })), [p1, p2])).toEqual([]);
  });

  it('een latere terugzetting of verplaatsing, of een ongedaan gemaakt of discard-voorstel, laat de keten staan', () => {
    const later = '2026-12-09T20:00:00.000Z';
    const move = proposal('p-terug', [{ plannedSessionId: 'bron', action: 'move', fromDate: '2026-12-08', toDate: '2026-12-09', generatedBy: ['test'] }], { trigger: 'goal_changed', createdAt: later, resolvedAt: later });
    expect(replaced(chain(), [p1, move, p2])).toEqual([]);
    const add = proposal('p-erbij', [{ plannedSessionId: 'inhaal', action: 'add', restore: true, newSessionDraft: { templateId: 'tpl_lower_a', scheduledDate: '2026-12-10', weekStartDate: '2026-12-07' }, generatedBy: ['test'] }], { trigger: 'goal_changed', createdAt: '2026-12-09T23:30:00.000Z', resolvedAt: '2026-12-09T23:30:00.000Z' });
    expect(replaced(chain(), [p1, p2, add])).toEqual([]);
    const undo = { ...proposal('undo', []), revertsProposalId: 'p-blok-2' };
    expect(replaced(chain(), [p1, p2, undo])).toEqual([]);
    const discard = proposal('p-blok-2', [remove('inhaal', { discard: true })], { createdAt: P2_AT, resolvedAt: P2_AT });
    expect(replaced(chain(), [p1, discard])).toEqual([]);
  });

  it('een log of een open concept op een van beide houdt de keten', () => {
    expect(replaced(chain(), [p1, p2], [log('inhaal', '2026-12-10', 'tpl_lower_a')])).toEqual([]);
    expect(replaced(chain(), [p1, p2], [log('bron', '2026-12-09', 'tpl_lower_a')])).toEqual([]);
    expect(replaced(chain(), [p1, p2], [], 'bron')).toEqual([]);
    expect(replaced(chain(), [p1, p2], [], 'inhaal')).toEqual([]);
  });

  it('een voorstel met Akkoord dat jouw inhaalrij liet vervallen (wasYours) laat de keten staan', () => {
    const lock = { by: 'proposal' as const, proposalId: 'p-blok-2', at: P2_AT };
    const { skipped, added } = catchUpRows(lower('bron', '2026-12-09', { status: 'planned' }), '2026-12-10', userLock, 'inhaal');
    const after = applyPlanChangeItems(p2.changes, [skipped, added], undefined, lock).sessions;
    expect(after.find((s) => s.id === 'inhaal')?.lock).toEqual({ ...lock, wasYours: true });
    expect(replaced(after, [p1, p2])).toEqual([]);
  });

  it('Herstel, een test en een wedstrijd blijven staan, ook als keten', () => {
    for (const templateId of ['tpl_herstel', 'tpl_test_run', 'tpl_race']) {
      const sessions = chain().map((s) => ({ ...s, templateId }));
      expect(replaced(sessions, [p1, p2])).toEqual([]);
    }
  });

  it('weghalen van de keten verandert "x van n", de reeks en de terugblik niet', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-14T10:00:00.000Z'));
    try {
      const week = [
        lower('gedaan1', '2026-12-07', { status: 'planned', templateId: 'tpl_upper_a' }),
        lower('gedaan2', '2026-12-08', { status: 'planned', templateId: 'tpl_upper_b' }),
        lower('gemist', '2026-12-11', { status: 'planned', templateId: 'tpl_upper_a' }),
        ...chain(),
      ];
      const proposals = [p1, p2];
      const logs = [log('gedaan1', '2026-12-07'), log('gedaan2', '2026-12-08', 'tpl_upper_b')];
      const loggedIds = new Set(logs.map((l) => l.plannedSessionId));
      const byId = new Map(templates.map((t) => [t.id, t]));
      const gone = new Set(replacedByPlanRows(week, proposals, logs, templates));
      expect([...gone].sort()).toEqual(['bron', 'inhaal']);
      const left = (list: PlannedSession[]) => leftOutOfCount(list, proposals, undefined, '2026-12-14', undefined, { loggedIds });
      // Beide rijen telden al niet mee.
      expect(left(week)('bron')).toBe(true);
      expect(left(week)('inhaal')).toBe(true);
      const kept = week.filter((s) => !gone.has(s.id));
      const count = (list: PlannedSession[]) => weekProgress(list, logs, byId, left(list));
      expect(count(kept)).toEqual(count(week));
      expect(count(week)).toEqual({ done: 2, total: 3 });
      const streak = (list: PlannedSession[]) => computeCurrentStreak(list, logs, { templateById: byId, leftOut: left(list) });
      expect(streak(kept)).toEqual(streak(week));
      const review = (list: PlannedSession[]) => {
        const r = buildWeekReview({ weekStart: '2026-12-07', plannedSessions: list, logs, templates, program: null, planChangeLog: proposals, asOf: '2026-12-14' })!;
        return { done: r.done, planned: r.planned, missed: r.missed };
      };
      expect(review(kept)).toEqual(review(week));
      expect(review(week)).toMatchObject({ done: 2, planned: 3 });
    } finally {
      vi.useRealTimers();
    }
  });
});
