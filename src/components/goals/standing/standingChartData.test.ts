import { describe, expect, it } from 'vitest';
import { easyRunNotes, effortHintShown, FRESHNESS_INFO, freshnessPoints, intensityInfo, LOAD_INFO, loadPoints, NEAR_LIMIT_INFO } from './standingChartData';
import { FATIGUE_BAND, FATIGUE_THRESHOLDS } from '../../../engine/body/legFatigue';
import { LOAD_JUMP, type FreshnessPoint, type IntensityMix, type WeekLoad } from '../../../engine/goals/standing';

const day = (date: string, index: number, sessions: FreshnessPoint['sessions'] = []): FreshnessPoint => ({ date, index, sessions });
const zero = { lopen: 0, kracht: 0, wandelen: 0, overig: 0 };
const week = (weekStart: string, doneTotal: number, plannedTotal = 0, isCurrent = false): WeekLoad => ({
  weekStart, items: [], done: zero, planned: zero, doneTotal, plannedTotal, estimated: 0, isRestWeek: false, isCurrent,
});

describe('Frisheid in the new style', () => {
  const points = [
    day('2026-10-29', 6),
    day('2026-10-30', 3, [{ id: 'a', name: 'Benen A', mark: 'legs', logged: true }]),
    day('2026-10-31', 2),
    day('2026-11-01', 4, [{ id: 'b', name: 'Testloop 5 km', mark: 'test', logged: false }]),
    day('2026-11-02', 5, [{ id: 'c', name: 'Rustige duurloop', mark: 'easy', logged: false }]),
  ];
  const p = freshnessPoints(points, 2);

  it('solid up to today, dashed after that; the index stays the index', () => {
    expect(p.map((x) => !!x.dashed)).toEqual([false, false, false, true, true]);
    expect(p.map((x) => x.value)).toEqual([6, 3, 2, 4, 5]);
    expect(p[0].x).toBe(0);
    expect(p[4].x).toBe(1);
  });

  it('a diamond for a test, a dot for your legs, nothing for a calm day; planned is open', () => {
    expect(p[1]).toMatchObject({ mark: 'dot', open: false });
    expect(p[3]).toMatchObject({ mark: 'diamond', open: true });
    expect(p[4].mark).toBeUndefined();
  });

  it('the help behind the i names the real limits and margin', () => {
    const text = FRESHNESS_INFO.join(' ');
    expect(text).toContain('Frisser staat boven');
    expect(text).toContain(`marge van ongeveer ${FATIGUE_BAND} punten`);
    expect(text).toContain(`test hoort bij beenindex ${FATIGUE_THRESHOLDS.test.fresh}`);
    expect(text).toContain(`hard hoort bij ${FATIGUE_THRESHOLDS.hard.fresh}`);
    // Above the line is fresh: the chart puts the low index at the top (top="low").
    expect(text).not.toMatch(/daaronder|haarlijn/);
  });
});

describe('Belasting per week in the new style', () => {
  it('a dot per week; this week solid for done and open above it for planned; the week after dashed and open', () => {
    const weeks = [week('2026-10-12', 500), week('2026-10-19', 540), week('2026-10-26', 224, 200, true), week('2026-11-02', 0, 430)];
    const p = loadPoints(weeks);
    expect(p.map((x) => x.value)).toEqual([500, 540, 224, 430]);
    expect(p[2]).toMatchObject({ ahead: 424, open: false, dashed: false });
    expect(p[3]).toMatchObject({ open: true, dashed: true });
    expect(p[0].ahead).toBeUndefined();
  });

  it('without anything planned this week no open dot above it', () => {
    expect(loadPoints([week('2026-10-26', 300, 0, true)])[0].ahead).toBeUndefined();
  });

  it('the help behind the i: the points, more above, and the limit of the jump from the code', () => {
    const text = LOAD_INFO.join(' ');
    expect(text).toContain('45 minuten op zwaarte 6 is 270 punten');
    expect(text).toContain('meer staat boven');
    expect(text).toContain(`${Math.round((LOAD_JUMP - 1) * 100)}% hoger`);
  });
});

describe('Intensiteit behind the i', () => {
  const mix: IntensityMix = {
    sessions: { easy: 6, middle: 2, hard: 1 }, minutes: { easy: 300, middle: 60, hard: 40 }, totalMinutes: 400,
    measuredSessions: 9, plannedSessions: 0, unit: 'minutes', easyShare: 0.75, easyTooHard: [], easyNearLimit: [], total: 9,
  };
  it('says what was counted, where from and where the line is', () => {
    expect(intensityInfo(mix)).toEqual([
      'Je loop- en wandelminuten van de laatste vier weken, naar je hartslag.',
      'Uit je hartslag.',
      'De streep op de balk staat op 80% rustig: zoveel doen goede duursporters ongeveer.',
    ]);
    expect(intensityInfo({ ...mix, unit: 'sessions' })[0]).toBe('Je loop- en wandeltrainingen van de laatste vier weken, per training geteld.');
  });
  it('around your threshold is behind the i only if there is such a training', () => {
    const near = { ...mix, easyNearLimit: [{ date: '2026-10-12', name: 'Lange duurloop', marginBpm: 7 }] };
    expect(intensityInfo(near).at(-1)).toBe(NEAR_LIMIT_INFO);
    expect(intensityInfo(mix)).not.toContain(NEAR_LIMIT_INFO);
  });
});

describe('Intensiteit under the bar', () => {
  const day = (iso: string) => `dag ${iso.slice(8)}`;
  it('too hard and around your threshold, each with its own line', () => {
    const notes = easyRunNotes({
      easyTooHard: [{ date: '2026-10-13', name: 'Rustige duurloop', why: 'zwaarte' }],
      easyNearLimit: [{ date: '2026-10-12', name: 'Lange duurloop', marginBpm: 7 }, { date: '2026-10-14', name: 'Rustige duurloop', marginBpm: 3 }],
    }, day);
    expect(notes.tooHard).toEqual({ head: 'Eén rustige training was te hard:', list: 'Rustige duurloop dag 13 (zwaarte 7 of meer)' });
    expect(notes.nearLimit).toEqual({ head: '2 rustige trainingen liepen rond je grens:', list: 'Lange duurloop dag 12 (marge 7 slagen) · Rustige duurloop dag 14 (marge 3 slagen)' });
  });
  it('nothing to say, no lines', () => {
    expect(easyRunNotes({ easyTooHard: [], easyNearLimit: [] }, day)).toEqual({});
  });
});

describe('the heaviness is missing: once on the screen', () => {
  const item = (estimated: boolean) => ({ date: '2026-10-26', name: 'Rustige duurloop', sport: 'lopen' as const, minutes: 56, effort: 4, load: 224, planned: false, estimated });
  const est = { ...week('2026-10-26', 224, 0, true), estimated: 224, items: [item(true)] };
  const plain = { ...week('2026-10-19', 300), items: [item(false)] };
  it('the chosen week shows the ± line: no second sentence', () => {
    expect(effortHintShown([plain, est], 1)).toBe(false);
  });
  it('another week chosen without ±: the sentence is there', () => {
    expect(effortHintShown([plain, est], 0)).toBe(true);
  });
  it('no estimated heaviness anywhere: no sentence', () => {
    expect(effortHintShown([plain], 0)).toBe(false);
  });
});
