import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { SessionLog, SessionTemplate } from '../../models/training';
import type { ExternalActivity } from './activityImport/externalActivity';
import {
  DEFAULT_OLD_RUNS_MONTHS,
  isSameRun,
  mayUndoOldRun,
  missingDetails,
  oldRunDetailLine,
  oldRunDraft,
  oldRunEditPrint,
  oldRunsAddedLine,
  oldRunsLastLine,
  oldRunsPreviewLine,
  oldRunsReasonsLine,
  oldRunsRange,
  oldRunsUndoLine,
  planOldRuns,
  resolveOldRunsMonths,
} from './oldRunsImport';

// Made-up runs and logs.
const templates: SessionTemplate[] = buildDefaultProgramData().templates;

function run(extra: Partial<ExternalActivity> = {}): ExternalActivity {
  return {
    externalId: 'test:i100',
    source: 'garmin',
    start: '2026-06-10T07:00:00',
    kind: 'run',
    durationSec: 40 * 60,
    distanceM: 6500,
    avgHeartRate: 140,
    treadmill: false,
    ...extra,
  };
}

function log(extra: Partial<SessionLog> = {}): SessionLog {
  return {
    id: 'log_a', templateId: 'tpl_easy_run', type: 'cardio', completedDate: '2026-06-10', completedAt: '2026-06-10T20:00:00.000Z',
    variant: 'full', durationMinutes: 40, source: 'manual', ...extra,
  };
}

const range = { from: '2025-12-07', to: '2026-11-29' };
// As storage/history/activityDetail.ts#wantsDetail: only a run with a heart rate series.
const wants = (a: ExternalActivity) => a.kind === 'run' && (a.streamsAvailable ?? []).includes('heartRate');
const plan = (activities: ExternalActivity[], logs: SessionLog[] = [], extra: { dismissed?: string[] } = {}) =>
  planOldRuns({ activities, logs, templates, ...range, ...extra, fit: { kindCheck: true }, wantsDetail: wants });

describe('the period', () => {
  it('knows only 3, 6, 12 and 24 months; otherwise the advice of a year', () => {
    expect(resolveOldRunsMonths(6)).toBe(6);
    expect(resolveOldRunsMonths(24)).toBe(24);
    expect(resolveOldRunsMonths(5)).toBe(DEFAULT_OLD_RUNS_MONTHS);
    expect(resolveOldRunsMonths('12')).toBe(12);
    expect(resolveOldRunsMonths(undefined)).toBe(12);
  });

  it('stops before the 7 days of the ordinary round', () => {
    expect(oldRunsRange('2026-12-07', 12)).toEqual({ from: '2025-12-07', to: '2026-11-29' });
  });

  it('leaves out runs outside the range, the boundary days count', () => {
    const p = plan([
      run({ externalId: 'test:i1', start: '2025-12-06T07:00:00' }),
      run({ externalId: 'test:i2', start: '2025-12-07T07:00:00' }),
      run({ externalId: 'test:i3', start: '2026-11-29T07:00:00' }),
      run({ externalId: 'test:i4', start: '2026-11-30T07:00:00' }),
    ]);
    expect(p.add.map((x) => x.activity.externalId)).toEqual(['test:i2', 'test:i3']);
  });
});

describe('only running', () => {
  it('leaves out cycling, walking and an own sport', () => {
    const p = plan([
      run({ externalId: 'test:r' }),
      run({ externalId: 'test:b', kind: 'ride', start: '2026-06-11T07:00:00' }),
      run({ externalId: 'test:h', kind: 'hike', start: '2026-06-12T07:00:00' }),
      run({ externalId: 'test:o', kind: 'other', countedSport: 'padel', start: '2026-06-13T07:00:00' }),
    ]);
    expect(p.add.map((x) => x.activity.externalId)).toEqual(['test:r']);
  });

  it('leaves out a run at walking pace', () => {
    const p = plan([run({ durationSec: 60 * 60, distanceM: 5000 })]);
    expect(p.add).toEqual([]);
  });

  it('puts an ordinary run on the easy run, without a planned training', () => {
    const p = plan([run()]);
    expect(p.add[0].template.id).toBe('tpl_easy_run');
    const draft = oldRunDraft(p.add[0]);
    expect(draft.plannedSessionId).toBeUndefined();
    expect(draft.externalId).toBe('test:i100');
    expect(draft.completedDate).toBe('2026-06-10');
  });

  it('takes the same run with the same id only once', () => {
    const p = plan([run(), run()]);
    expect(p.add).toHaveLength(1);
  });

  it('puts the oldest first', () => {
    const p = plan([run({ externalId: 'test:late', start: '2026-07-01T07:00:00' }), run({ externalId: 'test:early', start: '2026-05-01T07:00:00' })]);
    expect(p.add.map((x) => x.activity.externalId)).toEqual(['test:early', 'test:late']);
  });
});

describe('what is already there', () => {
  it('recognises the same source id', () => {
    expect(isSameRun(run(), log({ externalId: 'test:i100', source: 'garmin', completedAt: '2026-06-10T07:40:00' }))).toBe(true);
    const p = plan([run()], [log({ externalId: 'test:i100', source: 'garmin' })]);
    expect(p.add).toEqual([]);
    expect(p.already).toBe(1);
  });

  it('recognises the id from which a log once got its figures', () => {
    const l = log({ externalId: 'other:x', source: 'garmin', sourceSync: { externalId: 'test:i100' } as SessionLog['sourceSync'] });
    expect(isSameRun(run(), l)).toBe(true);
  });

  it('recognises the same moment from another source', () => {
    const l = log({ externalId: 'hc:abc', source: 'garmin', completedAt: new Date(new Date('2026-06-10T07:01:00').getTime() + 40 * 60_000).toISOString() });
    expect(isSameRun(run(), l)).toBe(true);
  });

  it('recognises a hand log on the same day with about the same distance', () => {
    const l = log({ durationMinutes: 50, cardioData: { distanceKm: 6.6 } as SessionLog['cardioData'] });
    expect(isSameRun(run(), l)).toBe(true);
    expect(plan([run()], [l]).add).toEqual([]);
  });

  it('sees a hand log with a very different distance as another run', () => {
    const l = log({ cardioData: { distanceKm: 12 } as SessionLog['cardioData'] });
    expect(isSameRun(run(), l)).toBe(false);
  });

  it('recognises a hand log without distance by the duration', () => {
    expect(isSameRun(run(), log({ durationMinutes: 42 }))).toBe(true);
    expect(isSameRun(run(), log({ durationMinutes: 90 }))).toBe(false);
  });

  it('sees a log with a source id that started more than an hour off as another run', () => {
    const end = new Date(new Date('2026-06-10T18:00:00').getTime() + 40 * 60_000).toISOString();
    const l = log({ externalId: 'test:i999', source: 'garmin', completedAt: end, cardioData: { distanceKm: 6.5 } as SessionLog['cardioData'] });
    expect(isSameRun(run(), l)).toBe(false);
    expect(plan([run()], [l]).add).toHaveLength(1);
  });

  it('compares a log from another source by day and distance, not by the hour', () => {
    // start_date_local has no time zone, so a log from another source can look hours off.
    const end = new Date(new Date('2026-06-10T13:00:00').getTime() + 40 * 60_000).toISOString();
    const l = log({ externalId: 'hc:abc', source: 'garmin', completedAt: end, cardioData: { distanceKm: 6.5 } as SessionLog['cardioData'] });
    expect(isSameRun(run(), l)).toBe(true);
    expect(plan([run()], [l]).add).toEqual([]);
  });

  it('ignores a log of another day or another sport', () => {
    expect(isSameRun(run(), log({ completedDate: '2026-06-11' }))).toBe(false);
    expect(isSameRun(run(), log({ templateId: 'tpl_upper_a', type: 'strength' }))).toBe(false);
  });

  it('leaves out what you earlier said Niet opslaan to', () => {
    const p = plan([run()], [], { dismissed: ['test:i100'] });
    expect(p.add).toEqual([]);
    expect(p.already).toBe(1);
  });

  it('takes the same run that is twice in the source only once', () => {
    const p = plan([run(), run({ externalId: 'test:i101', start: '2026-06-10T07:00:30' })]);
    expect(p.add).toHaveLength(1);
    expect(p.already).toBe(1);
  });
});

describe('details still missing', () => {
  const withStreams = (extra: Partial<ExternalActivity> = {}) => run({ streamsAvailable: ['heartRate'], ...extra });

  it('names a run with a log but without details', () => {
    const l = log({ externalId: 'test:i100', source: 'garmin' });
    expect(missingDetails([withStreams()], [l], wants).map((a) => a.externalId)).toEqual(['test:i100']);
    expect(plan([withStreams()], [l]).missingDetails).toHaveLength(1);
  });

  it('leaves out what already has details, earlier gave nothing, is shortened, has no series or no log', () => {
    const base = { externalId: 'test:i100', source: 'garmin' as const };
    expect(missingDetails([withStreams()], [log({ ...base, detail: {} as SessionLog['detail'] })], wants)).toEqual([]);
    expect(missingDetails([withStreams()], [log({ ...base, runDetailTried: '2026-06-11T08:00:00.000Z' })], wants)).toEqual([]);
    expect(missingDetails([withStreams()], [log({ ...base, trim: {} as SessionLog['trim'] })], wants)).toEqual([]);
    expect(missingDetails([run()], [log(base)], wants)).toEqual([]);
    expect(missingDetails([withStreams()], [], wants)).toEqual([]);
    // Only series the app does not ask for: not offered again at every "Zoeken".
    expect(missingDetails([run({ streamsAvailable: ['cadence'] })], [log(base)], wants)).toEqual([]);
  });
});

describe('undoing', () => {
  const added = log({ id: 'log_old', externalId: 'test:i100', source: 'garmin' });

  it('may remove a loose, unedited log, even if details were added later', () => {
    const print = oldRunEditPrint(added);
    expect(mayUndoOldRun(added, print)).toBe(true);
    expect(mayUndoOldRun({ ...added, detail: {} as SessionLog['detail'] }, print)).toBe(true);
  });

  it('leaves a linked or edited log', () => {
    const print = oldRunEditPrint(added);
    expect(mayUndoOldRun({ ...added, plannedSessionId: 'ps_1' }, print)).toBe(false);
    expect(mayUndoOldRun({ ...added, linkedLater: {} as SessionLog['linkedLater'] }, print)).toBe(false);
    expect(mayUndoOldRun({ ...added, rpe: 6 }, print)).toBe(false);
    expect(mayUndoOldRun({ ...added, notes: 'zwaar' }, print)).toBe(false);
    expect(mayUndoOldRun(added, undefined)).toBe(false);
  });

  it('says what is gone and what stayed', () => {
    expect(oldRunsUndoLine(3, 0)).toBe('3 lopen weer uit je logboek gehaald.');
    expect(oldRunsUndoLine(2, 1)).toBe('2 lopen weer uit je logboek gehaald. 1 blijft staan, want hij is intussen gekoppeld of veranderd.');
    expect(oldRunsUndoLine(0, 2)).toBe('Er is niets weggehaald. 2 blijven staan, want ze zijn intussen gekoppeld of veranderd.');
  });
});

describe('the sentences', () => {
  const dashes = /[–—]/;

  it('say what can be added and what was already there', () => {
    const p = plan([run(), run({ externalId: 'test:i2', start: '2026-08-01T07:00:00' })], [log({ externalId: 'test:i2', completedDate: '2026-08-01' })]);
    const line = oldRunsPreviewLine(p);
    expect(line).toContain('1 loop');
    expect(line).toContain('stond er al in');
    expect(line).not.toMatch(dashes);
  });

  it('say so if there is nothing', () => {
    expect(oldRunsPreviewLine(plan([]))).toMatch(/^Geen lopen gevonden/);
    expect(oldRunsPreviewLine(plan([run()], [log({ externalId: 'test:i100' })]))).toMatch(/^Geen nieuwe lopen/);
  });

  it('report the outcome and the details without dashes', () => {
    const lines = [
      oldRunsAddedLine(0, 0),
      oldRunsAddedLine(3, 1),
      oldRunDetailLine({ done: 1, total: 3, withSeries: 1, withStrap: 1, failed: 0 }, false),
      oldRunDetailLine({ done: 3, total: 3, withSeries: 3, withStrap: 2, failed: 0 }, true),
      oldRunDetailLine({ done: 3, total: 3, withSeries: 2, withStrap: 0, failed: 1 }, true),
      oldRunDetailLine({ done: 3, total: 3, withSeries: 0, withStrap: 0, failed: 3 }, true),
      oldRunDetailLine({ done: 3, total: 3, withSeries: 0, withStrap: 0, failed: 0 }, true),
      oldRunDetailLine({ done: 0, total: 3, withSeries: 0, withStrap: 0, failed: 0, off: true }, true),
      oldRunsLastLine({ at: '2026-12-01T10:00:00.000Z', added: 4 })!,
      oldRunDetailLine({ done: 2, total: 5, withSeries: 2, withStrap: 2, failed: 0, stopped: 'rate' }, true),
      oldRunDetailLine({ done: 0, total: 2, withSeries: 0, withStrap: 0, failed: 0, stopped: 'closed' }, true),
    ];
    for (const l of lines) expect(l).not.toMatch(dashes);
    expect(oldRunsLastLine(undefined)).toBeUndefined();
    expect(lines[8]).toContain('kwamen er 4 lopen bij');
    expect(lines[1]).toBe('3 lopen toegevoegd aan je logboek. 1 stond er inmiddels al in.');
    expect(lines[3]).toBe('Details van 3 lopen binnen. Bij 2 zag de app je borstband.');
    expect(lines[9]).toContain('3 lopen kwamen niet aan de beurt, want intervals.icu vroeg even te wachten');
    expect(lines[10]).toMatch(/^Er zijn nog geen details opgehaald\. 2 lopen kwamen niet aan de beurt\. Zoek/);
    // The threshold is calculated from tests only, so the sentences do not name it.
    for (const l of lines) expect(l).not.toMatch(/drempel/i);
  });

  it('name in the preview what is missing, what comes back and the space for a year or longer', () => {
    const missing = plan([run({ streamsAvailable: ['heartRate'] })], [log({ externalId: 'test:i100', source: 'garmin' })]);
    expect(oldRunsPreviewLine(missing)).toContain('Van 1 loop ontbreken nog de details.');
    const fresh = plan([run()]);
    expect(oldRunsPreviewLine(fresh, 6)).toContain('Een loop die je eerder uit je logboek haalde, komt ook terug.');
    expect(oldRunsPreviewLine(fresh, 6)).not.toContain('ruimte');
    expect(oldRunsPreviewLine(fresh, 12)).toContain('Ruimte van reeksen');
    expect(oldRunsPreviewLine(fresh, 24)).not.toMatch(dashes);
  });
});

describe('why runs do not count', () => {
  const walk = run({ externalId: 'test:walk', start: '2026-06-11T07:00:00', durationSec: 60 * 60, distanceM: 3000, avgHeartRate: 95 });
  const mixed = [
    run({ externalId: 'test:ok', start: '2026-06-09T07:00:00' }),
    run({ externalId: 'test:ride', kind: 'ride' }),
    run({ externalId: 'test:swim', kind: 'other', countedSport: 'swimming' as never }),
    run({ externalId: 'test:old', start: '2025-01-01T07:00:00' }),
    run({ externalId: 'test:logged', start: '2026-06-12T07:00:00' }),
    run({ externalId: 'test:no', start: '2026-06-13T07:00:00' }),
    walk,
  ];
  const p = planOldRuns({
    activities: mixed, logs: [log({ completedDate: '2026-06-12', externalId: 'test:logged' })], templates, ...range, dismissed: ['test:no'],
    fit: { kindCheck: true, easyPace: { fast: 5 * 60, slow: 6 * 60 } }, wantsDetail: wants,
    sourceDropped: { gave: mixed.length + 3, noStart: 2, unusable: 1, duplicate: 0 },
  });

  it('counts every reason, and the sum is what the source gave', () => {
    const r = p.reasons;
    expect(r).toMatchObject({ gave: 10, noStart: 2, unusable: 1, notRun: 2, outOfPeriod: 1, logged: 1, dismissed: 1 });
    const kept = p.add.length + p.already + r.hike + r.noTemplate;
    expect(r.noStart + r.unusable + r.sourceDuplicate + r.notRun + r.outOfPeriod + kept).toBe(r.gave);
  });

  it('does not change what is added or was already there', () => {
    expect(p.add.map((x) => x.activity.externalId).filter((id) => id !== 'test:walk')).toEqual(['test:ok']);
    expect(p.already).toBe(2);
  });

  it('says in the sentence how much the source gave and why the rest does not count, only with a number', () => {
    const line = oldRunsPreviewLine(p);
    expect(line).toContain('De bron gaf 10 activiteiten. Niet meegeteld:');
    expect(line).toContain('2 van een andere sport');
    expect(line).toContain('1 buiten de periode');
    expect(line).toContain('2 zonder starttijd bij de bron');
    expect(line).not.toContain('dubbel bij de bron');
    expect(line).not.toMatch(/[\u2013\u2014]/);
  });

  it('says nothing extra if everything counted and the source did not count', () => {
    expect(oldRunsPreviewLine(plan([run()]))).not.toContain('Niet meegeteld');
    expect(oldRunsReasonsLine({ ...plan([]).reasons, gave: undefined })).toBe('');
  });

  it('counts a duplicate within the period and a run without a template', () => {
    const twice = plan([run({ externalId: 'test:a' }), run({ externalId: 'test:a' })]);
    expect(twice.reasons.sourceDuplicate).toBe(1);
    expect(twice.add).toHaveLength(1);
    const none = planOldRuns({ activities: [run()], logs: [], templates: [], ...range, fit: { kindCheck: true }, wantsDetail: wants });
    expect(none.reasons.noTemplate).toBe(1);
    expect(none.add).toHaveLength(0);
  });
});
