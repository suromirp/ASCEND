(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';
// The rest day for the catch-up follows the rule of the scheduler (respectsHeavySpacing), and a heavy leg day is
// never a light training. The made-up user is that of returnRestDayCatchUp.test.ts.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { Program } from '../../models/program';
import type { LeavePeriod } from '../../models/leave';
import { proposeReentry, type ReentryInputs } from './reentry';
import { respectsHeavySpacing } from '../planning/scheduler';
import { addDays, mondayOfWeek } from '../../utils/dates';

const { templates, program: base } = buildDefaultProgramData();
const program: Program = { ...base, startDate: '2026-11-16' };
const byId = new Map(templates.map((t) => [t.id, t]));
const name = (id: string) => byId.get(id)!.name;

const ps = (templateId: string, scheduledDate: string): PlannedSession => ({
  id: `p-${templateId}-${scheduledDate}`, templateId, scheduledDate, weekStartDate: mondayOfWeek(scheduledDate), status: 'planned', order: 0,
});
const done = (s: PlannedSession): SessionLog => ({
  id: `l-${s.id}`, templateId: s.templateId, plannedSessionId: s.id, type: byId.get(s.templateId)!.type,
  completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T08:00:00.000Z`, variant: 'full', durationMinutes: 40, source: 'manual',
} as SessionLog);

// A Thursday.
const T = '2027-02-18';
const t = (k: number) => addDays(T, k);
function scenario(rows: [number, string][]) {
  const history: PlannedSession[] = [];
  for (let k = -34; k <= -13; k += 3) history.push(ps(k % 2 ? 'tpl_upper_a' : 'tpl_easy_run', t(k)));
  return { plan: [...history, ...rows.map(([k, id]) => ps(id, t(k)))], logs: history.map(done) };
}
const vacation: LeavePeriod = { id: 'weg', kind: 'no_training', startDate: t(-12), endDate: t(-4) };
const input = (s: ReturnType<typeof scenario>): ReentryInputs => ({
  program, plannedSessions: s.plan, logs: s.logs, templates, today: T, leavePeriods: [vacation],
  choice: 'three_quarters', respondedIds: new Set(),
});

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(`${T}T09:00:00+01:00`)); });
afterEach(() => vi.useRealTimers());

describe('recovery: the catch up follows the scheduler and stays light', () => {
  it('Benen A missed with a hard run on T+2: no catch up on T+1, because the scheduler says no', () => {
    for (const run of ['tpl_intervals', 'tpl_tempo_run']) {
      const s = scenario([[-1, 'tpl_lower_a'], [0, 'tpl_upper_b'], [2, run], [4, 'tpl_upper_a']]);
      const around = s.plan.filter((r) => r.scheduledDate >= T);
      expect(respectsHeavySpacing(t(1), byId.get('tpl_lower_a')!, around, byId, s.logs, `p-tpl_lower_a-${t(-1)}`)).toBe(false);
      expect(proposeReentry(input(s))!.catchUp).toBeUndefined();
    }
  });

  it('a light strength session that the old 48-hour check let through, the scheduler refuses here too', () => {
    // Upper body A on T+1 and upper body B on T+2: two heavy upper body days in a row.
    const near = scenario([[-1, 'tpl_upper_a'], [0, 'tpl_easy_run'], [2, 'tpl_upper_b'], [4, 'tpl_easy_run']]);
    expect(respectsHeavySpacing(t(1), byId.get('tpl_upper_a')!, near.plan.filter((r) => r.scheduledDate >= T), byId, near.logs, `p-tpl_upper_a-${t(-1)}`)).toBe(false);
    expect(proposeReentry(input(near))!.catchUp).toBeUndefined();
    // One day further upper body B is far enough away, so upper body A does come.
    const apart = scenario([[-1, 'tpl_upper_a'], [0, 'tpl_easy_run'], [3, 'tpl_upper_b'], [5, 'tpl_easy_run']]);
    expect(proposeReentry(input(apart))!.catchUp).toMatchObject({ name: name('tpl_upper_a'), fromDate: t(-1), toDate: t(1) });
  });

  it('a heavy leg day is not a light training, even with nothing heavy nearby', () => {
    for (const legs of ['tpl_lower_a', 'tpl_lower_b']) {
      const s = scenario([[-1, legs], [0, 'tpl_upper_b'], [4, 'tpl_upper_a']]);
      expect(proposeReentry(input(s))!.catchUp).toBeUndefined();
    }
    // When an easy run before it was missed too, that one comes and not the leg day.
    const both = scenario([[-2, 'tpl_easy_run'], [-1, 'tpl_lower_a'], [0, 'tpl_upper_b'], [4, 'tpl_upper_a']]);
    expect(proposeReentry(input(both))!.catchUp).toMatchObject({ name: name('tpl_easy_run'), fromDate: t(-2), toDate: t(1) });
  });
});
