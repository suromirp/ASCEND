// The card "Wat het betekent", one build for the moment after a training and the log sheet: rows from
// completionSummary, afterRunMoment and runInsight, in one order, at most five. The log sheet drops the week
// row, the legs row on other days than today, the test rows and the advice. Reads only.

import type { SessionLog } from '../../models/training';
import type { CompletionFacts, CompletionLine, CompletionSummary } from '../history/completionSummary';
import type { AfterRunMoment } from './afterRunMoment';
import { insightRows, type InsightLine, type InsightRow, type RunInsight } from './insight/insightModel';
import { resolveRunInsight, type RunInsightSettings } from './runInsightSettings';
import { logSport } from '../history/sports';

const MEANING_MAX_ROWS = 5;
/** How long the run insight may read before the card gives up. */
export const INSIGHT_LIMIT_MS = 8000;
export const READING_TEXT = 'Je loop wordt gelezen.';
export const INSIGHT_FAILED_TEXT = 'Vergelijken lukte nu niet. Je ziet het later in je logboek.';

export type InsightPhase = 'loading' | 'ready' | 'failed';

export type MeaningRow =
  | { kind: 'line'; id: CompletionLine['id']; text: string; note?: string }
  | { kind: 'test'; headline: string; note: string }
  | { kind: 'testRow'; label: string; value: string; hint: string }
  | { kind: 'insight'; row: InsightRow }
  | { kind: 'insightNote'; text: string }
  // Two rows for an insight still being read, or one line when it failed.
  | { kind: 'reading' }
  | { kind: 'insightFailed' }
  | { kind: 'shortTest'; headline: string; note: string }
  | { kind: 'counted'; text: string }
  | { kind: 'advice'; id: string };

export interface MeaningCard {
  facts: CompletionFacts;
  rows: MeaningRow[];
  /** What could not be compared, for the small line under the sheet "Waarom". */
  notCompared: string[];
}

export interface MeaningCardInput {
  place: 'moment' | 'sheet';
  summary: CompletionSummary;
  moment: AfterRunMoment;
  insight: RunInsight | undefined;
  phase: InsightPhase;
  /** Only for a run or hike the insight can say something about. */
  expectsInsight: boolean;
  log: SessionLog | undefined;
  today: string;
}

/** True when the switch is on and there is watch data. */
export function readsInsight(log: SessionLog | undefined, detailsOn: boolean): boolean {
  return !!log && detailsOn && !!log.detail;
}

/** Button "Run in detail": the same rule as in the log sheet. */
export function runDetailAvailable(log: SessionLog | undefined, detailsOn: boolean, settings: RunInsightSettings | undefined): boolean {
  return !!log && detailsOn && resolveRunInsight(settings).detail.show && logSport(log) === 'running' && (!!log.runDetail || !!log.externalId);
}

/** The lines that count as shown for the brake. A screen that shows only "Beter" has not shown the others. */
export function shownLinesOf(insight: RunInsight, onlyBetter: boolean): InsightLine[] {
  return insightRows(insight).flatMap((r) => (r.kind === 'line' && (!onlyBetter || r.line === insight.better) ? [r.line] : []));
}

/** Still reading, done, or failed (error or time limit). */
export function insightPhase(state: { ready: boolean; failed: boolean; timedOut: boolean }): InsightPhase {
  if (state.failed) return 'failed';
  if (state.ready) return 'ready';
  return state.timedOut ? 'failed' : 'loading';
}

// Which row goes first when there are more than five. Goal, test verdict and the run itself stay.
const DROP_ORDER: ((r: MeaningRow) => boolean)[] = [
  (r) => r.kind === 'advice',
  (r) => r.kind === 'line' && r.id === 'legs',
  (r) => r.kind === 'line' && r.id === 'week',
  (r) => r.kind === 'testRow',
  (r) => r.kind === 'counted',
  (r) => r.kind === 'shortTest',
];

export function capRows(rows: MeaningRow[], max = MEANING_MAX_ROWS): MeaningRow[] {
  const out = [...rows];
  for (const matches of DROP_ORDER) {
    while (out.length > max) {
      const at = out.map(matches).lastIndexOf(true);
      if (at < 0) break;
      out.splice(at, 1);
    }
  }
  return out;
}

export function meaningCard(input: MeaningCardInput): MeaningCard {
  const { place, summary, moment, insight, phase, log, today } = input;
  const rows: MeaningRow[] = [];
  const isMoment = place === 'moment';

  for (const line of summary.lines) {
    if (line.id === 'week' && !isMoment) continue;
    if (line.id === 'legs' && !isMoment && log?.completedDate !== today) continue;
    // With a test, the test rows replace the goal row.
    if (line.id === 'goal' && isMoment && moment.meaning) continue;
    rows.push({ kind: 'line', id: line.id, text: line.text, note: line.note });
  }

  if (isMoment && moment.meaning) {
    rows.push({ kind: 'test', headline: moment.meaning.gap ? `${moment.meaning.headline} ${moment.meaning.gap}` : moment.meaning.headline, note: moment.meaning.note });
    for (const r of moment.meaning.rows) rows.push({ kind: 'testRow', label: r.label, value: r.value, hint: r.hint });
  }

  // "Beter" and "Let op" come after the lines, before "Telt mee voor".
  const notCompared = (insight?.notCompared ?? []).map((n) => n.text);
  if (input.expectsInsight && phase === 'loading') rows.push({ kind: 'reading' });
  else if (input.expectsInsight && phase === 'failed') rows.push({ kind: 'insightFailed' });
  else if (insight) {
    const shown = insightRows(insight);
    for (const row of shown) rows.push({ kind: 'insight', row });
    if (shown.length === 0 && insight.note) rows.push({ kind: 'insightNote', text: insight.note });
  }

  if (isMoment && moment.shortTest) rows.push({ kind: 'shortTest', ...moment.shortTest });
  if (moment.counted) rows.push({ kind: 'counted', text: moment.counted });
  if (isMoment) for (const id of moment.adviceIds) rows.push({ kind: 'advice', id });

  return { facts: summary.facts, rows: capRows(rows), notCompared };
}

/** Beside the screen after a training, the log sheet keeps only what that screen does not say: the lines of the run
 * insight other than "Beter", without the note about what could not be compared. */
export function besideDoneScreen(card: MeaningCard): MeaningCard {
  return { facts: card.facts, rows: card.rows.filter((r) => r.kind === 'insight' && !(r.row.kind === 'line' && r.row.line.tone === 'better')), notCompared: [] };
}
