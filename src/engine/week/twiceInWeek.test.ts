import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import { mondayOfWeek } from '../../utils/dates';
import { computeAdvice } from '../today/adviceEngine';
import { proposeMove } from '../planning/scheduleProposals';
import { catchUpRows } from './catchUp';
import { suggestMoveDates } from './moveSuggestions';
import { ownTurnBeside, twiceAfterMove } from './twiceInWeek';
import { weekConcerns } from './weekConcerns';
import { askOfSuggestion, decideMove, newConcernLines } from './weekDrag';
import { planWeekFix, weekNotice } from './weekFixProposal';
import { repairWeeks } from './weekRepair';

const { templates, program: made } = buildDefaultProgramData();
const program = { ...made, startDate: '2026-09-07' };
const templateById = new Map(templates.map((t) => [t.id, t]));
// The first Saturday went by without its training, and the next Saturday has its own.
const TODAY = '2026-10-05';
const YOURS = { by: 'user' as const, at: '2026-10-05T08:00:00.000Z' };
const row = (id: string, templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0, ...extra });
const missed = row('old', 'tpl_upper_b', '2026-10-03');
const plan = [missed, row('easy', 'tpl_easy_run', '2026-10-05'), row('lower', 'tpl_lower_a', '2026-10-06'), row('own', 'tpl_upper_b', '2026-10-10'), row('long', 'tpl_long_run', '2026-10-11')];
const twiceAsk = (...args: Parameters<typeof twiceAfterMove>) => twiceAfterMove(...args)?.ask;
const facts = (sessions = plan, logs: SessionLog[] = []) => ({ sessions, logs, templateById, today: TODAY });
const moved = (lock: PlannedSession['lock'] = YOURS) => { const { skipped, added } = catchUpRows(missed, '2026-10-08', lock!, 'extra'); return [skipped, added, ...plan.slice(1)]; };
const check = (sessions: PlannedSession[]) => ({ sessions, logs: [], templates, today: TODAY, program });
const advice = (sessions: PlannedSession[], respondedIds = new Set<string>()) => computeAdvice({ logs: [], plannedSessions: sessions, templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds, asOf: TODAY }).filter((a) => a.ruleId === 'WEEK-CHECK');

describe('the same training twice in a week', () => {
  it('asks before a missed training goes to a week that already holds it', () => {
    expect(twiceAsk(missed, '2026-10-08', facts())).toBe('Bovenlichaam B staat die week al op zaterdag 10. Deze komt er dan bovenop.');
    // Within its own week it is only a move, and a week without it has room.
    expect(twiceAsk(plan[3], '2026-10-08', facts())).toBeUndefined();
    expect(twiceAsk(missed, '2026-10-08', facts(plan.map((s) => (s.id === 'own' ? { ...s, status: 'skipped' as const } : s))))).toBeUndefined();
    expect(twiceAsk(row('r', 'tpl_herstel', '2026-10-03'), '2026-10-09', facts([...plan, row('r2', 'tpl_herstel', '2026-10-10')]))).toBeUndefined();
  });

  it('counts what is done, and not what was missed', () => {
    const past = plan.map((s) => (s.id === 'own' ? { ...s, scheduledDate: '2026-10-04', weekStartDate: '2026-09-28' } : s));
    const back = row('next', 'tpl_upper_b', '2026-10-17');
    expect(twiceAsk(back, '2026-10-04', facts(past))).toBeUndefined();
    expect(twiceAsk(back, '2026-10-04', facts(past, [{ id: 'l', plannedSessionId: 'own', completedDate: '2026-10-04' } as SessionLog]))).toContain('zondag 4');
  });

  it('a suggested day says so and asks as well', () => {
    const suggestions = suggestMoveDates(plan, templates, 'old', [], program, undefined, 'automatic', TODAY);
    expect(suggestions.length).toBeGreaterThan(0);
    for (const s of suggestions) {
      expect(s.note).toContain('Die week al op zaterdag 10');
      expect(askOfSuggestion(s)).toMatchObject({ resolved: false, reason: expect.stringContaining('Bovenlichaam B staat die week al') });
    }
    const alone = suggestMoveDates(plan.filter((s) => s.id !== 'own'), templates, 'old', [], program, undefined, 'automatic', TODAY);
    expect(alone.length).toBeGreaterThan(0);
    for (const s of alone) expect(askOfSuggestion(s)).toBeUndefined();
  });

  it('Week and Vandaag propose to take the moved one out, and keep the one of the plan', () => {
    const [concern, ...more] = weekConcerns(check(moved()), TODAY).filter((c) => c.rule === 'TWICE');
    expect(more).toEqual([]);
    expect(concern).toMatchObject({ headline: 'Er staat een extra Bovenlichaam B in deze week.', fact: 'Hij staat op donderdag 8 en zaterdag 10.', notes: { extra: 'ook al op zaterdag 10' } });
    const fix = planWeekFix(check(moved()), concern, TODAY)!;
    expect(fix.proposal!.changes).toEqual([expect.objectContaining({ plannedSessionId: 'extra', action: 'remove' })]);
    expect(fix.effect).toContain('zaterdag 10');
    const [card] = advice(moved());
    expect(card).toMatchObject({ id: fix.id, title: 'De extra Bovenlichaam B weghalen' });
    // Declining holds on Vandaag and for the Week tab, because both use one id.
    expect(advice(moved(), new Set([card.id]))).toEqual([]);
  });

  it('nothing for a move that ASCEND proposed, and the planning never takes it out by itself', () => {
    expect(ownTurnBeside(moved({ ...YOURS, by: 'proposal' })[1], facts(moved({ ...YOURS, by: 'proposal' })))).toBeUndefined();
    // Your lock on a move of ASCEND, after a drag inside the week.
    const dragged = [...plan.slice(1), row('app', 'tpl_upper_b', '2026-10-08', { status: 'moved', lock: YOURS, movedFromDate: '2026-10-03' })];
    expect(advice(dragged)).toEqual([]);
    expect(advice(plan)).toEqual([]);
    expect(repairWeeks(check(moved())).sessions.some((s) => s.id === 'extra' && s.status !== 'skipped')).toBe(true);
  });

  const log = (id: string, plannedSessionId: string, completedDate: string) => ({ id, plannedSessionId, templateId: 'tpl_upper_b', type: 'strength', completedDate, durationMinutes: 60, completedVariant: 'full' }) as unknown as SessionLog;
  const twice = (sessions: PlannedSession[], logs: SessionLog[] = [], today = TODAY) => weekConcerns({ ...check(sessions), logs, today }, TODAY).filter((c) => c.rule === 'TWICE');

  it('two moved ones beside the turn of the week give a proposal each, and name every day', () => {
    const second = catchUpRows(row('old2', 'tpl_upper_b', '2026-10-02'), '2026-10-06', YOURS, 'extra2').added;
    const all = [...moved(), second];
    const concerns = twice(all);
    expect(concerns.map((c) => c.fact)).toEqual(Array(2).fill('Hij staat op dinsdag 6, donderdag 8 en zaterdag 10.'));
    const fixes = concerns.map((c) => planWeekFix(check(all), c, TODAY)!);
    expect(new Set(fixes.map((f) => f.id)).size).toBe(2);
    for (const f of fixes) expect(f.effect).toContain('Die van zaterdag 10 blijft staan.');
  });

  it('a turn done on another day counts on that day, and the sentence says it is done', () => {
    const logs = [log('l', 'own', '2026-10-07')];
    expect(twiceAsk(missed, '2026-10-09', { ...facts(), logs })).toBe('Bovenlichaam B deed je die week al op woensdag 7. Deze komt er dan bovenop.');
    const [concern] = twice(moved(), logs, '2026-10-08');
    expect(concern).toMatchObject({ fact: 'Je deed hem al op woensdag 7 en hij staat nog op donderdag 8.', notes: { extra: 'al gedaan op woensdag 7' } });
    expect(planWeekFix({ ...check(moved()), logs, today: '2026-10-08' }, concern, TODAY)!.effect).toBe('Laat Bovenlichaam B op donderdag 8 gaan. Je deed hem deze week al.');
  });

  it('on the day of its own turn there is one concern with a proposal, not a second one about spacing', () => {
    const { skipped, added } = catchUpRows(missed, '2026-10-10', YOURS, 'extra');
    const { concerns, fixes } = weekNotice(check([skipped, added, ...plan.slice(1)]), TODAY, true);
    expect(concerns.map((c) => c.rule)).toEqual(['TWICE']);
    expect(concerns[0].fact).toBe('Hij staat twee keer op zaterdag 10.');
    expect(fixes[concerns[0].key].effect).toBe('Je doet Bovenlichaam B dan één keer op zaterdag 10.');
  });

  it('never about a test or race, and not for a training that goes back to its own day', () => {
    for (const id of ['tpl_race', 'tpl_test_run']) {
      const list = [row('a', id, '2026-10-18'), row('b', id, '2026-10-11')];
      expect(twiceAsk(list[0], '2026-10-08', facts(list))).toBeUndefined();
    }
    const away = row('e2', 'tpl_easy_run', '2026-10-14', { movedFromDate: '2026-10-08' });
    expect(twiceAsk(away, '2026-10-08', facts([...plan, away]))).toBeUndefined();
    expect(twiceAsk(away, '2026-10-09', facts([...plan, away]))).toBeDefined();
  });

  it('with the setting off Vandaag is quiet too, and Akkoord brings no new proposal for the same training', () => {
    const input = { logs: [], plannedSessions: moved(), templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic' as const, respondedIds: new Set<string>(), asOf: TODAY, reentry: { choice: 'off' as const } };
    expect(computeAdvice({ ...input, weekFixProposal: false }).filter((a) => a.ruleId === 'WEEK-CHECK')).toEqual([]);
    const long = row('oldLong', 'tpl_long_run', '2026-10-04');
    const { skipped, added } = catchUpRows(long, '2026-10-07', YOURS, 'extraLong');
    const after = [skipped, { ...added, status: 'skipped' as const }, ...plan.slice(3), row('rest', 'tpl_herstel', TODAY)];
    expect(computeAdvice({ ...input, plannedSessions: after, removedByPlanIds: new Set(['extraLong']) }).filter((a) => a.ruleId === 'SKIPPED-KEY-TO-REST')).toEqual([]);
    // Taken out by hand it still asks, so the test sees the rule.
    expect(computeAdvice({ ...input, plannedSessions: after }).some((a) => a.ruleId === 'SKIPPED-KEY-TO-REST')).toBe(true);
  });

  it('two turns too close together stay named while you drag, and Week makes one point of them', () => {
    const { skipped, added } = catchUpRows(row('oldLeg', 'tpl_lower_a', '2026-10-03'), '2026-10-06', YOURS, 'extraLeg');
    const at = (date: string) => [skipped, { ...added, scheduledDate: date }, row('leg', 'tpl_lower_a', '2026-10-09')];
    expect(newConcernLines(check(at('2026-10-06')), TODAY, 'extraLeg', '2026-10-08').join(' ')).toContain('te dicht op elkaar');
    const { concerns } = weekNotice(check(at('2026-10-08')), TODAY, true);
    expect(concerns.map((c) => c.rule)).toEqual(['TWICE']);
    expect(concerns[0].fact).toBe('Hij staat op donderdag 8 en vrijdag 9. Daartussen zit weinig tijd om te herstellen.');
    const rules = computeAdvice({ logs: [], plannedSessions: at('2026-10-08'), templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: TODAY }).map((a) => a.ruleId);
    expect(rules).toContain('WEEK-CHECK');
    expect(rules).not.toContain('SAME-MUSCLE-SPACING');
  });

  it('a turn on a day you cannot train is no reason to drop the one you can do', () => {
    for (const kind of ['no_training', 'no_gym'] as const) {
      const leave = [{ id: 'v', kind, startDate: '2026-10-09', endDate: '2026-10-11', note: 'Weg' }] as never;
      expect(weekConcerns({ ...check(moved()), leave }, TODAY).filter((c) => c.rule === 'TWICE')).toEqual([]);
      expect(twiceAsk(missed, '2026-10-08', { ...facts(), leave })).toBeUndefined();
    }
  });

  it('beside the question a clash is one short sentence', () => {
    const ask = 'Bovenlichaam B staat die week al op zaterdag 10. Deze komt er dan bovenop.';
    const full = [...plan, ...['2026-10-07', '2026-10-08', '2026-10-09'].map((d) => row(d, 'tpl_easy_run', d))];
    const clash = proposeMove(full, templates, 'old', '2026-10-09', [], program, undefined, 'automatic', TODAY);
    expect(clash.resolved).toBe(false);
    expect(decideMove(clash, { twice: ask }).proposal.reason).toBe(`${ask} Dicht op Bovenlichaam B, liefst 48 uur ertussen.`);
    // Without that question the whole reason stays.
    expect(decideMove(clash).proposal.reason).toContain('hersteltijd');
  });
});
