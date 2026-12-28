import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  wipeAllData, seedIfEmpty, resetScheduleToDefault, rebuildPlanningFromWeekOne, syncTemplateAndScheduleDefinitions, MetaRepo, PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, StrengthProgramStrategiesRepo, syncProgramHorizon,
} from './database';
import { primePlanningRegisters } from '../../state/planningSync';
import { openSlots } from './rebuiltSlots';
import { buildDefaultStrengthProgramStrategy } from '../../engine/goals/goalMigration';
import { notStartedYet } from '../../engine/planning/freshStart';
import { addDays, mondayOfWeek } from '../../utils/dates';
import type { PlannedSession, SessionTemplate } from '../../models/training';

// A plan that is laid out again keeps what you logged, moved and locked. Made-up data with a fixed date: a Wednesday.

const TODAY = '2026-11-04';
const THIS_WEEK = '2026-11-02';
const NEXT_WEEK = '2026-11-09';
const WEEK_AFTER = '2026-11-16';
const AT = '2026-11-01T10:00:00.000Z';
const BY_YOU = { by: 'user' as const, at: AT };

const newVersion = async () => {
  await MetaRepo.set('scheduleVersion', 2);
  await syncTemplateAndScheduleDefinitions();
};
const REBUILDS: [string, () => Promise<unknown>][] = [
  ['a new content version', newVersion],
  ['the reset of the schedule', () => resetScheduleToDefault('next_week')],
  ['a clean start', () => rebuildPlanningFromWeekOne('next_week')],
];

const inWeek = async (week: string, templateId?: string) => (await PlannedSessionsRepo.getAll())
  .filter((s) => mondayOfWeek(s.scheduledDate) === week && (!templateId || s.templateId === templateId))
  .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
const rowOf = async (week: string, templateId: string) => (await inWeek(week, templateId))[0];
const byId = async (id: string) => (await PlannedSessionsRepo.getAll()).find((s) => s.id === id);

function moved(row: PlannedSession, toDate: string): PlannedSession {
  return { ...row, scheduledDate: toDate, weekStartDate: mondayOfWeek(toDate), status: 'moved', movedFromDate: row.scheduledDate, lock: BY_YOU };
}
async function log(row: PlannedSession) {
  await SessionLogsRepo.put({ id: `log_${row.id}`, plannedSessionId: row.id, templateId: row.templateId, type: 'strength', completedDate: row.scheduledDate, completedAt: `${row.scheduledDate}T18:00:00.000Z`, variant: 'full', durationMinutes: 50, source: 'manual' });
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
  await wipeAllData();
  await seedIfEmpty();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe.each(REBUILDS)('%s and what you logged', (_name, rebuild) => {
  it('does not ask again for a training that you moved within its week', async () => {
    const legs = moved(await rowOf(NEXT_WEEK, 'tpl_lower_a'), addDays(NEXT_WEEK, 4));
    await PlannedSessionsRepo.put(legs);
    await log(legs);
    await rebuild();
    expect((await inWeek(NEXT_WEEK, 'tpl_lower_a')).map((s) => s.id)).toEqual([legs.id]);
    expect(await inWeek(WEEK_AFTER, 'tpl_lower_a')).toHaveLength(1);
  });

  it('does not bring back a training of next week that you moved to this week', async () => {
    const legs = moved(await rowOf(NEXT_WEEK, 'tpl_lower_a'), TODAY);
    await PlannedSessionsRepo.put(legs);
    await log(legs);
    await rebuild();
    expect(await inWeek(NEXT_WEEK, 'tpl_lower_a')).toEqual([]);
    expect(await byId(legs.id)).toEqual(legs);
    // One log takes one place: the other trainings of that week and the same training a week later are there.
    expect(await inWeek(NEXT_WEEK)).toHaveLength(6);
    expect(await inWeek(WEEK_AFTER, 'tpl_lower_a')).toHaveLength(1);
  });

  it('gives no second heavy leg day in the week you moved one to', async () => {
    const legs = moved(await rowOf(THIS_WEEK, 'tpl_lower_a'), addDays(NEXT_WEEK, 1));
    await PlannedSessionsRepo.put(legs);
    await log(legs);
    await rebuild();
    expect((await inWeek(NEXT_WEEK, 'tpl_lower_a')).map((s) => s.id)).toEqual([legs.id]);
  });

  it('leaves out the training of next week that stands open in this week', async () => {
    const run = moved(await rowOf(NEXT_WEEK, 'tpl_easy_run'), addDays(TODAY, 2));
    await PlannedSessionsRepo.put(run);
    await rebuild();
    expect(await byId(run.id)).toEqual(run);
    expect(await inWeek(NEXT_WEEK, 'tpl_easy_run')).toEqual([]);
  });

  it('plans a training again that you moved to an earlier day and missed there', async () => {
    const run = moved(await rowOf(NEXT_WEEK, 'tpl_easy_run'), THIS_WEEK);
    await PlannedSessionsRepo.put(run);
    await rebuild();
    expect(await inWeek(NEXT_WEEK, 'tpl_easy_run')).toHaveLength(1);
  });
});

it.each<[string, () => Promise<unknown>]>([
  ['the reset of the schedule', () => resetScheduleToDefault('this_week')],
  ['a clean start', () => rebuildPlanningFromWeekOne('this_week')],
])('%s from today: a training you did earlier this week does not come back on its old day', async (_name, rebuild) => {
  const upper = moved(await rowOf(THIS_WEEK, 'tpl_upper_b'), THIS_WEEK);
  await PlannedSessionsRepo.put(upper);
  await log(upper);
  await rebuild();
  expect((await inWeek(THIS_WEEK, 'tpl_upper_b')).map((s) => s.id)).toEqual([upper.id]);
  expect(await byId(upper.id)).toEqual(upper);
});

describe('a training that stands twice in a week', () => {
  const twice = (all: SessionTemplate[]) => {
    const run = all.find((t) => t.id === 'tpl_easy_run')!;
    return [{ ...run, defaultDayOfWeek: 2 as const }, { ...run, defaultDayOfWeek: 4 as const }];
  };
  const days = async (week: string) => (await inWeek(week, 'tpl_easy_run')).map((s) => [s.scheduledDate, s.id] as const);

  it('keeps its second day when you logged one of the two', async () => {
    await rebuildPlanningFromWeekOne('next_week', twice);
    const second = moved((await inWeek(NEXT_WEEK, 'tpl_easy_run'))[1], addDays(NEXT_WEEK, 5));
    await PlannedSessionsRepo.put(second);
    await log(second);
    await rebuildPlanningFromWeekOne('next_week', twice);
    const after = await days(NEXT_WEEK);
    // Thursday was done on Saturday, so Tuesday is what is left.
    expect(after.map(([date]) => date)).toEqual([addDays(NEXT_WEEK, 1), addDays(NEXT_WEEK, 5)]);
    expect(after[1][1]).toBe(second.id);
  });

  it('comes back on neither day when you logged both', async () => {
    await rebuildPlanningFromWeekOne('next_week', twice);
    const rows = (await inWeek(NEXT_WEEK, 'tpl_easy_run')).map((s) => moved(s, addDays(s.scheduledDate, 1)));
    for (const row of rows) { await PlannedSessionsRepo.put(row); await log(row); }
    await rebuildPlanningFromWeekOne('next_week', twice);
    expect((await days(NEXT_WEEK)).map(([, id]) => id)).toEqual(rows.map((r) => r.id));
  });

  it('keeps the day ahead when the logged one was earlier this week', async () => {
    await rebuildPlanningFromWeekOne('this_week', twice);
    const tuesday: PlannedSession = { id: 'ps_tuesday', templateId: 'tpl_easy_run', scheduledDate: addDays(THIS_WEEK, 1), weekStartDate: THIS_WEEK, status: 'planned', order: 0 };
    await PlannedSessionsRepo.put(tuesday);
    await log(tuesday);
    await rebuildPlanningFromWeekOne('this_week', twice);
    expect((await days(THIS_WEEK)).map(([date]) => date)).toEqual([addDays(THIS_WEEK, 1), addDays(THIS_WEEK, 3)]);
  });
});

describe('a new content version and your own rows without a log', () => {
  it('keeps what you moved, locked or skipped, and gives no second one beside it', async () => {
    const legs = moved(await rowOf(NEXT_WEEK, 'tpl_lower_a'), addDays(NEXT_WEEK, 4));
    const upper: PlannedSession = { ...(await rowOf(NEXT_WEEK, 'tpl_upper_a')), lock: { by: 'proposal', proposalId: 'pc_made_up', at: AT } };
    const skipped: PlannedSession = { ...(await rowOf(NEXT_WEEK, 'tpl_long_run')), status: 'skipped', lock: BY_YOU };
    // Moved before locks existed.
    const { lock: _lock, ...old } = moved(await rowOf(WEEK_AFTER, 'tpl_easy_run'), addDays(WEEK_AFTER, 1));
    void _lock;
    for (const row of [legs, upper, skipped, old]) await PlannedSessionsRepo.put(row);
    await newVersion();
    for (const row of [legs, upper, skipped, old]) {
      expect(await inWeek(row.weekStartDate, row.templateId)).toEqual([row]);
    }
    expect(await inWeek(NEXT_WEEK)).toHaveLength(7);
  });

  it('keeps a trek, a fixed appointment, a row of a holiday and a test', async () => {
    const base = { weekStartDate: NEXT_WEEK, status: 'planned' as const, order: 8 };
    const trek: PlannedSession = { ...base, id: 'ps_trek', templateId: 'tpl_ruck_walk', scheduledDate: addDays(NEXT_WEEK, 5), lock: { by: 'proposal', proposalId: 'pc_trek', at: AT }, leave: { periodId: 'lv_trek', role: 'placed' } };
    const fixed: PlannedSession = { ...base, id: 'ps_fixed', templateId: 'tpl_sport_swimming', scheduledDate: addDays(NEXT_WEEK, 2), lock: BY_YOU, fixed: { sport: 'swimming', day: 3, intensity: 'low' } };
    const letGo: PlannedSession = { ...(await rowOf(NEXT_WEEK, 'tpl_upper_b')), status: 'skipped', leave: { periodId: 'lv_free', role: 'dropped' } };
    const test: PlannedSession = { ...(await rowOf(NEXT_WEEK, 'tpl_easy_run')), templateId: 'tpl_test_run' };
    for (const row of [trek, fixed, letGo, test]) await PlannedSessionsRepo.put(row);
    await newVersion();
    for (const row of [trek, fixed, letGo, test]) expect(await byId(row.id)).toEqual(row);
    // The training that the holiday let go stays gone, and the test stands in the place of the easy run.
    expect(await inWeek(NEXT_WEEK, 'tpl_upper_b')).toEqual([letGo]);
    expect(await inWeek(NEXT_WEEK, 'tpl_easy_run')).toEqual([]);
  });

  it('still replaces what the system planned, and a second start changes nothing', async () => {
    const system = await rowOf(NEXT_WEEK, 'tpl_easy_run');
    const legs = moved(await rowOf(NEXT_WEEK, 'tpl_lower_a'), addDays(NEXT_WEEK, 4));
    await PlannedSessionsRepo.put(legs);
    await newVersion();
    expect(await byId(system.id)).toBeUndefined();
    expect(await inWeek(NEXT_WEEK, 'tpl_easy_run')).toHaveLength(1);
    const shape = async () => (await PlannedSessionsRepo.getAll()).map((s) => `${s.scheduledDate} ${s.templateId} ${s.status}`).sort();
    const once = await shape();
    await newVersion();
    expect(await shape()).toEqual(once);
  });
});

describe('the trainings of your own strength block', () => {
  const OWN = [['tpl_kb_x_1', 'tpl_upper_a'], ['tpl_kb_x_2', 'tpl_lower_a'], ['tpl_kb_x_3', 'tpl_upper_b']] as const;
  const strengthIn = async (week: string) => {
    const types = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t.type]));
    return (await inWeek(week)).filter((s) => types.get(s.templateId) === 'strength');
  };
  // Puts the trainings of the block in the place of the strength of the pattern.
  async function blockWeek(week: string, count: number, extra: Partial<PlannedSession> = {}): Promise<PlannedSession[]> {
    const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    for (const [own, from] of OWN) await SessionTemplatesRepo.put({ ...templates.get(from)!, id: own, defaultDayOfWeek: undefined });
    const out: PlannedSession[] = [];
    for (const [i, row] of (await strengthIn(week)).entries()) {
      await PlannedSessionsRepo.delete(row.id);
      if (i < count) out.push({ ...row, id: `ps_${week}_${i}`, templateId: OWN[i][0], ...extra });
    }
    for (const row of out) await PlannedSessionsRepo.put(row);
    return out;
  }
  const block = (count: number) => ({ ...buildDefaultStrengthProgramStrategy(THIS_WEEK), id: 'strength_x', sessionsPerWeek: count, sessionTemplateIds: OWN.slice(0, count).map(([own]) => own) });

  it('a new version puts no strength of the pattern beside locked ones', async () => {
    const rows = [...await blockWeek(NEXT_WEEK, 3, { lock: BY_YOU }), ...await blockWeek(WEEK_AFTER, 3, { lock: BY_YOU })];
    await newVersion();
    expect([...await strengthIn(NEXT_WEEK), ...await strengthIn(WEEK_AFTER)]).toEqual(rows);
  });

  it.each(REBUILDS)('%s does not bring a leg day beside the one of the block that you moved to today', async (_name, rebuild) => {
    const [, legs] = await blockWeek(NEXT_WEEK, 3);
    const early = moved(legs, TODAY);
    await PlannedSessionsRepo.put(early);
    await log(early);
    await rebuild();
    expect(await inWeek(NEXT_WEEK, 'tpl_lower_a')).toEqual([]);
    expect(await byId(early.id)).toEqual(early);
  });

  it('a new version keeps the rows of the accepted block without a lock, also when it has fewer than the pattern', async () => {
    const rows = await blockWeek(NEXT_WEEK, 2);
    await StrengthProgramStrategiesRepo.put({ ...block(2), generated: true });
    await newVersion();
    expect(await strengthIn(NEXT_WEEK)).toEqual(rows);
    // A week that the block never filled gets the strength of the pattern.
    expect(await strengthIn(WEEK_AFTER)).toHaveLength(3);
  });

  it('knows an accepted block by the moment of Akkoord too', async () => {
    const rows = await blockWeek(NEXT_WEEK, 2);
    await StrengthProgramStrategiesRepo.put(block(2));
    await SettingsRepo.set({ strengthModel: { forgePlan: { strength_x: { acceptedAt: AT } } } } as never);
    await newVersion();
    expect(await strengthIn(NEXT_WEEK)).toEqual(rows);
  });

  it.each([{ plannedEndDate: '2026-12-28' }, { plannedBlockWeeks: 8 }])('knows a block made by hand by its length: %o', async (length) => {
    const rows = await blockWeek(NEXT_WEEK, 2);
    await StrengthProgramStrategiesRepo.put({ ...block(2), ...length });
    await newVersion();
    expect(await strengthIn(NEXT_WEEK)).toEqual(rows);
  });

  it('keeps the number of an own block without an end or a moment of Akkoord', async () => {
    const rows = await blockWeek(NEXT_WEEK, 2);
    await StrengthProgramStrategiesRepo.put(block(2));
    await newVersion();
    expect(await strengthIn(NEXT_WEEK)).toEqual(rows);
  });

  it('keeps the number when the default block does fewer trainings and no week shape says so', async () => {
    const [upperB] = await inWeek(NEXT_WEEK, 'tpl_upper_b');
    await PlannedSessionsRepo.delete(upperB.id);
    const rows = await strengthIn(NEXT_WEEK);
    await StrengthProgramStrategiesRepo.put({ ...buildDefaultStrengthProgramStrategy(THIS_WEEK), sessionsPerWeek: 2 });
    await newVersion();
    expect(rows).toHaveLength(2);
    expect(await strengthIn(NEXT_WEEK)).toEqual(rows);
  });

  it.each([['without', undefined], ['with', BY_YOU]])('keeps the number of a block that asks for more trainings than it names, the last one %s a lock', async (_name, lock) => {
    const last = { ...(await rowOf(NEXT_WEEK, 'tpl_upper_b')), ...(lock ? { lock } : {}) };
    await PlannedSessionsRepo.put(last);
    await StrengthProgramStrategiesRepo.put({ ...buildDefaultStrengthProgramStrategy(THIS_WEEK), plannedBlockWeeks: 8, sessionsPerWeek: 3, sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a'] });
    await newVersion();
    for (const week of [NEXT_WEEK, WEEK_AFTER]) expect((await strengthIn(week)).map((s) => s.templateId)).toEqual(['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b']);
    expect((await rowOf(NEXT_WEEK, 'tpl_upper_b')).id === last.id).toBe(!!lock);
  });

  it.each([['skipped both', 'skipped'], ['skipped one and moved the other to this week', 'moved']])('a week of the block in which you %s gets no strength of the pattern', async (_name, second) => {
    const [one, two] = await blockWeek(NEXT_WEEK, 2);
    await StrengthProgramStrategiesRepo.put({ ...block(2), generated: true });
    await PlannedSessionsRepo.put({ ...one, status: 'skipped', lock: BY_YOU });
    await PlannedSessionsRepo.put(second === 'skipped' ? { ...two, status: 'skipped', lock: BY_YOU } : moved(two, addDays(TODAY, 2)));
    await newVersion();
    expect((await strengthIn(NEXT_WEEK)).filter((s) => s.status !== 'skipped')).toEqual([]);
  });

  it.each([1, 2])('a week whose %i trainings of the block you all moved to this week gets no strength of the pattern', async (count) => {
    const rows = await blockWeek(NEXT_WEEK, count);
    await StrengthProgramStrategiesRepo.put({ ...block(count), generated: true });
    for (const [i, row] of rows.entries()) await PlannedSessionsRepo.put(moved(row, addDays(TODAY, i + 1)));
    await newVersion();
    expect(await strengthIn(NEXT_WEEK)).toEqual([]);
  });

  it('a week of the block that a holiday emptied gets no strength of the pattern', async () => {
    const rows = await blockWeek(NEXT_WEEK, 2, { status: 'skipped', lock: { by: 'proposal', proposalId: 'pc_free', at: AT } });
    await StrengthProgramStrategiesRepo.put({ ...block(2), generated: true });
    await newVersion();
    expect(await strengthIn(NEXT_WEEK)).toEqual(rows);
  });

  it.each([['locked', { lock: { by: 'proposal' as const, proposalId: 'pc_dir', at: AT } }], ['laid out by the plan', {}]])('two own trainings and a third of the pattern, %s, stay three when you moved one', async (_name, extra) => {
    const [upper, legs] = await blockWeek(NEXT_WEEK, 2);
    await SettingsRepo.set({ weekShape: { days: { tpl_upper_a: 1, tpl_lower_a: 3, tpl_upper_b: 5, tpl_long_run: 7 } } });
    await StrengthProgramStrategiesRepo.put({ ...block(2), generated: true, sessionsPerWeek: 3 });
    await PlannedSessionsRepo.put(moved({ ...upper, scheduledDate: addDays(NEXT_WEEK, 4) }, addDays(NEXT_WEEK, 1)));
    await PlannedSessionsRepo.put({ ...legs, scheduledDate: addDays(NEXT_WEEK, 2) });
    await PlannedSessionsRepo.put({ id: 'ps_third', templateId: 'tpl_upper_b', scheduledDate: addDays(NEXT_WEEK, 4), weekStartDate: NEXT_WEEK, status: 'planned', order: 5, ...extra });
    await newVersion();
    expect(await strengthIn(NEXT_WEEK)).toHaveLength(3);
  });

  it('a training of the block that is missing from its week does not come back beside the unnamed one', async () => {
    await PlannedSessionsRepo.delete((await rowOf(NEXT_WEEK, 'tpl_upper_a')).id);
    await StrengthProgramStrategiesRepo.put({ ...buildDefaultStrengthProgramStrategy(THIS_WEEK), plannedBlockWeeks: 8, sessionsPerWeek: 3, sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a'] });
    await newVersion();
    expect((await strengthIn(NEXT_WEEK)).map((s) => s.templateId)).toEqual(['tpl_lower_a', 'tpl_upper_b']);
  });

  it('a third training that you skipped does not come back in a block that names two', async () => {
    const upperB = await rowOf(NEXT_WEEK, 'tpl_upper_b');
    // Without a lock, as an older version left it.
    await PlannedSessionsRepo.put({ ...upperB, status: 'skipped' });
    await StrengthProgramStrategiesRepo.put({ ...buildDefaultStrengthProgramStrategy(THIS_WEEK), plannedBlockWeeks: 8, sessionsPerWeek: 3, sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a'] });
    await newVersion();
    expect((await strengthIn(NEXT_WEEK)).filter((s) => s.status !== 'skipped').map((s) => s.templateId)).toEqual(['tpl_upper_a', 'tpl_lower_a']);
  });

  it('a week never gets more trainings without a name than the block asks for', async () => {
    const [, , third] = await strengthIn(NEXT_WEEK);
    await PlannedSessionsRepo.put({ ...third, id: 'ps_fourth', templateId: 'tpl_lower_b', scheduledDate: addDays(NEXT_WEEK, 5) });
    await SettingsRepo.set({ weekShape: { days: { tpl_upper_a: 1, tpl_lower_a: 3, tpl_upper_b: 5, tpl_lower_b: 6 } } });
    await StrengthProgramStrategiesRepo.put({ ...buildDefaultStrengthProgramStrategy(THIS_WEEK), plannedBlockWeeks: 8, sessionsPerWeek: 3, sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a'] });
    await newVersion();
    expect(await strengthIn(NEXT_WEEK)).toHaveLength(3);
  });

  it('a training of the block caught up from an earlier week does not make its old week one of the block', async () => {
    const [caught] = await blockWeek(WEEK_AFTER, 1, { catchUp: { fromId: 'gone', fromDate: addDays(NEXT_WEEK, 1) }, lock: BY_YOU });
    await StrengthProgramStrategiesRepo.put({ ...block(1), generated: true });
    await newVersion();
    expect(await byId(caught.id)).toEqual(caught);
    // It stands for one training of its old week; the other two stay.
    expect(await strengthIn(NEXT_WEEK)).toHaveLength(2);
  });

  it('a damaged block without trainings does not stop the start', async () => {
    const { sessionTemplateIds: _ids, ...damaged } = buildDefaultStrengthProgramStrategy(THIS_WEEK);
    void _ids;
    await StrengthProgramStrategiesRepo.put(damaged as never);
    await newVersion();
    expect(await strengthIn(NEXT_WEEK)).toHaveLength(3);
  });

  it('a week shape holds the number itself, so an unmarked block then follows the pattern', async () => {
    await StrengthProgramStrategiesRepo.put({ ...buildDefaultStrengthProgramStrategy(THIS_WEEK), sessionsPerWeek: 2 });
    await SettingsRepo.set({ weekShape: { days: { tpl_upper_a: 2, tpl_lower_a: 4, tpl_easy_run: 6 } } });
    const before = await strengthIn(NEXT_WEEK);
    await newVersion();
    const after = await strengthIn(NEXT_WEEK);
    expect(after.map((s) => [s.templateId, s.scheduledDate])).toEqual([['tpl_upper_a', addDays(NEXT_WEEK, 1)], ['tpl_lower_a', addDays(NEXT_WEEK, 3)]]);
    expect(after.some((s) => before.some((b) => b.id === s.id))).toBe(false);
  });

  it('the default block that nobody accepted follows the new pattern', async () => {
    const before = await strengthIn(NEXT_WEEK);
    await StrengthProgramStrategiesRepo.put(buildDefaultStrengthProgramStrategy(THIS_WEEK));
    await newVersion();
    const after = await strengthIn(NEXT_WEEK);
    expect(after).toHaveLength(3);
    expect(after.some((s) => before.some((b) => b.id === s.id))).toBe(false);
  });
});

describe('a week keeps the number of strength trainings it had', () => {
  const STRENGTH = ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b'];
  const strengthIn = async (week: string) => (await inWeek(week)).filter((s) => STRENGTH.includes(s.templateId) && s.status !== 'skipped').map((s) => s.templateId);

  it.each(['tpl_upper_b', 'tpl_lower_a', 'tpl_upper_a'])('the extra %s of another direction stays out of the week that had no room for it', async (extra) => {
    // The shape asks for three; the proposal said that next week stays at two.
    await SettingsRepo.set({ weekShape: { days: { tpl_upper_a: 1, tpl_lower_a: 3, tpl_upper_b: 5, tpl_long_run: 7 } } });
    await PlannedSessionsRepo.delete((await rowOf(NEXT_WEEK, extra)).id);
    const had = await strengthIn(NEXT_WEEK);
    await newVersion();
    expect((await strengthIn(NEXT_WEEK)).sort()).toEqual(had.sort());
    expect(await strengthIn(WEEK_AFTER)).toHaveLength(3);
  });

  it('also when every training of that week is locked', async () => {
    await SettingsRepo.set({ weekShape: { days: { tpl_upper_a: 1, tpl_lower_a: 3, tpl_upper_b: 5, tpl_long_run: 7 } } });
    await PlannedSessionsRepo.delete((await rowOf(NEXT_WEEK, 'tpl_upper_b')).id);
    for (const row of await inWeek(NEXT_WEEK)) await PlannedSessionsRepo.put({ ...row, lock: BY_YOU });
    await newVersion();
    expect(await strengthIn(NEXT_WEEK)).toHaveLength(2);
  });

  it('with strength on Minder a rebuild takes nothing more off, and Normaal brings all back', async () => {
    const run = async () => { await primePlanningRegisters(); await syncProgramHorizon(); };
    const counts = async () => [(await strengthIn(NEXT_WEEK)).length, (await strengthIn(WEEK_AFTER)).length];
    await run();
    const full = await counts();
    await SettingsRepo.set({ kindAmount: { strength: 'less' } });
    await run();
    const less = await counts();
    expect(less).toEqual(full.map((n) => n - 1));
    await newVersion();
    await run();
    expect(await counts()).toEqual(less);
    await SettingsRepo.set({ kindAmount: {} });
    await run();
    expect(await counts()).toEqual(full);
  });

  it.each(['skipped', 'moved'])('with strength on Minder the last training that you %s does not bring back what was left out', async (what) => {
    const run = async () => { await primePlanningRegisters(); await syncProgramHorizon(); };
    await SettingsRepo.set({ weekShape: { days: { tpl_upper_a: 1, tpl_lower_a: 3, tpl_long_run: 7 } } });
    await PlannedSessionsRepo.delete((await rowOf(NEXT_WEEK, 'tpl_upper_b')).id);
    await SettingsRepo.set({ kindAmount: { strength: 'less' } });
    await run();
    const last = (await inWeek(NEXT_WEEK)).filter((s) => STRENGTH.includes(s.templateId) && s.status !== 'skipped');
    expect(last).toHaveLength(1);
    await PlannedSessionsRepo.put(what === 'skipped' ? { ...last[0], status: 'skipped', lock: BY_YOU } : moved(last[0], addDays(WEEK_AFTER, 1)));
    const leftOut = (await inWeek(NEXT_WEEK)).find((s) => s.amount?.change === 'left_out')!;
    for (let i = 0; i < 2; i++) {
      await newVersion();
      await run();
      expect(await strengthIn(NEXT_WEEK)).toEqual([]);
    }
    await SettingsRepo.set({ kindAmount: {} });
    await run();
    expect(await strengthIn(NEXT_WEEK)).toEqual([leftOut.templateId]);
  });

  it('a strength training that you moved to an earlier day and missed there comes back', async () => {
    await PlannedSessionsRepo.put(moved(await rowOf(NEXT_WEEK, 'tpl_upper_b'), THIS_WEEK));
    await newVersion();
    expect(await strengthIn(NEXT_WEEK)).toEqual(['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b']);
  });

  it.each([['a leg day from this week', 'tpl_lower_a', 2], ['a locked long run', 'tpl_long_run', 3]] as const)('a week with only %s gets the strength of the pattern', async (_name, templateId, others) => {
    const own = templateId === 'tpl_lower_a' ? moved(await rowOf(THIS_WEEK, templateId), addDays(NEXT_WEEK, 1)) : { ...(await rowOf(NEXT_WEEK, templateId)), lock: BY_YOU };
    for (const row of await inWeek(NEXT_WEEK)) await PlannedSessionsRepo.delete(row.id);
    await PlannedSessionsRepo.put(own);
    await newVersion();
    expect((await inWeek(NEXT_WEEK)).filter((s) => s.id !== own.id && STRENGTH.includes(s.templateId))).toHaveLength(others);
  });

  it('a week that the plan never filled gets the whole pattern', async () => {
    for (const row of await inWeek(NEXT_WEEK)) await PlannedSessionsRepo.delete(row.id);
    await newVersion();
    expect(await strengthIn(NEXT_WEEK)).toHaveLength(3);
  });

  it('a leg day moved to next week and skipped there leaves the three of that week', async () => {
    const legs = moved(await rowOf(THIS_WEEK, 'tpl_lower_a'), addDays(NEXT_WEEK, 1));
    await PlannedSessionsRepo.put({ ...legs, status: 'skipped' });
    await newVersion();
    expect(await strengthIn(NEXT_WEEK)).toHaveLength(3);
    expect((await byId(legs.id))?.status).toBe('skipped');
  });

  it('with a log on it that leg day was done, so it does take the leg day', async () => {
    const legs = { ...moved(await rowOf(THIS_WEEK, 'tpl_lower_a'), addDays(NEXT_WEEK, 1)), status: 'skipped' as const };
    await PlannedSessionsRepo.put(legs);
    await log(legs);
    await newVersion();
    expect(await strengthIn(NEXT_WEEK)).toEqual(['tpl_upper_a', 'tpl_upper_b']);
  });
});

describe('what is off stays off, also without a stored week shape', () => {
  describe.each([REBUILDS[0], REBUILDS[1]])('%s', (_rebuild, rebuild) => {
    it.each([
      ['strength', { strengthTraining: false }, ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b']],
      ['running', { enabledSports: { running: false } }, ['tpl_easy_run', 'tpl_long_run', 'tpl_hill_intervals']],
    ])('%s', async (_name, settings, gone) => {
      await SettingsRepo.set(settings as never);
      for (const s of await PlannedSessionsRepo.getAll()) if (gone.includes(s.templateId)) await PlannedSessionsRepo.delete(s.id);
      await rebuild();
      const left = await inWeek(NEXT_WEEK);
      expect(left.filter((s) => gone.includes(s.templateId))).toEqual([]);
      expect(left.length).toBeGreaterThan(2);
    });
  });
});

it('a long run that you moved to Monday leaves the long run of that week', async () => {
  const run = moved(await rowOf(THIS_WEEK, 'tpl_long_run'), NEXT_WEEK);
  await PlannedSessionsRepo.put(run);
  await newVersion();
  expect((await inWeek(NEXT_WEEK, 'tpl_long_run')).map((s) => s.scheduledDate)).toEqual([NEXT_WEEK, addDays(NEXT_WEEK, 6)]);
});

it('no training of the pattern lands on the day of a race that stays', async () => {
  const day = addDays(NEXT_WEEK, 3);
  await PlannedSessionsRepo.delete((await rowOf(NEXT_WEEK, 'tpl_easy_run')).id);
  await PlannedSessionsRepo.put({ id: 'ps_race', templateId: 'tpl_race', scheduledDate: day, weekStartDate: NEXT_WEEK, status: 'planned', order: 0 });
  await newVersion();
  expect((await inWeek(NEXT_WEEK)).filter((s) => s.scheduledDate === day).map((s) => s.id)).toEqual(['ps_race']);
});

describe('the repair of a week that version 1 broke in two', () => {
  const rows = (): PlannedSession[] => (
    [['a1', 'tpl_upper_a', 0], ['a2', 'tpl_upper_a', 4], ['hills', 'tpl_hill_intervals', 5], ['long', 'tpl_long_run', 6]] as const
  ).map(([id, templateId, day], order) => ({ id, templateId, scheduledDate: addDays(THIS_WEEK, day), weekStartDate: THIS_WEEK, status: 'planned', order }));
  const templatesNow = async () => Object.fromEntries((await inWeek(THIS_WEEK)).map((s) => [s.id, s.templateId]));
  const fromVersion1 = async () => {
    await MetaRepo.set('scheduleVersion', 1);
    await syncTemplateAndScheduleDefinitions();
  };

  beforeEach(async () => {
    for (const s of await inWeek(THIS_WEEK)) await PlannedSessionsRepo.delete(s.id);
    for (const row of rows()) await PlannedSessionsRepo.put(row);
  });

  it('stops halfway without a trace, and the next start does the whole week', async () => {
    const put = IDBObjectStore.prototype.put;
    let writes = 0;
    const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args: Parameters<typeof put>) {
      // As when the app is closed: the open transaction goes, what was committed stays.
      if (this.name === 'plannedSessions' && ++writes === 2) queueMicrotask(() => this.transaction.abort());
      return put.apply(this, args);
    });
    await expect(fromVersion1()).rejects.toThrow();
    spy.mockRestore();
    expect(await templatesNow()).toEqual({ a1: 'tpl_upper_a', a2: 'tpl_upper_a', hills: 'tpl_hill_intervals', long: 'tpl_long_run' });
    await fromVersion1();
    expect(await templatesNow()).toEqual({ a1: 'tpl_upper_a', a2: 'tpl_bergconditie', hills: 'tpl_lower_b', long: 'tpl_herstel' });
  });

  it('leaves what you locked or logged as it is', async () => {
    const [, , hills, long] = rows();
    await PlannedSessionsRepo.put({ ...hills, lock: BY_YOU });
    await log(long);
    await fromVersion1();
    expect(await templatesNow()).toEqual({ a1: 'tpl_upper_a', a2: 'tpl_bergconditie', hills: 'tpl_hill_intervals', long: 'tpl_long_run' });
  });
});

describe('openSlots', () => {
  const slot = (templateId: string, day: number, week = NEXT_WEEK): PlannedSession => ({ id: `${templateId}_${addDays(week, day)}`, templateId, scheduledDate: addDays(week, day), weekStartDate: week, status: 'planned', order: day });
  const left = async (slots: PlannedSession[], staying: PlannedSession[], extra: SessionTemplate[] = []) =>
    openSlots(slots, staying, [...(await SessionTemplatesRepo.getAll()), ...extra]).map((s) => s.id);

  it('a leg day of your own strength block takes the leg day of the pattern, not the nearest strength day', async () => {
    const legs = (await SessionTemplatesRepo.getAll()).find((t) => t.id === 'tpl_lower_a')!;
    const slots = [slot('tpl_upper_a', 1), slot('tpl_lower_a', 2), slot('tpl_upper_b', 4)];
    expect(await left(slots, [{ ...slot('tpl_kb_x_1', 4), id: 'own' }], [{ ...legs, id: 'tpl_kb_x_1' }])).toEqual([slots[0].id, slots[2].id]);
  });

  it('a strength day that went when the number went down does not take the one that is left with it', async () => {
    const gone: PlannedSession = { ...slot('tpl_lower_a', 2), id: 'gone', status: 'skipped', lock: BY_YOU };
    expect(await left([slot('tpl_upper_a', 1)], [gone])).toEqual([slot('tpl_upper_a', 1).id]);
  });

  it('a changed kind keeps the place of the training it was', async () => {
    const slots = [slot('tpl_easy_run', 3), slot('tpl_hill_intervals', 5)];
    const row: PlannedSession = { ...slot('tpl_hill_intervals', 3), id: 'own', kindFrom: { templateId: 'tpl_easy_run', at: AT } };
    expect(await left(slots, [row])).toEqual([slots[1].id]);
  });

  it('an extra training and a training caught up from an earlier week take no place', async () => {
    const slots = [slot('tpl_easy_run', 3), slot('tpl_lower_a', 2)];
    const extra: PlannedSession = { ...slot('tpl_easy_run', 1), id: 'extra', amount: { kind: 'easy', change: 'extra' } };
    const caughtUp: PlannedSession = { ...slot('tpl_lower_a', 0), id: 'caught', catchUp: { fromId: 'old', fromDate: addDays(THIS_WEEK, 2) } };
    expect(await left(slots, [extra, caughtUp])).toEqual(slots.map((s) => s.id));
  });

  it('a row of another week never takes the place of the row that belongs there', async () => {
    const slots = [slot('tpl_lower_a', 2), slot('tpl_lower_a', 2, WEEK_AFTER)];
    const own: PlannedSession = { ...slot('tpl_lower_a', 4, WEEK_AFTER), id: 'z_own' };
    const other = { ...moved(slot('tpl_lower_a', 2), addDays(WEEK_AFTER, 0)), id: 'a_other' };
    expect(await left(slots, [own, other])).toEqual([]);
  });
});

it('a plan that starts again next week is not a new one: the rest of this week still stands', async () => {
  await rebuildPlanningFromWeekOne('next_week');
  const program = (await ProgramsRepo.getAll())[0];
  expect(program.startDate).toBe(NEXT_WEEK);
  expect(notStartedYet(program, TODAY, await PlannedSessionsRepo.getAll(), [])).toBeUndefined();
});
