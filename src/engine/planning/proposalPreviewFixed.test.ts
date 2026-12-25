// The preview only computes the weeks close by (`until`), while the opening of the app computes everything. Fixed
// rows after that window must not show as dropped, because they stay after "Akkoord".
import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import { addDays } from '../../utils/dates';
import { planPass, type PlanPassContext } from './planPass';
import { previewProposal } from './proposalPreview';
import { withCountingSports } from '../history/sportTemplate';
import type { SportHandlingMap } from '../history/sportRole';

const { templates: base } = buildDefaultProgramData();
const TODAY = '2026-11-02';
const football: SportHandlingMap = { football: { role: 'fixed', fixed: [{ day: 2, minutes: 60, intensity: 'moderate' }] } };
const templates = withCountingSports(base, { sportHandling: football });
const DAYS: [number, string][] = [[3, 'tpl_upper_a'], [4, 'tpl_easy_run'], [5, 'tpl_hill_intervals'], [7, 'tpl_long_run']];
const week = (monday: string): PlannedSession[] => DAYS.map(([d, templateId], i) => ({ id: `${monday}-${i}`, templateId, scheduledDate: addDays(monday, d - 1), weekStartDate: monday, status: 'planned', order: i }));
const plan = Array.from({ length: 8 }, (_, i) => week(addDays(TODAY, 7 * i))).flat();

let n = 0;
const ctx = (over: Partial<PlanPassContext> = {}): PlanPassContext => ({ today: TODAY, logs: [], templates, program: null, blocks: [], restDay: 1, newId: () => `new${++n}`, fixedSports: football, ...over });

describe('preview of a proposal with fixed appointments beyond the window', () => {
  // As the opening writes the plan: without `until`, and the fixed rows eight weeks ahead.
  const stored = planPass(plan, ctx()).sessions;
  const fixedRows = stored.filter((s) => s.fixed);

  it('the opening puts the fixed rows further than the window of the preview', () => {
    expect(fixedRows.some((s) => s.scheduledDate > addDays(TODAY, 28))).toBe(true);
  });

  it('a proposal that makes a training shorter shows only that training', () => {
    const target = stored.find((s) => s.templateId === 'tpl_hill_intervals' && s.scheduledDate >= TODAY)!;
    const items = [{ plannedSessionId: target.id, action: 'move' as const, fromDate: target.scheduledDate, toDate: target.scheduledDate, plannedMinutes: 30 }];
    // As the sheet computes the preview: today plus 28 days.
    const pass = (sessions: PlannedSession[]) => planPass(sessions, ctx({ until: addDays(TODAY, 28) })).sessions;
    const data = previewProposal(items, stored, templates, pass);
    expect(data.moves.filter((m) => m.action === 'remove')).toEqual([]);
    expect(data.moves.map((m) => m.sessionId)).toEqual([target.id]);
    // It stays that way after "Akkoord": the run of the opening takes no fixed row away.
    const afterAccept = planPass(stored.map((s) => (s.id === target.id ? { ...s, plannedMinutes: 30 } : s)), ctx()).sessions;
    expect(afterAccept.filter((s) => s.fixed).map((s) => s.id).sort()).toEqual(fixedRows.map((s) => s.id).sort());
  });
});
