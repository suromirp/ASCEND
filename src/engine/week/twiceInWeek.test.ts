import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import { mondayOfWeek } from '../../utils/dates';
import { computeAdvice } from '../today/adviceEngine';
import { catchUpRows } from './catchUp';
import { suggestMoveDates } from './moveSuggestions';
import { twiceAsk, twinOfMoved } from './twiceInWeek';
import { weekConcerns } from './weekConcerns';
import { askOfSuggestion } from './weekDrag';
import { planWeekFix } from './weekFixProposal';
import { repairWeeks } from './weekRepair';

const { templates, program } = buildDefaultProgramData();
const templateById = new Map(templates.map((t) => [t.id, t]));
// The first Saturday went by without its training, and the next Saturday has its own.
const TODAY = '2026-10-05';
const YOURS = { by: 'user' as const, at: '2026-10-05T08:00:00.000Z' };
const row = (id: string, templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0, ...extra });
const missed = row('old', 'tpl_upper_b', '2026-10-03');
const plan = [missed, row('easy', 'tpl_easy_run', '2026-10-05'), row('lower', 'tpl_lower_a', '2026-10-06'), row('own', 'tpl_upper_b', '2026-10-10'), row('long', 'tpl_long_run', '2026-10-11')];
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
    expect(twiceAsk(back, '2026-10-04', facts(past, [{ id: 'l', plannedSessionId: 'own' } as SessionLog]))).toContain('zondag 4');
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
    expect(concern).toMatchObject({ headline: 'Er staat een extra Bovenlichaam B in deze week.', fact: 'Je doet hem nu op donderdag 8 en op zaterdag 10.', notes: { extra: 'ook al op zaterdag 10' } });
    const fix = planWeekFix(check(moved()), concern, TODAY)!;
    expect(fix.proposal!.changes).toEqual([expect.objectContaining({ plannedSessionId: 'extra', action: 'remove' })]);
    expect(fix.effect).toContain('zaterdag 10');
    const [card] = advice(moved());
    expect(card).toMatchObject({ id: fix.id, title: 'De extra Bovenlichaam B weghalen' });
    // Declining holds on Vandaag and for the Week tab, because both use one id.
    expect(advice(moved(), new Set([card.id]))).toEqual([]);
  });

  it('nothing for a move that ASCEND proposed, and the planning never takes it out by itself', () => {
    expect(twinOfMoved(moved({ ...YOURS, by: 'proposal' })[1], facts(moved({ ...YOURS, by: 'proposal' })))).toBeUndefined();
    expect(advice(plan)).toEqual([]);
    expect(repairWeeks(check(moved())).sessions.some((s) => s.id === 'extra' && s.status !== 'skipped')).toBe(true);
  });
});
