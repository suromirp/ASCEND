import { describe, expect, it } from 'vitest';
import { illnessSign } from './illnessSigns';
import type { RecoveryMetric } from '../../models/metrics';
import { addDays } from '../../utils/dates';

// Made-up mornings: four weeks around 50 beats and an HRV around 60, then the last mornings.
const today = '2026-10-31';
function weeks(last: { rhr: number; hrv: number }[]): RecoveryMetric[] {
  const out: RecoveryMetric[] = [];
  for (let i = 30; i >= last.length; i--) {
    const date = addDays(today, -i);
    out.push({ id: `intervals.icu:${date}`, date, source: 'import', restingHeartRate: 50 + (i % 3) - 1, hrv: 60 + (i % 5) - 2 });
  }
  last.forEach((v, idx) => {
    const date = addDays(today, -(last.length - 1 - idx));
    out.push({ id: `intervals.icu:${date}`, date, source: 'import', restingHeartRate: v.rhr, hrv: v.hrv });
  });
  return out;
}
const bad = { rhr: 57, hrv: 48 };
const fine = { rhr: 50, hrv: 60 };

describe('seeing sickness early', () => {
  it('asks after two deviating mornings in a row whether you feel well', () => {
    const sign = illnessSign({ today, metrics: weeks([bad, bad]) });
    expect(sign?.mornings).toBe(2);
    expect(sign?.from).toBe('2026-10-30');
    expect(sign?.text).toBe('Je rusthartslag ligt twee ochtenden achter elkaar 7 slagen boven je gewone, en je HRV eronder. Voel je je goed?');
  });

  it('one morning without a known night is not enough', () => {
    expect(illnessSign({ today, metrics: weeks([fine, bad]) })).toBeUndefined();
  });

  it('only a high resting heart rate, or only a low HRV, is not enough', () => {
    expect(illnessSign({ today, metrics: weeks([{ rhr: 57, hrv: 60 }, { rhr: 57, hrv: 60 }]) })).toBeUndefined();
    expect(illnessSign({ today, metrics: weeks([{ rhr: 50, hrv: 45 }, { rhr: 50, hrv: 45 }]) })).toBeUndefined();
  });

  it('counts the whole series back', () => {
    expect(illnessSign({ today, metrics: weeks([fine, bad, bad, bad]) })?.mornings).toBe(3);
  });

  it('is silent if you recorded something yourself for one of those mornings, or are already reported sick', () => {
    expect(illnessSign({ today, metrics: weeks([bad, bad]), explained: new Set(['2026-10-30']) })).toBeUndefined();
    expect(illnessSign({ today, metrics: weeks([bad, bad]), ill: true })).toBeUndefined();
  });

  it('is silent without a week of own mornings to compare with', () => {
    const few: RecoveryMetric[] = [0, 1, 2].map((n) => ({ id: `x${n}`, date: addDays(today, -n), source: 'import', restingHeartRate: 60, hrv: 40 }));
    expect(illnessSign({ today, metrics: few })).toBeUndefined();
  });

  describe('a night that was not measured well', () => {
    const high = { rhr: 57, hrv: 60 };

    it('deviating, not measured well with a high resting heart rate, deviating: the question, with two mornings', () => {
      const sign = illnessSign({ today, metrics: weeks([bad, bad, bad]), ignoredNights: new Set(['2026-10-30']) });
      expect(sign?.mornings).toBe(2);
      expect(sign?.from).toBe('2026-10-29');
      expect(sign?.text).toBe('Je rusthartslag ligt al drie dagen boven je gewone, vandaag 7 slagen, en je HRV lag op twee ochtenden eronder. Voel je je goed?');
      // The HRV of the skipped night does not matter.
      expect(illnessSign({ today, metrics: weeks([bad, high, bad]), ignoredNights: new Set(['2026-10-30']) })?.mornings).toBe(2);
    });

    it('the same row with a normal resting heart rate in the middle: nothing', () => {
      expect(illnessSign({ today, metrics: weeks([bad, { rhr: 50, hrv: 48 }, bad]), ignoredNights: new Set(['2026-10-30']) })).toBeUndefined();
    });

    it('one deviating morning plus a not well measured morning: nothing', () => {
      expect(illnessSign({ today, metrics: weeks([fine, bad, bad]), ignoredNights: new Set(['2026-10-30']) })).toBeUndefined();
      expect(illnessSign({ today, metrics: weeks([fine, bad, bad]), ignoredNights: new Set([today]) })).toBeUndefined();
    });

    it('today not measured well with a high resting heart rate after two deviating mornings: the question stays, with the same from', () => {
      const before = illnessSign({ today: '2026-10-30', metrics: weeks([bad, bad, bad]).filter((m) => m.date < today) });
      const sign = illnessSign({ today, metrics: weeks([bad, bad, bad]), ignoredNights: new Set([today]) });
      expect(before?.from).toBe('2026-10-29');
      expect(sign?.from).toBe('2026-10-29');
      expect(sign?.mornings).toBe(2);
      expect(sign?.rhrRise).toBe(7);
    });

    it('today not measured well with a normal resting heart rate: nothing', () => {
      expect(illnessSign({ today, metrics: weeks([bad, bad, { rhr: 50, hrv: 48 }]), ignoredNights: new Set([today]) })).toBeUndefined();
    });

    it('an explained morning breaks the series, also if it is not measured well', () => {
      expect(illnessSign({ today, metrics: weeks([bad, bad, bad]), explained: new Set(['2026-10-30']), ignoredNights: new Set(['2026-10-30']) })).toBeUndefined();
    });

    it('two not well measured mornings in a row with a high resting heart rate: skipped, the sentence counts days', () => {
      const sign = illnessSign({ today, metrics: weeks([bad, high, high, bad]), ignoredNights: new Set(['2026-10-29', '2026-10-30']) });
      expect(sign?.mornings).toBe(2);
      expect(sign?.from).toBe('2026-10-28');
      expect(sign?.text).toBe('Je rusthartslag ligt al vier dagen boven je gewone, vandaag 6 slagen, en je HRV lag op twee ochtenden eronder. Voel je je goed?');
    });

    it('two gaps in a row, one of them with a normal resting heart rate: nothing', () => {
      const mid = { rhr: 50, hrv: 48 };
      expect(illnessSign({ today, metrics: weeks([bad, bad, high, mid, bad]), ignoredNights: new Set(['2026-10-29', '2026-10-30']) })).toBeUndefined();
    });

    it('a gap without resting heart rate breaks the series, with or without a measurement of that day', () => {
      const ignoredNights = new Set(['2026-10-30']);
      const noRhr = weeks([bad, bad, bad]).map((m) => (m.date === '2026-10-30' ? { ...m, restingHeartRate: undefined } : m));
      const noDay = weeks([bad, bad, bad]).filter((m) => m.date !== '2026-10-30');
      expect(illnessSign({ today, metrics: noRhr, ignoredNights })).toBeUndefined();
      expect(illnessSign({ today, metrics: noDay, ignoredNights })).toBeUndefined();
    });

    it('without a gap the sentence stays as it was', () => {
      const sign = illnessSign({ today, metrics: weeks([bad, bad, bad, bad]), ignoredNights: new Set(['2026-10-28']) });
      expect(sign?.mornings).toBe(3);
      expect(sign?.from).toBe('2026-10-29');
      expect(sign?.text).toContain('drie ochtenden achter elkaar');
    });

    it('its HRV stays out of your average, its resting heart rate does not', () => {
      // Ten nights with a very low HRV and a high resting heart rate.
      const odd = Array.from({ length: 10 }, (_, n) => addDays(today, -(5 + n)));
      const metrics = weeks([{ rhr: 62, hrv: 48 }, { rhr: 62, hrv: 48 }]).map((m) => (odd.includes(m.date) ? { ...m, hrv: 20, restingHeartRate: 60 } : m));
      // With those nights in the average, today's HRV lies within the range: no question.
      expect(illnessSign({ today, metrics })).toBeUndefined();
      // As explained mornings they drop out of both averages.
      const explained = illnessSign({ today, metrics, explained: new Set(odd) });
      expect(explained?.rhrRise).toBe(11);
      // Badly measured: out of the HRV, but the resting heart rate still counts, so the rise is smaller.
      const sign = illnessSign({ today, metrics, ignoredNights: new Set(odd) });
      expect(sign?.mornings).toBe(2);
      expect(sign?.rhrRise).toBeLessThan(11);
    });

    it('an empty list changes nothing', () => {
      expect(illnessSign({ today, metrics: weeks([bad, bad]), ignoredNights: new Set() })).toEqual(illnessSign({ today, metrics: weeks([bad, bad]) }));
    });
  });

  describe('a morning without a night', () => {
    // The watch saw no night: no sleep, no HRV, only a resting heart rate from the day.
    const noNight = (metrics: RecoveryMetric[], dates: string[], rhr = 56) =>
      metrics.map((m) => (dates.includes(m.date) ? { ...m, restingHeartRate: rhr, hrv: undefined, sleepMinutes: undefined } : m));

    it('is skipped: it does not break the series and does not count', () => {
      const sign = illnessSign({ today, metrics: noNight(weeks([bad, bad, bad]), ['2026-10-30']) });
      expect(sign?.mornings).toBe(2);
      expect(sign?.from).toBe('2026-10-29');
      expect(sign?.text).toBe('Je rusthartslag ligt twee ochtenden achter elkaar 7 slagen boven je gewone, en je HRV eronder. Voel je je goed?');
    });

    it('also with a normal resting heart rate from the daytime', () => {
      expect(illnessSign({ today, metrics: noNight(weeks([bad, bad, bad]), ['2026-10-30'], 50) })?.mornings).toBe(2);
    });

    it('today without a night: no question, because today is not measured', () => {
      expect(illnessSign({ today, metrics: noNight(weeks([bad, bad, bad]), [today]) })).toBeUndefined();
    });

    it('its resting heart rate stays out of your average', () => {
      // Ten days without a night, with a higher resting heart rate from the day.
      const days = Array.from({ length: 10 }, (_, n) => addDays(today, -(5 + n)));
      const metrics = noNight(weeks([{ rhr: 56, hrv: 48 }, { rhr: 56, hrv: 48 }]), days, 60);
      expect(illnessSign({ today, metrics })?.rhrRise).toBe(6);
    });
  });

  describe('one clear morning', () => {
    const night = (metrics: RecoveryMetric[], minutes: number) => metrics.map((m) => (m.date === today ? { ...m, sleepMinutes: minutes } : m));

    it('after a normal night: the question, with one morning', () => {
      const sign = illnessSign({ today, metrics: night(weeks([fine, bad]), 420) });
      expect(sign?.mornings).toBe(1);
      expect(sign?.from).toBe(today);
      expect(sign?.text).toBe('Je rusthartslag ligt vanochtend 7 slagen boven je gewone en je HRV eronder, na een gewone nacht. Voel je je goed?');
    });

    it('not after a short night: that explains it already', () => {
      expect(illnessSign({ today, metrics: night(weeks([fine, bad]), 300) })).toBeUndefined();
    });

    it('not if you turn it off', () => {
      expect(illnessSign({ today, metrics: night(weeks([fine, bad]), 420), oneMorning: false })).toBeUndefined();
    });

    it('not with a night that is not measured well, an explained morning or if you are already sick', () => {
      const metrics = night(weeks([fine, bad]), 420);
      expect(illnessSign({ today, metrics, ignoredNights: new Set([today]) })).toBeUndefined();
      expect(illnessSign({ today, metrics, explained: new Set([today]) })).toBeUndefined();
      expect(illnessSign({ today, metrics, ill: true })).toBeUndefined();
    });

    it('only a high resting heart rate, or only a low HRV, stays not enough', () => {
      expect(illnessSign({ today, metrics: night(weeks([fine, { rhr: 57, hrv: 60 }]), 420) })).toBeUndefined();
      expect(illnessSign({ today, metrics: night(weeks([fine, { rhr: 50, hrv: 45 }]), 420) })).toBeUndefined();
    });

    it('after Voel me goed the next morning of the same series does not ask again', () => {
      // Yesterday one clear morning after a normal night; today both signals again.
      const yesterday = addDays(today, -1);
      const metrics = weeks([fine, bad, bad]).map((m) => (m.date === yesterday ? { ...m, sleepMinutes: 420 } : m));
      const first = illnessSign({ today: yesterday, metrics: metrics.filter((m) => m.date <= yesterday) });
      expect(first?.mornings).toBe(1);
      const next = illnessSign({ today, metrics });
      expect(next?.mornings).toBe(2);
      // The card compares `from` with what was stored at Voel me goed (useIllnessSign.ts).
      expect(next?.from).toBe(first?.from);
    });

    it('two mornings keep their own sentence', () => {
      const sign = illnessSign({ today, metrics: night(weeks([bad, bad]), 420) });
      expect(sign?.mornings).toBe(2);
      expect(sign?.text).toContain('twee ochtenden achter elkaar');
    });
  });
});
