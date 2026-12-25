// A question, not a warning and not a diagnosis; it changes nothing in the planning. Alcohol, a warm room, a late
// training and stress give the same pattern, so both signals are needed: a higher resting heart rate and a lower HRV.
// A morning that cannot be judged is no proof of health: it is skipped and does not break the series. A normal,
// missing or explained morning does. One clear morning is enough after a normal night: a short night explains both.

import type { RecoveryMetric } from '../../models/metrics';
import { addDays } from '../../utils/dates';
import { baselineValues, dayRecord, MIN_BASELINE_DAYS, SHORT_NIGHT_MINUTES } from './wellnessCheck';
import { mean, stdev } from '../../utils/stats';

const ILLNESS_RHR_RISE = 6;
const ILLNESS_MIN_MORNINGS = 2;
// The rule looks back at most a week.
const LOOKBACK = 7;

export interface IllnessSign {
  // The first morning of the series with both signals: "Voel me goed" recognises the same series by it. It can shift
  // when a night is judged afterwards, so it is not the start of the complaints and is never stored as such.
  from: string;
  // Only mornings with both signals; a skipped morning does not count.
  mornings: number;
  // Beats per minute above your average this morning.
  rhrRise: number;
  text: string;
}

export interface IllnessSignInput {
  today: string;
  metrics: readonly RecoveryMetric[];
  // Mornings with a note of your own, or that you excluded.
  explained?: ReadonlySet<string>;
  // Nights marked as "Niet goed gemeten" (ignoredNightDates): only the HRV drops out.
  ignoredNights?: ReadonlySet<string>;
  ill?: boolean;
  // One clear morning after a normal night is enough. Absent means on.
  oneMorning?: boolean;
}

// Without sleep and HRV the watch was off at night. Its resting heart rate then comes from the day, is higher, and
// says nothing about a morning at rest.
const sawNight = (m: Pick<RecoveryMetric, 'sleepMinutes' | 'hrv'>): boolean => m.sleepMinutes !== undefined || m.hrv !== undefined;
const nightRhr = (m: RecoveryMetric): number | undefined => (sawNight(m) ? m.restingHeartRate : undefined);

// What a morning means for the series: `counts` with both signals, not `counts` when it is skipped (badly measured,
// but a high resting heart rate), undefined when it breaks the series, 'no-night' when the watch saw no night.
interface Morning { rise: number; counts: boolean; fullNight: boolean }
function offMorning(day: string, metrics: RecoveryMetric[], explained: ReadonlySet<string>, hrvSkip: ReadonlySet<string>): Morning | 'no-night' | undefined {
  if (explained.has(day)) return undefined;
  const r = dayRecord(day, metrics);
  if (r && !sawNight(r)) return 'no-night';
  if (r?.restingHeartRate === undefined) return undefined;
  const rhrBase = baselineValues(day, metrics, nightRhr, explained);
  if (rhrBase.length < MIN_BASELINE_DAYS) return undefined;
  const rise = r.restingHeartRate - Math.round(mean(rhrBase));
  if (rise < ILLNESS_RHR_RISE) return undefined;
  // Badly measured: the HRV says nothing, the high resting heart rate does. Skip it, do not break the series.
  const fullNight = r.sleepMinutes !== undefined && r.sleepMinutes >= SHORT_NIGHT_MINUTES;
  if (hrvSkip.has(day)) return { rise, counts: false, fullNight };
  if (r.hrv === undefined) return undefined;
  const hrvBase = baselineValues(day, metrics, (m) => m.hrv, hrvSkip);
  if (hrvBase.length < MIN_BASELINE_DAYS) return undefined;
  const hrvAvg = mean(hrvBase);
  const margin = Math.max(stdev(hrvBase), hrvAvg * 0.07);
  return r.hrv < hrvAvg - margin ? { rise, counts: true, fullNight } : undefined;
}

const COUNT_WORD = ['nul', 'een', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven'];

export function illnessSign(input: IllnessSignInput): IllnessSign | undefined {
  if (input.ill) return undefined;
  const explained = input.explained ?? new Set<string>();
  const ignored = input.ignoredNights;
  const hrvSkip = ignored && ignored.size > 0 ? new Set([...explained, ...ignored]) : explained;
  const metrics = [...input.metrics];
  let today: Morning | undefined;
  let mornings = 0;
  let from = input.today;
  // How many days back the earliest morning with both signals lies, and on how many of those the watch saw no night.
  let reach = 0;
  let unseen = 0;
  let unseenToReach = 0;
  for (let i = 0; i < LOOKBACK; i++) {
    const day = addDays(input.today, -i);
    const m = offMorning(day, metrics, explained, hrvSkip);
    if (!m) break;
    if (m === 'no-night') {
      // Today without a night is not measured, so there is no question.
      if (i === 0) break;
      unseen++;
      continue;
    }
    if (i === 0) today = m;
    if (!m.counts) continue;
    mornings++;
    from = day;
    reach = i;
    unseenToReach = unseen;
  }
  if (today === undefined) return undefined;
  const todayRise = today.rise;
  if (mornings < ILLNESS_MIN_MORNINGS) {
    // One clear morning: both signals today, after a normal night that counts.
    if (input.oneMorning === false || mornings !== 1 || from !== input.today || !today.counts || !today.fullNight) return undefined;
    return {
      from,
      mornings,
      rhrRise: todayRise,
      text: `Je rusthartslag ligt vanochtend ${todayRise} slagen boven je gewone en je HRV eronder, na een gewone nacht. Voel je je goed?`,
    };
  }
  const word = COUNT_WORD[mornings] ?? mornings;
  // With a skipped morning in between they are not consecutive: then the number of days with a high resting heart
  // rate. A day without a night does not count in it.
  const days = reach + 1 - unseenToReach;
  const gap = days > mornings;
  return {
    from,
    mornings,
    rhrRise: todayRise,
    text: gap
      ? `Je rusthartslag ligt al ${COUNT_WORD[days] ?? days} dagen boven je gewone, vandaag ${todayRise} slagen, en je HRV lag op ${word} ochtenden eronder. Voel je je goed?`
      : `Je rusthartslag ligt ${word} ochtenden achter elkaar ${todayRise} slagen boven je gewone, en je HRV eronder. Voel je je goed?`,
  };
}
