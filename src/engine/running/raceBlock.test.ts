import { describe, it, expect } from 'vitest';
import { setSessionCap } from '../planning/sessionCap';
import { applyRaceBlocks, goalPlanRole, raceBlocks, revivePrescriptionRemovedTests, saturdayTemplate, templateForRaceBlock } from './raceBlock';
import type { PlanChangeProposal } from '../../models/planChange';
import { layoutPhasesForGoal, PHASE_BASE } from '../planning/programLayout';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { TrainingGoal } from '../../models/goals';
import type { PlannedSession } from '../../models/training';
import { lockLevel } from '../week/weekValidator';
import { withTestRestHours } from '../planning/scheduler';
import { addDays, mondayOfWeek } from '../../utils/dates';

const { templates } = buildDefaultProgramData();
// A 10 km race on a Saturday, the GR5 as main goal.
const race: TrainingGoal = {
  id: 'race', name: 'Hardloopwedstrijd', status: 'active', targetDate: '2027-03-06', createdAt: '', updatedAt: '',
  requirements: [
    { id: 'r1', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' },
    { id: 'r2', kind: 'targetTime', scope: 'SINGLE_EVENT', target: { amount: 47, unit: 'min' }, discipline: 'running' },
  ],
} as TrainingGoal;
const blocks = raceBlocks([race], 'gr5', '2027-07-18', '2026-09-28');

let n = 0;
const newId = () => `new${++n}`;
// A plain pattern week, Monday to Sunday.
const week = (monday: string): PlannedSession[] => ['tpl_herstel', 'tpl_upper_a', 'tpl_lower_a', 'tpl_easy_run', 'tpl_upper_b', 'tpl_hill_intervals', 'tpl_long_run']
  .map((templateId, i) => ({ id: `${monday}-${templateId}`, templateId, scheduledDate: addDays(monday, i), weekStartDate: monday, status: 'planned', order: i }));

describe('race block', () => {
  it('a running race is a tussendoel by default, the main goal stays main', () => {
    expect(goalPlanRole(race, 'gr5')).toBe('secondary');
    expect(goalPlanRole({ ...race, planRole: 'track' }, 'gr5')).toBe('track');
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ raceDate: '2027-03-06', raceWeek: '2027-03-01', blockStart: '2027-01-04', targetMinutes: 47 });
    // "Alleen volgen": no block and no race on its day.
    expect(raceBlocks([{ ...race, planRole: 'track' }], 'gr5', '2027-07-18', '2026-09-28')).toEqual([]);
    // Chosen Verkenning: the race on its day, without a block.
    expect(raceBlocks([{ ...race, planRole: 'track', priority: 'verkenning', priorityChosen: true }], 'gr5', '2027-07-18', '2026-09-28').map((b) => b.priority)).toEqual(['verkenning']);
    // The main goal itself never has a race block.
    expect(raceBlocks([race], 'race', '2027-07-18', '2026-09-28')).toEqual([]);
  });

  it('turns the easy run into a tempo run in the 8 weeks before, not in race week, and back outside', () => {
    expect(templateForRaceBlock('tpl_easy_run', '2027-01-07', blocks)).toBe('tpl_tempo_run');
    expect(templateForRaceBlock('tpl_easy_run', '2027-03-04', blocks)).toBe('tpl_easy_run');
    expect(templateForRaceBlock('tpl_tempo_run', '2027-03-18', blocks)).toBe('tpl_easy_run');
    expect(templateForRaceBlock('tpl_easy_run', '2026-11-26', blocks)).toBe('tpl_easy_run');
  });

  it('asks for a 5 km test just before the block and four weeks before the race', () => {
    expect(templateForRaceBlock('tpl_easy_run', '2026-12-31', blocks)).toBe('tpl_test_run');
    expect(templateForRaceBlock('tpl_easy_run', '2027-02-04', blocks)).toBe('tpl_test_run');
    expect(templateForRaceBlock('tpl_tempo_run', '2027-02-04', blocks)).toBe('tpl_test_run');
    // Gone again when the goal goes.
    expect(templateForRaceBlock('tpl_test_run', '2026-12-31', [])).toBe('tpl_easy_run');
    // Other sessions are never touched.
    expect(templateForRaceBlock('tpl_long_run', '2026-12-31', blocks)).toBe('tpl_long_run');
  });

  it('puts the race in the plan and keeps the days around it light', () => {
    const open = [...week('2027-03-01'), ...week('2027-03-08')];
    const c = applyRaceBlocks(open, blocks, templates, newId);
    expect(c.add).toEqual([expect.objectContaining({ templateId: 'tpl_race', scheduledDate: '2027-03-06', plannedMinutes: 47 })]);
    // Race day: the hill intervals are out. Lower A on Wednesday (3 days before) stays.
    expect(c.remove.map((s) => s.templateId)).toEqual(['tpl_hill_intervals']);
    // Race week before the race: a taper, the short versions.
    expect(c.update).toContainEqual(expect.objectContaining({ templateId: 'tpl_upper_a', scheduledDate: '2027-03-02', plannedMinutes: 45 }));
    expect(c.update).toContainEqual(expect.objectContaining({ templateId: 'tpl_easy_run', scheduledDate: '2027-03-04', plannedMinutes: 20 }));
    // The day after: the long run short.
    expect(c.update).toContainEqual(expect.objectContaining({ templateId: 'tpl_long_run', scheduledDate: '2027-03-07', plannedMinutes: 45 }));
    // Idempotent: with the race there and the changes applied, nothing more.
    const after = [...open.filter((s) => !c.remove.includes(s)).map((s) => c.update.find((u) => u.id === s.id) ?? s), ...c.add];
    expect(applyRaceBlocks(after, blocks, templates, newId)).toEqual({ update: [], add: [], remove: [] });
  });

  it('a race you skipped (or already logged) does not come back', () => {
    const open = [...week('2027-03-01'), ...week('2027-03-08')];
    const skipped = { id: 'r', templateId: 'tpl_race', scheduledDate: '2027-03-06', weekStartDate: mondayOfWeek('2027-03-06'), status: 'skipped' as const, order: 0, lock: { by: 'user' as const, at: '' } };
    expect(applyRaceBlocks(open, blocks, templates, newId, null, [...open, skipped]).add).toEqual([]);
    // Without the skipped one in view it would be added, so the lookup is what keeps it away.
    expect(applyRaceBlocks(open, blocks, templates, newId).add).toHaveLength(1);
  });

  it('takes the race out again when the goal goes', () => {
    const planned = { id: 'r', templateId: 'tpl_race', scheduledDate: '2027-03-06', weekStartDate: mondayOfWeek('2027-03-06'), status: 'planned' as const, order: 0 };
    expect(applyRaceBlocks([planned], [], templates, newId).remove).toEqual([planned]);
  });
});

describe('the Saturday, heavy legs before a hard run, and the first test', () => {
  // The program: base 4 weeks, then build.
  const program = { id: 'p', name: 'P', startDate: '2026-09-14', phases: layoutPhasesForGoal('2026-09-14', '2027-07-18', { [PHASE_BASE]: 4 })! };

  it('intervals in the block, hills with descending in block week 3, outside it every second week of the wave', () => {
    expect(saturdayTemplate('2027-01-09', blocks, program)).toBe('tpl_intervals'); // block week 1
    expect(saturdayTemplate('2027-01-23', blocks, program)).toBe('tpl_hills_descent'); // block week 3
    expect(saturdayTemplate('2027-02-27', blocks, program)).toBe('tpl_intervals'); // block week 8
    // In build: week 1 hills, week 2 up and down, week 3 hills, week 4 up and down.
    expect(['2026-10-17', '2026-10-24', '2026-10-31', '2026-11-07'].map((d) => saturdayTemplate(d, [], program)))
      .toEqual(['tpl_hill_intervals', 'tpl_hills_descent', 'tpl_hill_intervals', 'tpl_hills_descent']);
    // Bergcapaciteit: the Sunday hike does the descending.
    expect(saturdayTemplate('2027-04-17', [], program)).toBe('tpl_hill_intervals');
  });

  it('a first test 20 weeks out', () => {
    expect(templateForRaceBlock('tpl_easy_run', '2026-10-15', blocks)).toBe('tpl_test_run');
    expect(templateForRaceBlock('tpl_easy_run', '2026-11-12', blocks)).toBe('tpl_easy_run');
  });

  it('the leg day swaps with the upper body day before a tempo run, and goes to after a test (rest before a test)', () => {
    const block = applyRaceBlocks(week('2027-01-11'), blocks, templates, newId, program);
    const day = (id: string) => block.update.find((u) => u.id === `2027-01-11-${id}`);
    expect(day('tpl_easy_run')?.templateId).toBe('tpl_tempo_run'); // Thursday
    expect(day('tpl_lower_a')?.scheduledDate).toBe('2027-01-12'); // to Tuesday: 48 hours before
    expect(day('tpl_upper_a')?.scheduledDate).toBe('2027-01-13');
    expect(day('tpl_lower_a')?.plannedMinutes).toBeUndefined();
    // Idempotent: run again on the result, nothing changes.
    const after = week('2027-01-11').map((s) => block.update.find((u) => u.id === s.id) ?? s);
    expect(applyRaceBlocks(after, blocks, templates, newId, program).update).toEqual([]);

    // A test keeps 72 hours (2026-11-02-rest-before-a-test.md). Tuesday is only 48, so the leg day goes to the
    // Friday after the test, full length; Upper B takes its Wednesday and the Saturday hills become the quiet run,
    // so the legs keep 48 hours from the next hard session.
    const test = applyRaceBlocks(week('2027-02-01'), blocks, templates, newId, program); // 4 weeks before: test
    const of = (id: string) => test.update.find((u) => u.id === `2027-02-01-${id}`);
    expect(of('tpl_easy_run')?.templateId).toBe('tpl_test_run');
    expect(of('tpl_lower_a')).toMatchObject({ scheduledDate: '2027-02-05', raceBlock: { from: '2027-02-03', to: '2027-02-05' } });
    expect(of('tpl_lower_a')?.plannedMinutes).toBeUndefined();
    expect(of('tpl_upper_b')).toMatchObject({ scheduledDate: '2027-02-03' });
    expect(of('tpl_hill_intervals')).toMatchObject({ templateId: 'tpl_strides_run', blockQuiet: true });
    const settled = week('2027-02-01').map((s) => test.update.find((u) => u.id === s.id) ?? s);
    expect(applyRaceBlocks(settled, blocks, templates, newId, program).update).toEqual([]);
    // With Friday as your rest day the legs go to Tuesday, short, and nothing comes to that Friday.
    const calm = applyRaceBlocks(week('2027-02-01').filter((s) => s.scheduledDate !== '2027-02-05'), blocks, templates, newId, program, undefined, undefined, undefined, undefined, undefined, undefined, 5);
    expect(calm.update.find((u) => u.id === '2027-02-01-tpl_lower_a')).toMatchObject({ scheduledDate: '2027-02-02', plannedMinutes: 45 });
    expect(calm.update.some((u) => u.scheduledDate === '2027-02-05')).toBe(false);
    // With the setting on 48 hours Tuesday is enough: the swap as before, full length.
    const at48 = withTestRestHours(48, () => applyRaceBlocks(week('2027-02-01'), blocks, templates, newId, program));
    const legs48 = at48.update.find((u) => u.id === '2027-02-01-tpl_lower_a');
    expect(legs48?.scheduledDate).toBe('2027-02-02');
    expect(legs48?.plannedMinutes).toBeUndefined();
  });
});

describe('a swap for a run that moved is swapped back', () => {
  const program = { id: 'p', name: 'P', startDate: '2026-09-14', phases: layoutPhasesForGoal('2026-09-14', '2027-07-18', { [PHASE_BASE]: 4 })! };

  it('puts leg strength back on its day, full length, when the test is no longer in that week (also for swaps from before the marker)', () => {
    // Leg strength short on Tuesday, upper body on Wednesday, no test.
    const w = week('2026-11-09').map((s) => (s.templateId === 'tpl_lower_a' ? { ...s, scheduledDate: '2026-11-10', plannedMinutes: 45 } : s.templateId === 'tpl_upper_a' ? { ...s, scheduledDate: '2026-11-11' } : s));
    const c = applyRaceBlocks(w, blocks, templates, newId, program);
    expect(c.update).toContainEqual(expect.objectContaining({ templateId: 'tpl_lower_a', scheduledDate: '2026-11-11' }));
    expect(c.update.find((u) => u.templateId === 'tpl_lower_a')?.plannedMinutes).toBeUndefined();
    expect(c.update).toContainEqual(expect.objectContaining({ templateId: 'tpl_upper_a', scheduledDate: '2026-11-10' }));
  });

  it('a leg day a holiday moved takes part in the cleanup, one a tocht shortened does not', () => {
    const swapped = (leave: PlannedSession['leave']) => week('2026-11-09').map((s) => (s.templateId === 'tpl_lower_a' ? { ...s, scheduledDate: '2026-11-10', plannedMinutes: 45, leave } : s.templateId === 'tpl_upper_a' ? { ...s, scheduledDate: '2026-11-11' } : s));
    const byHoliday = applyRaceBlocks(swapped({ periodId: 'vakantie', role: 'moved', from: '2026-11-10' }), blocks, templates, newId, program);
    expect(byHoliday.update).toContainEqual(expect.objectContaining({ templateId: 'tpl_lower_a', scheduledDate: '2026-11-11' }));
    const byTrek = applyRaceBlocks(swapped({ periodId: 'tocht', role: 'moved', from: '2026-11-10', shortened: true }), blocks, templates, newId, program);
    expect(byTrek.update.find((u) => u.templateId === 'tpl_lower_a')).toBeUndefined();
  });

  it('a marked swap goes back when the test moves away, and stays while it is there', () => {
    const w = week('2026-10-12').map((s) => (s.templateId === 'tpl_easy_run' ? { ...s, templateId: 'tpl_test_run' } : s));
    const first = applyRaceBlocks(w, blocks, templates, newId, program);
    const after = w.map((s) => first.update.find((u) => u.id === s.id) ?? s);
    const legs = after.find((s) => s.templateId === 'tpl_lower_a')!;
    // 72 hours before the test: to the Friday after it, Upper B on Wednesday.
    expect(legs).toMatchObject({ scheduledDate: '2026-10-16', raceBlock: { from: '2026-10-14', to: '2026-10-16' } });
    expect(legs.plannedMinutes).toBeUndefined();
    // Stable while the test stays.
    expect(applyRaceBlocks(after, blocks, templates, newId, program).update).toEqual([]);
    // The test goes to an easy run: swapped back.
    // The test moves to a week that is no test week (so it turns into an easy run there).
    const moved = after.map((s) => (s.templateId === 'tpl_test_run' ? { ...s, scheduledDate: '2026-10-22', weekStartDate: '2026-10-19' } : s));
    const back = applyRaceBlocks(moved, blocks, templates, newId, program);
    const restored = back.update.find((u) => u.templateId === 'tpl_lower_a')!;
    expect(restored).toMatchObject({ scheduledDate: '2026-10-14' });
    expect(restored.plannedMinutes).toBeUndefined();
    expect(restored.raceBlock).toBeUndefined();
    expect(back.update.find((u) => u.templateId === 'tpl_upper_b')).toMatchObject({ scheduledDate: '2026-10-16' });
    // The quiet Saturday is the hills again.
    expect(back.update.find((u) => u.id === '2026-10-12-tpl_hill_intervals')?.templateId).not.toBe('tpl_strides_run');
  });
});

describe('an accepted proposal survives the next sync (production feedback: Benen A went back)', () => {
  const program = { id: 'p', name: 'P', startDate: '2026-09-14', phases: layoutPhasesForGoal('2026-09-14', '2027-07-18', { [PHASE_BASE]: 4 })! };
  const lock = { by: 'proposal' as const, proposalId: 'testroom', at: '2026-10-06T08:00:00Z' };
  // As after Akkoord on "Testloop di 13 oktober, Benen A erna": the test moved to Tuesday, Benen A short on
  // Tuesday (locked), Upper A on Wednesday.
  const accepted = (withLock: boolean) => week('2026-10-12').map((s): PlannedSession => {
    if (s.templateId === 'tpl_easy_run') return { ...s, templateId: 'tpl_test_run', scheduledDate: '2026-10-13', status: 'moved', movedFromDate: '2026-10-15', lock };
    if (s.templateId === 'tpl_lower_a') return { ...s, scheduledDate: '2026-10-13', plannedMinutes: 45, raceBlock: { pair: s.id, from: '2026-10-14', to: '2026-10-13', short: true }, ...(withLock ? { lock } : {}) };
    if (s.templateId === 'tpl_upper_a') return { ...s, scheduledDate: '2026-10-14', raceBlock: { pair: '2026-10-12-tpl_lower_a', from: '2026-10-13', to: '2026-10-14' } };
    return s;
  });

  it('with the lock nothing moves back, and the markers go', () => {
    const c = applyRaceBlocks(accepted(true), blocks, templates, newId, program);
    const legs = c.update.find((u) => u.templateId === 'tpl_lower_a');
    const upper = c.update.find((u) => u.templateId === 'tpl_upper_a');
    expect(legs).toMatchObject({ scheduledDate: '2026-10-13', plannedMinutes: 45 });
    expect(legs?.raceBlock).toBeUndefined();
    expect(upper).toMatchObject({ scheduledDate: '2026-10-14' });
    expect(upper?.raceBlock).toBeUndefined();
    // And the run after that changes nothing more.
    const after = accepted(true).map((s) => c.update.find((u) => u.id === s.id) ?? s);
    expect(applyRaceBlocks(after, blocks, templates, newId, program).update).toEqual([]);
  });

  it('a test you moved still counts as a run the legs keep their distance from', () => {
    // A free leg day the day before the moved test is swapped away or shortened.
    const w = week('2026-10-12').map((s): PlannedSession => (s.templateId === 'tpl_easy_run' ? { ...s, templateId: 'tpl_test_run', scheduledDate: '2026-10-14', status: 'moved', movedFromDate: '2026-10-15', lock } : s));
    const c = applyRaceBlocks(w, blocks, templates, newId, program);
    expect(c.update.find((u) => u.templateId === 'tpl_lower_a')).toBeDefined();
  });
});

describe('a test the weekly prescription took out comes back', () => {
  const sess = (id: string, templateId: string, date: string, status: PlannedSession['status'] = 'skipped'): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status, order: 0 });
  const removal = (id: string, source: string): PlanChangeProposal => ({
    id: 'p', trigger: 'weekly_prescription_computed', issue: '', alternatives: [], consequences: '', explanation: '', createdAt: '', resolution: 'accepted',
    changes: [{ plannedSessionId: id, action: 'remove', reason: '', generatedBy: [source] }],
  } as unknown as PlanChangeProposal);
  const prescription = 'engine/weeklyPrescriptionEngine.ts#computeWeeklyPrescriptionPlan';

  it('only a test that the prescription itself removed, still ahead and not logged', () => {
    const sessions = [sess('t1', 'tpl_test_run', '2026-10-15'), sess('t2', 'tpl_test_run', '2026-10-22'), sess('t3', 'tpl_test_run', '2026-09-26'), sess('t4', 'tpl_test_run', '2026-10-29'), sess('r1', 'tpl_race', '2027-03-06'), sess('e1', 'tpl_easy_run', '2026-10-15')];
    const proposals = [removal('t1', prescription), removal('t3', prescription), removal('t4', prescription), removal('r1', prescription), removal('e1', prescription), removal('t2', 'engine/adviceEngine.ts')];
    const back = revivePrescriptionRemovedTests(sessions, proposals, new Set(['t4']), '2026-10-06');
    expect(back.map((s) => s.id)).toEqual(['t1']); // t2 you skipped yourself, t3 is past, t4 is logged, the race is re-added by the block
    expect(back[0].status).toBe('planned');
  });

  it('once: a revived test you skip yourself stays skipped', () => {
    const skipped = { ...sess('t1', 'tpl_test_run', '2026-10-15'), lock: { by: 'user' as const, at: '2026-10-06T09:00:00Z' } };
    expect(revivePrescriptionRemovedTests([skipped], [removal('t1', prescription)], new Set(), '2026-10-07')).toEqual([]);
  });
});

// A week with three runs has one quality session, two only from four runs.
describe('one quality session in a week with three runs', () => {
  const program = { id: 'p', name: 'P', startDate: '2026-09-14', phases: layoutPhasesForGoal('2026-09-14', '2027-07-18', { [PHASE_BASE]: 4 })! };
  // The block weeks of the race.
  const BLOCK_WEEK = ['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25', '2027-02-01', '2027-02-08', '2027-02-15', '2027-02-22'];
  const plan = (open: PlannedSession[], all?: PlannedSession[]) => {
    const c = applyRaceBlocks(open, blocks, templates, newId, program, all);
    const result = open.filter((s) => !c.remove.includes(s)).map((s) => c.update.find((u) => u.id === s.id) ?? s);
    return { c, result };
  };
  // Thursday is the run slot (offset 3 from Monday), Saturday the Saturday slot (offset 5).
  const onDay = (rs: PlannedSession[], monday: string, offset: number) => rs.find((s) => s.scheduledDate === addDays(monday, offset) && !['tpl_upper_a', 'tpl_upper_b', 'tpl_lower_a', 'tpl_lower_b', 'tpl_herstel'].includes(s.templateId));
  const quality = ['tpl_tempo_run', 'tpl_test_run', 'tpl_intervals', 'tpl_hills_descent', 'tpl_hill_intervals'];
  const KEY = ['run', 'run', 'saturday', 'saturday', 'run', 'saturday', 'run', 'run'];

  it('the key session carries each block week: tempo run first and last, hills with descending in week 3, intervals in 4 and 6, the test in 5', () => {
    BLOCK_WEEK.forEach((monday, i) => {
      const { result } = plan(week(monday));
      const thu = onDay(result, monday, 3)!;
      const sat = onDay(result, monday, 5)!;
      const expectedRun = i === 4 ? 'tpl_test_run' : KEY[i] === 'run' ? 'tpl_tempo_run' : 'tpl_easy_run';
      const expectedSat = KEY[i] === 'saturday' ? (i === 2 ? 'tpl_hills_descent' : 'tpl_intervals') : 'tpl_strides_run';
      expect([monday, thu.templateId, sat.templateId]).toEqual([monday, expectedRun, expectedSat]);
      // Never two quality sessions in a three-run week, except a test week
      // where the test is the one.
      expect(result.filter((s) => quality.includes(s.templateId))).toHaveLength(1);
    });
  });

  it('marks the quiet Saturday run, and a second run changes nothing', () => {
    const { c, result } = plan(week('2027-01-11'));
    expect(onDay(result, '2027-01-11', 5)).toMatchObject({ templateId: 'tpl_strides_run', blockQuiet: true });
    const again = plan(result).c;
    expect(again.update).toEqual([]);
    expect(again.remove).toEqual([]);
    expect(c.add.map((a) => a.templateId)).toEqual(['tpl_race']); // only the race itself
  });

  it('with a fourth run in the week both quality sessions stay (the extra run you accepted counts)', () => {
    const extra: PlannedSession = { id: 'extra', templateId: 'tpl_strides_run', scheduledDate: '2027-01-13', weekStartDate: '2027-01-11', status: 'planned', order: 9, lock: { by: 'proposal', proposalId: 'extra:2027-01-11', at: '2027-01-06T08:00:00Z' } };
    const { result } = plan([...week('2027-01-11'), extra]);
    expect(onDay(result, '2027-01-11', 3)?.templateId).toBe('tpl_tempo_run');
    expect(onDay(result, '2027-01-11', 5)?.templateId).toBe('tpl_intervals');
    // Block week 3 (key: Saturday) too: the tempo run comes back on Thursday.
    const w3 = plan([...week('2027-01-18'), { ...extra, id: 'e3', scheduledDate: '2027-01-20', weekStartDate: '2027-01-18' }]).result;
    expect(onDay(w3, '2027-01-18', 3)?.templateId).toBe('tpl_tempo_run');
    expect(onDay(w3, '2027-01-18', 5)?.templateId).toBe('tpl_hills_descent');
  });

  it('a quiet Saturday becomes the quality session again when the fourth run joins, and quiet again when it goes', () => {
    const quiet = plan(week('2027-01-25')).result; // block week 4: key Saturday, Thursday easy
    const extra: PlannedSession = { id: 'extra', templateId: 'tpl_strides_run', scheduledDate: '2027-01-26', weekStartDate: '2027-01-25', status: 'planned', order: 9, lock: { by: 'proposal', at: '2027-01-18T08:00:00Z' } };
    const four = plan([...quiet, extra]).result;
    expect(onDay(four, '2027-01-25', 3)?.templateId).toBe('tpl_tempo_run');
    // The fourth run is skipped again: back to one.
    const three = plan(four.map((s) => (s.id === 'extra' ? { ...s, status: 'skipped' as const } : s))).result;
    expect(onDay(three, '2027-01-25', 3)?.templateId).toBe('tpl_easy_run');
  });

  it('leaves a quality session of yours alone and adds no second one next to it', () => {
    const mine = { by: 'user' as const, at: '2027-01-06T08:00:00Z' };
    // Block week 2 (key: Thursday). You locked the Saturday intervals: the free Thursday stays easy.
    const w = week('2027-01-11').map((s): PlannedSession => (s.templateId === 'tpl_hill_intervals' ? { ...s, templateId: 'tpl_intervals', lock: mine } : s));
    const { result } = plan(w);
    expect(onDay(result, '2027-01-11', 5)).toMatchObject({ templateId: 'tpl_intervals', lock: mine });
    expect(onDay(result, '2027-01-11', 3)?.templateId).toBe('tpl_easy_run');
    // Block week 3 (key: Saturday). You locked the Thursday tempo run: the free Saturday goes quiet.
    const w3 = week('2027-01-18').map((s): PlannedSession => (s.templateId === 'tpl_easy_run' ? { ...s, templateId: 'tpl_tempo_run', lock: mine } : s));
    const r3 = plan(w3).result;
    expect(onDay(r3, '2027-01-18', 3)).toMatchObject({ templateId: 'tpl_tempo_run', lock: mine });
    expect(onDay(r3, '2027-01-18', 5)?.templateId).toBe('tpl_strides_run');
  });

  it('a Fartlek you chose yourself (Andere soort) is the week\'s quality session: no tempo run next to it', () => {
    // Block week 2 (key: Thursday), three runs: you made Saturday a Fartlek, so Thursday stays easy.
    const mine = { by: 'user' as const, at: '2027-01-06T08:00:00Z' };
    const w = week('2027-01-11').map((s): PlannedSession => (s.templateId === 'tpl_hill_intervals' ? { ...s, templateId: 'tpl_fartlek', lock: mine, kindFrom: { templateId: 'tpl_hill_intervals', at: mine.at } } : s));
    const { result } = plan(w);
    expect(onDay(result, '2027-01-11', 5)).toMatchObject({ templateId: 'tpl_fartlek', lock: mine });
    expect(onDay(result, '2027-01-11', 3)?.templateId).toBe('tpl_easy_run');
  });

  it('never retemplates a quiet Saturday you fixed in place', () => {
    const mine = { by: 'user' as const, at: '2027-01-06T08:00:00Z' };
    const w = week('2027-01-25').map((s): PlannedSession => (s.templateId === 'tpl_hill_intervals' ? { ...s, templateId: 'tpl_strides_run', blockQuiet: true, lock: mine } : s));
    expect(plan(w).c.update.filter((u) => u.id.endsWith('hill_intervals'))).toEqual([]);
  });

  it('a quality session already done this week (logged or past) is the week\'s one: nothing is added after it', () => {
    // Block week 4 (key: Saturday), today is Friday; the Thursday tempo run was done. Only Friday on is open.
    const all = week('2027-01-25').map((s): PlannedSession => (s.templateId === 'tpl_easy_run' ? { ...s, templateId: 'tpl_tempo_run' } : s));
    const open = all.filter((s) => s.scheduledDate >= '2027-01-29');
    const { result } = plan(open, all);
    expect(onDay(result, '2027-01-25', 5)?.templateId).toBe('tpl_strides_run');
    // Without the past session known (only the open ones), the Saturday would be the key.
    expect(onDay(plan(open).result, '2027-01-25', 5)?.templateId).toBe('tpl_intervals');
  });

  it('counts the runs of the whole week, also the ones already behind you', () => {
    // Block week 2 (key: Thursday). Open: Thursday, Saturday, Sunday. An extra run happened on Tuesday (past, logged).
    const extra: PlannedSession = { id: 'x', templateId: 'tpl_strides_run', scheduledDate: '2027-01-12', weekStartDate: '2027-01-11', status: 'planned', order: 9 };
    const all = [...week('2027-01-11'), extra];
    const open = all.filter((s) => s.scheduledDate >= '2027-01-14');
    expect(onDay(plan(open, all).result, '2027-01-11', 5)?.templateId).toBe('tpl_intervals');
    expect(onDay(plan(open).result, '2027-01-11', 5)?.templateId).toBe('tpl_strides_run');
  });

  it('the quiet run goes back to the Saturday session when the goal goes, and a test week keeps its test', () => {
    const quiet = plan(week('2027-01-11')).result; // block week 2: Thursday is the key
    expect(onDay(quiet, '2027-01-11', 5)).toMatchObject({ templateId: 'tpl_strides_run', blockQuiet: true });
    const gone = applyRaceBlocks(quiet, [], templates, newId, program);
    const back = gone.update.find((u) => u.id.endsWith('hill_intervals'))!;
    // Outside the block: hills (or, in the second week of the wave, hills with descending).
    expect(['tpl_hill_intervals', 'tpl_hills_descent']).toContain(back.templateId);
    expect(back.blockQuiet).toBeUndefined();
    // Test week (block week 5): the test stays the test, Saturday is quiet.
    const t = plan(week('2027-02-01')).result;
    expect(onDay(t, '2027-02-01', 3)?.templateId).toBe('tpl_test_run');
    expect(onDay(t, '2027-02-01', 5)?.templateId).toBe('tpl_strides_run');
  });

  it('keeps the old behaviour without week information (the exported helpers)', () => {
    expect(templateForRaceBlock('tpl_easy_run', '2027-01-21', blocks)).toBe('tpl_tempo_run');
    expect(saturdayTemplate('2027-01-30', blocks, program)).toBe('tpl_intervals');
    expect(saturdayTemplate('2027-01-30', blocks, program, { runs: 3, fixed: false })).toBe('tpl_intervals'); // week 4: key
    expect(saturdayTemplate('2027-01-16', blocks, program, { runs: 3, fixed: false })).toBe('tpl_strides_run'); // week 2: not key
    expect(saturdayTemplate('2027-01-16', blocks, program, { runs: 4, fixed: false })).toBe('tpl_intervals');
    // Outside a block the week information does not matter.
    expect(saturdayTemplate('2026-10-17', [], program, { runs: 3, fixed: false })).toBe('tpl_hill_intervals');
  });

  it('without the strides template the old plan stays: both quality sessions', () => {
    const without = templates.filter((tp) => tp.id !== 'tpl_strides_run');
    const c = applyRaceBlocks(week('2027-01-11'), blocks, without, newId, program);
    expect(c.update.find((u) => u.id.endsWith('hill_intervals'))?.templateId).toBe('tpl_intervals');
    expect(c.update.find((u) => u.id.endsWith('easy_run'))?.templateId).toBe('tpl_tempo_run');
  });
});


// The label of the goal in the race block (2026-10-26-planning-with-labels.md).
describe('the label of the goal in the race block', () => {
  const at = (over: Partial<TrainingGoal>, date = '2027-03-06') => raceBlocks([{ ...race, ...over, ...(over.priority === 'verkenning' ? { priorityChosen: true } : {}), targetDate: date } as TrainingGoal], 'gr5', '2027-07-18', '2026-09-28');

  it('Voortop gets the short taper of its kind, Top keeps the race week, Verkenning has no taper', () => {
    // 10 km: taper 4 days, recovery 4 days.
    expect(at({ priority: 'voortop' })[0]).toMatchObject({ priority: 'voortop', taperStart: '2027-03-02', recoveryDays: 4 });
    expect(at({ priority: 'top' })[0]).toMatchObject({ priority: 'top', taperStart: '2027-03-01', recoveryDays: 4 });
    expect(at({ priority: 'verkenning' })[0]).toMatchObject({ priority: 'verkenning', taperStart: '2027-03-06', blockStart: '2027-03-01' });
    // A marathon as Voortop: 7 days of taper, so the Sunday before race week is already short.
    const marathon = { requirements: [{ id: 'm', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 42.2, unit: 'km' }, discipline: 'running' }] } as Partial<TrainingGoal>;
    expect(at({ ...marathon, priority: 'voortop' })[0]).toMatchObject({ taperStart: '2027-02-27', recoveryDays: 10 });
    // An own shorter taper (from a conflict) counts.
    expect(at({ ...marathon, priority: 'voortop', taperDays: 3 })[0].taperStart).toBe('2027-03-03');
  });

  it('the taper of a Voortop starts on the day its kind says', () => {
    const open = week('2027-03-01');
    const c = applyRaceBlocks(open, at({ priority: 'voortop' }), templates, newId);
    // Tuesday is day 4 before the race: short. The Sunday before is not.
    expect(c.update).toContainEqual(expect.objectContaining({ templateId: 'tpl_upper_a', scheduledDate: '2027-03-02', plannedMinutes: 45 }));
    const marathon = { requirements: [{ id: 'm', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 42.2, unit: 'km' }, discipline: 'running' }] } as Partial<TrainingGoal>;
    const longBefore = [{ id: 'sun', templateId: 'tpl_long_run', scheduledDate: '2027-02-28', weekStartDate: '2027-02-22', status: 'planned' as const, order: 0 }];
    expect(applyRaceBlocks(longBefore, at({ ...marathon, priority: 'voortop' }), templates, newId).update).toContainEqual(expect.objectContaining({ id: 'sun', plannedMinutes: 45 }));
    expect(applyRaceBlocks(longBefore, at({ priority: 'voortop' }), templates, newId).update).toEqual([]);
  });

  it('the short version of the taper stays under your limit per training', () => {
    const blocks = at({ kind: 'run_race', requirements: [{ id: 'r', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 42.2, unit: 'km' }, discipline: 'running' }], priority: 'voortop' });
    const before = [{ id: 'sun', templateId: 'tpl_mountain_hike', scheduledDate: '2027-02-28', weekStartDate: '2027-02-22', status: 'planned' as const, order: 6 }];
    const minutes = () => applyRaceBlocks(before, blocks, templates, newId).update.find((u) => u.id === 'sun')?.plannedMinutes;
    expect(minutes()).toBe(90);
    setSessionCap(60);
    try {
      expect(minutes()).toBe(60);
      // A plan that runs keeps the length it has: no row changes without a proposal.
      before[0] = { ...before[0], plannedMinutes: 90 } as (typeof before)[number];
      expect(minutes()).toBeUndefined();
    } finally {
      setSessionCap(0);
    }
  });

  it('Verkenning: the race is on its day, as anchor, without block, without taper and without a short day after', () => {
    const exploring = at({ priority: 'verkenning' });
    // No tempo run, test run or block in the weeks before.
    expect(templateForRaceBlock('tpl_easy_run', '2027-01-07', exploring)).toBe('tpl_easy_run');
    expect(templateForRaceBlock('tpl_easy_run', '2027-02-04', exploring)).toBe('tpl_easy_run');
    expect(saturdayTemplate('2027-01-09', exploring)).toBe('tpl_hill_intervals');

    const open = [...week('2027-03-01'), ...week('2027-03-08')];
    const c = applyRaceBlocks(open, exploring, templates, newId);
    expect(c.add).toEqual([expect.objectContaining({ templateId: 'tpl_race', scheduledDate: '2027-03-06', plannedMinutes: 47 })]);
    // On race day nothing else, and nothing heavy the day before: Friday is Upper B, which stays.
    expect(c.remove.map((s) => s.templateId)).toEqual(['tpl_hill_intervals']);
    // No taper: nothing gets shorter, not even the long run the day after.
    expect(c.update).toEqual([]);
    // The race is an anchor (level 2): movable only through a proposal.
    const race = c.add[0];
    expect(lockLevel(race, new Set(), '2026-09-28')).toBe(2);
  });

  it('Verkenning: the day before no hill intervals or heavy leg strength, but two days before there is', () => {
    const exploring = at({ priority: 'verkenning' }, '2027-03-07');
    const sessions: PlannedSession[] = [
      { id: 'lower', templateId: 'tpl_lower_a', scheduledDate: '2027-03-05', weekStartDate: '2027-03-01', status: 'planned', order: 0 },
      { id: 'lower2', templateId: 'tpl_lower_b', scheduledDate: '2027-03-06', weekStartDate: '2027-03-01', status: 'planned', order: 1 },
    ];
    const c = applyRaceBlocks(sessions, exploring, templates, newId);
    expect(c.remove.map((s) => s.id)).toEqual(['lower2']);
  });

  it('a Verkenning becomes a Voortop: the block is added, without a double race', () => {
    const open = week('2027-03-01');
    const first = applyRaceBlocks(open, at({ priority: 'verkenning' }), templates, newId);
    const planned = [...open.filter((s) => !first.remove.includes(s)), ...first.add];
    const second = applyRaceBlocks(planned, at({ priority: 'voortop' }), templates, newId);
    expect(second.add).toEqual([]);
    expect(second.update.length).toBeGreaterThan(0);
  });
});

describe('a test on tired legs', () => {
  // Easy on Monday, full body on Wednesday, the hard run on Friday and the long run on Sunday.
  const days = (monday: string): PlannedSession[] => ([['tpl_easy_run', 0], ['tpl_full_body', 2], ['tpl_hill_intervals', 4], ['tpl_long_run', 6]] as const)
    .map(([templateId, i]) => ({ id: `${monday}-${templateId}`, templateId, scheduledDate: addDays(monday, i), weekStartDate: monday, status: 'planned' as const, order: i }));
  const TEST_WEEK = '2027-02-01';
  const around = () => ['2027-01-25', TEST_WEEK, '2027-02-08'].flatMap(days);
  const apply = (rows: PlannedSession[]) => {
    const update = new Map(applyRaceBlocks(rows, blocks, templates, newId, null, rows).update.map((u) => [u.id, u]));
    return rows.map((s) => update.get(s.id) ?? s);
  };
  const kinds = (rows: PlannedSession[]) => rows.filter((s) => s.weekStartDate === TEST_WEEK).map((s) => s.templateId);

  it('the day after the long run the easy run stays easy, and the hard run of the week is the test', () => {
    const after = apply(around());
    expect(kinds(after)).toEqual(['tpl_easy_run', 'tpl_full_body', 'tpl_test_run', 'tpl_long_run']);
    expect(after.filter((s) => s.templateId === 'tpl_test_run')).toHaveLength(1);
    // A second run changes nothing, and without the race the hard run is the Saturday run again.
    expect(apply(after)).toEqual(after);
    const back = applyRaceBlocks(after, [], templates, newId, null, after).update.find((u) => u.id === `${TEST_WEEK}-tpl_hill_intervals`);
    expect(back?.templateId).toBe('tpl_hill_intervals');
    expect(back?.blockQuiet).toBeUndefined();
  });

  it('a test that stands in your plan keeps its place', () => {
    const rows = around().map((s) => (s.id === `${TEST_WEEK}-tpl_easy_run` ? { ...s, templateId: 'tpl_test_run' } : s));
    expect(kinds(apply(rows))[0]).toBe('tpl_test_run');
  });

  it('not when the hard run stands right before the long run, or beside heavy legs', () => {
    const to = (templateId: string, i: number) => around().map((s) => (s.templateId === templateId ? { ...s, scheduledDate: addDays(s.weekStartDate!, i) } : s));
    expect(kinds(apply(to('tpl_hill_intervals', 5)))[0]).toBe('tpl_test_run');
    expect(kinds(apply(to('tpl_full_body', 3)))[0]).toBe('tpl_test_run');
  });
});
