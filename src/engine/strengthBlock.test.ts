import { describe, expect, it } from 'vitest';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import { blockWithDays, strengthBlockView } from './strengthBlock';
import { NO_BLOCK_LINE } from './strengthTraining';

const TEMPLATES = [
  { id: 't_a', name: 'Bovenlichaam A' },
  { id: 't_b', name: 'Benen A' },
  { id: 't_c', name: 'Bovenlichaam B' },
];

function strategy(over: Partial<StrengthProgramStrategy> = {}): StrengthProgramStrategy {
  return {
    id: 's1',
    source: 'manual',
    startDate: '2026-11-02',
    plannedBlockWeeks: 8,
    plannedEndDate: '2026-12-28',
    sessionsPerWeek: 3,
    splitType: 'upper_lower',
    sessionTemplateIds: ['t_a', 't_b', 't_c'],
    status: 'active',
    createdAt: '2026-11-02T08:00:00.000Z',
    updatedAt: '2026-11-02T08:00:00.000Z',
    ...over,
  };
}

const view = (strategies: StrengthProgramStrategy[], today: string, strengthModel?: unknown) =>
  strengthBlockView({ strategies, templates: TEMPLATES, strengthModel, today });

describe('strengthBlockView', () => {
  it('zonder blok: geen feitregel, de adviezen voor doel en modus', () => {
    const v = view([], '2026-11-20');
    expect(v.hasBlock).toBe(false);
    expect(v.factLine).toBeUndefined();
    expect(v.aim).toBe('hypertrofie');
    expect(v.mode).toBe('vast');
    expect(NO_BLOCK_LINE).toBe('Nog geen krachtblok');
  });

  it('een afgerond of gearchiveerd blok telt niet als blok', () => {
    expect(view([strategy({ status: 'completed' }), strategy({ id: 's2', status: 'archived' })], '2026-11-20').hasBlock).toBe(false);
  });

  it('zegt het aantal en het einde van het blok', () => {
    const v = view([strategy()], '2026-11-20');
    expect(v.perWeek).toBe(3);
    expect(v.week).toBe(3);
    expect(v.weeks).toBe(8);
    expect(v.factLine).toBe('3 keer per week, blok tot 28 december');
    expect(v.trainings.map((t) => t.name)).toEqual(['Bovenlichaam A', 'Benen A', 'Bovenlichaam B']);
  });

  it('zet de focus in de feitregel zolang hij loopt', () => {
    const model = { forgePlan: { s1: { focus: { muscles: ['lats', 'upper_back', 'rear_delts'], from: '2026-11-09' } } } };
    const v = view([strategy()], '2026-11-20', model);
    expect(v.focus?.group).toBe('rug');
    expect(v.factLine).toBe('3 keer per week, focus rug, blok tot 28 december');
    // Na de focus (8 weken vanaf 9 november) staat hij er niet meer in.
    expect(view([strategy({ plannedBlockWeeks: 20, plannedEndDate: '2027-03-22' })], '2027-01-15', model).factLine).toBe('3 keer per week, blok tot 22 maart');
  });

  it('E1.12: met niveaus noemt de feitregel de groepen op Meer', () => {
    const at = (levels: Record<string, string>, muscles: string[]) => view([strategy()], '2026-11-20', { forgePlan: { s1: { focus: { muscles, from: '2026-11-09', levels } } } });
    const twee = at({ armen: 'meer', rug: 'meer', borst: 'onderhouden' }, ['lats', 'upper_back', 'rear_delts', 'biceps', 'triceps']);
    expect(twee.factLine).toBe('3 keer per week, focus rug en armen, blok tot 28 december');
    expect(twee.focus?.group).toBeUndefined();
    const drie = at({ kuit: 'meer', armen: 'meer', rug: 'meer' }, ['lats', 'upper_back', 'rear_delts', 'biceps', 'triceps', 'calves']);
    expect(drie.factLine).toBe('3 keer per week, focus rug, armen en kuit, blok tot 28 december');
    const een = at({ borst: 'meer' }, ['chest']);
    expect(een.factLine).toBe('3 keer per week, focus borst, blok tot 28 december');
    expect(een.focus?.group).toBe('borst');
    // Niets op Meer: geen focus in de regel.
    expect(at({ borst: 'onderhouden' }, []).factLine).toBe('3 keer per week, blok tot 28 december');
  });

  it('fase 7: de nadruk in woorden, Meer en Onderhouden, zonder Normaal', () => {
    const at = (levels: Record<string, string>) => view([strategy()], '2026-11-20', { forgePlan: { s1: { focus: { muscles: ['lats'], from: '2026-11-09', levels } } } });
    expect(at({ armen: 'meer', rug: 'meer', borst: 'onderhouden', romp: 'normaal' }).emphasisLine).toBe('Meer: rug en armen. Onderhouden: borst.');
    expect(at({ rug: 'meer' }).emphasisLine).toBe('Meer: rug.');
    expect(at({ romp: 'onderhouden', kuit: 'onderhouden' }).emphasisLine).toBe('Onderhouden: kuit en romp.');
    expect(at({ rug: 'normaal' }).emphasisLine).toBeUndefined();
    // Zonder niveaus (een oud blok) of zonder lopende focus geen regel.
    expect(view([strategy()], '2026-11-20', { forgePlan: { s1: { focus: { muscles: ['chest'], from: '2026-11-09' } } } }).emphasisLine).toBeUndefined();
    expect(view([strategy()], '2026-11-20', {}).emphasisLine).toBeUndefined();
  });

  it('een focus van een ander blok telt niet', () => {
    const model = { forgePlan: { ander: { focus: { muscles: ['chest'], from: '2026-11-09' } } } };
    expect(view([strategy()], '2026-11-20', model).focus).toBeUndefined();
  });

  it('een eigen keuze van spieren heet eigen spieren', () => {
    const model = { forgePlan: { s1: { focus: { muscles: ['chest', 'calves'], from: '2026-11-09' } } } };
    expect(view([strategy()], '2026-11-20', model).factLine).toBe('3 keer per week, focus eigen spieren, blok tot 28 december');
  });

  it('de laatste dag loopt het blok nog, daarna is het voorbij', () => {
    const op = view([strategy()], '2026-12-28');
    expect(op.overSince).toBeUndefined();
    expect(op.factLine).toBe('3 keer per week, blok tot 28 december');
    const na = view([strategy()], '2026-12-29');
    expect(na.overSince).toBe('2026-12-28');
    expect(na.week).toBeUndefined();
    expect(na.factLine).toBe('3 keer per week, blok voorbij sinds 28 december');
  });

  it('een jaartal alleen in een ander jaar', () => {
    expect(view([strategy()], '2027-01-05').factLine).toBe('3 keer per week, blok voorbij sinds 28 december 2026');
  });

  it('een open blok noemt geen einde', () => {
    const v = view([strategy({ plannedBlockWeeks: undefined, plannedEndDate: undefined })], '2026-11-20');
    expect(v.weeks).toBeUndefined();
    expect(v.overSince).toBeUndefined();
    expect(v.factLine).toBe('3 keer per week');
  });

  it('leidt de lengte af uit de einddatum van een oud blok', () => {
    const v = view([strategy({ plannedBlockWeeks: undefined })], '2026-11-20');
    expect(v.weeks).toBe(8);
  });

  it('een blok dat nog moet beginnen is week 1', () => {
    expect(view([strategy({ startDate: '2026-12-01', plannedEndDate: '2027-01-26' })], '2026-11-20').week).toBe(1);
  });

  it('leest een oude back-up zonder nieuwe velden defensief', () => {
    const oud = { ...strategy(), sessionTemplateIds: undefined, sessionsPerWeek: undefined } as unknown as StrengthProgramStrategy;
    const v = view([oud], '2026-11-20', { enabled: true, forgePlan: 'kapot', forgeMode: 'raar' });
    expect(v.trainings).toEqual([]);
    expect(v.perWeek).toBe(0);
    expect(v.mode).toBe('vast');
    expect(v.factLine).toBe('blok tot 28 december');
  });

  it('laat een training weg die niet meer bestaat', () => {
    expect(view([strategy({ sessionTemplateIds: ['t_a', 'weg'] })], '2026-11-20').trainings.map((t) => t.id)).toEqual(['t_a']);
  });

  it('geeft doel en modus uit de instelling', () => {
    const v = view([strategy()], '2026-11-20', { forgeMode: 'slim', strengthAim: 'lopen_bergen' });
    expect(v.mode).toBe('slim');
    expect(v.aim).toBe('lopen_bergen');
  });
});

describe('blockWithDays', () => {
  const base = { templateIds: ['t_a', 't_b'], today: '2026-11-20', id: 'nieuw', now: '2026-11-20T08:00:00.000Z' };

  it('een lopend blok houdt id, begin en einde', () => {
    const b = blockWithDays({ ...base, current: strategy(), over: false });
    expect(b.id).toBe('s1');
    expect(b.startDate).toBe('2026-11-02');
    expect(b.plannedEndDate).toBe('2026-12-28');
    expect(b.sessionsPerWeek).toBe(2);
    expect(b.sessionTemplateIds).toEqual(['t_a', 't_b']);
  });

  it('zonder blok begint een nieuw blok van 8 weken vandaag', () => {
    const b = blockWithDays({ ...base, current: undefined, over: false });
    expect(b).toMatchObject({ id: 'nieuw', startDate: '2026-11-20', plannedBlockWeeks: 8, plannedEndDate: '2027-01-15', status: 'active', splitType: 'upper_lower' });
  });

  it('een voorbij blok wordt een nieuw blok en houdt de indeling', () => {
    const b = blockWithDays({ ...base, current: strategy({ splitType: 'full_body' }), over: true });
    expect(b.id).toBe('nieuw');
    expect(b.splitType).toBe('full_body');
    expect(b.startDate).toBe('2026-11-20');
  });
});
