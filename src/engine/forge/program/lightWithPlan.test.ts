// The rest week of the plan as a light week in Forge, once you said so.
import { describe, expect, it, vi } from 'vitest';
import type { LeavePeriod } from '../../../models/leave';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import type { SessionLog } from '../../../models/training';
import { blockEndView, lightDeclined, type BlockEndInput } from '../../planning/blockEnd';
import { PHASE_BASE, layoutPhasesForGoal } from '../../planning/programLayout';
import { isLightWeekOf, type Program } from '../../../models/program';
import { addDays, resolveProgramWeek } from '../../../utils/dates';
import { isRestWeekAt } from '../../week/weekLoadChange';
import { withRestWeekSkipped } from '../../week/restWeek';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { allSetsOn } from '../../../components/forge/session/useRestartStop';
import { restartStopped } from './restartAfterBreak';
import { LIGHT_PLAN_OFF } from './strengthSettings/forgePlan';
import { rampOn } from './strengthRamp';
import { lastLightEnd, lightPlanOn, lightWeekDue, lightWeekOn, lightWithPlanDue, openRestWeek, withLightOff, withLightPlan, withLightWeek, type LightLevels } from './lightWeek';
import { normalizeStrengthSettings } from './strengthSettings/strengthSettings';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';

const START = '2026-09-28';
const program: Program = { id: 'p', name: 'P', startDate: START, phases: layoutPhasesForGoal(START, '2027-08-01', { [PHASE_BASE]: 4 })! };
const REST = '2026-10-19';
const NEXT_REST = '2026-11-16';
const BUILD = '2026-10-26';
const AT = '2026-10-15T09:00:00.000Z';
const levels: LightLevels = { mode: 'een', boven: 'gevorderd', benen: 'gevorderd' };
const on: StrengthSettings = withLightPlan({ lightWeekSets: 0.67 }, REST);
const { templates } = buildDefaultProgramData();
const block: StrengthProgramStrategy = {
  id: 'b', source: 'manual', startDate: '2026-10-05', plannedBlockWeeks: 12, plannedEndDate: '2026-12-28', sessionsPerWeek: 2, splitType: 'upper_lower',
  sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a'], minutesPerSession: 60, status: 'active', createdAt: AT, updatedAt: AT,
};
const strengthFree = (from: string): LeavePeriod => ({ id: 'v', kind: 'no_gym', startDate: from, endDate: addDays(from, 6), noGym: { amount: 'normal', strength: 'drop', hills: false } });

describe('a rest week of the plan', () => {
  it('is a light week in Forge from the week you chose, with your own share of the sets', () => {
    expect(lightPlanOn(on, addDays(REST, 3), program)).toEqual({ setsFactor: 0.67, rirExtra: 2 });
    expect(lightPlanOn(on, NEXT_REST, program)?.setsFactor).toBe(0.67);
    expect(lightPlanOn(on, BUILD, program)).toBeUndefined();
  });

  it('changes nothing without the choice, before that week, without a plan, or with the light week off', () => {
    expect(lightPlanOn({ lightWeekSets: 0.67 }, REST, program)).toBeUndefined();
    expect(lightPlanOn(withLightPlan(undefined, BUILD), REST, program)).toBeUndefined();
    expect(lightPlanOn(on, REST, undefined)).toBeUndefined();
    expect(lightPlanOn({ ...on, lightWeek: false }, REST, program)).toBeUndefined();
  });

  it('follows the plan: a rest week you train through is an ordinary week in Forge', () => {
    const through = withRestWeekSkipped(program, REST, true);
    expect(openRestWeek(program, REST)).toBe(true);
    expect(openRestWeek(through, REST)).toBe(false);
    expect(lightPlanOn(on, REST, through)).toBeUndefined();
    expect(lightPlanOn(on, NEXT_REST, through)?.setsFactor).toBe(0.67);
  });

  it('is not a week of a beginner build-up, which counts its waves but grows', () => {
    const calm: Program = { ...program, phases: program.phases.map((p) => ({ ...p, racePhase: 'calm' as const })) };
    expect(isRestWeekAt(calm, REST)).toBe(true);
    expect(openRestWeek(calm, REST)).toBe(false);
    expect(lightPlanOn(on, REST, calm)).toBeUndefined();
  });

  it('holds exactly in the rest weeks of the plan, over the whole plan', () => {
    for (let monday = REST; monday < '2027-07-26'; monday = addDays(monday, 7)) {
      const p = resolveProgramWeek(program, monday);
      expect(!!lightWeekOn(on, monday, program), monday).toBe(!!p && isLightWeekOf(p.phase, p.weekInPhase));
    }
  });

  it('all your sets after all: only that week, and nothing is taken away', () => {
    const off = withLightOff(on, 'b', addDays(REST, 1), AT, program);
    expect(lightWeekOn(off, REST, program)).toBeUndefined();
    expect(lightWeekOn(off, NEXT_REST, program)).toBeDefined();
    expect(off.forgePlan?.b?.lightWeeks).toEqual([{ weekStart: REST, setsFactor: 0.67, from: 'plan', at: AT, undoneAt: AT }]);
    // A backup keeps the setting and the row.
    expect(normalizeStrengthSettings(JSON.parse(JSON.stringify(off)))).toMatchObject({ lightWithPlan: REST, forgePlan: { b: { lightWeeks: [{ from: 'plan' }] } } });
    // A light week you take after that counts again.
    const again = withLightWeek(off, 'b', { weekStart: REST, setsFactor: 0.5, from: 'zelf', at: AT });
    expect(lightPlanOn(again, REST, program)?.setsFactor).toBe(0.5);
    expect(lightWeekOn(withLightOff(again, 'b', REST, AT, program), REST, program)).toBeUndefined();
  });

  it('a calm restart you stopped earlier says nothing about the rest week', () => {
    const rows = ['2026-10-12', REST].map((weekStart) => ({ weekStart, setsFactor: 0.5, from: 'pauze' as const, at: AT }));
    const both = rows.reduce((m, r) => withLightWeek(m, 'b', r), on);
    const stopped = restartStopped(both, '2026-10-14', AT);
    expect(stopped.forgePlan?.b?.lightWeeks?.every((r) => r.undoneAt)).toBe(true);
    expect(lightPlanOn(stopped, REST, program)).toEqual({ setsFactor: 0.67, rirExtra: 2 });
    // Asking for all sets in the training of that week itself does count.
    vi.useFakeTimers({ now: new Date(`${REST}T10:00:00`) });
    const all = allSetsOn(both, REST, { restart: true, blockId: 'b', program });
    const noBlock = allSetsOn(both, REST, { restart: true, blockId: '', program });
    vi.useRealTimers();
    expect(lightWeekOn(all, REST, program)).toBeUndefined();
    expect(lightWeekOn(all, NEXT_REST, program)).toBeDefined();
    expect(lightWeekOn(noBlock, REST, program)).toBeUndefined();
  });

  it('a light week of your own in a rest week, taken back, gives all sets at once', () => {
    const own = withLightWeek(on, 'b', { weekStart: REST, setsFactor: 0.5, from: 'zelf', at: AT });
    expect(lightWeekOn(withLightOff(own, 'b', REST, AT, program), REST, program)).toBeUndefined();
  });

  it('a damaged date in a backup is not a choice', () => {
    expect(normalizeStrengthSettings({ lightWithPlan: 'ja' } as never)?.lightWithPlan).toBeUndefined();
  });

  it('the build-up waits in such a week, as in any light week', () => {
    const ramp = { ...on, forgePlan: { b: { ramp: { from: '2026-10-12', start: { chest: 2 }, full: { chest: 12 }, at: AT } } } } as unknown as StrengthSettings;
    const args = { model: ramp, strategyId: 'b', logs: [] as SessionLog[], program };
    expect(rampOn({ ...args, date: '2026-10-13' })).toBeDefined();
    expect(rampOn({ ...args, date: REST })).toBeUndefined();
    // With all your sets again the build-up counts at once, not only when the training is opened again.
    expect(rampOn({ ...args, model: allSetsOn(ramp, REST, { restart: false, blockId: 'b', program }), date: REST })?.week).toBe(2);
  });
});

describe('the question', () => {
  const input = (over: Partial<BlockEndInput> = {}): BlockEndInput => ({ strategies: [block], templates, model: undefined, logs: [], levels, today: '2026-10-15', conceptOpen: false, program, ...over });

  it('comes once, when the coming week is a rest week of the plan', () => {
    const v = blockEndView(input())!;
    expect(v).toMatchObject({ kind: 'licht', lightWeekStart: REST, title: 'Lichte week met je rustweek' });
    expect(v.factLine).toContain('19 oktober');
    expect(v.withPlanLine).toBeDefined();
    expect(blockEndView(input({ model: withLightPlan(undefined, REST) }))).toBeUndefined();
    // After Liever niet it never comes back, also not at the next rest week.
    const no = normalizeStrengthSettings({ lightWithPlan: LIGHT_PLAN_OFF })!;
    expect(no.lightWithPlan).toBe(LIGHT_PLAN_OFF);
    expect(lightWithPlanDue({ model: no, levels, today: '2026-11-12', program })).toBe(false);
    expect(lightWeekOn(no, NEXT_REST, program)).toBeUndefined();
    // A block past the maximum number of weeks does not follow with the ordinary question for the same week.
    const long = { ...block, startDate: '2026-08-03' };
    const declined = { ...lightDeclined(undefined, 'b', '2026-10-15'), lightWithPlan: LIGHT_PLAN_OFF };
    expect(blockEndView(input({ strategies: [long], model: { lightWithPlan: LIGHT_PLAN_OFF } }))?.kind).toBe('licht');
    expect(blockEndView(input({ strategies: [long], model: declined }))).toBeUndefined();
  });

  it('not in a build week, not for a beginner, not with the light week off, not within four weeks after Liever niet, not in a week without strength', () => {
    const due = (over: Partial<Parameters<typeof lightWithPlanDue>[0]>) => lightWithPlanDue({ model: undefined, levels, today: '2026-10-15', program, ...over });
    expect(due({})).toBe(true);
    expect(due({ today: '2026-10-22' })).toBe(false);
    expect(due({ levels: { mode: 'een', boven: 'beginner', benen: 'beginner' } })).toBe(false);
    expect(due({ model: { lightWeek: false } })).toBe(false);
    expect(due({ model: { forgePlan: { b: { lightAsked: '2026-10-01' } } } })).toBe(false);
    expect(due({ leave: [strengthFree(REST)] })).toBe(false);
  });
});

describe('the maximum number of weeks between two light weeks', () => {
  const due = (over: Partial<Parameters<typeof lightWeekDue>[0]>) => lightWeekDue({ model: { lightWeekMax: 6 }, strategies: [block], running: block, over: false, levels, today: '2026-12-02', program: undefined, ...over });

  it('counts a rest week of the plan and a week without strength as a light week', () => {
    expect(due({})).toBe(true);
    expect(due({ model: { lightWeekMax: 6, lightWithPlan: REST }, program })).toBe(false);
    expect(due({ leave: [strengthFree('2026-11-02')] })).toBe(false);
    expect(due({ leave: [strengthFree('2026-12-07')] })).toBe(false);
    // A period in which strength goes on with your own weight is no rest from strength.
    expect(due({ leave: [{ ...strengthFree('2026-11-02'), noGym: { amount: 'light', strength: 'bodyweight', hills: false } }] })).toBe(true);
  });

  it('the last light week is the newest of a row and a rest week', () => {
    const row = withLightWeek(on, 'b', { weekStart: '2026-11-02', setsFactor: 0.5, from: 'zelf', at: AT });
    expect(lastLightEnd(row)).toBe('2026-11-09');
    expect(lastLightEnd(row, { today: '2026-11-12', program, leave: undefined })).toBe('2026-11-09');
    expect(lastLightEnd(row, { today: '2026-11-25', program, leave: undefined })).toBe('2026-11-23');
  });
});
