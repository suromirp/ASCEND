// The shapes of the lines after a run or trek.

import type { SessionLog, SessionTemplate } from '../../../models/training';
import type { Program } from '../../../models/program';
import type { TrendPoint } from '../../goals/readiness';
import type { HeartRateSettings } from '../../body/heartRateZones';
import type { LegFatigueInputs } from '../../body/legFatigue';
import type { RunInsightSettings } from '../runInsightSettings';
import type { InsightTopic, NotComparable } from '../runComparison';

export type InsightTone = 'better' | 'watch' | 'fact';

export interface InsightLine {
  topic: InsightTopic;
  tone: InsightTone;
  /** The word on the sheet and the small heading in the card. */
  word: 'Beter' | 'Let op' | 'Bergaf';
  /** "Efficiëntie", "Lange dagen", "Bergop", "Bergaf", "Pas en vorm". */
  title: string;
  /** One or two Dutch sentences, no dashes. */
  text: string;
  /** Signed, in `unit`; positive = better. */
  change: number;
  unit: 'sPerKm' | 'pctPoints' | 'pct' | 'bpm' | 'ms';
  /** Change divided by the noise of this measure; positive = better. */
  strength: number;
  /** Today, the median of the earlier ones and the difference, as text. */
  figures: { today: string; middle: string; difference: string; todayLabel: string; middleLabel: string };
  /** Earlier ones as dots, oldest first, this one last. Higher = better. */
  series: (TrendPoint & { current?: boolean })[];
  /** How to read a value: pace as m:ss, percent or metres per hour. */
  seriesFormat: 'pace' | 'percent' | 'metresPerHour' | 'ms';
  /** "Hoe sterk is dit?" and "Wat het kan betekenen". */
  strengthText: string;
  meaning: string;
  basis: { logIds: string[]; criteria: string[]; notes: string[] };
}

/** What the sheet "Waarom" needs; fits an InsightLine and a trend row on Je stand. */
export type SheetModel = Pick<InsightLine, 'topic' | 'title' | 'figures' | 'series' | 'seriesFormat' | 'strengthText' | 'meaning' | 'basis'> & { word: string };

export interface RunInsight {
  better?: InsightLine;
  watch?: InsightLine;
  /** A fact that fills a free place (descending). */
  fact?: InsightLine;
  /** "Gelijk aan je laatste loopjes", "Niet te vergelijken ..." or that the weather played a part. */
  note?: string;
  /** The line a test, race, tempo run or interval training gets on the spread of its pace; it takes the place
   * of "Let op". */
  pacing?: string;
  /** Per topic, for the small line under the sheet. */
  notCompared?: { topic: InsightTopic; reason: NotComparable; text: string }[];
}

/** A line with its sheet "Waarom", or the pace sentence, which has none. */
export type InsightRow = { kind: 'line'; line: InsightLine } | { kind: 'pacing'; word: string; text: string };

/** At most two. The pace line goes in place of and before "Let op"; "Beter" stays first; a fact only fills
 * a free place. */
export function insightRows(insight: RunInsight): InsightRow[] {
  const rows: InsightRow[] = [];
  if (insight.better) rows.push({ kind: 'line', line: insight.better });
  if (insight.pacing) rows.push({ kind: 'pacing', word: 'Verdeling', text: insight.pacing });
  else if (insight.watch) rows.push({ kind: 'line', line: insight.watch });
  if (rows.length < 2 && insight.fact) rows.push({ kind: 'line', line: insight.fact });
  return rows.slice(0, 2);
}

/** What was shown after earlier trainings, for the brake. */
export interface ShownInsight {
  logId: string;
  topic: InsightTopic;
  tone: InsightTone;
  date: string;
  strength: number;
}

export interface RunInsightInput {
  log: SessionLog;
  logs: SessionLog[];
  templates: SessionTemplate[];
  program: Program | null | undefined;
  hr: HeartRateSettings | undefined;
  legs: LegFatigueInputs;
  settings: RunInsightSettings | undefined;
  /** Switch "Details van loopjes en tochten": off means not shown and not counted. */
  detailsOn: boolean;
  shown?: ShownInsight[];
  /** Trainings set to "Niet meetellen voor hartslag": never a comparison. */
  excludedLogIds?: ReadonlySet<string>;
  today: string;
}
