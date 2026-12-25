// Week and the weekly review say the same about one week: the sum closes, the card and the catch-up advice agree in
// their count, and missed has one direction.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { Program } from '../../models/program';
import type { LeavePeriod } from '../../models/leave';
import { buildWeekReview, type WeekReview } from './weekReview';
import { attentionLines, countedNames, MISSED_KEY_REPLAN_HINT, MISSED_REPLAN_HINT, weekCountLine, weekRestLines } from './weekGlance';
import { missedInWeek, replanSub } from './weekList';
import { deriveSessionStatus } from '../history/sessionStatus';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { mondayOfWeek } from '../../utils/dates';

const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const program: Program = { id: 'p', name: 'P', startDate: '2026-09-28', phases: [{ id: 'phase_1', name: 'BASISFASE', order: 1, weekCount: 4 }, { id: 'phase_2', name: 'OPBOUW', order: 2, weekCount: 4 }] };
const ps = (id: string, templateId: string, date: string, over: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0, ...over });
const log = (s: PlannedSession, date = s.scheduledDate): SessionLog => ({
  id: `l-${s.id}`, plannedSessionId: s.id, templateId: s.templateId, type: byId.get(s.templateId)!.type, completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: 45, source: 'manual',
});

// Upper body A on Tuesday done, upper body B on Wednesday missed, the easy run on Thursday skipped, legs A on Friday
// lapsed in a period without a gym, and the long run on Sunday missed.
const W = '2026-10-05';
const leave: LeavePeriod[] = [{ id: 'g', kind: 'no_gym', startDate: '2026-10-09', endDate: '2026-10-09' }];
const plan = [
  ps('ua', 'tpl_upper_a', '2026-10-06'),
  ps('ub', 'tpl_upper_b', '2026-10-07'),
  ps('er', 'tpl_easy_run', '2026-10-08', { status: 'skipped' }),
  ps('la', 'tpl_lower_a', '2026-10-09'),
  ps('lr', 'tpl_long_run', '2026-10-11'),
];
const logs = [log(plan[0])];
const review = (asOf: string, extra: Partial<Parameters<typeof buildWeekReview>[0]> = {}): WeekReview =>
  buildWeekReview({ weekStart: W, plannedSessions: plan, logs, templates, program, planChangeLog: [], asOf, leavePeriods: leave, ...extra })!;

describe('the week review closes the sum', () => {
  it('a past week: done, missed and skipped together are "van n"; lapsed is listed and does not count', () => {
    const r = review('2026-10-13');
    expect(weekCountLine(r)).toBe('1 van 4 gedaan · 45 min');
    expect(r.missed).toEqual(['Bovenlichaam B', 'Lange duurloop']);
    expect(r.skipped).toEqual(['Rustige duurloop']);
    expect(r.lapsed).toEqual(['Benen A (zwaar)']);
    expect(r.done + r.missed.length + (r.skipped?.length ?? 0)).toBe(r.planned);
    expect(weekRestLines(r, { missedShown: true })).toEqual(['Overgeslagen: Rustige duurloop', 'Vervallen: Benen A (zwaar), telt niet mee']);
  });

  it('the same words as the rows in Week: overgeslagen and vervallen', () => {
    const r = review('2026-10-13');
    const pause = { leave, templates: byId };
    const status = (s: PlannedSession) => deriveSessionStatus(s, logs, false, pause).status;
    // `deriveSessionStatus` reads today from the clock, and everything in this week is past.
    expect(plan.filter((s) => status(s) === 'skipped').map((s) => byId.get(s.templateId)!.name)).toEqual(r.skipped);
    expect(plan.filter((s) => status(s) === 'away').map((s) => byId.get(s.templateId)!.name)).toEqual(r.lapsed);
  });

  it('when Gemist falls outside the two lines to watch, it is with the rest, so that the sum still closes', () => {
    const r = review('2026-10-13');
    const full: WeekReview = { ...r, pain: ['knie 2 keer'], weeklyCheck: { weekStart: W, trouble: 'minder', area: 'Rug' } };
    expect(attentionLines(full).map((a) => a.key)).toEqual(['check', 'pain']);
    expect(weekRestLines(full, { missedShown: false })[0]).toBe('Gemist: Bovenlichaam B en Lange duurloop');
  });

  it('skipped in a break: Week says overgeslagen, the review too, with "telt niet mee"', () => {
    const inPause = plan.map((s) => (s.id === 'la' ? { ...s, status: 'skipped' as const } : s));
    const r = buildWeekReview({ weekStart: W, plannedSessions: inPause, logs, templates, program, planChangeLog: [], asOf: '2026-10-13', leavePeriods: leave })!;
    expect(r.skipped).toEqual(['Rustige duurloop']);
    expect(r.skippedOff).toEqual(['Benen A (zwaar)']);
    expect(r.lapsed).toEqual([]);
    expect(r.done + r.missed.length + (r.skipped?.length ?? 0)).toBe(r.planned);
    expect(weekRestLines(r, { missedShown: true })).toEqual(['Overgeslagen: Rustige duurloop', 'Overgeslagen: Benen A (zwaar), telt niet mee']);
  });

  it('an open draft in a break is still running: not lapsed, as Week', () => {
    const r = review('2026-10-13', { openDraft: 'la' });
    expect(r.lapsed).toEqual([]);
    expect(weekRestLines(r, { missedShown: true })).toEqual(['Overgeslagen: Rustige duurloop']);
  });

  it('the same name once, with how often', () => {
    expect(countedNames(['A', 'B', 'A'])).toEqual(['A (2 keer)', 'B']);
    expect(countedNames(['A'])).toEqual(['A']);
  });

  it('nothing skipped or lapsed: no extra line', () => {
    const r = buildWeekReview({ weekStart: W, plannedSessions: plan.slice(0, 2), logs, templates, program, planChangeLog: [], asOf: '2026-10-13' })!;
    expect(weekRestLines(r, { missedShown: true })).toEqual([]);
  });
});

describe('missed has one direction', () => {
  it('the running week: the line Gemist lets go and refers to Week opnieuw plannen, with the same words as the card', () => {
    const r = review('2026-10-10');
    expect(r.replan).toBe(true);
    const missed = attentionLines(r).find((a) => a.key === 'missed')!;
    expect(missed.value).toBe(`Bovenlichaam B. Laat het los; dubbel doen helpt niet. ${MISSED_REPLAN_HINT}`);
    expect(missed.value).toContain('Week opnieuw plannen');
    // The card says the same: do not do things double, the rest goes back to the plan.
    expect(replanSub(1)).toMatch(/Niet dubbel doen; zet de rest terug\.$/);
  });

  it('a missed key training keeps its own sentence, and then too Gemist refers to Week opnieuw plannen', () => {
    const r = review('2026-10-12', { asOf: '2026-10-12' } as never);
    const missed = attentionLines({ ...r, running: true, replan: true }).find((a) => a.key === 'missed')!;
    expect(r.keyMissedName).toBe('Lange duurloop');
    // Week opnieuw plannen also puts back an accepted catch-up of this week. The hint says so, or the promise of a
    // catch-up would lapse silently.
    expect(missed.value).toMatch(/De lange duurloop is de belangrijkste; die komt na Akkoord op een vrije dag, als dat past\. Week opnieuw plannen zet de rest van je week terug naar het plan, ook een inhaal\.$/);
    expect(missed.value).toContain(MISSED_KEY_REPLAN_HINT);
  });

  it('when Gemist falls outside the two lines of Let op, it still gets the reference', () => {
    const r = review('2026-10-10');
    expect(weekRestLines(r, { missedShown: false })[0]).toBe(`Gemist: Bovenlichaam B. ${MISSED_REPLAN_HINT}`);
    // A past week does not have the row, so it has no hint either.
    expect(weekRestLines({ ...r, replan: false }, { missedShown: false })[0]).toBe('Gemist: Bovenlichaam B');
  });

  it('a past week has no row Week opnieuw plannen: then no reference either', () => {
    const r = review('2026-10-13');
    expect(r.replan).toBe(false);
    expect(attentionLines(r).find((a) => a.key === 'missed')!.value).not.toContain('Week opnieuw plannen');
  });

  it('without a programme neither: Week does not show the row then', () => {
    const r = review('2026-10-10', { program: null });
    expect(r.replan).toBe(false);
  });
});

afterEach(() => { vi.useRealTimers(); });

describe('the card and the catch-up advice do not count past each other', () => {
  // On Monday the advice looks three days back, into last week, while the card in Week counts this week.
  const asOf = '2026-10-12';
  const sessions = [ps('a', 'tpl_upper_b', '2026-10-09'), ps('b', 'tpl_easy_run', '2026-10-10'), ps('c', 'tpl_upper_a', '2026-10-13')];
  // Without logs the return after a break sees two silent weeks and goes before catching up. This is about catching up
  // itself.
  const inputs: AdviceInputs = { logs: [], plannedSessions: sessions, templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf, reentry: { choice: 'off' } };

  it('the title of the advice names the days and no number of its own; the card says "deze week"', () => {
    const advice = computeAdvice(inputs).find((a) => a.ruleId === 'MISSED-CATCH-UP');
    expect(advice?.title).toBe('Gemist sinds vr 9 oktober: Bovenlichaam B en Rustige duurloop');
    expect(advice?.title).not.toMatch(/^\d/);
    // Nothing was missed this week, from Monday, so the card says nothing about missed.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${asOf}T12:00:00`));
    const week = sessions.filter((s) => s.weekStartDate === '2026-10-12');
    expect(missedInWeek(week, [], byId, { leave: undefined, templates: byId })).toBe(0);
    expect(replanSub(2)).toMatch(/^Deze week 2 trainingen gemist\./);
  });
});
