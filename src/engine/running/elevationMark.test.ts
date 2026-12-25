import { describe, expect, it } from 'vitest';
import { climbLimitFor, counterMark, gainDisagreement, gainSidesFor, ownGainOf } from '../route/elevation';
import { ALTITUDE_DISTRUST, altitudeTrusted } from './runMetrics';
import { WATCH_CLIMB_DISTRUST, watchClimbTrusted } from './runClimb';
import { HILLY_M_PER_KM } from './runDetailRules';
import type { ActivityDetail } from '../../models/activityDetail';

// altitudeTrusted and HILLY_M_PER_KM read the counter mark like the other limits (climbLimitFor) and give the
// same outcome for every mark. Made up.

const COUNTERS: unknown[] = [undefined, 1, 2, 3, 'x'];
const AGREEMENTS = [undefined, 0, 20, 59, 60, 100, 140, 141, 300];
const OWN = [0, 10, 40, 120, 400];

function detail(agreementPct: number | undefined, ownGainM: number, counter: unknown): ActivityDetail {
  return {
    ...(counter !== undefined ? { counter } : {}),
    slices: [{ gainM: ownGainM }],
    quality: { ...(agreementPct !== undefined ? { gainAgreementPct: agreementPct } : {}) },
  } as unknown as ActivityDetail;
}

// The rules written out literally.
const altitudeBefore = (d: ActivityDetail) => gainDisagreement(d.quality.gainAgreementPct, ownGainOf(d)) === undefined;
function watchBefore(d: ActivityDetail | undefined, reported: number | undefined): boolean {
  if (reported === undefined || !Number.isFinite(reported) || reported <= 0) return false;
  if (!d) return true;
  const apart = gainDisagreement(d.quality.gainAgreementPct, ownGainOf(d), reported);
  if (apart === 'high') return false;
  return apart === undefined || counterMark(d.counter) === undefined;
}

describe('the mark of the counter with elevation', () => {
  it('gainSidesFor: old, the current mark, and a newer mark gets both sides', () => {
    const sides = { old: ['high'] as const, counted: ['low'] as const };
    expect(gainSidesFor(undefined, sides)).toEqual(['high']);
    expect(gainSidesFor(2, sides)).toEqual(['low']);
    expect([...gainSidesFor(3, sides)].sort()).toEqual(['high', 'low']);
  });

  it('altitudeTrusted gives the same as before for every mark', () => {
    expect(ALTITUDE_DISTRUST).toEqual({ old: ['low', 'high'], counted: ['low', 'high'] });
    for (const counter of COUNTERS) for (const pct of AGREEMENTS) for (const own of OWN) {
      const d = detail(pct, own, counter);
      expect(altitudeTrusted(d), `${String(counter)} ${pct} ${own}`).toBe(altitudeBefore(d));
    }
  });

  it('watchClimbTrusted in the same pattern gives the same as before', () => {
    expect(WATCH_CLIMB_DISTRUST).toEqual({ old: ['high'], counted: ['low', 'high'] });
    for (const counter of COUNTERS) for (const pct of AGREEMENTS) for (const own of OWN) for (const reported of [undefined, 0, 15, 60, 400]) {
      const d = detail(pct, own, counter);
      expect(watchClimbTrusted({ detail: d }, reported), `${String(counter)} ${pct} ${own} ${reported}`).toBe(watchBefore(d, reported));
    }
    expect(watchClimbTrusted({}, 40)).toBe(true);
  });

  it('HILLY_M_PER_KM: 10 m per km for every mark, as before', () => {
    for (const counter of COUNTERS) expect(climbLimitFor(counter, HILLY_M_PER_KM)).toBe(10);
  });
});
