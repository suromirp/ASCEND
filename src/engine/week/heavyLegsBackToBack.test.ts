import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import { setFreshnessContext } from '../planning/scheduler';
import { proposeMove } from '../planning/scheduleProposals';
import { applyPlanChangeItems } from '../planning/proposalEngine';
import { weekConcerns } from './weekConcerns';
import { planWeekFix, weekNotice } from './weekFixProposal';
import { validateWeeks, type CheckInput } from './weekValidator';
import { decideMove, LEGS_ASK, legsCloseAfterMove } from './weekDrag';

const { templates } = buildDefaultProgramData();

// You dragged the hill sprints to Monday and the long run to Tuesday. In the program those two belong together on
// purpose, on Saturday and Sunday.
const MONDAY = '2026-10-05';
const TODAY = MONDAY;
const userLock = { by: 'user' as const, at: '2026-10-04T18:00:00Z' };
const row = (id: string, templateId: string, scheduledDate: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId, scheduledDate, weekStartDate: MONDAY, status: 'planned', order: 0, ...over,
});
const mine = { status: 'moved' as const, lock: userLock };

const week = (hillsDay = '2026-10-05', longDay = '2026-10-06', own = true): PlannedSession[] => [
  row('hills', 'tpl_hills_descent', hillsDay, own ? { ...mine, movedFromDate: '2026-10-10' } : {}),
  row('long', 'tpl_long_run', longDay, own ? { ...mine, movedFromDate: '2026-10-11', plannedMinutes: 45 } : { plannedMinutes: 45 }),
  row('upperA', 'tpl_upper_a', '2026-10-07'),
  row('easy', 'tpl_easy_run', '2026-10-08'),
  row('long2', 'tpl_long_run', '2026-10-11'),
];
const input = (sessions: PlannedSession[], over: Partial<CheckInput> = {}): CheckInput => ({ sessions, logs: [], templates, today: TODAY, restDay: 6, goalDay: '2027-08-01', ...over });
const legs = (sessions: PlannedSession[], over: Partial<CheckInput> = {}) => weekConcerns(input(sessions, over), MONDAY).filter((c) => c.rule === 'LEG-SPACING');

describe('two heavy leg days in a row that you set that way yourself', () => {
  it('the planning does not see it as a mistake and moves nothing (without reportYours no report)', () => {
    expect(validateWeeks(input(week())).filter((f) => f.rule === 'LEG-SPACING')).toEqual([]);
  });

  it('Week does report it, with one calm sentence, a dry fact and a text per row', () => {
    const list = legs(week());
    expect(list).toHaveLength(1);
    const c = list[0];
    expect(c.headline).toBe('Twee beendagen achter elkaar.');
    expect(c.fact).toBe('Heuvelsprints en afdalen op maandag 5 en Lange duurloop op dinsdag 6, zonder dag ertussen. Liefst 48 uur ertussen.');
    expect(c.notes).toEqual({ hills: '1 dag voor Lange duurloop', long: '1 dag na Heuvelsprints en afdalen' });
    expect(`${c.headline}${c.fact}${c.why}${c.title}`).not.toMatch(/[\u2013\u2014]/);
  });

  it('with the hills on the flat it names both and calls neither a leg day, planned or done', () => {
    setFreshnessContext({ today: TODAY, bodyKg: 75, minutesOf: (_s, t) => t.durationVariants.full, places: () => ({ hills: 'hill_blocks_flat' }) });
    const [c] = legs(week());
    setFreshnessContext(undefined);
    expect(c.headline).toBe('Lange duurloop komt kort na Heuvelsprints en afdalen.');
    expect(c.fact).toMatch(/^Ze staan op maandag 5 en dinsdag 6\. /);
    expect(`${c.headline}${c.fact}${c.why}${c.title}`).not.toMatch(/beendag/i);
    expect(c.notes).toEqual({ hills: '1 dag voor Lange duurloop', long: '1 dag na Heuvelsprints en afdalen' });
    const done = { id: 'l', plannedSessionId: 'hills', templateId: 'tpl_hills_descent', type: 'cardio', completedDate: MONDAY, completedAt: `${MONDAY}T10:00:00Z`, variant: 'full', durationMinutes: 40, source: 'manual', cardioData: { durationMinutes: 40, modality: 'hill_blocks_flat', source: 'manual' } } as SessionLog;
    expect(legs(week(), { logs: [done] })[0]?.headline).toBe(c.headline);
  });

  it('on their own days in the weekend they belong together on purpose: no report', () => {
    expect(legs(week('2026-10-10', '2026-10-11').filter((x) => x.id !== 'long2'))).toEqual([]);
  });

  it('what the system planned that way itself, Week does not report', () => {
    expect(legs(week('2026-10-05', '2026-10-06', false))).toEqual([]);
  });

  it('follows the own days of your week pattern (slotDays)', () => {
    const slotDays = new Map([['tpl_hill_intervals', 1], ['tpl_long_run', 2]]);
    expect(legs(week(), { slotDays })).toEqual([]);
  });

  it('one proposal with Akkoord moves one of the two, and the week is right after that', () => {
    const c = legs(week())[0];
    const fix = planWeekFix(input(week()), c, MONDAY)!;
    expect(fix).not.toBeNull();
    expect(fix.id.startsWith('weekfix:LEG-SPACING:hills,long:')).toBe(true);
    expect(fix.ruleId).toBe('WEEK-CHECK');
    for (const option of [fix.proposal!, ...(fix.options ?? []).map((o) => o.proposal)]) {
      const ids = option.changes.map((ch) => ch.plannedSessionId);
      expect(ids.filter((id) => id === 'hills' || id === 'long')).toHaveLength(1);
      const { sessions } = applyPlanChangeItems(option.changes, week(), undefined, { by: 'proposal', at: 'x' });
      expect(validateWeeks({ ...input(sessions), reportYours: true }).filter((f) => f.rule === 'LEG-SPACING')).toEqual([]);
    }
  });

  it('in a full week one of the two swaps with a training of the system, never with something of yours', () => {
    const budget = { preferredMinutes: 60, softFlexMinutes: 15 };
    const dailyTimeBudget = { mon: budget, tue: budget, wed: budget, thu: budget, fri: budget, sat: budget, sun: budget };
    const full = [...week(), row('upperB', 'tpl_upper_b', '2026-10-09', { ...mine, movedFromDate: '2026-10-10' })];
    const c = legs(full, { dailyTimeBudget })[0];
    const fix = planWeekFix(input(full, { dailyTimeBudget }), c, MONDAY)!;
    expect(fix).not.toBeNull();
    const changed = fix.proposal!.changes.map((ch) => ch.plannedSessionId);
    expect(changed).toHaveLength(2);
    expect(changed.filter((id) => id === 'hills' || id === 'long')).toHaveLength(1);
    const other = full.find((x) => x.id === changed.find((id) => id !== 'hills' && id !== 'long'))!;
    expect(other.lock).toBeUndefined();
    const { sessions } = applyPlanChangeItems(fix.proposal!.changes, full, undefined, { by: 'proposal', at: 'x' });
    expect(validateWeeks({ ...input(sessions, { dailyTimeBudget }), reportYours: true }).filter((f) => f.rule === 'LEG-SPACING')).toEqual([]);
    // When that training is already in a proposal on Vandaag, the week does not swap it as well.
    const again = planWeekFix(input(full, { dailyTimeBudget }), c, MONDAY, new Set([other.id]));
    expect((again?.proposal?.changes ?? []).some((ch) => ch.plannedSessionId === other.id)).toBe(false);
    // The same through Week: `viaRoom` never swaps what an open proposal on Vandaag already touches.
    const notice = weekNotice(input(full, { dailyTimeBudget }), MONDAY, true, new Set([other.id]));
    for (const f of Object.values(notice.fixes)) {
      for (const p of [f.proposal!, ...(f.options ?? []).map((o) => o.proposal)]) expect(p.changes.some((ch) => ch.plannedSessionId === other.id)).toBe(false);
    }
  });
});

describe('dragging to such a place asks first', () => {
  // You drag the long run of Sunday, which is the system's, to Tuesday, the day after your hills.
  const before = (): PlannedSession[] => week().map((s) => (s.id === 'long' ? { ...s, scheduledDate: '2026-10-11', status: 'planned' as const, lock: undefined, movedFromDate: undefined } : s)).filter((s) => s.id !== 'long2');

  it('sees that the place gives two heavy leg days in a row', () => {
    expect(legsCloseAfterMove(input(before()), 'long', '2026-10-06')).toBe(true);
    expect(legsCloseAfterMove(input(before()), 'long', '2026-10-08')).toBe(false);
  });

  it('a clean move then does not go at once: "Toch hier" or "Annuleren"', () => {
    const proposal = proposeMove(before(), templates, 'long', '2026-10-06', [], null, {}, 'automatic', TODAY);
    expect(proposal.resolved).toBe(true);
    expect(decideMove(proposal).action).toBe('apply');
    const d = decideMove(proposal, { legsClose: true });
    expect(d.action).toBe('ask');
    expect(d.proposal.reason.startsWith(LEGS_ASK)).toBe(true);
    expect(LEGS_ASK).toBe('Twee beendagen achter elkaar. Toch hier?');
    expect(d.proposal.confirm).toEqual({ yes: 'Toch hier', no: 'Annuleren' });
  });

  it('with another reason as well the ordinary buttons stay, the sentence about the legs is in front', () => {
    const proposal = proposeMove(before(), templates, 'long', '2026-10-06', [], null, {}, 'automatic', TODAY);
    const d = decideMove(proposal, { legsClose: true, askAlways: 'Een testloop verplaats je alleen met Akkoord.' });
    expect(d.action).toBe('ask');
    expect(d.proposal.confirm).toBeUndefined();
    expect(d.proposal.reason.startsWith(LEGS_ASK)).toBe(true);
  });

  it('a cascade or conflict keeps its own question', () => {
    const cascade = { changes: [{ sessionId: 'a', templateId: 'tpl_long_run', templateName: 'A', fromDate: '2026-10-05', toDate: '2026-10-06' }, { sessionId: 'b', templateId: 'tpl_easy_run', templateName: 'B', fromDate: '2026-10-06', toDate: '2026-10-08' }], reason: 'Cascade.', resolved: true };
    const d = decideMove(cascade, { legsClose: true });
    expect(d.proposal.confirm).toBeUndefined();
    expect(d.proposal.reason).toBe('Cascade.');
  });
});
