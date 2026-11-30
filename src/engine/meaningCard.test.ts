import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../models/training';
import type { CompletionSummary } from './completionSummary';
import type { AfterRunMoment } from './afterRunMoment';
import type { InsightLine, RunInsight } from './runInsight';
import { capRows, insightPhase, meaningCard, readsInsight, runDetailAvailable, type MeaningCardInput, type MeaningRow } from './meaningCard';

// Nagemaakte gegevens.
const run = (overrides: Partial<SessionLog> = {}): SessionLog =>
  ({ id: 'r1', templateId: 'tpl_x', type: 'cardio', completedDate: '2026-11-30', completedAt: '2026-11-30T10:00:00.000Z', variant: 'full', durationMinutes: 50, source: 'garmin', ...overrides }) as SessionLog;

const summary: CompletionSummary = {
  title: 'Rustige duurloop',
  facts: { main: ['50 min', '8,0 km'], extra: [], fromWatch: true },
  lines: [
    { id: 'goal', text: 'Dit bracht je dichter bij je halve marathon.' },
    { id: 'week', text: 'Nog twee te gaan deze week.' },
    { id: 'legs', text: 'Morgen rust.' },
  ],
  count: 1,
};
const moment: AfterRunMoment = { counted: 'Duurloop: 8 km', adviceIds: [] };
const line = (topic: string, word: string): InsightLine => ({ topic, tone: 'better', word, text: `${word} dan eerder.`, title: topic }) as unknown as InsightLine;
const insight: RunInsight = { better: line('efficiency', 'Beter'), watch: line('drift', 'Let op') };

const base: MeaningCardInput = { place: 'moment', summary, moment, insight, phase: 'ready', expectsInsight: true, log: run(), today: '2026-11-30' };
const kinds = (rows: MeaningRow[]) => rows.map((r) => (r.kind === 'line' ? `line:${r.id}` : r.kind));

describe('meaningCard: één kaart voor het moment en het logblad', () => {
  it('zet op het moment de regels, Beter en Let op en Telt mee voor in één kaart, hoogstens vijf', () => {
    const card = meaningCard(base);
    expect(kinds(card.rows)).toEqual(['line:goal', 'line:week', 'insight', 'insight', 'counted']);
    expect(card.rows.length).toBeLessThanOrEqual(5);
    expect(card.facts.main).toEqual(['50 min', '8,0 km']);
  });

  it('laat in het logblad de regel week weg, en benen bij een oude training', () => {
    const old = meaningCard({ ...base, place: 'sheet', log: run({ completedDate: '2026-11-20' }) });
    expect(kinds(old.rows)).toEqual(['line:goal', 'insight', 'insight', 'counted']);
    const today = meaningCard({ ...base, place: 'sheet' });
    expect(kinds(today.rows)).toEqual(['line:goal', 'line:legs', 'insight', 'insight', 'counted']);
  });

  it('houdt de plek van het loopinzicht vrij zolang het leest, en zegt één regel als het niet lukte', () => {
    expect(kinds(meaningCard({ ...base, insight: undefined, phase: 'loading' }).rows)).toContain('reading');
    const failed = meaningCard({ ...base, insight: undefined, phase: 'failed' });
    expect(failed.rows.filter((r) => r.kind === 'insightFailed')).toHaveLength(1);
    expect(kinds(failed.rows)).not.toContain('reading');
  });

  it('toont geen leesrij bij een training waar het loopinzicht niets over zegt', () => {
    const card = meaningCard({ ...base, expectsInsight: false, insight: undefined, phase: 'loading' });
    expect(kinds(card.rows)).not.toContain('reading');
    expect(kinds(card.rows)).not.toContain('insightFailed');
  });

  it('zegt de ene zin als er geen rijen zijn maar wel een reden', () => {
    const card = meaningCard({ ...base, insight: { note: 'Gelijk aan je laatste loopjes.' } });
    expect(card.rows.find((r) => r.kind === 'insightNote')).toBeTruthy();
  });

  it('geeft een lege kaart als er niets te zeggen is', () => {
    const card = meaningCard({ ...base, summary: { ...summary, lines: [] }, moment: { adviceIds: [] }, insight: undefined, expectsInsight: false });
    expect(card.rows).toEqual([]);
  });

  it('vervangt het doel door de rijen van wat je test betekent, en kapt op vijf', () => {
    const test: AfterRunMoment = {
      meaning: { headline: 'Je test is gelezen.', note: 'n', rows: [1, 2, 3].map((i) => ({ label: `Rij ${i}`, value: `${i}`, hint: 'h' })) },
      counted: 'Tempo: 5:30',
      adviceIds: ['a'],
    };
    const card = meaningCard({ ...base, moment: test });
    expect(card.rows.length).toBe(5);
    expect(kinds(card.rows)).not.toContain('line:goal');
    expect(kinds(card.rows)).toContain('test');
    expect(kinds(card.rows).filter((k) => k === 'insight')).toHaveLength(2);
  });

  it('kapt eerst het advies, dan benen en week, en laat Beter en Let op staan', () => {
    const rows: MeaningRow[] = [
      { kind: 'line', id: 'goal', text: 'g' },
      { kind: 'line', id: 'week', text: 'w' },
      { kind: 'line', id: 'legs', text: 'l' },
      { kind: 'insight', row: { kind: 'pacing', word: 'Verdeling', text: 'x' } },
      { kind: 'insight', row: { kind: 'pacing', word: 'Verdeling', text: 'y' } },
      { kind: 'counted', text: 'c' },
      { kind: 'advice', id: 'a' },
    ];
    expect(kinds(capRows(rows))).toEqual(['line:goal', 'line:week', 'insight', 'insight', 'counted']);
    expect(kinds(capRows(rows, 4))).toEqual(['line:goal', 'insight', 'insight', 'counted']);
  });

  it('geeft de teksten van wat niet te vergelijken was door aan het blad Waarom', () => {
    const card = meaningCard({ ...base, insight: { ...insight, notCompared: [{ topic: 'efficiency', reason: { code: 'windy' }, text: 'het woei veel' }] } as RunInsight });
    expect(card.notCompared).toEqual(['het woei veel']);
  });
});

describe('insightPhase: laden, klaar of niet gelukt', () => {
  it('leest tot het klaar is of de tijdsgrens komt, een fout wint altijd', () => {
    expect(insightPhase({ ready: false, failed: false, timedOut: false })).toBe('loading');
    expect(insightPhase({ ready: true, failed: false, timedOut: false })).toBe('ready');
    expect(insightPhase({ ready: false, failed: false, timedOut: true })).toBe('failed');
    expect(insightPhase({ ready: true, failed: false, timedOut: true })).toBe('ready');
    expect(insightPhase({ ready: true, failed: true, timedOut: false })).toBe('failed');
  });
});

describe('readsInsight en runDetailAvailable', () => {
  it('vraagt om lezen alleen met de schakelaar aan en horlogegegevens in het log', () => {
    expect(readsInsight(run({ detail: {} as never }), true)).toBe(true);
    expect(readsInsight(run({ detail: {} as never }), false)).toBe(false);
    expect(readsInsight(run(), true)).toBe(false);
    expect(readsInsight(undefined, true)).toBe(false);
  });

  it('biedt Run in detail alleen bij een loop met horlogegegevens', () => {
    const watchRun = run({ externalId: 'x1' } as Partial<SessionLog>);
    expect(runDetailAvailable(watchRun, true, undefined)).toBe(true);
    expect(runDetailAvailable(watchRun, false, undefined)).toBe(false);
    expect(runDetailAvailable(run(), true, undefined)).toBe(false);
    expect(runDetailAvailable(run({ type: 'strength', externalId: 'x1' } as Partial<SessionLog>), true, undefined)).toBe(false);
  });
});
