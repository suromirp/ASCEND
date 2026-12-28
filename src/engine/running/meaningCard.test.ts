import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../models/training';
import type { CompletionSummary } from '../history/completionSummary';
import type { AfterRunMoment } from './afterRunMoment';
import type { InsightLine, RunInsight } from './insight/insightModel';
import { besideDoneScreen, capRows, insightPhase, meaningCard, readsInsight, runDetailAvailable, shownLinesOf, type MeaningCardInput, type MeaningRow } from './meaningCard';

// Made up data.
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

describe('meaningCard: the short test', () => {
  const withTest: AfterRunMoment = { ...moment, shortTest: { headline: 'Je test begon in minuut 1. Loop eerst 10 minuten in.', note: '' } };
  it('is one row on the moment, not on the log sheet', () => {
    expect(kinds(meaningCard({ ...base, moment: withTest }).rows)).toContain('shortTest');
    expect(kinds(meaningCard({ ...base, place: 'sheet', moment: withTest }).rows)).not.toContain('shortTest');
  });
  it('is the last to go with more than five rows', () => {
    const rows = capRows([
      { kind: 'line', id: 'goal', text: 'a' }, { kind: 'shortTest', headline: 'x', note: '' }, { kind: 'counted', text: 'c' },
      { kind: 'insight', row: { kind: 'pacing', word: 'w', text: 't' } as never }, { kind: 'insight', row: { kind: 'pacing', word: 'w', text: 't' } as never }, { kind: 'line', id: 'week', text: 'w' },
    ]);
    expect(rows.map((r) => r.kind)).toEqual(['line', 'shortTest', 'counted', 'insight', 'insight']);
  });
});

describe('meaningCard: one card for the moment and the log sheet', () => {
  it('puts on the moment the week lines, Beter and Let op and Telt mee voor in one card, at most five', () => {
    const card = meaningCard(base);
    expect(kinds(card.rows)).toEqual(['line:goal', 'line:week', 'insight', 'insight', 'counted']);
    expect(card.rows.length).toBeLessThanOrEqual(5);
    expect(card.facts.main).toEqual(['50 min', '8,0 km']);
  });

  it('on the log sheet leaves out the line week, and legs for an old training', () => {
    const old = meaningCard({ ...base, place: 'sheet', log: run({ completedDate: '2026-11-20' }) });
    expect(kinds(old.rows)).toEqual(['line:goal', 'insight', 'insight', 'counted']);
    const today = meaningCard({ ...base, place: 'sheet' });
    expect(kinds(today.rows)).toEqual(['line:goal', 'line:legs', 'insight', 'insight', 'counted']);
  });

  it('keeps the place of the run insight free while it reads, and says one line if it failed', () => {
    expect(kinds(meaningCard({ ...base, insight: undefined, phase: 'loading' }).rows)).toContain('reading');
    const failed = meaningCard({ ...base, insight: undefined, phase: 'failed' });
    expect(failed.rows.filter((r) => r.kind === 'insightFailed')).toHaveLength(1);
    expect(kinds(failed.rows)).not.toContain('reading');
  });

  it('shows no reading row for a training about which the run insight says nothing', () => {
    const card = meaningCard({ ...base, expectsInsight: false, insight: undefined, phase: 'loading' });
    expect(kinds(card.rows)).not.toContain('reading');
    expect(kinds(card.rows)).not.toContain('insightFailed');
  });

  it('says the one sentence if there are no rows but there is a reason', () => {
    const card = meaningCard({ ...base, insight: { note: 'Gelijk aan je laatste loopjes.' } });
    expect(card.rows.find((r) => r.kind === 'insightNote')).toBeTruthy();
  });

  it('gives an empty card if there is nothing to say', () => {
    const card = meaningCard({ ...base, summary: { ...summary, lines: [] }, moment: { adviceIds: [] }, insight: undefined, expectsInsight: false });
    expect(card.rows).toEqual([]);
  });

  it('replaces the goal with the rows of what your test means, and caps at five', () => {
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

  it('cuts the advice first, then legs and week, and leaves Beter and Let op', () => {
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

  it('passes the texts of what could not be compared on to the sheet Waarom', () => {
    const card = meaningCard({ ...base, insight: { ...insight, notCompared: [{ topic: 'efficiency', reason: { code: 'windy' }, text: 'het woei veel' }] } as RunInsight });
    expect(card.notCompared).toEqual(['het woei veel']);
  });
});

describe('what counts as shown for the brake', () => {
  it('every line of the card, and on a screen that shows only "Beter" that line alone', () => {
    expect(shownLinesOf(insight, false).map((l) => l.topic)).toEqual(['efficiency', 'drift']);
    expect(shownLinesOf(insight, true).map((l) => l.topic)).toEqual(['efficiency']);
    expect(shownLinesOf({ watch: line('drift', 'Let op') }, true)).toEqual([]);
  });
});

describe('insightPhase: loading, done or failed', () => {
  it('reads until it is done or the time limit comes, an error always wins', () => {
    expect(insightPhase({ ready: false, failed: false, timedOut: false })).toBe('loading');
    expect(insightPhase({ ready: true, failed: false, timedOut: false })).toBe('ready');
    expect(insightPhase({ ready: false, failed: false, timedOut: true })).toBe('failed');
    expect(insightPhase({ ready: true, failed: false, timedOut: true })).toBe('ready');
    expect(insightPhase({ ready: true, failed: true, timedOut: false })).toBe('failed');
  });
});

describe('readsInsight and runDetailAvailable', () => {
  it('asks to read only with the switch on and watch data in the log', () => {
    expect(readsInsight(run({ detail: {} as never }), true)).toBe(true);
    expect(readsInsight(run({ detail: {} as never }), false)).toBe(false);
    expect(readsInsight(run(), true)).toBe(false);
    expect(readsInsight(undefined, true)).toBe(false);
  });

  it('offers Run in detail only for a run with watch data', () => {
    const watchRun = run({ externalId: 'x1' } as Partial<SessionLog>);
    expect(runDetailAvailable(watchRun, true, undefined)).toBe(true);
    expect(runDetailAvailable(watchRun, false, undefined)).toBe(false);
    expect(runDetailAvailable(run(), true, undefined)).toBe(false);
    expect(runDetailAvailable(run({ type: 'strength', externalId: 'x1' } as Partial<SessionLog>), true, undefined)).toBe(false);
  });
});

describe('beside the screen after a training', () => {
  it('keeps only the lines of the run insight that the screen does not say', () => {
    const line = (tone: InsightLine['tone']) => ({ kind: 'insight' as const, row: { kind: 'line' as const, line: { tone, topic: 'climb' } as unknown as InsightLine } });
    const rows: MeaningRow[] = [
      { kind: 'line', id: 'goal', text: 'Dit bouwt aan iets.' }, line('better'), line('watch'),
      { kind: 'insightNote', text: 'Niet te vergelijken.' }, { kind: 'counted', text: 'Algemene conditie' },
    ];
    expect(besideDoneScreen({ facts: { main: [], extra: [] } as never, rows, notCompared: ['Niet te vergelijken.'] })).toMatchObject({ rows: [line('watch')], notCompared: [] });
  });
});
