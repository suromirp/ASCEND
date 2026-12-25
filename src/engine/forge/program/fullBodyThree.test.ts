// Three heavy "Full body" days next to a recovery day and two runs. The planner puts nothing next to another training
// without a time budget, so the wizard has to know the busy days. Otherwise no day 48 hours from the other two is
// left for the third one, and it falls away in silence.
import { describe, it, expect } from 'vitest';
import { draftPreview, draftStrategy, draftTemplates, type StrengthBlockDraft } from './strengthBlockDraft';
import { busyDaysOfWeek, runDaysOfWeek, wizardContext } from './strengthBlockWizard/wizardContext';
import { computeStrengthPlacementPlan } from './strengthScheduling';
import { applyPlanChangeItems } from '../../planning/proposalEngine';
import { findHeavyConflicts } from '../../planning/scheduler';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { placeDays, weekFromRules } from './weekFromRules';
import type { PlannedSession } from '../../../models/training';
import type { TrainingAvailability } from '../../../models/goalEngineConfig';

const TODAY = '2026-12-09';
const { templates } = buildDefaultProgramData();
const availability: TrainingAvailability = { allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], dailyTimeBudget: {}, longSessionDays: [], temporaryExceptions: [] };

const row = (id: string, templateId: string, date: string, monday: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: monday, status: 'planned', order: 0 });
const kitWeek = (monday: string, days: string[]): PlannedSession[] => [
  row(`${monday}-her`, 'tpl_herstel', days[0], monday),
  row(`${monday}-upA`, 'tpl_upper_a', days[1], monday),
  row(`${monday}-loA`, 'tpl_lower_a', days[2], monday),
  row(`${monday}-easy`, 'tpl_easy_run', days[3], monday),
  row(`${monday}-long`, 'tpl_long_run', days[6], monday),
];
const thisWeek = kitWeek('2026-12-07', ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
const laterWeek = kitWeek('2026-12-21', ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']);

const DRAFT: StrengthBlockDraft = { aim: 'hypertrofie', days: 3, layout: 'full_body', minutes: 60, weeks: 8, levels: {} };

function block(withBusy: boolean) {
  const ctx = wizardContext({
    model: undefined,
    runs: runDaysOfWeek({ planned: thisWeek, templates, today: TODAY }),
    ...(withBusy ? { busyDays: busyDaysOfWeek({ planned: [...thisWeek, ...laterWeek], templates, today: TODAY, dailyTimeBudget: availability.dailyTimeBudget }) } : {}),
    today: TODAY,
  });
  const preview = draftPreview(DRAFT, ctx);
  const made = draftTemplates({ draft: DRAFT, week: preview.week, blockId: 'blok', existingIds: [] });
  const strategy = draftStrategy({ draft: DRAFT, current: undefined, over: false, templateIds: made.map((t) => t.id), today: TODAY, id: 'blok', now: `${TODAY}T09:00:00.000Z` });
  const all = [...templates, ...made];
  const proposal = computeStrengthPlacementPlan(strategy, [...thisWeek, ...laterWeek], all, availability, TODAY, [], null, undefined);
  const { sessions } = applyPlanChangeItems(proposal.changes, [...thisWeek, ...laterWeek]);
  const week = sessions.filter((s) => s.weekStartDate === '2026-12-21' && s.status !== 'skipped');
  return { preview, made, strategy, week, byId: new Map(all.map((t) => [t.id, t])) };
}

describe('Full body C comes into the planning', () => {
  it('the wizard knows the days where a training already is', () => {
    expect(busyDaysOfWeek({ planned: thisWeek, templates, today: TODAY })).toEqual([0, 3, 6]);
    // With a time budget the planner may add something, so that day is not busy.
    expect(busyDaysOfWeek({ planned: thisWeek, templates, today: TODAY, dailyTimeBudget: { thu: { preferredMinutes: 90, softFlexMinutes: 15 } } })).toEqual([0, 6]);
    expect(busyDaysOfWeek({ planned: thisWeek, templates, today: TODAY, dailyTimeBudget: { thu: { preferredMinutes: 90, softFlexMinutes: 15 } }, sameDayPairingPreference: 'never' })).toEqual([0, 3, 6]);
  });

  // The block starts in week +2, and that week can look different from the week of today.
  it('the taken days come from the first forecast week, the week of today only if it is still empty', () => {
    const other = [row('x1', 'tpl_easy_run', '2026-12-22', '2026-12-21'), row('x2', 'tpl_long_run', '2026-12-26', '2026-12-21')];
    expect(busyDaysOfWeek({ planned: [...thisWeek, ...other], templates, today: TODAY })).toEqual([1, 5]);
    expect(busyDaysOfWeek({ planned: thisWeek, templates, today: TODAY })).toEqual([0, 3, 6]);
  });

  it('all three trainings of the block are in the week, on a free day and 48 hours apart', () => {
    const { strategy, week, byId } = block(true);
    expect(strategy.sessionsPerWeek).toBe(3);
    for (const id of strategy.sessionTemplateIds) expect(week.filter((s) => s.templateId === id), id).toHaveLength(1);
    const strength = week.filter((s) => strategy.sessionTemplateIds.includes(s.templateId));
    for (const s of strength) {
      expect(week.filter((o) => o.scheduledDate === s.scheduledDate), s.scheduledDate).toHaveLength(1);
      expect(findHeavyConflicts(s.id, byId.get(s.templateId)!, s.scheduledDate, week, byId, [])).toEqual([]);
    }
    // The long and the easy run stay.
    expect(week.some((s) => s.templateId === 'tpl_long_run')).toBe(true);
    expect(week.some((s) => s.templateId === 'tpl_easy_run')).toBe(true);
  });

  it('if no third heavy leg day fits, one becomes light and the preview says so', () => {
    const { preview } = block(true);
    expect(preview.week.days.filter((d) => d.kind === 'heel_zwaar')).toHaveLength(2);
    expect(preview.week.days.filter((d) => d.kind === 'heel_licht')).toHaveLength(1);
    expect(preview.week.notes).toContain('Geen plek voor nog een zware beendag in deze week: die dag wordt licht.');
    expect(preview.week.days.some((d) => [0, 3, 6].includes(d.weekday))).toBe(false);
  });

  // With at most two free days the wizard never silently chooses a day the planner refuses.
  it('at most two free days: the preview honestly says that a strength day does not come into the planning', () => {
    const w = weekFromRules({ days: 3, minutes: 60, aim: 'hypertrofie', layout: 'full_body', busyDays: [0, 1, 2, 3, 6] });
    const onBusy = w.days.filter((d) => [0, 1, 2, 3, 6].includes(d.weekday)).length;
    expect(onBusy).toBeGreaterThan(0);
    expect(w.notes.some((n) => n.startsWith('Te weinig vrije dagen naast je andere trainingen:'))).toBe(true);
    // With enough free days there is no note.
    expect(weekFromRules({ days: 3, minutes: 60, aim: 'hypertrofie', layout: 'full_body', busyDays: [0, 6] }).notes.some((n) => n.startsWith('Te weinig'))).toBe(false);
  });

  it('never two heavy leg days on consecutive days', () => {
    // Only Tuesday, Wednesday and Friday are free: three heavy days do not fit without two in a row.
    expect(placeDays(['heel_zwaar', 'heel_zwaar', 'heel_zwaar'], [], undefined, [0, 3, 5, 6])).toBeUndefined();
    expect(placeDays(['heel_zwaar', 'heel_zwaar', 'heel_licht'], [], undefined, [0, 3, 5, 6])).toBeDefined();
  });
});
