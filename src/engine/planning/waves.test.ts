import { describe, expect, it } from 'vitest';
import { DIRECTIONS } from '../../data/directions';
import { nextWaveLevel, waveMinutes, waveReview, waveWeek } from './waves';

const IMPROVE = DIRECTIONS.improve.wave.value!;
const STRONGER = DIRECTIONS.stronger.wave.value!;

describe('waveWeek', () => {
  it('counts the weeks from the Monday of the start', () => {
    expect(waveWeek('2026-10-26', '2026-10-26', 4)).toMatchObject({ week: 1, wave: 1, light: false, startsOn: '2026-10-26' });
    expect(waveWeek('2026-10-26', '2026-11-08', 4)).toMatchObject({ week: 2, wave: 1 });
    expect(waveWeek('2026-10-26', '2026-11-16', 4)).toMatchObject({ week: 4, light: true });
  });

  it('starts a new wave after four weeks', () => {
    expect(waveWeek('2026-10-26', '2026-11-23', 4)).toMatchObject({ week: 1, wave: 2, startsOn: '2026-11-23' });
  });

  it('gives nothing without a start, before the start or without a wave', () => {
    expect(waveWeek(undefined, '2026-10-26', 4)).toBeUndefined();
    expect(waveWeek('2026-11-02', '2026-10-26', 4)).toBeUndefined();
    expect(waveWeek('2026-10-26', '2026-10-26', 1)).toBeUndefined();
  });
});

describe('waveMinutes', () => {
  it('builds up three weeks by 10% and goes down 35% in the fourth week', () => {
    expect([1, 2, 3, 4].map((w) => waveMinutes(120, IMPROVE, w))).toEqual([120, 130, 145, 95]);
  });

  it('keeps a flat wave level and only makes the fourth week lighter', () => {
    expect([1, 2, 3, 4].map((w) => waveMinutes(120, STRONGER, w))).toEqual([120, 120, 120, 80]);
  });
});

describe('waveReview', () => {
  it('calls a wave good when you made 3 of the 4 weeks', () => {
    const r = waveReview([120, 130, 100, 95], [120, 130, 145, 95]);
    expect(r).toMatchObject({ weeksHit: 3, weeks: 4, stepUp: true, verdict: 'goed', averageMinutes: 111 });
  });

  it('calls a wave easy when you made too few weeks', () => {
    const r = waveReview([60, 70, 50, 40], [120, 130, 145, 95]);
    expect(r).toMatchObject({ weeksHit: 0, stepUp: false, verdict: 'rustig' });
  });

  it('calls a wave hard when you did a lot more than proposed', () => {
    const r = waveReview([200, 210, 220, 150], [120, 130, 145, 95]);
    expect(r.verdict).toBe('zwaar');
  });

  it('knows an empty wave', () => {
    expect(waveReview([], [])).toMatchObject({ weeks: 0, weeksHit: 0, averageMinutes: 0, verdict: 'rustig' });
  });
});

describe('nextWaveLevel', () => {
  it('steps up after a good wave and otherwise stays the same', () => {
    const good = waveReview([120, 130, 145, 95], [120, 130, 145, 95]);
    const bad = waveReview([10, 10, 10, 10], [120, 130, 145, 95]);
    expect(nextWaveLevel(120, good, IMPROVE, 300)).toBe(135);
    expect(nextWaveLevel(120, bad, IMPROVE, 300)).toBe(120);
  });

  it('stays below the ceiling', () => {
    const good = waveReview([300, 300, 300, 300], [300, 300, 300, 300]);
    expect(nextWaveLevel(300, good, IMPROVE, 300)).toBe(300);
  });
});
