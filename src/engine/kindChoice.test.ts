import { describe, it, expect } from 'vitest';
import { backToPlanRow, canChangeKind, kindChoices, kindFromNote, kindRow, validKindFrom } from './kindChoice';
import { sessionSheetActions } from './sessionActions';
import { rowExtra } from './weekRow';
import { catchUpRows } from './catchUp';
import { swapRows } from './weekSwap';
import { migratePlannedKindFrom } from '../storage/migrations';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { PlannedSession } from '../models/training';

// Nagemaakte rijen. Vandaag is maandag 14 december 2026, de zaterdag is de 19e.
const TODAY = '2026-12-14';
const templates = buildDefaultProgramData().templates;
const tpl = (id: string) => templates.find((t) => t.id === id)!;
const row = (over: Partial<PlannedSession> = {}): PlannedSession => ({
  id: 'p-sat', templateId: 'tpl_hill_intervals', scheduledDate: '2026-12-19', weekStartDate: '2026-12-14', status: 'planned', order: 0, ...over,
});
const lock = { by: 'user' as const, at: '2026-12-14T09:00:00.000Z' };

describe('Andere soort: wie mag', () => {
  it('een open looptraining op een dag die nog komt of vandaag', () => {
    expect(canChangeKind(row(), tpl('tpl_hill_intervals'), { logged: false, today: TODAY })).toBe(true);
    expect(canChangeKind(row({ scheduledDate: TODAY }), tpl('tpl_hill_intervals'), { logged: false, today: TODAY })).toBe(true);
    expect(canChangeKind(row({ templateId: 'tpl_hills_descent' }), tpl('tpl_hills_descent'), { logged: false, today: TODAY })).toBe(true);
  });

  it('niet voorbij, niet gelogd, niet overgeslagen, niet samengevoegd', () => {
    expect(canChangeKind(row({ scheduledDate: '2026-12-13' }), tpl('tpl_hill_intervals'), { logged: false, today: TODAY })).toBe(false);
    expect(canChangeKind(row(), tpl('tpl_hill_intervals'), { logged: true, today: TODAY })).toBe(false);
    expect(canChangeKind(row({ status: 'skipped' }), tpl('tpl_hill_intervals'), { logged: false, today: TODAY })).toBe(false);
    expect(canChangeKind(row({ mergedInto: { hostId: 'x', at: lock.at, proposalId: 'p' } }), tpl('tpl_hill_intervals'), { logged: false, today: TODAY })).toBe(false);
  });

  it('nooit een test, wedstrijd, ijktocht, lange training of kracht', () => {
    for (const id of ['tpl_test_run', 'tpl_race', 'tpl_ijktocht', 'tpl_long_run', 'tpl_upper_a', 'tpl_lower_a']) {
      const t = templates.find((x) => x.id === id);
      if (!t) continue;
      expect(canChangeKind(row({ templateId: id }), t, { logged: false, today: TODAY }), id).toBe(false);
    }
  });
});

describe('Andere soort: de keuzes', () => {
  it('twee groepen, Rustig en Stevig, zonder de soort die er staat, met één regel uitleg', () => {
    const groups = kindChoices(row(), templates);
    expect(groups.map((g) => g.title)).toEqual(['Rustig', 'Stevig']);
    expect(groups[0].choices.map((c) => c.name)).toEqual(['Rustige duurloop', 'Herstelloop', 'Duurloop met versnellingen']);
    expect(groups[1].choices.map((c) => c.name)).toEqual(['Tempoloop', 'Intervallen', 'Fartlek', 'Progressieve duurloop']);
    expect(groups[1].choices.find((c) => c.templateId === 'tpl_tempo_run')?.line).toBe('Drempeltempo');
    for (const g of groups) for (const c of g.choices) expect(c.line, c.name).toBeTruthy();
  });

  it('de soort van het plan staat gemarkeerd, voor Terug naar het plan', () => {
    const changed = kindRow(row(), 'tpl_tempo_run', lock);
    const planned = kindChoices(changed, templates).flatMap((g) => g.choices).filter((c) => c.planned);
    expect(planned.map((c) => c.templateId)).toEqual(['tpl_hill_intervals']);
  });
});

describe('Andere soort: de rij', () => {
  it('nieuw sjabloon, jouw slot, het oude in kindFrom; dag en status blijven', () => {
    const changed = kindRow(row({ plannedMinutes: 35 }), 'tpl_tempo_run', lock);
    expect(changed).toMatchObject({ templateId: 'tpl_tempo_run', scheduledDate: '2026-12-19', status: 'planned', lock });
    expect(changed.plannedMinutes).toBeUndefined();
    expect(changed.kindFrom).toEqual({ templateId: 'tpl_hill_intervals', at: lock.at, plannedMinutes: 35 });
  });

  it('twee keer veranderen houdt het eerste kindFrom; terug zet alles terug, ook geen slot', () => {
    const once = kindRow(row(), 'tpl_tempo_run', lock);
    const twice = kindRow(once, 'tpl_fartlek', { ...lock, at: 'later' });
    expect(twice.kindFrom?.templateId).toBe('tpl_hill_intervals');
    expect(backToPlanRow(twice)).toEqual(row());
    // De soort van het plan kiezen is hetzelfde als terug.
    expect(kindRow(twice, 'tpl_hill_intervals', lock)).toEqual(row());
  });

  it('een verplaatste rij houdt zijn eigen slot na terug', () => {
    const moved = row({ status: 'moved', movedFromDate: '2026-12-18', lock: { by: 'user', at: 'eerder' } });
    expect(backToPlanRow(kindRow(moved, 'tpl_easy_run', lock))).toEqual(moved);
  });

  it('het merkteken van het wedstrijdblok gaat weg en komt terug', () => {
    const quiet = row({ templateId: 'tpl_strides_run', blockQuiet: true, plannedMinutes: 40 });
    const changed = kindRow(quiet, 'tpl_tempo_run', lock);
    expect(changed.blockQuiet).toBeUndefined();
    expect(backToPlanRow(changed)).toEqual(quiet);
  });

  it('ruilen en inhalen nemen slot en kindFrom mee', () => {
    const changed = kindRow(row(), 'tpl_tempo_run', lock);
    const other = row({ id: 'p-tue', templateId: 'tpl_easy_run', scheduledDate: '2026-12-15' });
    const [a] = swapRows(changed, other, lock);
    expect(a.kindFrom).toEqual(changed.kindFrom);
    expect(a.templateId).toBe('tpl_tempo_run');
    const { added } = catchUpRows(changed, '2026-12-20', lock, 'nieuw');
    expect(added.kindFrom).toEqual(changed.kindFrom);
    expect(added.lock).toEqual(lock);
  });
});

describe('Andere soort: in het blad', () => {
  it('direct na Ruilen, nooit de hoofdknop', () => {
    const later = sessionSheetActions({ date: '2026-12-19', today: TODAY, skipped: false, canComeBack: false, kind: 'log', canSwap: true, canKind: true });
    expect(later.main).toBe('move');
    expect(later.rows.slice(0, 2)).toEqual(['swap', 'kind']);
    const now = sessionSheetActions({ date: TODAY, today: TODAY, skipped: false, canComeBack: false, kind: 'log', canSwap: true, canKind: true });
    expect(now.main).toBe('done');
    expect(now.rows).toEqual(['start', 'move', 'swap', 'kind', 'skip']);
    const briefing = sessionSheetActions({ date: TODAY, today: TODAY, skipped: false, canComeBack: false, kind: 'log', canKind: true, briefing: true, watchTicks: true });
    expect(briefing.main).toBe('briefing');
    expect(briefing.rows).toContain('kind');
  });

  it('niet bij overgeslagen of voorbij', () => {
    expect(sessionSheetActions({ date: '2026-12-19', today: TODAY, skipped: true, canComeBack: true, kind: 'log', canKind: true }).rows).not.toContain('kind');
    expect(sessionSheetActions({ date: '2026-12-12', today: TODAY, skipped: false, canComeBack: false, kind: 'log', canKind: true }).rows).not.toContain('kind');
  });
});

describe('Andere soort: in Week', () => {
  const nameOf = (id: string) => templates.find((t) => t.id === id)?.name;

  it('stille tekst op de tweede regel: was heuvelintervallen', () => {
    const changed = kindRow(row(), 'tpl_tempo_run', lock);
    const note = kindFromNote(changed, nameOf);
    expect(note).toBe('was heuvelintervallen');
    expect(rowExtra({ kindNote: note })).toEqual({ text: 'was heuvelintervallen', warn: false });
  });

  it('verplaatst gaat voor; gedaan zegt het niet meer', () => {
    expect(rowExtra({ kindNote: 'was tempoloop', moved: true, movedFrom: '2026-12-18' })?.text).toBe('verplaatst van vr 18');
    expect(rowExtra({ kindNote: 'was tempoloop', done: true })).toBeUndefined();
  });
});

describe('Andere soort: opslag', () => {
  it('een geldige kindFrom blijft bij import, een kapotte valt weg en de rij blijft', () => {
    const changed = kindRow(row(), 'tpl_tempo_run', lock);
    expect(migratePlannedKindFrom(changed)).toEqual(changed);
    const broken = { ...changed, kindFrom: { templateId: 5 } } as unknown as PlannedSession;
    const cleaned = migratePlannedKindFrom(broken);
    expect('kindFrom' in cleaned).toBe(false);
    expect(cleaned).toMatchObject({ templateId: 'tpl_tempo_run', lock });
    // Een oude rij zonder het veld blijft precies zoals hij was.
    expect(migratePlannedKindFrom(row())).toEqual(row());
    expect(validKindFrom({ templateId: 'tpl_easy_run', at: 'x', lock: { by: 'iemand', at: 'x' } })).toBe(false);
  });
});
