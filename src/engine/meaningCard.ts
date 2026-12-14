// ASCEND: de kaart Wat het betekent, één opbouw voor het moment na een training en het logblad (I-34 stap 3,
// docs/visie/Ontwerp Na een loop één moment.md, hoofdstuk 2). Rekent niets nieuws: zet wat completionSummary
// (feiten, regels doel, week en benen), afterRunMoment (test, Telt mee voor, advies) en runInsight
// (Beter en Let op) al zeggen in één lijst van rijen, in één volgorde, hoogstens vijf.
//
// Op het moment staan alle rijen. In het logblad (place 'sheet') valt de regel week weg, want die gaat over vandaag;
// de regel benen alleen als de training van vandaag is (hij zegt hoe je benen morgen zijn); geen rijen van wat je test
// betekent (het testoordeel staat in het blad zelf) en geen advies (dat staat op Vandaag).
// Historie blijft zoals hij is: dit leest alleen.

import type { SessionLog } from '../models/training';
import type { CompletionFacts, CompletionLine, CompletionSummary } from './completionSummary';
import type { AfterRunMoment } from './afterRunMoment';
import { insightRows, type InsightRow, type RunInsight } from './runInsight';
import { resolveRunInsight, type RunInsightSettings } from './runInsightSettings';
import { logSport } from './sports';

export const MEANING_MAX_ROWS = 5;
// Hoe lang het loopinzicht mag lezen voor de kaart opgeeft.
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
  // De plek van twee rijen voor het loopinzicht dat nog leest, of één regel als het niet lukte.
  | { kind: 'reading' }
  | { kind: 'insightFailed' }
  | { kind: 'counted'; text: string }
  | { kind: 'advice'; id: string };

export interface MeaningCard {
  facts: CompletionFacts;
  rows: MeaningRow[];
  // Wat niet te vergelijken was, voor de kleine regel onder het blad Waarom.
  notCompared: string[];
}

export interface MeaningCardInput {
  place: 'moment' | 'sheet';
  summary: CompletionSummary;
  moment: AfterRunMoment;
  insight: RunInsight | undefined;
  phase: InsightPhase;
  // Alleen voor een loop of tocht waar het loopinzicht iets over kan zeggen (readsInsight).
  expectsInsight: boolean;
  log: SessionLog | undefined;
  today: string;
}

// Leest het loopinzicht bij dit log iets: de schakelaar staat aan en er zijn gegevens van het horloge.
export function readsInsight(log: SessionLog | undefined, detailsOn: boolean): boolean {
  return !!log && detailsOn && !!log.detail;
}

// De knop Run in detail: een loop met horlogegegevens, schakelaar en keuze staan aan (dezelfde regel als in het logblad).
export function runDetailAvailable(log: SessionLog | undefined, detailsOn: boolean, settings: RunInsightSettings | undefined): boolean {
  return !!log && detailsOn && resolveRunInsight(settings).detail.show && logSport(log) === 'running' && (!!log.runDetail || !!log.externalId);
}

// Welke fase het loopinzicht heeft: nog lezen, klaar, of niet gelukt (fout of tijdsgrens).
export function insightPhase(state: { ready: boolean; failed: boolean; timedOut: boolean }): InsightPhase {
  if (state.failed) return 'failed';
  if (state.ready) return 'ready';
  return state.timedOut ? 'failed' : 'loading';
}

// Welke rij het eerst sneuvelt als er meer dan vijf zijn: advies, benen, week, wat je test betekent, Telt mee voor.
// Het doel, het testoordeel en wat de loop zelf zegt blijven staan.
const DROP_ORDER: ((r: MeaningRow) => boolean)[] = [
  (r) => r.kind === 'advice',
  (r) => r.kind === 'line' && r.id === 'legs',
  (r) => r.kind === 'line' && r.id === 'week',
  (r) => r.kind === 'testRow',
  (r) => r.kind === 'counted',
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
    // Bij een test vervangen de rijen van wat je test betekent de regel doel.
    if (line.id === 'goal' && isMoment && moment.meaning) continue;
    rows.push({ kind: 'line', id: line.id, text: line.text, note: line.note });
  }

  if (isMoment && moment.meaning) {
    rows.push({ kind: 'test', headline: moment.meaning.gap ? `${moment.meaning.headline} ${moment.meaning.gap}` : moment.meaning.headline, note: moment.meaning.note });
    for (const r of moment.meaning.rows) rows.push({ kind: 'testRow', label: r.label, value: r.value, hint: r.hint });
  }

  // Het loopinzicht hoort bij de kaart: Beter en Let op staan na de regels, voor Telt mee voor.
  const notCompared = (insight?.notCompared ?? []).map((n) => n.text);
  if (input.expectsInsight && phase === 'loading') rows.push({ kind: 'reading' });
  else if (input.expectsInsight && phase === 'failed') rows.push({ kind: 'insightFailed' });
  else if (insight) {
    const shown = insightRows(insight);
    for (const row of shown) rows.push({ kind: 'insight', row });
    if (shown.length === 0 && insight.note) rows.push({ kind: 'insightNote', text: insight.note });
  }

  if (moment.counted) rows.push({ kind: 'counted', text: moment.counted });
  if (isMoment) for (const id of moment.adviceIds) rows.push({ kind: 'advice', id });

  return { facts: summary.facts, rows: capRows(rows), notCompared };
}
