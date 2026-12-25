import { describe, it, expect } from 'vitest';
import { layoutWaves, layoutPhases, patternForWeek, templateForPhase, directionSwaps, readProgramDirection, waveHeader, PHASE_WAVE, PHASE_WAVE_START, PATTERN_SWAPS } from './programLayout';
import { progressionTarget } from './programProgression';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { rankCandidateTemplates } from './weeklyPrescriptionBuilder';
import { addDays, resolveProgramWeek } from '../../utils/dates';
import { isLightWeekOf, type Program } from '../../models/program';

// Without a goal the waves are neutral, with no mountain hike and no pack. Made-up data.

const START = '2026-10-26';
const { templates } = buildDefaultProgramData();
const tpl = (id: string) => templates.find((t) => t.id === id)!;
const program = (direction?: Program['direction']): Program => ({
  id: 'p', name: 'P', startDate: START, phases: layoutWaves(START, START), ...(direction ? { direction } : {}),
});

describe('layoutWaves', () => {
  it('a phase in waves of four weeks, with at least the horizon ahead of you', () => {
    const phases = layoutWaves(START, START);
    expect(phases).toHaveLength(1);
    expect(phases[0].id).toBe(PHASE_WAVE);
    expect(phases[0].weekCount % 4).toBe(0);
    expect(phases[0].weekCount).toBeGreaterThanOrEqual(13);
    expect(phases[0].name).not.toMatch(/BERG|EXPEDITIE/);
  });

  it('grows along with time, in whole waves', () => {
    const later = layoutWaves(START, addDays(START, 7 * 30));
    expect(later[0].weekCount % 4).toBe(0);
    expect(later[0].weekCount).toBeGreaterThanOrEqual(31 + 12);
  });

  it('with a start Monday of your direction the waves count from that week', () => {
    const phases = layoutWaves(START, addDays(START, 7 * 6), 12, addDays(START, 7 * 6));
    expect(phases.map((p) => [p.id, p.weekCount])).toEqual([[PHASE_WAVE, 6], [PHASE_WAVE, 16]]);
    const p: Program = { id: 'p', name: 'P', startDate: START, phases };
    expect(resolveProgramWeek(p, addDays(START, 7 * 6))?.weekInPhase).toBe(1);
    // A start on or before the beginning of the program gives one part.
    expect(layoutWaves(START, START, 12, START)).toHaveLength(1);
  });

  it('layoutPhases picks the waves only without a goal', () => {
    expect(layoutPhases(START, undefined, START, undefined, { free: true })[0].id).toBe(PHASE_WAVE);
    expect(layoutPhases(START, undefined, START)[0].id).toBe('phase_1');
    expect(layoutPhases(START, '2027-07-25', START, undefined, { free: true })[0].id).toBe('phase_1');
  });
});

describe('no mountain trek and no backpack without a goal', () => {
  it('the swaps to mountain trek and walking day do not apply in a wave', () => {
    const pattern = templates.filter((t) => t.defaultDayOfWeek);
    for (let w = 0; w < 16; w++) {
      const ids = patternForWeek(pattern, templates, PATTERN_SWAPS, PHASE_WAVE).map((s) => s.template.id);
      expect(ids).not.toContain('tpl_mountain_hike');
      expect(ids).not.toContain('tpl_hike_day_one');
    }
  });

  it('a planned mountain trek of the system becomes the long run again', () => {
    expect(templateForPhase('tpl_mountain_hike', [], PHASE_WAVE, 3)).toBe('tpl_long_run');
    expect(templateForPhase('tpl_hike_day_one', [], PHASE_WAVE, 3)).toBe('tpl_hill_intervals');
    // What you locked stays.
    expect(templateForPhase('tpl_mountain_hike', [], PHASE_WAVE, 1)).toBe('tpl_mountain_hike');
  });

  it('a backpack walk in a wave gets no weight from the ladder', () => {
    const t = progressionTarget(tpl('tpl_ruck_walk'), program(), addDays(START, 7 * 10));
    expect(t?.step.backpackKg).toBeUndefined();
  });
});

describe('constant weeks with Fit blijven and Rustig aan', () => {
  const minutes = (p: Program, id: string) => [0, 1, 2, 3, 4, 5, 6, 7].map((w) => progressionTarget(tpl(id), p, addDays(START, 7 * w))!.minutes);

  it('without a chosen direction the ordinary wave as before', () => {
    const m = minutes(program(), 'tpl_long_run');
    expect(m[3]).toBeLessThan(m[2]);
    expect(m[4]).toBeGreaterThan(m[0]);
  });

  it('Fit blijven: three equal weeks and a lighter fourth, every wave the same', () => {
    const m = minutes(program({ id: 'maintain' }), 'tpl_long_run');
    expect(m[0]).toBe(m[1]);
    expect(m[1]).toBe(m[2]);
    expect(m[3]).toBeLessThan(m[2]);
    expect(m.slice(4)).toEqual(m.slice(0, 4));
  });

  it('Rustig aan: every week the same, the fourth too', () => {
    const m = minutes(program({ id: 'easy' }), 'tpl_easy_run');
    expect(new Set(m).size).toBe(1);
  });

  it('Rustig aan turns the hill run into a recovery run, and back when you choose something else', () => {
    const calm = directionSwaps({ id: 'easy' });
    expect(templateForPhase('tpl_hill_intervals', calm, PHASE_WAVE, 3)).toBe('tpl_recovery_run');
    expect(templateForPhase('tpl_recovery_run', directionSwaps({ id: 'maintain' }), PHASE_WAVE, 3)).toBe('tpl_hill_intervals');
    // Outside a wave it leaves a recovery run alone.
    expect(templateForPhase('tpl_recovery_run', [], 'phase_1', 3)).toBe('tpl_recovery_run');
    expect(directionSwaps(undefined)).toEqual([]);
  });
});

describe('beginnersstart', () => {
  it('four weeks of Rustig beginning from the start of your direction, then waves', () => {
    const phases = layoutWaves(START, START, 12, START, 4);
    expect(phases.map((p) => [p.id, p.weekCount])).toEqual([[PHASE_WAVE_START, 4], [PHASE_WAVE, 12]]);
  });

  it('in the start the hill run becomes a recovery run, after that the hill run again', () => {
    const swaps = directionSwaps({ id: 'maintain' }, true);
    expect(templateForPhase('tpl_hill_intervals', swaps, PHASE_WAVE_START, 3)).toBe('tpl_recovery_run');
    expect(templateForPhase('tpl_hill_intervals', swaps, PHASE_WAVE, 3)).toBe('tpl_hill_intervals');
    expect(templateForPhase('tpl_recovery_run', swaps, PHASE_WAVE, 3)).toBe('tpl_hill_intervals');
    // A hill run that you locked stays.
    expect(templateForPhase('tpl_hill_intervals', swaps, PHASE_WAVE_START, 1)).toBe('tpl_hill_intervals');
  });
});

describe('beginner start: walking and jogging (ascend-admin/background/vision/design-beginner-very-light.md, step 2)', () => {
  const pattern = templates.filter((t) => t.defaultDayOfWeek);
  const ids = (swaps: ReturnType<typeof directionSwaps>, phase: string) => patternForWeek(pattern, templates, swaps, phase).map((s) => `${s.dayOfWeek}:${s.template.id}`);
  const directions = ['maintain', 'improve', 'stronger', 'easy'] as const;
  const OTHER_PHASES = [PHASE_WAVE, 'phase_1', 'phase_2', 'phase_3', 'phase_4', 'phase_taper', 'phase_onderhoud'];

  it('in the start no more easy or long endurance run, for any direction', () => {
    for (const id of directions) {
      const week = ids(directionSwaps({ id }, true, true), PHASE_WAVE_START);
      expect(week.join(' '), id).not.toMatch(/tpl_easy_run|tpl_long_run/);
      expect(week, id).toContain(`${tpl('tpl_easy_run').defaultDayOfWeek}:tpl_walk_jog`);
      expect(week, id).toContain(`${tpl('tpl_long_run').defaultDayOfWeek}:tpl_walk_jog_long`);
    }
  });

  it('outside the start nothing changes', () => {
    for (const id of directions) {
      for (const phase of OTHER_PHASES) expect(ids(directionSwaps({ id }, true, true), phase), `${id} ${phase}`).toEqual(ids(directionSwaps({ id }, false), phase));
    }
  });

  it('after the start it becomes the run of its slot again; what you fixed stays', () => {
    for (const id of directions) {
      const swaps = directionSwaps({ id }, true, true);
      expect(templateForPhase('tpl_easy_run', swaps, PHASE_WAVE_START, 3)).toBe('tpl_walk_jog');
      expect(templateForPhase('tpl_long_run', swaps, PHASE_WAVE_START, 3)).toBe('tpl_walk_jog_long');
      expect(templateForPhase('tpl_walk_jog', swaps, PHASE_WAVE_START, 3)).toBe('tpl_walk_jog');
      expect(templateForPhase('tpl_walk_jog', swaps, PHASE_WAVE, 3)).toBe('tpl_easy_run');
      expect(templateForPhase('tpl_walk_jog_long', swaps, PHASE_WAVE, 3)).toBe('tpl_long_run');
      expect(templateForPhase('tpl_walk_jog', directionSwaps({ id }, false), PHASE_WAVE_START, 3)).toBe('tpl_easy_run');
      expect(templateForPhase('tpl_walk_jog_long', swaps, PHASE_WAVE, 1)).toBe('tpl_walk_jog_long');
    }
    // A plan with a goal has no walking and jogging.
    expect(templateForPhase('tpl_walk_jog_long', PATTERN_SWAPS, 'phase_3', 3)).toBe('tpl_long_run');
    expect(templateForPhase('tpl_walk_jog', PATTERN_SWAPS, 'phase_1', 3)).toBe('tpl_easy_run');
  });

  it('a plan with a goal never swaps to walking and jogging', () => {
    expect(PATTERN_SWAPS.some((s) => s.to.startsWith('tpl_walk_jog'))).toBe(false);
    for (const phase of ['phase_1', 'phase_2', 'phase_3', 'phase_4', 'phase_taper']) expect(ids(PATTERN_SWAPS, phase).join(' ')).not.toMatch(/tpl_walk_jog/);
  });

  it('without heel licht (no Akkoord) the start stays as it was: only the hill run becomes a recovery run', () => {
    for (const id of directions) {
      const week = ids(directionSwaps({ id }, true, false), PHASE_WAVE_START).join(' ');
      expect(week, id).not.toMatch(/tpl_walk_jog/);
      expect(week, id).not.toMatch(/tpl_hill_intervals/);
    }
    // Without the very light start, a walk and jog session that was already there goes back to its run.
    expect(templateForPhase('tpl_walk_jog_long', directionSwaps({ id: 'maintain' }, true, false), PHASE_WAVE_START, 3)).toBe('tpl_long_run');
  });

  it('never a candidate in the weekly prescription: only the swap of the start puts it down', () => {
    const running = { dimension: 'endurance_duration', discipline: 'running' } as const;
    const ids = rankCandidateTemplates(running, templates, new Set());
    expect(ids).toContain('tpl_easy_run');
    expect(ids.filter((x) => x.startsWith('tpl_walk_jog'))).toEqual([]);
    expect(rankCandidateTemplates({ dimension: 'aerobic_engine' }, templates, new Set()).filter((x) => x.startsWith('tpl_walk_jog'))).toEqual([]);
  });

  it('light on the legs, no fixed day and at most 30 minutes in week 1', () => {
    for (const id of ['tpl_walk_jog', 'tpl_walk_jog_long']) {
      const t = tpl(id);
      expect(t.defaultDayOfWeek).toBeUndefined();
      expect(t.weeklyProgression).toBeUndefined();
      expect(t.baseStressProfile?.lowerBodyLoad).toBe('light');
      expect(t.durationVariants.full).toBeLessThanOrEqual(30);
    }
    expect(tpl('tpl_walk_jog').durationVariants.full).toBeLessThan(tpl('tpl_walk_jog_long').durationVariants.full);
  });
});

describe('the Golven setting', () => {
  it('waves of six weeks: whole waves, the sixth week is the light one', () => {
    const phases = layoutWaves(START, START, 12, START, 0, { length: 6, light: true });
    expect(phases[0].weekCount % 6).toBe(0);
    expect(phases[0].wave).toEqual({ length: 6, light: true });
    expect(isLightWeekOf(phases[0], 6)).toBe(true);
    expect(isLightWeekOf(phases[0], 4)).toBe(false);
    const p: Program = { id: 'p', name: 'P', startDate: START, phases };
    expect(waveHeader(resolveProgramWeek(p, addDays(START, 7 * 7)))).toBe('Week 2 van 6 van je golf');
  });

  it('without a light week no week is a rest week, and Vandaag says: je vaste week', () => {
    const phases = layoutWaves(START, START, 12, START, 0, { length: 4, light: false });
    expect([1, 2, 3, 4].some((w) => isLightWeekOf(phases[0], w))).toBe(false);
    const p: Program = { id: 'p', name: 'P', startDate: START, phases };
    expect(waveHeader(resolveProgramWeek(p, START))).toBe('Je vaste week');
  });

  it('a phase without a wave keeps the usual rest week', () => {
    expect(isLightWeekOf({ id: 'phase_1' }, 4)).toBe(true);
    expect(isLightWeekOf({ id: 'phase_taper' }, 4)).toBe(false);
  });

  it('Sterker worden: easy endurance, the hill run becomes a recovery run', () => {
    expect(templateForPhase('tpl_hill_intervals', directionSwaps({ id: 'stronger' }), PHASE_WAVE, 3)).toBe('tpl_recovery_run');
  });
});

describe('waveHeader', () => {
  it('says the week of the wave, and nothing outside a wave', () => {
    const p = program();
    expect(waveHeader(resolveProgramWeek(p, addDays(START, 7 * 5)))).toBe('Week 2 van 4 van je golf');
    expect(waveHeader(null)).toBeUndefined();
  });
});

describe('readProgramDirection', () => {
  it('only a known direction remains', () => {
    expect(readProgramDirection({ id: 'maintain' })).toEqual({ id: 'maintain' });
    expect(readProgramDirection({ id: 'gr5' })).toBeUndefined();
    expect(readProgramDirection('maintain')).toBeUndefined();
    expect(readProgramDirection(undefined)).toBeUndefined();
  });
});
