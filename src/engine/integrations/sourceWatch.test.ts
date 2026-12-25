import { describe, expect, it } from 'vitest';
import { silenceKey, sourceSilence, type SourceWatchInput } from './sourceWatch';
import { addDays } from '../../utils/dates';
import type { SessionLog } from '../../models/training';

// Made-up days.
const today = '2026-10-31';
const days = (from: string, to: string): string[] => {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};
const run = (date: string, extra: Partial<Pick<SessionLog, 'type' | 'externalId' | 'source'>> = {}) => ({ completedDate: date, type: 'cardio' as SessionLog['type'], source: 'manual' as SessionLog['source'], ...extra });

const base = (over: Partial<SourceWatchInput> = {}): SourceWatchInput => ({
  today,
  linked: true,
  fetchedAt: '2026-10-31T07:10:00.000Z',
  activitiesOn: true,
  morningsOn: true,
  activityDays: ['2026-10-25', '2026-10-29'],
  morningDays: days('2026-10-01', '2026-10-31'),
  logs: [],
  ...over,
});

describe('bronbewaking', () => {
  it('says nothing if everything just comes in', () => {
    expect(sourceSilence(base())).toBeUndefined();
  });

  it('sees that the mornings stop, with the first day without', () => {
    const s = sourceSilence(base({ morningDays: days('2026-10-01', '2026-10-28'), activityDays: ['2026-10-30'] }));
    expect(s?.kind).toBe('mornings');
    expect(s?.since).toBe('2026-10-29');
    expect(s?.text).toBe('Sinds 29 oktober komen er geen ochtendgetallen van je horloge meer binnen, terwijl de koppeling met intervals.icu werkt.');
  });

  it('two days without a morning is not yet silence', () => {
    expect(sourceSilence(base({ morningDays: days('2026-10-01', '2026-10-29') }))).toBeUndefined();
  });

  it('three days without training is just rest, unless you did train', () => {
    const quiet = base({ activityDays: ['2026-10-26'] });
    expect(sourceSilence(quiet)).toBeUndefined();
    const s = sourceSilence({ ...quiet, logs: [run('2026-10-29')] });
    expect(s?.kind).toBe('activities');
    expect(s?.since).toBe('2026-10-27');
    expect(s?.text).toContain('komt er geen training van je horloge meer binnen, terwijl je wel trainde');
  });

  it('strength and what came from the watch itself do not count as proof that you trained', () => {
    const quiet = base({ activityDays: ['2026-10-26'] });
    expect(sourceSilence({ ...quiet, logs: [run('2026-10-29', { type: 'strength' })] })).toBeUndefined();
    expect(sourceSilence({ ...quiet, logs: [run('2026-10-29', { externalId: 'intervals.icu:i9' })] })).toBeUndefined();
    expect(sourceSilence({ ...quiet, logs: [run('2026-10-29', { source: 'macrofactor' })] })).toBeUndefined();
  });

  it('without mornings it asks for two trainings filled in yourself', () => {
    const noMornings = base({ morningsOn: false, activityDays: ['2026-10-26'] });
    expect(sourceSilence({ ...noMornings, logs: [run('2026-10-28')] })).toBeUndefined();
    expect(sourceSilence({ ...noMornings, logs: [run('2026-10-28'), run('2026-10-30')] })?.kind).toBe('activities');
  });

  it('if everything falls silent, it is one sentence from the earliest day', () => {
    const s = sourceSilence(base({ morningDays: days('2026-10-01', '2026-10-27'), activityDays: ['2026-10-25'], logs: [run('2026-10-29'), run('2026-10-30')] }));
    expect(s?.kind).toBe('both');
    expect(s?.since).toBe('2026-10-26');
    expect(s?.text).toBe('Sinds 26 oktober komt er niets meer van je horloge binnen, terwijl de koppeling met intervals.icu werkt.');
  });

  it('stays silent if the connection itself does not work or nothing ever came', () => {
    const silent = { morningDays: days('2026-10-01', '2026-10-20') };
    expect(sourceSilence(base({ ...silent, linked: false }))).toBeUndefined();
    expect(sourceSilence(base({ ...silent, fetchedAt: undefined }))).toBeUndefined();
    expect(sourceSilence(base({ ...silent, fetchedAt: '2026-10-28T07:00:00.000Z' }))).toBeUndefined();
    expect(sourceSilence(base({ morningDays: [], activityDays: [] }))).toBeUndefined();
    expect(sourceSilence(base({ ...silent, morningsOn: false }))).toBeUndefined();
  });

  it('has a key per silence, so that Begrepen hides only this one', () => {
    const s = sourceSilence(base({ morningDays: days('2026-10-01', '2026-10-27') }))!;
    expect(silenceKey(s)).toBe('mornings:2026-10-28');
  });
});
