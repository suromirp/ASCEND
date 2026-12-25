// The weeks someone chooses are the weeks the block trains, on the days the example showed.
import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { TrainingAvailability } from '../../../models/goalEngineConfig';
import type { RecentPlanChange } from '../../../models/planChange';
import type { PlannedSession } from '../../../models/training';
import { addDays } from '../../../utils/dates';
import { blockEndNext } from '../../planning/blockEnd';
import { applyPlanChangeItems } from '../../planning/proposalEngine';
import { strengthBlockView } from './strengthBlock';
import { draftPreview, draftStrategy, draftTemplates, type StrengthBlockDraft } from './strengthBlockDraft';
import { placedNowNotice } from './strengthBlockUndo';
import { busyDaysOfWeek, runDaysOfWeek, wizardContext } from './strengthBlockWizard/wizardContext';
import { newBlockStart, startedNow } from './strengthProgram';
import { computeStrengthPlacementPlan } from './strengthScheduling';
import { isDayPlacementNote, weekFromRules } from './weekFromRules';

const TODAY = '2026-12-09';
const FIRST_MONDAY = '2026-12-21';
const NOW = `${TODAY}T09:00:00.000Z`;
const DRAFT: StrengthBlockDraft = { aim: 'hypertrofie', days: 2, layout: 'auto', minutes: 60, weeks: 4, levels: {} };
const { templates } = buildDefaultProgramData();
const row = (templateId: string, date: string, monday: string, status: PlannedSession['status'] = 'planned'): PlannedSession => ({ id: `${templateId}-${date}`, templateId, scheduledDate: date, weekStartDate: monday, status, order: 0 });
const block = draftStrategy({ draft: DRAFT, current: undefined, over: false, templateIds: ['a', 'b'], today: TODAY, id: 'nieuw', now: NOW, start: newBlockStart({ templateIds: ['a', 'b'], planned: [], today: TODAY }) });

describe('the length of a new block', () => {
  it('counts from the first week with the new trainings', () => {
    expect(block).toMatchObject({ startDate: FIRST_MONDAY, plannedBlockWeeks: 4, plannedEndDate: addDays(FIRST_MONDAY, 28) });
    // The planner fills exactly those four weeks.
    const weeks = Array.from({ length: 8 }, (_, i) => addDays(FIRST_MONDAY, i * 7));
    expect(weeks.filter((w) => w < block.plannedEndDate!)).toHaveLength(4);
  });

  it('counts from today when its trainings already stand in this week or the next', () => {
    const start = (planned: PlannedSession[]) => newBlockStart({ templateIds: ['a'], planned, today: TODAY });
    expect(start([row('a', '2026-12-11', '2026-12-07')])).toBe(TODAY);
    expect(start([row('a', '2026-12-15', '2026-12-14')])).toBe(TODAY);
    // Past, skipped, from another block or further ahead does not count.
    expect(start([row('a', '2026-12-08', '2026-12-07'), row('a', '2026-12-11', '2026-12-07', 'skipped'), row('b', '2026-12-11', '2026-12-07'), row('a', '2026-12-22', FIRST_MONDAY)])).toBe(FIRST_MONDAY);
    const old = { ...block, sessionTemplateIds: ['tpl_upper_a'] };
    const next = (planned: PlannedSession[]) => blockEndNext({ old, templates, id: 'c', today: TODAY, now: NOW, planned });
    expect(next([row('tpl_upper_a', '2026-12-11', '2026-12-07')])).toMatchObject({ startDate: TODAY, plannedEndDate: addDays(TODAY, 28) });
    expect(next([])).toMatchObject({ startDate: FIRST_MONDAY, plannedEndDate: addDays(FIRST_MONDAY, 28) });
  });

  it('says from when it counts', () => {
    const view = (today: string) => strengthBlockView({ strategies: [block], templates: [], strengthModel: undefined, today });
    expect(view(TODAY).factLine).toContain('blok van 21 december tot 18 januari');
    expect(view(FIRST_MONDAY)).toMatchObject({ week: 1, weeks: 4 });
    expect(view(addDays(FIRST_MONDAY, 27)).week).toBe(4);
  });

  it('starts today with Nu al laten ingaan, keeps its length, and undo has both versions', () => {
    const moved = startedNow(block, TODAY, NOW)!;
    expect(moved).toMatchObject({ startDate: TODAY, plannedBlockWeeks: 4, plannedEndDate: addDays(TODAY, 28) });
    expect(startedNow(moved, TODAY, NOW)).toBeUndefined();
    const placed = { strategyId: block.id, proposal: { id: 'p2', trigger: 'strength_program_changed' as const }, lines: ['x'], before: [], addedIds: [], touched: new Map(), now: NOW, moved: { before: block, after: moved } };
    expect(placedNowNotice(null, placed).blockUndo).toEqual({ strategiesBefore: [block], strategiesAfter: [moved] });
    // Right after Akkoord it joins: undo expects the moved block and still brings back what was there before.
    const prev: RecentPlanChange = { id: 'p1', trigger: 'strength_program_changed', title: 'Nieuw krachtblok', lines: [], why: '', before: [], addedIds: [], written: [], createdAt: NOW, blockUndo: { strategiesBefore: [], strategiesAfter: [block] } };
    expect(placedNowNotice(prev, placed).blockUndo).toMatchObject({ strategiesBefore: [], strategiesAfter: [moved], placedNow: { id: 'p2' } });
  });
});

describe('the days of the example', () => {
  it('two full body days do not stand next to each other while the example shows a day apart', () => {
    const planned = [['tpl_easy_run', 0], ['tpl_easy_run', 3], ['tpl_long_run', 6]].map(([t, d]) => row(t as string, addDays(FIRST_MONDAY, d as number), FIRST_MONDAY));
    const ctx = wizardContext({ model: undefined, runs: runDaysOfWeek({ planned, templates, today: TODAY }), busyDays: busyDaysOfWeek({ planned, templates, today: TODAY, dailyTimeBudget: {} }), today: TODAY });
    const preview = draftPreview(DRAFT, ctx);
    const made = draftTemplates({ draft: DRAFT, week: preview.week, blockId: 'nieuw', existingIds: [] });
    const strategy = draftStrategy({ draft: DRAFT, current: undefined, over: false, templateIds: made.map((t) => t.id), today: TODAY, id: 'nieuw', now: NOW, weekdays: preview.week.days.map((d) => d.weekday) });
    const availability: TrainingAvailability = { allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], dailyTimeBudget: {}, longSessionDays: [], temporaryExceptions: [] };
    const plan = computeStrengthPlacementPlan(strategy, planned, [...templates, ...made], availability, TODAY, [], null, undefined);
    const dates = applyPlanChangeItems(plan.changes, planned).sessions.filter((s) => strategy.sessionTemplateIds.includes(s.templateId)).map((s) => s.scheduledDate).sort();
    expect(dates).toEqual([addDays(FIRST_MONDAY, 1), addDays(FIRST_MONDAY, 4)]);
  });

  it('the note counts only the days that really do not fit', () => {
    const w = weekFromRules({ days: 5, minutes: 60, aim: 'hypertrofie', layout: 'auto', busyDays: [0, 3, 6] });
    expect(w.days.filter((d) => [0, 3, 6].includes(d.weekday))).toHaveLength(1);
    expect(w.notes.filter(isDayPlacementNote).some((n) => n.includes('één krachtdag valt'))).toBe(true);
  });

  it('with few free days the example takes the taken day that spreads the block best', () => {
    // Only Tuesday is free: Monday and Tuesday would touch, Tuesday and Thursday do not.
    const w = weekFromRules({ days: 2, minutes: 60, aim: 'hypertrofie', layout: 'auto', busyDays: [0, 2, 3, 4, 5, 6] });
    const [a, b] = w.days.map((d) => d.weekday);
    expect(b - a).toBeGreaterThan(1);
    expect(w.notes.filter(isDayPlacementNote).some((n) => n.includes('één krachtdag valt'))).toBe(true);
  });
});
