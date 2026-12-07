import { describe, it, expect } from 'vitest';
import { EASY_JUDGE_ADVICE, easyRunMargin, easyRunVerdict, resolveEasyJudge, shareAbove } from './easyRunVerdict';
import { zoneBpm } from './heartRateZones';
import type { SessionLog } from '../models/training';
import type { ActivityDetail } from '../models/activityDetail';
import type { RunDetail, RunKm } from '../models/runDetail';

// Nagemaakte gegevens. Drempel 180: zone 2 gaat tot 160 (0,89 maal 180).
const HR = { lthr: 180 };
const TOP = zoneBpm(2, HR)![1];

// Een profiel van stukjes van tien minuten, elk met zijn eigen hartslag.
const profile = (beats: number[], coverage = 100): ActivityDetail => ({
  version: 1,
  source: 'import',
  sliceCount: beats.length,
  slices: beats.map((heartRate) => ({ sec: 600, distanceM: 1700, gainM: 0, lossM: 0, heartRate })),
  stretches: [],
  movingSec: beats.length * 600,
  quality: { heartRateCoveragePct: coverage },
});

// Kilometers van een lange vlakke loop: gelijk tempo, de hartslag van `first` naar `last`.
const kms = (count: number, first: number, last: number): RunDetail => {
  const list: RunKm[] = Array.from({ length: count }, (_, i) => ({
    index: i + 1,
    startM: i * 1000,
    endM: (i + 1) * 1000,
    distanceM: 1000,
    sec: 360,
    paceSecKm: 360,
    hrAvg: first + ((last - first) * i) / Math.max(1, count - 1),
    gainM: 0,
    lossM: 0,
  }));
  return { version: 1, wholeKm: count, wholeMinutes: count * 6, builtAt: '2026-10-12T09:00:00Z', totalM: count * 1000, movingSec: count * 360, pauseSec: 0, kms: list, line: [] } as unknown as RunDetail;
};

let n = 0;
const log = (extra: Partial<SessionLog> = {}): SessionLog => ({
  id: `l${n++}`, templateId: 'tpl_long_run', type: 'cardio', completedDate: '2026-10-12', completedAt: '2026-10-12T08:00:00Z', variant: 'full', durationMinutes: 60, source: 'manual', ...extra,
} as SessionLog);

const ADVICE = resolveEasyJudge(undefined);
const NO_MARGIN = resolveEasyJudge({ easyJudgeMargin: 0 });

describe('instellingen van het oordeel', () => {
  it('zonder keuze het advies: 3 slagen, zwaarte en drift wegen mee', () => {
    expect(ADVICE).toEqual({ marginBpm: 3, weighFeel: true, weighDrift: true });
    expect(EASY_JUDGE_ADVICE.marginBpm).toBe(3);
  });
  it('een vreemde waarde geeft het advies', () => {
    expect(resolveEasyJudge({ easyJudgeMargin: 4 as never, easyJudgeFeel: 'ja' as never }).marginBpm).toBe(3);
    expect(resolveEasyJudge({ easyJudgeMargin: 4 as never, easyJudgeFeel: 'ja' as never }).weighFeel).toBe(true);
    expect(resolveEasyJudge({ easyJudgeMargin: 5, easyJudgeFeel: false, easyJudgeDrift: false })).toEqual({ marginBpm: 5, weighFeel: false, weighDrift: false });
  });
});

describe('aandeel boven een hartslag', () => {
  it('telt de tijd vanaf die hartslag', () => {
    expect(shareAbove(log({ detail: profile([150, 160, 163, 170]) }), TOP)).toBeCloseTo(0.75);
    expect(shareAbove(log({ detail: profile([150, 160, 163, 170]) }), TOP + 3)).toBeCloseTo(0.5);
  });
  it('zonder genoeg hartslag niets', () => {
    expect(shareAbove(log({ detail: profile([170, 170], 50) }), TOP)).toBeUndefined();
    expect(shareAbove(log(), TOP)).toBeUndefined();
  });
});

describe('de marge', () => {
  it('het advies is 3 slagen; licht gevoeld en zonder drift elk 2 erbij', () => {
    expect(easyRunMargin(log(), ADVICE)).toMatchObject({ bpm: 3, feel: false });
    expect(easyRunMargin(log({ rpe: 3 }), ADVICE)).toMatchObject({ bpm: 5, feel: true });
    expect(easyRunMargin(log({ rpe: 3, runDetail: kms(10, 158, 158) }), ADVICE)).toMatchObject({ bpm: 7, feel: true, drift: 'flat' });
  });
  it('een oplopende hartslag neemt het gevoel weg', () => {
    const m = easyRunMargin(log({ rpe: 3, runDetail: kms(10, 150, 170) }), ADVICE);
    expect(m).toMatchObject({ bpm: 3, feel: false, drift: 'rising' });
  });
  it('zwaarte 5, of slechter dan normaal, geeft niets extra', () => {
    expect(easyRunMargin(log({ rpe: 5 }), ADVICE).bpm).toBe(3);
    expect(easyRunMargin(log({ rpe: 3, subjectiveFeel: 'worse' }), ADVICE).bpm).toBe(3);
  });
  it('een dalende hartslag telt als vlak', () => {
    // Negatieve drift: de hartslag zakt in de tweede helft. Dat is niet zwaarder dan het leek, dus vlak.
    expect(easyRunMargin(log({ rpe: 3, runDetail: kms(10, 166, 156) }), ADVICE)).toMatchObject({ bpm: 7, feel: true, drift: 'flat' });
  });
  it('een korte loop heeft geen drift', () => {
    const m = easyRunMargin(log({ rpe: 3, runDetail: kms(5, 158, 158) }), ADVICE);
    expect(m.bpm).toBe(5);
    expect(m.drift).toBeUndefined();
  });
  it('wegen uit: alleen de marge', () => {
    const off = resolveEasyJudge({ easyJudgeFeel: false, easyJudgeDrift: false });
    expect(easyRunMargin(log({ rpe: 3, runDetail: kms(10, 158, 158) }), off).bpm).toBe(3);
  });
  it('geen marge is het oude oordeel: dan weegt ook niets mee', () => {
    expect(easyRunMargin(log({ rpe: 3, runDetail: kms(10, 158, 158) }), NO_MARGIN).bpm).toBe(0);
  });
});

describe('het oordeel bij een rustige loop', () => {
  // Het geval van I-328: een uur net boven zone 2, zwaarte 3, zonder drift.
  const justAbove = () => log({ rpe: 3, detail: profile([158, 162, 163, 163, 164, 164]), runDetail: kms(10, 162, 163) });

  it('een uur net boven zone 2, zwaarte 3 en zonder drift heet rond je grens, niet te hard', () => {
    expect(easyRunVerdict(justAbove(), { hr: HR, judge: ADVICE, byProfile: true })).toEqual({ kind: 'rond', marginBpm: 7 });
  });
  it('zonder marge heet hij te hard, zoals eerst', () => {
    expect(easyRunVerdict(justAbove(), { hr: HR, judge: NO_MARGIN, byProfile: true })).toEqual({ kind: 'te-hard', why: 'hartslag' });
  });
  it('ver boven de marge blijft te hard, ook licht gevoeld', () => {
    const far = log({ rpe: 3, detail: profile([170, 172, 172, 172, 172, 172]), runDetail: kms(10, 171, 172) });
    expect(easyRunVerdict(far, { hr: HR, judge: ADVICE, byProfile: true })).toEqual({ kind: 'te-hard', why: 'hartslag' });
  });
  it('net boven zone 2 met een oplopende hartslag: de marge is 3 slagen', () => {
    const rising = log({ rpe: 3, detail: profile([158, 162, 164, 165, 166, 166]), runDetail: kms(10, 150, 172) });
    expect(easyRunVerdict(rising, { hr: HR, judge: ADVICE, byProfile: true })).toEqual({ kind: 'te-hard', why: 'hartslag' });
  });
  it('precies 55 procent boven de grens is nog rustig', () => {
    // 11 van 20 stukjes boven de grens: 55 procent, niet meer.
    const beats = [...Array(11).fill(162), ...Array(9).fill(150)];
    const l = log({ durationMinutes: 200, detail: profile(beats) });
    expect(easyRunVerdict(l, { hr: HR, judge: NO_MARGIN, byProfile: true })).toEqual({ kind: 'rustig' });
  });
  it('zwaarte 7 of meer is te hard, ook binnen de marge', () => {
    const l = log({ rpe: 7, detail: profile([158, 161, 161, 161]) });
    expect(easyRunVerdict(l, { hr: HR, judge: ADVICE, byProfile: true })).toEqual({ kind: 'te-hard', why: 'zwaarte' });
  });
  it('onder zone 2 is rustig', () => {
    expect(easyRunVerdict(log({ rpe: 3, detail: profile([140, 145, 150, 150]) }), { hr: HR, judge: ADVICE, byProfile: true })).toEqual({ kind: 'rustig' });
  });
  it('zonder profiel telt de gemiddelde hartslag met dezelfde marge', () => {
    const avg = (bpm: number) => log({ cardioData: { durationMinutes: 60, avgHeartRate: bpm, source: 'manual' } });
    expect(easyRunVerdict(avg(TOP + 2), { hr: HR, judge: ADVICE, byProfile: false })).toEqual({ kind: 'rond', marginBpm: 3 });
    expect(easyRunVerdict(avg(TOP + 4), { hr: HR, judge: ADVICE, byProfile: false })).toEqual({ kind: 'te-hard', why: 'hartslag' });
    expect(easyRunVerdict(avg(TOP + 1), { hr: HR, judge: NO_MARGIN, byProfile: false })).toEqual({ kind: 'te-hard', why: 'hartslag' });
    expect(easyRunVerdict(avg(TOP), { hr: HR, judge: ADVICE, byProfile: false })).toEqual({ kind: 'rustig' });
  });
  it('zonder zones alleen de zwaarte', () => {
    expect(easyRunVerdict(log({ rpe: 8 }), { hr: {}, judge: ADVICE, byProfile: false })).toEqual({ kind: 'te-hard', why: 'zwaarte' });
    expect(easyRunVerdict(log({ rpe: 3 }), { hr: undefined, judge: ADVICE, byProfile: false })).toEqual({ kind: 'rustig' });
  });
  it('twee keer rekenen geeft hetzelfde', () => {
    const l = justAbove();
    expect(easyRunVerdict(l, { hr: HR, judge: ADVICE, byProfile: true })).toEqual(easyRunVerdict(l, { hr: HR, judge: ADVICE, byProfile: true }));
  });
});
