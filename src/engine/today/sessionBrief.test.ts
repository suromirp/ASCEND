import { describe, it, expect } from 'vitest';
import { buildSessionBrief, durationLabel } from './sessionBrief';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { layoutPhasesForGoal } from '../planning/programLayout';
import { recentSessionMaxima, resolveEffectiveFullDuration, withRecentMaxima } from '../planning/substitutions';
import { addDays } from '../../utils/dates';
import type { Program } from '../../models/program';

const START = '2026-09-14';
const GR5 = '2027-08-02';
const program: Program = { id: 'p', name: 'P', startDate: START, phases: layoutPhasesForGoal(START, GR5)! };
const { templates } = buildDefaultProgramData();
const tpl = (id: string) => templates.find((t) => t.id === id)!;

describe('buildSessionBrief', () => {
  it('Minder hoogtemeters: the lowered number replaces that of the template on the long run', () => {
    const long = tpl('tpl_long_run');
    const metres = (lowered?: number) => buildSessionBrief(long, undefined, null, lowered === undefined ? {} : { loweredAscentM: lowered }).facts.find((f) => f.label === 'omhoog als het kan')?.value;
    expect(metres()).toBe('±300 m');
    expect(metres(120)).toBe('±120 m');
    expect(metres(Number.NaN)).toBe('±300 m');
  });
  it('an own strength training of a Krachtblok shows exercises and never Zone 2 or Praten kan', () => {
    const base = buildDefaultProgramData().templates.find((x) => x.type === 'strength')!;
    const own = { ...base, id: 'tpl_kb_strength_abc_1_1', name: 'Lower A' };
    const brief = buildSessionBrief(own, undefined, null, {});
    const values = brief.facts.map((f) => f.value).join(' ');
    expect(values).not.toMatch(/zone|praten/i);
    expect(brief.facts.some((f) => f.label === 'oefeningen')).toBe(true);
  });

  it('on an ordinary walk says Wandelen once and gives the facts Eigen tempo, geen doel', () => {
    const brief = buildSessionBrief(tpl('tpl_walk'), addDays(START, 2), program);
    expect(brief.headline).toBe('WANDELEN');
    expect(brief.facts.map((f) => `${f.value} ${f.label}`)).toContain('Eigen tempo geen doel');
  });

  it('walking and jogging is not called Hardlopen in the heading', () => {
    const brief = buildSessionBrief(tpl('tpl_walk_jog'), addDays(START, 2), program);
    expect(brief.headline.startsWith('WANDELEN EN JOGGEN')).toBe(true);
    expect(brief.headline).not.toMatch(/HARDLOPEN/);
  });

  it('names the sport and kind of training, with the same numbers as the plan', () => {
    const saturday = addDays(START, 5);
    const brief = buildSessionBrief(tpl('tpl_hill_intervals'), saturday, program);
    expect(brief.headline).toBe('HARDLOPEN · BERGOP');
    expect(brief.facts.map((f) => f.value)).toEqual(['35 min', '5 × 1 min', 'RPE 8-9']);
    expect(brief.weekLabel).toBe('Basisfase, week 1 van 20 · wennen');
    expect(brief.stopSignals.length).toBeGreaterThan(0);
  });

  it('follows the chosen way of training when that is another sport', () => {
    const brief = buildSessionBrief(tpl('tpl_easy_run'), addDays(START, 3), program, { modalityKey: 'bike_outdoor' });
    expect(brief.headline).toBe('FIETSEN · RUSTIG');
    expect(brief.sportSwitch).toBe('Dit telt als fietsen, niet als hardlopen.');
    expect(buildSessionBrief(tpl('tpl_long_run'), addDays(START, 6), program, { modalityKey: 'long_hike_outdoor' }).headline).toBe('WANDELEN · LANG');
  });

  it('gives the mountain hike its D+ and backpack, and the first hiking day what tomorrow asks', () => {
    const sunday = addDays(GR5, -14 * 7 + 6);
    const hike = buildSessionBrief(tpl('tpl_mountain_hike'), sunday, program);
    expect(hike.headline).toBe('WANDELEN · MET RUGZAK');
    expect(hike.facts.map((f) => f.value)).toEqual(['2 uur', '400 m', '7 kg']);
    // Week 3 of the last phase before the trek.
    const saturday = addDays(GR5, -28 + 5);
    const day1 = buildSessionBrief(tpl('tpl_hike_day_one'), saturday, program, { templates });
    expect(day1.tomorrow).toBe('Morgen: bergtocht van 5 uur, 1.000 m omhoog, 15 kg rugzak.');
    // After a shorter hike it names the number of Week.
    const logs = [{ templateId: 'tpl_mountain_hike', completedDate: addDays(saturday, -10), durationMinutes: 130, type: 'hiking', sport: 'hiking' }];
    const smaller = { ...program, weekendStep: { from: START, longest: 0 } };
    const shorter = withRecentMaxima(recentSessionMaxima(logs, saturday), () => [
      buildSessionBrief(tpl('tpl_hike_day_one'), saturday, smaller, { templates }).tomorrow,
      durationLabel(resolveEffectiveFullDuration(tpl('tpl_mountain_hike'), addDays(saturday, 1), smaller)),
    ]);
    expect(shorter[1]).toBe('2,5 uur');
    expect(shorter[0]).toMatch(/^Morgen: bergtocht van 2,5 uur, 500 m omhoog/);
  });

  it('strength defers the effort to MacroFactor only when linked, recovery has no target', () => {
    expect(buildSessionBrief(tpl('tpl_upper_a'), addDays(START, 1), program, { macroFactor: true }).facts[2]).toEqual({ value: 'MacroFactor', label: 'zwaarte volgens' });
    expect(buildSessionBrief(tpl('tpl_upper_a'), addDays(START, 1), program).facts).toHaveLength(2);
    const rest = buildSessionBrief(tpl('tpl_herstel'), START, program);
    expect(rest.headline).toBe('HERSTEL · RUST OF WANDELEN');
  });

  it('writes long durations in hours', () => {
    expect(durationLabel(45)).toBe('45 min');
    expect(durationLabel(150)).toBe('2,5 uur');
    expect(durationLabel(300)).toBe('5 uur');
  });
});
