import { describe, expect, it } from 'vitest';
import { backOnPlanCheck, quietWhileIll, shownStatus, skipReason, skipWord, type SkipReasonInput } from './skipReason';
import { missedInWeek } from '../week/weekList';
import { planIllnessStart, planIllnessChange } from '../body/illness';
import { applyPlanChangeItems } from '../planning/proposalEngine';
import { deriveSessionStatus } from './sessionStatus';
import { quietSheetActions, sessionSheetActions } from './sessionActions';
import { weeklyProgressionNote, withoutMinuteRange } from '../planning/substitutions';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { PlanChangeProposal } from '../../models/planChange';
import type { LeavePeriod } from '../../models/leave';
import type { IllnessEpisode } from '../../models/illness';
import type { Program } from '../../models/program';
import { addDays, mondayOfWeek } from '../../utils/dates';

const { templates, program: base } = buildDefaultProgramData();
const tpl = (id: string) => templates.find((t) => t.id === id)!;
// A Monday.
const TODAY = '2026-11-16';

let n = 0;
const ps = (templateId: string, scheduledDate: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id: `s${++n}-${scheduledDate}`, templateId, scheduledDate, weekStartDate: mondayOfWeek(scheduledDate), status: 'planned', order: 0, ...over,
});
const logOf = (s: PlannedSession): SessionLog => ({
  id: `l-${s.id}`, templateId: s.templateId, plannedSessionId: s.id, type: tpl(s.templateId).type,
  completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T08:00:00.000Z`, variant: 'full', durationMinutes: 40, source: 'manual',
} as SessionLog);
const input = (session: PlannedSession, over: Partial<SkipReasonInput> = {}): SkipReasonInput => ({
  session, template: tpl(session.templateId), today: TODAY, logged: false, proposals: [], ...over,
});
const proposalOf = (over: Partial<PlanChangeProposal>): PlanChangeProposal => ({
  id: 'p1', trigger: 'leave_added', issue: 'Vakantie, 18 tot 20 november', changes: [], alternatives: [], consequences: '', explanation: '', createdAt: `${TODAY}T08:00:00.000Z`, resolution: 'accepted', ...over,
});
const cold: IllnessEpisode = { id: 'ill1', kind: 'above_neck', startDate: TODAY };
const fever: IllnessEpisode = { id: 'ill2', kind: 'below_neck', startDate: TODAY };
const holiday: LeavePeriod = { id: 'v1', kind: 'no_training', startDate: '2026-11-10', endDate: '2026-11-12' };

// What Akkoord on an illness report writes: the row skipped, with the lock of the proposal.
function reportIll(kind: IllnessEpisode['kind'], sessions: PlannedSession[]) {
  const proposal = planIllnessStart(kind, sessions, templates, [], TODAY);
  const applied = applyPlanChangeItems(proposal.changes, sessions, undefined, { by: 'proposal', proposalId: proposal.id, at: `${TODAY}T08:00:00.000Z` }).sessions;
  return { proposal, applied };
}

describe('skipReason: the reason from the proposal', () => {
  it('a long endurance run that a cold took out of the planning: Vervallen, with the reason of the proposal', () => {
    const long = ps('tpl_long_run', TODAY);
    const { proposal, applied } = reportIll('above_neck', [long]);
    const row = applied.find((s) => s.id === long.id)!;
    expect(row.status).toBe('skipped');
    expect(row.lock?.proposalId).toBe(proposal.id);
    const r = skipReason(input(row, { proposals: [proposal], illness: [cold] }));
    expect(r).toEqual({ kind: 'ill', word: 'Vervallen', line: 'Verkouden: niets zwaars op ma 16 november.' });
  });

  it('reporting recovered: what was left during the illness is also called Vervallen', () => {
    const ep: IllnessEpisode = { id: 'ill3', kind: 'below_neck', startDate: '2026-11-13' };
    const sat = ps('tpl_hill_intervals', '2026-11-14');
    const plan = planIllnessChange({ action: 'recover' }, [ep], [sat], templates, [], TODAY)!;
    const row = applyPlanChangeItems(plan.proposal.changes, [sat], undefined, { by: 'proposal', proposalId: plan.proposal.id, at: TODAY }).sessions[0];
    const r = skipReason(input(row, { proposals: [plan.proposal], illness: plan.episodesAfter }));
    expect(r?.word).toBe('Vervallen');
    expect(r?.line).toMatch(/^Niet gedaan tijdens ziekte/);
  });

  it('another proposal: Overgeslagen, with the reason of the item, or else the title', () => {
    const row = ps('tpl_easy_run', '2026-11-18', { status: 'skipped', lock: { by: 'proposal', proposalId: 'p1', at: TODAY } });
    const withReason = proposalOf({ changes: [{ plannedSessionId: row.id, action: 'remove', reason: 'Rustige duurloop op woensdag valt in je vakantie.' }] });
    expect(skipReason(input(row, { proposals: [withReason] }))).toEqual({ kind: 'proposal', word: 'Overgeslagen', line: 'Rustige duurloop op woensdag valt in je vakantie.' });
    const bare = proposalOf({ changes: [{ plannedSessionId: row.id, action: 'remove' }] });
    expect(skipReason(input(row, { proposals: [bare] }))?.line).toBe('Via het voorstel "Vakantie, 18 tot 20 november".');
  });

  it('an old session without a proposal id, or with a proposal that is gone: no reason, no error', () => {
    const old = ps('tpl_easy_run', '2026-11-18', { status: 'skipped', lock: { by: 'proposal', at: '2026-10-01T08:00:00.000Z' } });
    expect(skipReason(input(old, { proposals: [proposalOf({})] }))).toBeUndefined();
    const gone = ps('tpl_easy_run', '2026-11-18', { status: 'skipped', lock: { by: 'proposal', proposalId: 'weg', at: TODAY } });
    expect(skipReason(input(gone))).toBeUndefined();
    const bare = ps('tpl_easy_run', '2026-11-18', { status: 'skipped' });
    expect(skipReason(input(bare))).toBeUndefined();
  });
});

describe('skipReason: a running sick report', () => {
  it('a skipped row of today or tomorrow without slot or proposal gets the reason of the sick report', () => {
    for (const date of [TODAY, addDays(TODAY, 1)]) {
      const row = ps('tpl_easy_run', date, { status: 'skipped' });
      const r = skipReason(input(row, { illness: [fever] }));
      expect(r).toEqual({ kind: 'ill', word: 'Vervallen', line: 'Je meldde ziekte. Inhalen hoeft niet.' });
    }
  });

  it('without a running sick report, or far after tomorrow, or not skipped: no reason', () => {
    expect(skipReason(input(ps('tpl_easy_run', TODAY, { status: 'skipped' })))).toBeUndefined();
    expect(skipReason(input(ps('tpl_easy_run', addDays(TODAY, 4), { status: 'skipped' }), { illness: [fever] }))).toBeUndefined();
    expect(skipReason(input(ps('tpl_easy_run', addDays(TODAY, 1)), { illness: [fever] }))).toBeUndefined();
  });
});

describe('skipReason: yourself, periods and the one line', () => {
  it('skipped yourself: your slot', () => {
    const row = ps('tpl_easy_run', '2026-11-18', { status: 'skipped', lock: { by: 'user', at: TODAY } });
    expect(skipReason(input(row))).toEqual({ kind: 'yours', word: 'Overgeslagen', line: 'Je koos dit zelf.' });
  });

  it('a row you fixed yourself on a past vacation day: Vervallen because of the vacation, as in Week', () => {
    const row = ps('tpl_easy_run', '2026-11-11', { status: 'moved', movedFromDate: '2026-11-09', lock: { by: 'user', at: '2026-11-08T08:00:00.000Z' } });
    const pause = { leave: [holiday], templates, illness: [] };
    const r = skipReason(input(row, { leave: [holiday] }));
    expect(r).toEqual({ kind: 'off', word: 'Vervallen', line: 'Je meldde een vakantie. Inhalen hoeft niet.' });
    // The same derivation as Week, where it is 'away'.
    expect(deriveSessionStatus(row, [], false, pause).status).toBe('away');
  });

  it('a vacation in the week: only the days within the vacation lapse, the day before stays missed', () => {
    const before = ps('tpl_easy_run', '2026-11-09');
    const inside = ps('tpl_hill_intervals', '2026-11-12');
    const after = ps('tpl_long_run', '2026-11-13');
    expect(skipReason(input(before, { leave: [holiday] }))).toBeUndefined();
    expect(skipReason(input(inside, { leave: [holiday] }))?.kind).toBe('off');
    expect(skipReason(input(after, { leave: [holiday] }))).toBeUndefined();
  });

  it('a trek and a period without a gym', () => {
    const trek: LeavePeriod = { id: 't1', kind: 'trek', startDate: '2026-11-10', endDate: '2026-11-11' };
    expect(skipReason(input(ps('tpl_easy_run', '2026-11-10'), { leave: [trek] }))?.line).toBe('Een dag van je tocht. Inhalen hoeft niet.');
    const noGym: LeavePeriod = { id: 'g1', kind: 'no_gym', startDate: '2026-11-09', endDate: '2026-11-22' };
    expect(skipReason(input(ps('tpl_lower_a', '2026-11-10'), { leave: [noGym] }))).toEqual({ kind: 'nogym', word: 'Vervallen', line: 'Sportschool nodig, en je zat zonder sportschool.' });
    // A run does not need the gym, so it is simply missed.
    expect(skipReason(input(ps('tpl_easy_run', '2026-11-10'), { leave: [noGym] }))).toBeUndefined();
  });

  it('a row that a period dropped, without a slot: the period', () => {
    const later: LeavePeriod = { id: 'v2', kind: 'no_training', startDate: '2026-11-18', endDate: '2026-11-20' };
    const row = ps('tpl_easy_run', '2026-11-18', { status: 'skipped', leave: { periodId: 'v2', role: 'dropped', from: '2026-11-18' } });
    expect(skipReason(input(row, { leave: [later] }))).toEqual({ kind: 'off', word: 'Overgeslagen', line: 'Je meldde een vakantie. Inhalen hoeft niet.' });
  });

  it('the day itself does not count as past yet; yesterday within your illness does', () => {
    const ep: IllnessEpisode = { id: 'ill4', kind: 'below_neck', startDate: '2026-11-15' };
    expect(skipReason(input(ps('tpl_easy_run', TODAY), { illness: [ep] }))).toBeUndefined();
    expect(skipReason(input(ps('tpl_easy_run', '2026-11-15'), { illness: [ep] }))).toEqual({ kind: 'ill', word: 'Vervallen', line: 'Je meldde ziekte. Inhalen hoeft niet.' });
  });

  it('the end day of a sick report is part of it, the day after is not', () => {
    const ep: IllnessEpisode = { id: 'ill5', kind: 'below_neck', startDate: '2026-11-10', endDate: '2026-11-12' };
    expect(skipReason(input(ps('tpl_easy_run', '2026-11-12'), { illness: [ep] }))?.kind).toBe('ill');
    expect(skipReason(input(ps('tpl_easy_run', '2026-11-13'), { illness: [ep] }))).toBeUndefined();
  });

  it('a logged training on a sick day is done, not lapsed', () => {
    const ep: IllnessEpisode = { id: 'ill6', kind: 'above_neck', startDate: '2026-11-10', endDate: '2026-11-12' };
    const row = ps('tpl_easy_run', '2026-11-11');
    expect(deriveSessionStatus(row, [logOf(row)], false, { illness: [ep] }).status).toBe('completed');
    expect(skipReason(input(row, { illness: [ep], logged: true }))).toBeUndefined();
  });

  it('a training still running in Forge is not lapsed', () => {
    const ep: IllnessEpisode = { id: 'ill7', kind: 'below_neck', startDate: '2026-11-10', endDate: '2026-11-12' };
    const row = ps('tpl_lower_a', '2026-11-11');
    expect(skipReason(input(row, { illness: [ep], openDraft: row.id }))).toBeUndefined();
  });

  it('after the race: what was not done in the taper lapses', () => {
    const row = ps('tpl_easy_run', '2026-11-12');
    expect(skipReason(input(row, { races: ['2026-11-15'] }))).toEqual({ kind: 'race', word: 'Vervallen', line: 'Viel in de afbouw voor je race. Inhalen hoeft niet.' });
    // Not before the race: the taper is not over yet.
    expect(skipReason(input(row, { races: ['2026-11-18'] }))).toBeUndefined();
  });

  it('without a pause, without a trace: nothing', () => {
    expect(skipReason(input(ps('tpl_easy_run', '2026-11-12')))).toBeUndefined();
    expect(skipReason(input(ps('tpl_easy_run', '2026-11-20')))).toBeUndefined();
  });
});

describe('Toch doen while you are sick (the one line)', () => {
  const long = ps('tpl_long_run', TODAY, { status: 'skipped' });
  const easy = ps('tpl_easy_run', TODAY, { status: 'skipped' });

  it('fever: Toch doen does not come', () => {
    const c = backOnPlanCheck({ session: long, template: tpl('tpl_long_run'), today: TODAY, illness: [fever] });
    expect(c.kind).toBe('refuse');
  });

  it('a cold with something heavy: first the question, with the word for dragging', () => {
    expect(backOnPlanCheck({ session: long, template: tpl('tpl_long_run'), today: TODAY, illness: [cold] })).toEqual({ kind: 'ask', line: 'Je bent verkouden, dus niets zwaars.' });
  });

  it('a holiday asks first, together with a cold, and a walk of the trek itself does not', () => {
    const leave = [{ id: 'v', kind: 'no_training' as const, startDate: TODAY, endDate: TODAY }];
    expect(backOnPlanCheck({ session: easy, template: tpl('tpl_easy_run'), today: TODAY, leave })).toEqual({ kind: 'ask', line: 'Je hebt dan vakantie.' });
    expect(backOnPlanCheck({ session: long, template: tpl('tpl_long_run'), today: TODAY, illness: [cold], leave })).toEqual({ kind: 'ask', line: 'Je hebt dan vakantie. Je bent verkouden, dus niets zwaars.' });
    const trek = [{ id: 't', kind: 'trek' as const, startDate: TODAY, endDate: TODAY }];
    expect(backOnPlanCheck({ session: { ...long, leave: { periodId: 't', role: 'placed' } }, template: tpl('tpl_long_run'), today: TODAY, leave: trek }).kind).toBe('ok');
    expect(backOnPlanCheck({ session: easy, template: tpl('tpl_easy_run'), today: TODAY, leave: trek }).kind).toBe('ask');
  });

  it('a cold and easy: allowed, but without a mint main button', () => {
    const check = backOnPlanCheck({ session: easy, template: tpl('tpl_easy_run'), today: TODAY, illness: [cold] });
    expect(check.kind).toBe('ok');
    expect(quietWhileIll({ check, today: TODAY, illness: [cold] })).toBe(true);
  });

  it('building up after illness with something heavy: first the question', () => {
    const ep: IllnessEpisode = { id: 'ill8', kind: 'below_neck', startDate: '2026-11-10', endDate: '2026-11-15' };
    const c = backOnPlanCheck({ session: long, template: tpl('tpl_long_run'), today: TODAY, illness: [ep] });
    expect(c).toEqual({ kind: 'ask', line: 'Je bouwt op na ziekte, dus nog niets zwaars.' });
  });

  it('not sick: Toch doen is simply the main button', () => {
    const check = backOnPlanCheck({ session: long, template: tpl('tpl_long_run'), today: TODAY, illness: [] });
    expect(check.kind).toBe('ok');
    expect(quietWhileIll({ check, today: TODAY, illness: [], reason: { kind: 'yours', word: 'Overgeslagen', line: 'Je koos dit zelf.' } })).toBe(false);
    const actions = sessionSheetActions({ date: TODAY, today: TODAY, skipped: true, canComeBack: true, kind: 'log' });
    expect(actions.main).toBe('backOnPlan');
  });

  it('a training lapsed through illness is quiet, even if you are better now', () => {
    const check = backOnPlanCheck({ session: easy, template: tpl('tpl_easy_run'), today: addDays(TODAY, 30), illness: [{ ...cold, endDate: TODAY }] });
    expect(quietWhileIll({ check, today: addDays(TODAY, 30), illness: [{ ...cold, endDate: TODAY }], reason: { kind: 'ill', word: 'Vervallen', line: '' } })).toBe(true);
  });

  it('quiet: no main button, the choice it was is at the top of the rows', () => {
    expect(quietSheetActions({ main: 'backOnPlan', rows: ['move'] })).toEqual({ rows: ['backOnPlan', 'move'] });
  });
});

describe('the minutes and the note of the week do not contradict each other', () => {
  it('the range in minutes leaves the note, the rest stays', () => {
    expect(withoutMinuteRange('Rustweek (35-45 min, D+ ook lager)')).toBe('Rustweek, D+ ook lager');
    expect(withoutMinuteRange('Rustweek (35-45 min)')).toBe('Rustweek');
    expect(withoutMinuteRange('Rustweek (25-30 min) (herhaalweek)')).toBe('Rustweek (herhaalweek)');
    expect(withoutMinuteRange('Wennen, rustig tempo')).toBe('Wennen, rustig tempo');
  });

  it('no week of the standard programme names a range in minutes next to the minutes of the day', () => {
    const program: Program = { ...base, startDate: '2026-01-05' };
    const weeks = program.phases.reduce((sum, p) => sum + p.weekCount, 0);
    for (const t of templates) {
      for (let w = 0; w < weeks; w++) {
        const note = weeklyProgressionNote(t, addDays('2026-01-05', w * 7 + 6), program);
        expect(note ?? '').not.toMatch(/\d+\s*-\s*\d+ min/);
      }
    }
  });
});

describe('Week and Vandaag say the same word as the sheet', () => {
  it('a sick report: Vervallen in Week and on Vandaag, and the count of missed does not move', () => {
    const long = ps('tpl_long_run', TODAY);
    const other = ps('tpl_easy_run', '2026-11-13');
    const { proposal, applied } = reportIll('above_neck', [long, other]);
    const row = applied.find((s) => s.id === long.id)!;
    const reason = skipReason(input(row, { proposals: [proposal], illness: [cold] }));
    const status = deriveSessionStatus(row, [], false, { illness: [cold] }).status;
    expect(status).toBe('skipped');
    expect(shownStatus(status, reason)).toBe('away');
    expect(skipWord(reason)).toBe('Vervallen');
    // Only Friday's past row that was not skipped is missed. The lapsed row does not count, before or after.
    const byId = new Map(templates.map((t) => [t.id, t]));
    expect(missedInWeek(applied, [], byId, { illness: [cold] })).toBe(1);
  });

  it('skipped yourself or without a reason: Overgeslagen, as always', () => {
    const yours = ps('tpl_easy_run', '2026-11-18', { status: 'skipped', lock: { by: 'user', at: TODAY } });
    const r = skipReason(input(yours));
    expect(shownStatus('skipped', r)).toBe('skipped');
    expect(skipWord(r)).toBe('Overgeslagen');
    expect(skipWord(undefined)).toBe('Overgeslagen');
    expect(shownStatus('missed', undefined)).toBe('missed');
  });
});
