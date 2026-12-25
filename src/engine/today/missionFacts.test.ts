import { describe, it, expect } from 'vitest';
import { distanceLine, missionFacts } from './missionFacts';
import { buildSessionBrief } from './sessionBrief';
import { racePaces } from '../running/racePaces';
import { ownRunPace } from '../running/recentRunPace';
import type { SessionLog } from '../../models/training';
import { buildDefaultProgramData } from '../../data/defaultProgram';

const { templates, program } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const DATE = '2026-11-04';
const brief = (id: string) => buildSessionBrief(byId.get(id)!, DATE, program, { templates });
// Made up: 5 km in 29:05 is a VDOT of 32.
const paces = racePaces([{ date: '2026-10-29', km: 5, minutes: 29 + 5 / 60 }])!;

describe('missionFacts', () => {
  it('gives three chips: duration, zone and a general hint, without a test', () => {
    const f = missionFacts('tpl_easy_run', brief('tpl_easy_run'), undefined);
    expect(f.chips).toHaveLength(3);
    expect(f.chips[0].kind).toBe('duur');
    expect(f.chips[0].text).toMatch(/min$/);
    expect(f.chips[1]).toMatchObject({ text: 'Zone 2', kind: 'zone' });
    expect(f.chips[2].text).toBe('Praten kan');
    expect(f.paceNote).toBeUndefined();
  });

  it('puts the pace from the test in place of "Praten kan" on an easy run', () => {
    const f = missionFacts('tpl_easy_run', brief('tpl_easy_run'), paces);
    expect(f.chips).toHaveLength(3);
    expect(f.chips[2]).toEqual({ text: '7:15 tot 8:20 /km', kind: 'tempo' });
    expect(f.paceNote).toBe('Tempo uit je testloop van 29 oktober.');
  });

  it('a tempo run gets the threshold pace', () => {
    const f = missionFacts('tpl_tempo_run', brief('tpl_tempo_run'), paces);
    expect(f.chips.at(-1)).toEqual({ text: '6:05 tot 6:20 /km', kind: 'tempo' });
  });

  it('a figure such as elevation gain stays, the pace is added', () => {
    const f = missionFacts('tpl_long_run', brief('tpl_long_run'), paces);
    expect(f.chips.some((c) => c.kind === 'tempo')).toBe(true);
    expect(f.chips.length).toBeGreaterThanOrEqual(3);
  });

  it('a training without a pace of its own stays as it was, also with a test', () => {
    const f = missionFacts('tpl_lower_a', brief('tpl_lower_a'), paces);
    expect(f.chips.some((c) => c.kind === 'tempo')).toBe(false);
    expect(f.paceNote).toBeUndefined();
    // Without a connection (the default) there is no MacroFactor chip.
    expect(f.chips.map((c) => c.text).join(' ')).not.toContain('MacroFactor');
  });

  it('gives a figure its help along', () => {
    const f = missionFacts('tpl_hill_intervals', brief('tpl_hill_intervals'), undefined);
    expect(f.chips[1].text).toMatch(/× .* min hard bergop$/);
  });
});

describe('distance from the real pace', () => {
  const log = (id: string, date: string, km: number, minutes: number, templateId = 'tpl_long_run'): SessionLog => ({
    id, templateId, type: 'cardio', completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: minutes, source: 'manual', sport: 'running',
    cardioData: { durationMinutes: minutes, distanceKm: km, source: 'manual' },
  });

  it('takes the last three runs of the same training, with a small margin', () => {
    const r = ownRunPace([log('a', '2026-11-01', 8.84, 80), log('b', '2026-10-25', 10, 95), log('c', '2026-10-18', 9, 80), log('old', '2026-09-01', 5, 20), log('other', '2026-11-02', 5, 20, 'tpl_easy_run')], { id: 'tpl_long_run' }, '2026-11-08')!;
    expect(r.runs).toBe(3);
    expect(r.range.fast).toBeCloseTo((80 * 60 / 9) * 0.97, 5);
    expect(r.range.slow).toBeCloseTo((95 * 60 / 10) * 1.03, 5);
  });

  it('gives nothing without runs, or with only a very short one', () => {
    expect(ownRunPace([], { id: 'tpl_long_run' }, '2026-11-08')).toBeUndefined();
    expect(ownRunPace([log('a', '2026-11-01', 1.5, 12)], { id: 'tpl_long_run' }, '2026-11-08')).toBeUndefined();
  });

  it('the distance on Vandaag calculates with that pace and says where it comes from', () => {
    const recent = { fast: 520, slow: 560 };
    const f = missionFacts('tpl_easy_run', brief('tpl_easy_run'), paces, 75, recent);
    expect(f.paceNote).toContain('op het tempo van je laatste rustige lopen');
    expect(f.chips.at(-1)).toEqual({ text: '7:15 tot 8:20 /km', kind: 'tempo' });
    expect(distanceLine(75, recent, true)).toBe('Dat is ongeveer 8 tot 9 km, op het tempo van je laatste rustige lopen.');
  });

  it('without runs of your own the pace from the test keeps giving the distance', () => {
    expect(missionFacts('tpl_easy_run', brief('tpl_easy_run'), paces, 75).paceNote).toMatch(/Dat is ongeveer 9 tot 10 km\.$/);
  });

  it('says "je laatste loop" with one run and "je laatste lopen" with two or more', () => {
    const recent = { fast: 520, slow: 560 };
    expect(distanceLine(75, recent, 1)).toBe('Dat is ongeveer 8 tot 9 km, op het tempo van je laatste rustige loop.');
    expect(distanceLine(75, recent, 2)).toBe('Dat is ongeveer 8 tot 9 km, op het tempo van je laatste rustige lopen.');
    expect(distanceLine(75, recent, 0)).toBe('Dat is ongeveer 8 tot 9 km.');
    const one = ownRunPace([log('a', '2026-11-01', 9, 80)], { id: 'tpl_long_run' }, '2026-11-08')!;
    const two = ownRunPace([log('a', '2026-11-01', 9, 80), log('b', '2026-10-25', 10, 95)], { id: 'tpl_long_run' }, '2026-11-08')!;
    expect(missionFacts('tpl_easy_run', brief('tpl_easy_run'), paces, 75, one.range, one.runs).paceNote).toContain('je laatste rustige loop.');
    expect(missionFacts('tpl_easy_run', brief('tpl_easy_run'), paces, 75, two.range, two.runs).paceNote).toContain('je laatste rustige lopen.');
    expect(ownRunPace([], { id: 'tpl_long_run' }, '2026-11-08')).toBeUndefined();
  });

  it('without a test run the distance comes from the pace of your last runs', () => {
    const one = ownRunPace([log('a', '2026-11-01', 9, 80)], { id: 'tpl_long_run' }, '2026-11-08')!;
    const f = missionFacts('tpl_easy_run', brief('tpl_easy_run'), undefined, 75, one.range, one.runs);
    expect(f.paceNote).toBe(distanceLine(75, one.range, 1));
    expect(f.paceNote).toMatch(/^Dat is ongeveer .* km, op het tempo van je laatste rustige loop\.$/);
    expect(f.chips.some((c) => c.kind === 'tempo')).toBe(false);
  });

  it('without a test run and without runs, or on a run that is not easy, there is no sentence', () => {
    const one = ownRunPace([log('a', '2026-11-01', 9, 80)], { id: 'tpl_long_run' }, '2026-11-08')!;
    expect(missionFacts('tpl_easy_run', brief('tpl_easy_run'), undefined, 75).paceNote).toBeUndefined();
    expect(missionFacts('tpl_tempo_run', brief('tpl_tempo_run'), undefined, 75, one.range, one.runs).paceNote).toBeUndefined();
  });
});

describe('distance on an easy run', () => {
  it('75 minutes between 6:40 and 7:35 per km is about 10 to 11 km', () => {
    expect(distanceLine(75, { fast: 400, slow: 455 })).toBe('Dat is ongeveer 10 tot 11 km.');
    expect(distanceLine(undefined, { fast: 400, slow: 455 })).toBeUndefined();
  });
});

describe('point I: MacroFactor only with a connection', () => {
  it('without a connection no chip "Zwaarte volgens MacroFactor", with a connection there is', () => {
    const t = byId.get('tpl_lower_a')!;
    const without = missionFacts('tpl_lower_a', buildSessionBrief(t, DATE, program, { templates, macroFactor: false }), undefined);
    expect(without.chips.map((c) => c.text).join(' ')).not.toContain('MacroFactor');
    expect(without.chips.length).toBeGreaterThanOrEqual(2);
    const linked = missionFacts('tpl_lower_a', buildSessionBrief(t, DATE, program, { templates, macroFactor: true }), undefined);
    expect(linked.chips.map((c) => c.text)).toContain('Zwaarte volgens MacroFactor');
  });
});
