import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { SessionLog, SessionTemplate } from '../models/training';
import type { ExternalActivity } from './activityImport';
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

// Nagemaakte lopen en logs; niets hiervan hoort bij een echt persoon.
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
// Zoals storage/activityDetail.ts#wantsDetail: alleen een loop met een hartslagreeks.
const wants = (a: ExternalActivity) => a.kind === 'run' && (a.streamsAvailable ?? []).includes('heartRate');
const plan = (activities: ExternalActivity[], logs: SessionLog[] = [], extra: { dismissed?: string[] } = {}) =>
  planOldRuns({ activities, logs, templates, ...range, ...extra, fit: { kindCheck: true }, wantsDetail: wants });

describe('de periode', () => {
  it('kent alleen 3, 6, 12 en 24 maanden; anders het advies van een jaar', () => {
    expect(resolveOldRunsMonths(6)).toBe(6);
    expect(resolveOldRunsMonths(24)).toBe(24);
    expect(resolveOldRunsMonths(5)).toBe(DEFAULT_OLD_RUNS_MONTHS);
    expect(resolveOldRunsMonths('12')).toBe(12);
    expect(resolveOldRunsMonths(undefined)).toBe(12);
  });

  it('stopt voor de 7 dagen van de gewone ronde', () => {
    expect(oldRunsRange('2026-12-07', 12)).toEqual({ from: '2025-12-07', to: '2026-11-29' });
  });

  it('laat lopen buiten het bereik weg, de grensdagen tellen mee', () => {
    const p = plan([
      run({ externalId: 'test:i1', start: '2025-12-06T07:00:00' }),
      run({ externalId: 'test:i2', start: '2025-12-07T07:00:00' }),
      run({ externalId: 'test:i3', start: '2026-11-29T07:00:00' }),
      run({ externalId: 'test:i4', start: '2026-11-30T07:00:00' }),
    ]);
    expect(p.add.map((x) => x.activity.externalId)).toEqual(['test:i2', 'test:i3']);
  });
});

describe('alleen hardlopen', () => {
  it('laat fietsen, wandelen en een eigen sport weg', () => {
    const p = plan([
      run({ externalId: 'test:r' }),
      run({ externalId: 'test:b', kind: 'ride', start: '2026-06-11T07:00:00' }),
      run({ externalId: 'test:h', kind: 'hike', start: '2026-06-12T07:00:00' }),
      run({ externalId: 'test:o', kind: 'other', countedSport: 'padel', start: '2026-06-13T07:00:00' }),
    ]);
    expect(p.add.map((x) => x.activity.externalId)).toEqual(['test:r']);
  });

  it('laat een loop in wandeltempo weg', () => {
    const p = plan([run({ durationSec: 60 * 60, distanceM: 5000 })]);
    expect(p.add).toEqual([]);
  });

  it('zet een gewone loop op de rustige loop, zonder geplande training', () => {
    const p = plan([run()]);
    expect(p.add[0].template.id).toBe('tpl_easy_run');
    const draft = oldRunDraft(p.add[0]);
    expect(draft.plannedSessionId).toBeUndefined();
    expect(draft.externalId).toBe('test:i100');
    expect(draft.completedDate).toBe('2026-06-10');
  });

  it('neemt dezelfde loop met hetzelfde id maar één keer', () => {
    const p = plan([run(), run()]);
    expect(p.add).toHaveLength(1);
  });

  it('zet de oudste eerst', () => {
    const p = plan([run({ externalId: 'test:late', start: '2026-07-01T07:00:00' }), run({ externalId: 'test:early', start: '2026-05-01T07:00:00' })]);
    expect(p.add.map((x) => x.activity.externalId)).toEqual(['test:early', 'test:late']);
  });
});

describe('wat er al staat', () => {
  it('herkent hetzelfde bron-id', () => {
    expect(isSameRun(run(), log({ externalId: 'test:i100', source: 'garmin', completedAt: '2026-06-10T07:40:00' }))).toBe(true);
    const p = plan([run()], [log({ externalId: 'test:i100', source: 'garmin' })]);
    expect(p.add).toEqual([]);
    expect(p.already).toBe(1);
  });

  it('herkent het id waaruit een log ooit zijn cijfers kreeg', () => {
    const l = log({ externalId: 'other:x', source: 'garmin', sourceSync: { externalId: 'test:i100' } as SessionLog['sourceSync'] });
    expect(isSameRun(run(), l)).toBe(true);
  });

  it('herkent hetzelfde moment uit een andere bron', () => {
    const l = log({ externalId: 'hc:abc', source: 'garmin', completedAt: new Date(new Date('2026-06-10T07:01:00').getTime() + 40 * 60_000).toISOString() });
    expect(isSameRun(run(), l)).toBe(true);
  });

  it('herkent een handlog op dezelfde dag met ongeveer dezelfde afstand', () => {
    const l = log({ durationMinutes: 50, cardioData: { distanceKm: 6.6 } as SessionLog['cardioData'] });
    expect(isSameRun(run(), l)).toBe(true);
    expect(plan([run()], [l]).add).toEqual([]);
  });

  it('ziet een handlog met een heel andere afstand als een andere loop', () => {
    const l = log({ cardioData: { distanceKm: 12 } as SessionLog['cardioData'] });
    expect(isSameRun(run(), l)).toBe(false);
  });

  it('herkent een handlog zonder afstand aan de duur', () => {
    expect(isSameRun(run(), log({ durationMinutes: 42 }))).toBe(true);
    expect(isSameRun(run(), log({ durationMinutes: 90 }))).toBe(false);
  });

  it('ziet een log met bron-id dat meer dan een uur ernaast begon als een andere loop', () => {
    const end = new Date(new Date('2026-06-10T18:00:00').getTime() + 40 * 60_000).toISOString();
    const l = log({ externalId: 'test:i999', source: 'garmin', completedAt: end, cardioData: { distanceKm: 6.5 } as SessionLog['cardioData'] });
    expect(isSameRun(run(), l)).toBe(false);
    expect(plan([run()], [l]).add).toHaveLength(1);
  });

  it('vergelijkt een log uit een andere bron op dag en afstand, niet op het uur', () => {
    // start_date_local heeft geen tijdzone: een log uit een andere bron kan uren verschoven lijken.
    const end = new Date(new Date('2026-06-10T13:00:00').getTime() + 40 * 60_000).toISOString();
    const l = log({ externalId: 'hc:abc', source: 'garmin', completedAt: end, cardioData: { distanceKm: 6.5 } as SessionLog['cardioData'] });
    expect(isSameRun(run(), l)).toBe(true);
    expect(plan([run()], [l]).add).toEqual([]);
  });

  it('negeert een log van een andere dag of een andere sport', () => {
    expect(isSameRun(run(), log({ completedDate: '2026-06-11' }))).toBe(false);
    expect(isSameRun(run(), log({ templateId: 'tpl_upper_a', type: 'strength' }))).toBe(false);
  });

  it('laat weg waar je eerder Niet opslaan op zei', () => {
    const p = plan([run()], [], { dismissed: ['test:i100'] });
    expect(p.add).toEqual([]);
    expect(p.already).toBe(1);
  });

  it('neemt dezelfde loop die twee keer bij de bron staat maar één keer', () => {
    const p = plan([run(), run({ externalId: 'test:i101', start: '2026-06-10T07:00:30' })]);
    expect(p.add).toHaveLength(1);
    expect(p.already).toBe(1);
  });
});

describe('details die nog ontbreken', () => {
  const withStreams = (extra: Partial<ExternalActivity> = {}) => run({ streamsAvailable: ['heartRate'], ...extra });

  it('noemt een loop met log maar zonder details', () => {
    const l = log({ externalId: 'test:i100', source: 'garmin' });
    expect(missingDetails([withStreams()], [l], wants).map((a) => a.externalId)).toEqual(['test:i100']);
    expect(plan([withStreams()], [l]).missingDetails).toHaveLength(1);
  });

  it('laat weg wat al details heeft, eerder niets gaf, ingekort is, geen reeks heeft of geen log', () => {
    const base = { externalId: 'test:i100', source: 'garmin' as const };
    expect(missingDetails([withStreams()], [log({ ...base, detail: {} as SessionLog['detail'] })], wants)).toEqual([]);
    expect(missingDetails([withStreams()], [log({ ...base, runDetailTried: '2026-06-11T08:00:00.000Z' })], wants)).toEqual([]);
    expect(missingDetails([withStreams()], [log({ ...base, trim: {} as SessionLog['trim'] })], wants)).toEqual([]);
    expect(missingDetails([run()], [log(base)], wants)).toEqual([]);
    expect(missingDetails([withStreams()], [], wants)).toEqual([]);
    // Alleen reeksen die de app niet vraagt: niet elke Zoeken opnieuw aangeboden.
    expect(missingDetails([run({ streamsAvailable: ['cadence'] })], [log(base)], wants)).toEqual([]);
  });
});

describe('ongedaan maken', () => {
  const added = log({ id: 'log_old', externalId: 'test:i100', source: 'garmin' });

  it('mag een los, onbewerkt log weghalen, ook als er later details bij kwamen', () => {
    const print = oldRunEditPrint(added);
    expect(mayUndoOldRun(added, print)).toBe(true);
    expect(mayUndoOldRun({ ...added, detail: {} as SessionLog['detail'] }, print)).toBe(true);
  });

  it('laat een gekoppeld of bewerkt log staan', () => {
    const print = oldRunEditPrint(added);
    expect(mayUndoOldRun({ ...added, plannedSessionId: 'ps_1' }, print)).toBe(false);
    expect(mayUndoOldRun({ ...added, linkedLater: {} as SessionLog['linkedLater'] }, print)).toBe(false);
    expect(mayUndoOldRun({ ...added, rpe: 6 }, print)).toBe(false);
    expect(mayUndoOldRun({ ...added, notes: 'zwaar' }, print)).toBe(false);
    expect(mayUndoOldRun(added, undefined)).toBe(false);
  });

  it('zegt wat weg is en wat bleef', () => {
    expect(oldRunsUndoLine(3, 0)).toBe('3 lopen weer uit je logboek gehaald.');
    expect(oldRunsUndoLine(2, 1)).toBe('2 lopen weer uit je logboek gehaald. 1 blijft staan, want hij is intussen gekoppeld of veranderd.');
    expect(oldRunsUndoLine(0, 2)).toBe('Er is niets weggehaald. 2 blijven staan, want ze zijn intussen gekoppeld of veranderd.');
  });
});

describe('de zinnen', () => {
  const dashes = /[–—]/;

  it('zeggen wat er bij kan en wat er al stond', () => {
    const p = plan([run(), run({ externalId: 'test:i2', start: '2026-08-01T07:00:00' })], [log({ externalId: 'test:i2', completedDate: '2026-08-01' })]);
    const line = oldRunsPreviewLine(p);
    expect(line).toContain('1 loop');
    expect(line).toContain('stond er al in');
    expect(line).not.toMatch(dashes);
  });

  it('zeggen het als er niets is', () => {
    expect(oldRunsPreviewLine(plan([]))).toMatch(/^Geen lopen gevonden/);
    expect(oldRunsPreviewLine(plan([run()], [log({ externalId: 'test:i100' })]))).toMatch(/^Geen nieuwe lopen/);
  });

  it('melden de uitkomst en de details zonder gedachtestreepjes', () => {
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
    // De drempel rekent alleen met tests: de zinnen noemen hem niet.
    for (const l of lines) expect(l).not.toMatch(/drempel/i);
  });

  it('noemen in het voorbeeld wat ontbreekt, wat terugkomt en de ruimte bij een jaar of langer', () => {
    const missing = plan([run({ streamsAvailable: ['heartRate'] })], [log({ externalId: 'test:i100', source: 'garmin' })]);
    expect(oldRunsPreviewLine(missing)).toContain('Van 1 loop ontbreken nog de details.');
    const fresh = plan([run()]);
    expect(oldRunsPreviewLine(fresh, 6)).toContain('Een loop die je eerder uit je logboek haalde, komt ook terug.');
    expect(oldRunsPreviewLine(fresh, 6)).not.toContain('ruimte');
    expect(oldRunsPreviewLine(fresh, 12)).toContain('Ruimte van reeksen');
    expect(oldRunsPreviewLine(fresh, 24)).not.toMatch(dashes);
  });
});

describe('waarom lopen niet meetellen (I-332)', () => {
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

  it('telt elke reden, en de som is wat de bron gaf', () => {
    const r = p.reasons;
    expect(r).toMatchObject({ gave: 10, noStart: 2, unusable: 1, notRun: 2, outOfPeriod: 1, logged: 1, dismissed: 1 });
    const kept = p.add.length + p.already + r.hike + r.noTemplate;
    expect(r.noStart + r.unusable + r.sourceDuplicate + r.notRun + r.outOfPeriod + kept).toBe(r.gave);
  });

  it('verandert niet wat er bij komt of al stond', () => {
    expect(p.add.map((x) => x.activity.externalId).filter((id) => id !== 'test:walk')).toEqual(['test:ok']);
    expect(p.already).toBe(2);
  });

  it('zegt in de zin hoeveel de bron gaf en waarom de rest niet meetelt, alleen met een getal', () => {
    const line = oldRunsPreviewLine(p);
    expect(line).toContain('De bron gaf 10 activiteiten. Niet meegeteld:');
    expect(line).toContain('2 van een andere sport');
    expect(line).toContain('1 buiten de periode');
    expect(line).toContain('2 zonder starttijd bij de bron');
    expect(line).not.toContain('dubbel bij de bron');
    expect(line).not.toMatch(/[\u2013\u2014]/);
  });

  it('zegt niets extra als alles meetelde en de bron niet telde', () => {
    expect(oldRunsPreviewLine(plan([run()]))).not.toContain('Niet meegeteld');
    expect(oldRunsReasonsLine({ ...plan([]).reasons, gave: undefined })).toBe('');
  });

  it('telt een dubbele binnen de periode en een loop zonder template', () => {
    const twice = plan([run({ externalId: 'test:a' }), run({ externalId: 'test:a' })]);
    expect(twice.reasons.sourceDuplicate).toBe(1);
    expect(twice.add).toHaveLength(1);
    const none = planOldRuns({ activities: [run()], logs: [], templates: [], ...range, fit: { kindCheck: true }, wantsDetail: wants });
    expect(none.reasons.noTemplate).toBe(1);
    expect(none.add).toHaveLength(0);
  });
});
