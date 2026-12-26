import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { addDays } from '../../utils/dates';
import type { RunLog } from '../running/backToRunning';
import { recentSessionMaxima, resolveEffectiveFullDuration, setFixedSessionMinutes, setRecentSessionMaxima, withFixedMinutesOf, withRecentMaxima } from './substitutions';
import { setAheadTemplates } from './trainedAhead';

// A made-up plan with a long run and an easy run every week, read on a Monday.
const TODAY = '2027-03-01';
const { templates, program: base } = buildDefaultProgramData();
const program = { ...base, startDate: '2026-11-02' };
const long = templates.find((t) => t.id === 'tpl_long_run')!;
const sunday = (week: number) => addDays(TODAY, week * 7 + 6);
const log = (daysAgo: number, durationMinutes: number): RunLog => ({ templateId: long.id, completedDate: addDays(TODAY, -daysAgo), durationMinutes, type: 'cardio', sport: 'running' });
const rows = Array.from({ length: 10 }, (_, w) => ({ templateId: long.id, scheduledDate: sunday(w) }));
const minutes = (week: number) => resolveEffectiveFullDuration(long, sunday(week), program);
const withLogs = (logs: RunLog[]) => setRecentSessionMaxima(recentSessionMaxima(logs, TODAY));

/** What each Sunday asks when it comes, with every run before it logged. */
function lived(logs: RunLog[]): number[] {
  const done = [...logs];
  return rows.map((r) => {
    const asked = withFixedMinutesOf([], () => withRecentMaxima(recentSessionMaxima(done, r.scheduledDate), () => resolveEffectiveFullDuration(long, r.scheduledDate, program)));
    done.push({ templateId: long.id, completedDate: r.scheduledDate, durationMinutes: asked, type: 'cardio', sport: 'running' });
    return asked;
  });
}

describe('a run far ahead', () => {
  beforeEach(() => { setAheadTemplates(templates); setFixedSessionMinutes(rows); });
  afterEach(() => { setAheadTemplates([]); setFixedSessionMinutes([]); setRecentSessionMaxima({ asOf: '', minutesByTemplate: {} }); });

  it.each([
    ['who kept running', [log(40, 60), log(20, 60), log(8, 65), log(1, 70)]],
    ['who ran much less last month', [log(60, 100), log(20, 40), log(8, 40)]],
    ['who did not run for six weeks', [log(60, 90), log(45, 100)]],
  ])('shows what its own day asks, for a runner %s', (_who, logs) => {
    withLogs(logs);
    expect(rows.map((_, w) => minutes(w))).toEqual(lived(logs));
  });

  it('grows from what you really ran and not from the bare plan', () => {
    withLogs([log(60, 100), log(20, 40), log(8, 40)]);
    const shown = rows.map((_, w) => minutes(w));
    setAheadTemplates([]);
    const bare = rows.map((_, w) => minutes(w));
    expect(shown[4]).toBeLessThan(bare[4]);
    for (const [w, m] of shown.entries()) if (w > 0) expect(m).toBeLessThanOrEqual(Math.max(...shown.slice(Math.max(0, w - 4), w), 45) * 1.1 + 2.5);
  });

  it('without a logged run, and past the last run of the plan, the plan itself speaks', () => {
    withLogs([]);
    const none = rows.map((_, w) => minutes(w));
    setAheadTemplates([]);
    expect(rows.map((_, w) => minutes(w))).toEqual(none);
    withLogs([log(60, 100), log(8, 40)]);
    const bare = minutes(12);
    setAheadTemplates(templates);
    expect(minutes(12)).toBe(bare);
  });

  it('a length of your own counts for the run after it, and a skipped run does not', () => {
    const logs = [log(60, 100), log(20, 40), log(8, 40)];
    withLogs(logs);
    const plain = minutes(3);
    expect(withFixedMinutesOf(rows.map((r, w) => (w === 2 ? { ...r, plannedMinutes: 90 } : r)), () => minutes(3))).toBeGreaterThan(plain);
    expect(withFixedMinutesOf(rows.map((r, w) => (w < 3 ? { ...r, status: 'skipped' } : r)), () => minutes(3))).toBeLessThanOrEqual(plain);
    // Another plan leaves nothing behind.
    expect(minutes(3)).toBe(plain);
  });
});
