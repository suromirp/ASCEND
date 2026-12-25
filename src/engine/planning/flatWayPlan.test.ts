// Choosing the flat version never moves, shortens or drops a training by itself; it only makes a repair unnecessary.
// Made-up weeks: a leg day, a hill training and a test, each on every day.
import { afterEach, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import { addDays } from '../../utils/dates';
import { validateWeeks } from '../week/weekValidator';
import { planPass, type PlanPassContext } from './planPass';
import { setFreshnessContext } from './scheduler';

const { templates, program } = buildDefaultProgramData();
const MONDAY = '2026-11-09';
const FLAT = { hills: 'hill_blocks_flat' };
const ctx: PlanPassContext = { today: MONDAY, logs: [], templates, program, blocks: [], restDay: 1, newId: () => 'new' };
const row = (id: string, templateId: string, offset: number): PlannedSession => ({ id, templateId, scheduledDate: addDays(MONDAY, offset), weekStartDate: MONDAY, status: 'planned', order: offset });

function pass(rows: PlannedSession[], places: Record<string, string> | undefined) {
  setFreshnessContext({ today: MONDAY, bodyKg: 75, minutesOf: (_s, t) => t.durationVariants.full, places: () => places });
  return planPass(rows, ctx).sessions;
}
const facts = (rows: PlannedSession[]) => rows.map((s) => `${s.id} ${s.templateId} ${s.scheduledDate} ${s.plannedMinutes ?? ''}`).sort();

afterEach(() => setFreshnessContext(undefined));

it('changes nothing that the hill training would have left alone, and stays put over three openings', () => {
  let spared = 0;
  for (const legs of ['tpl_lower_a', 'tpl_lower_b']) for (const testDay of [4, 5]) for (let l = 1; l < testDay; l++) for (let h = 1; h < testDay; h++) {
    if (h === l) continue;
    const rows = [row('legs', legs, l), row('hills', 'tpl_hill_intervals', h), { ...row('test', 'tpl_test_run', testDay), lock: { by: 'proposal' as const, at: `${MONDAY}T08:00:00Z` } }];
    const name = `${legs} on ${l}, hills on ${h}, test on ${testDay}`;
    const hill = pass(rows, undefined);
    const flat = pass(rows, FLAT);
    if (facts(hill).join() === facts(rows).join()) expect(facts(flat), name).toEqual(facts(rows));
    else if (facts(flat).join() === facts(rows).join()) {
      spared++;
      // The check in Week, outside the planning run, sees the version you chose.
      const found = (places?: Record<string, string>) => {
        setFreshnessContext({ today: MONDAY, bodyKg: 75, minutesOf: (_s, t) => t.durationVariants.full, places: () => places });
        return validateWeeks({ sessions: rows, logs: [], templates, today: MONDAY, restDay: 1, program }).length;
      };
      expect(found(FLAT), name).toBeLessThan(found());
    }
    expect(facts(pass(pass(flat, FLAT), FLAT)), name).toEqual(facts(flat));
  }
  // Somewhere the flat version leaves the legs fresh enough, so the repair falls away.
  expect(spared).toBeGreaterThan(0);
});

it.each([false, true])('a repair for another reason does not take the fresh legs of an accepted test (hills locked: %s)', (hillsLocked) => {
  const lock = { by: 'proposal' as const, at: `${MONDAY}T08:00:00Z` };
  const rows = [row('long', 'tpl_long_run', 1), { ...row('hills', 'tpl_hill_intervals', 2), ...(hillsLocked ? { lock } : {}) }, { ...row('test', 'tpl_test_run', 4), lock }];
  const unfresh = (list: PlannedSession[]) => validateWeeks({ sessions: list, logs: [], templates, today: MONDAY, restDay: 1, program }).filter((f) => f.rule === 'TEST-FRESH');
  let now = rows;
  for (let opening = 0; opening < 3; opening++) {
    now = pass(now, FLAT);
    expect(unfresh(now)).toEqual([]);
  }
});

it('tells what is left by the version you chose, also when that weighs more', () => {
  // Without the descent of the hill training the long run after it counts heavier, two days before the test.
  const lock = { by: 'proposal' as const, at: `${MONDAY}T08:00:00Z` };
  const rows = [row('hills', 'tpl_hill_intervals', 0), row('long', 'tpl_long_run', 2), row('test', 'tpl_test_run', 4)].map((s) => ({ ...s, lock }));
  const left = (places?: Record<string, string>) => {
    setFreshnessContext({ today: MONDAY, bodyKg: 75, minutesOf: (_s, t) => t.durationVariants.full, places: () => places });
    return planPass(rows, ctx).remaining.map((f) => f.rule);
  };
  expect(left()).not.toContain('TEST-FRESH');
  expect(left(FLAT)).toContain('TEST-FRESH');
});
