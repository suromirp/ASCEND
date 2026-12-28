// What leads on the card of an easy run. The range from the test is a formula, so your heart rate leads until enough runs
// on the road say how fast you really go at it; then that pace leads. The same line as "Tempo bij zone 2" on Je stand.
// It only shows: the watch, the length of a route and the pace of a guided run read the test and your runs as before.

import { zoneBpm, type HeartRateSettings } from '../body/heartRateZones';
import { paceRangeText } from '../today/missionFacts';
import { briefingText as text } from '../../text/briefing';
import { formatPace, type AerobicTrend } from './aerobicTrend';
import type { PaceRange } from './racePaces';

/** "rond 7:45": a line through runs is not exact to the second. */
const ROUND_SEC = 5;

export interface MeasuredEasy {
  paceSec: number;
  runs: number;
}

/** Undefined with too few runs on the road, or when they differ too much to say anything. */
export function measuredEasy(trend: Pick<AerobicTrend, 'statement' | 'recentSec'>, hr: HeartRateSettings | undefined): MeasuredEasy | undefined {
  const s = trend.statement;
  // Without your own zones there is no heart rate this pace belongs to.
  if (s?.kind !== 'uitspraak' || s.verdict === 'te-veel-verschil' || trend.recentSec === undefined || !zoneBpm(2, hr)) return undefined;
  return { paceSec: Math.round(trend.recentSec / ROUND_SEC) * ROUND_SEC, runs: s.runs };
}

export const aroundPace = (m: MeasuredEasy) => text.aim.around(formatPace(m.paceSec));

export interface EasyAim {
  /** Beats, "138 tot 152": large in place of the pace. Absent: the pace stays large. */
  lead?: string;
  /** Where the pace comes from. */
  line: string;
}

/** `range`: the easy pace from the test. Undefined without a test and without enough runs. */
export function easyAim(range: PaceRange | undefined, measured: MeasuredEasy | undefined, hr: HeartRateSettings | undefined): EasyAim | undefined {
  if (measured) return { line: text.aim.measured(measured.runs) };
  if (!range) return undefined;
  const bpm = zoneBpm(2, hr);
  return bpm ? { lead: text.range(`${bpm[0]}`, `${bpm[1]}`), line: text.aim.estimate(paceRangeText(range)) } : { line: text.aim.fromTest };
}
