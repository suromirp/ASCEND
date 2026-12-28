// The tile "Je wordt beter", from the one line of the run insight that says so. Only reads that line.

import type { InsightLine } from '../../running/insight/insightModel';
import { doneText as text } from '../../../text/doneScreen';
import { formatNumberNL } from '../../../utils/number';
import { paceText } from '../completionSummary';
import type { Point } from './doneModel';

export interface DoneBetter {
  headline: string;
  note: string;
  /** 0 to 1, oldest first, this training last, with what the two numbers are. Absent with fewer than three. */
  dots?: { points: Point[]; first: string; last: string; caption?: string };
}

// From this much faster a climb is called faster; under it the line is about the heart rate.
const FASTER_CLIMB_SHARE = 0.05;

const READ: Record<InsightLine['seriesFormat'], (v: number) => string> = {
  pace: (v) => paceText(-v),
  percent: (v) => `${formatNumberNL(-v, 1)}%`,
  metresPerHour: (v) => formatNumberNL(v, 0),
  ms: (v) => formatNumberNL(-v, 0),
};

const CAPTION: Partial<Record<InsightLine['seriesFormat'], string>> = { pace: text.better.paceAtHeart, percent: text.better.rise, metresPerHour: text.better.climbSpeed };

function headlineOf(line: InsightLine): string {
  const t = text.better;
  if (line.topic === 'efficiency') return t.faster(Math.round(line.change));
  if (line.topic !== 'climb') return t.steadier;
  const today = line.series.at(-1)?.value ?? 0;
  return line.change > (today - line.change) * FASTER_CLIMB_SHARE ? t.climb : t.calmClimb;
}

export function doneBetter(line: InsightLine | undefined): DoneBetter | undefined {
  if (!line) return undefined;
  const values = line.series.map((p) => p.value);
  const low = Math.min(...values);
  const room = Math.max(...values) - low || 1;
  const read = READ[line.seriesFormat];
  return {
    headline: headlineOf(line),
    note: line.topic === 'efficiency' ? text.better.fasterNote : line.text,
    ...(values.length >= 3 ? { dots: { points: values.map((v, i): Point => [i / (values.length - 1), (v - low) / room]), first: read(values[0]), last: read(values[values.length - 1]), ...(CAPTION[line.seriesFormat] ? { caption: CAPTION[line.seriesFormat] } : {}) } } : {}),
  };
}
