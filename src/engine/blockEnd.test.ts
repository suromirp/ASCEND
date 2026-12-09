import { describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import type { StrengthMilestoneRow } from '../models/strengthMilestone';
import {
  BLOCK_END_RUN_REST, blockEndDeclined, blockEndModel, blockEndNext, blockEndView, focusWords, lightAccepted, lightDeclined, nextBlockWeeks, type BlockEndInput,
} from './blockEnd';
import { lightPlanOn, lightWeekOn, type LightLevels } from './lightWeek';
import { strengthBlockView } from './strengthBlock';
import { computeStrengthPlacementPlan } from './strengthScheduling';
import { blockEffect } from './strengthBlockChange';
import { DEFAULT_GOAL_ENGINE_CONFIG } from '../models/goalEngineConfig';
import { normalizeStrengthSettings, type StrengthSettings } from './strengthSettings';

const AT = '2026-12-07T09:00:00.000Z';
const one = (level: 'beginner' | 'gevorderd' | 'ervaren'): LightLevels => ({ mode: 'een', boven: level, benen: level });
// Het standaardprogramma schuift met de kalender mee: zet de klok vast, anders valt de test op een andere dag om.
vi.useFakeTimers({ toFake: ['Date'], now: new Date(AT) });
const { templates, program, plannedSessions } = buildDefaultProgramData();

const block = (over: Partial<StrengthProgramStrategy> = {}): StrengthProgramStrategy => ({
  id: 'strength_old',
  source: 'manual',
  startDate: '2026-10-05',
  plannedBlockWeeks: 8,
  plannedEndDate: '2026-11-30',
  sessionsPerWeek: 2,
  splitType: 'upper_lower',
  sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a'],
  minutesPerSession: 60,
  status: 'active',
  createdAt: '2026-10-05T08:00:00.000Z',
  updatedAt: '2026-10-05T08:00:00.000Z',
  ...over,
});

const input = (over: Partial<BlockEndInput> = {}): BlockEndInput => ({
  strategies: [block()],
  templates,
  model: undefined,
  logs: [],
  levels: one('gevorderd'),
  milestones: [],
  today: '2026-12-07',
  conceptOpen: false,
  ...over,
});

describe('het voorstel aan het blokeinde', () => {
  it('verschijnt pas de dag na de einddag', () => {
    expect(blockEndView(input({ today: '2026-11-30' }))).toBeUndefined();
    const v = blockEndView(input({ today: '2026-12-01' }));
    expect(v?.kind).toBe('blokeinde');
    expect(v?.title).toBe('Je blok is klaar');
  });

  it('zegt wat het nieuwe blok is', () => {
    const v = blockEndView(input())!;
    expect(v.nextLine).toBe('Nieuw blok: zelfde trainingen, 8 weken, tot 1 februari 2027.');
    expect(v.factLine).toBe('2 keer per week, blok voorbij sinds 30 november.');
  });

  it('R42: wacht zolang de wizard een concept heeft', () => {
    expect(blockEndView(input({ conceptOpen: true }))).toBeUndefined();
  });

  it('noemt één mijlpaal uit dit blok, de laatste', () => {
    const row = (id: string, date: string): StrengthMilestoneRow => ({ id, milestoneId: 'volhouden:50', clearedDate: date, sourceSessionLogId: 'l' } as StrengthMilestoneRow);
    const v = blockEndView(input({ milestones: [row('a', '2026-09-01'), row('b', '2026-11-02')] }))!;
    expect(v.milestoneLine).toBe('Mijlpaal: 50 krachttrainingen.');
    expect(blockEndView(input({ milestones: [row('a', '2026-09-01')] }))!.milestoneLine).toBeUndefined();
  });

  // E5.1 per lengte, niveau en stand.
  it('E5.1: de schakelaar bij 6 en 8 weken, niet bij 4; uit bij Beginner', () => {
    const at = (weeks: number, levels: LightLevels) => {
      const s = block({ plannedBlockWeeks: weeks, plannedEndDate: undefined });
      const today = strengthBlockView({ strategies: [s], templates, strengthModel: undefined, today: '2027-06-01' }).overSince ? '2027-06-01' : '';
      return blockEndView(input({ strategies: [s], levels, today }))!;
    };
    expect(at(8, one('gevorderd'))).toMatchObject({ lightOffered: true, lightDefault: true });
    expect(at(6, one('ervaren'))).toMatchObject({ lightOffered: true, lightDefault: true });
    expect(at(4, one('ervaren'))).toMatchObject({ lightOffered: false, lightDefault: false });
    expect(at(8, one('beginner'))).toMatchObject({ lightOffered: true, lightDefault: false });
    expect(at(8, { mode: 'onderdeel', boven: 'beginner', benen: 'gevorderd' })).toMatchObject({ lightOffered: true, lightDefault: true });
    expect(at(8, { mode: 'onderdeel', boven: 'beginner', benen: 'beginner' })).toMatchObject({ lightOffered: true, lightDefault: false });
    expect(at(8, { mode: 'een', boven: 'beginner', benen: 'gevorderd' })).toMatchObject({ lightDefault: false });
  });

  it('met de instelling Lichte week uit geen schakelaar', () => {
    expect(blockEndView(input({ model: { lightWeek: false } }))).toMatchObject({ lightOffered: false, lightDefault: false });
  });

  it('de regel met wat licht betekent volgt de instelling', () => {
    expect(blockEndView(input())!.lightLine).toBe('Week 1: de helft van je sets, zelfde gewicht. Houd bij elke set 2 herhalingen meer over.');
    expect(blockEndView(input({ model: { lightWeekSets: 0.33 } }))!.lightLine).toContain('een derde van je sets');
  });

  // E5.10
  it('E5.10: de nadruk staat er met hoe lang, en gaat zonder tik mee', () => {
    const model: StrengthSettings = { forgePlan: { strength_old: { focus: { muscles: ['lats', 'biceps'], from: '2026-10-05', levels: { rug: 'meer', armen: 'meer' } } } } };
    const v = blockEndView(input({ model }))!;
    expect(v.focusLine).toBe('Je nadruk lag 8 weken op rug en armen.');
    const after = blockEndModel({ model, oldId: 'strength_old', newId: 'strength_new', light: false, today: '2026-12-07', now: AT });
    expect(after.forgePlan?.strength_new?.focus).toEqual({ muscles: ['lats', 'biceps'], from: '2026-12-07', levels: { rug: 'meer', armen: 'meer' } });
    expect(after.forgePlan?.strength_old).toEqual(model.forgePlan?.strength_old);
  });

  it('zonder nadruk geen regel', () => {
    expect(blockEndView(input())!.focusLine).toBeUndefined();
    expect(focusWords(undefined)).toBeUndefined();
  });

  it('R40: valt de lichte week op een rustweek van het loopprogramma, dan zegt het blad dat', () => {
    // Het standaardprogramma begint 7 december 2026; de week van 28 december is een rustweek.
    expect(blockEndView(input({ program, today: '2026-12-28' }))?.runRestLine).toBe(BLOCK_END_RUN_REST);
    expect(blockEndView(input({ program, today: '2026-12-21' }))?.runRestLine).toBeUndefined();
    // Zonder schakelaar (4 weken) ook geen regel.
    expect(blockEndView(input({ program, strategies: [block({ plannedBlockWeeks: 4, plannedEndDate: '2026-11-02' })], today: '2026-12-28' }))?.runRestLine).toBeUndefined();
  });
});

describe('Akkoord aan het blokeinde', () => {
  it('een nieuw blok met dezelfde trainingen, vanaf vandaag', () => {
    const next = blockEndNext({ old: block(), templates, id: 'strength_new', today: '2026-12-07', now: AT });
    expect(next).toMatchObject({
      id: 'strength_new', startDate: '2026-12-07', plannedBlockWeeks: 8, plannedEndDate: '2027-02-01', sessionsPerWeek: 2,
      sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a'], splitType: 'upper_lower', minutesPerSession: 60, status: 'active',
    });
  });

  it('de lengte blijft bij 4, 6 of 8 weken, anders 8', () => {
    expect(nextBlockWeeks(block({ plannedBlockWeeks: 6 }))).toBe(6);
    expect(nextBlockWeeks(block({ plannedBlockWeeks: 4 }))).toBe(4);
    expect(nextBlockWeeks(block({ plannedBlockWeeks: 12 }))).toBe(8);
    expect(nextBlockWeeks(block({ plannedBlockWeeks: undefined }))).toBe(8);
  });

  it('met de schakelaar aan een lichte week in het nieuwe blok, in de eerste hele week', () => {
    const after = blockEndModel({ model: undefined, oldId: 'strength_old', newId: 'strength_new', light: true, today: '2026-12-07', now: AT });
    expect(after.forgePlan?.strength_new?.lightWeeks).toEqual([{ weekStart: '2026-12-07', setsFactor: 0.5, from: 'blokeinde', at: AT }]);
    expect(lightPlanOn(after, '2026-12-09')).toEqual({ setsFactor: 0.5, rirExtra: 2 });
    expect(lightPlanOn(after, '2026-12-14')).toBeUndefined();
    // Op donderdag begint de lichte week de maandag erna.
    const thu = blockEndModel({ model: undefined, oldId: 'strength_old', newId: 'strength_new', light: true, today: '2026-12-10', now: AT });
    expect(lightWeekOn(thu, '2026-12-14')?.weekStart).toBe('2026-12-14');
  });

  it('met de schakelaar uit geen lichte week, en de rest blijft gelijk', () => {
    const model: StrengthSettings = { forgeMode: 'slim' };
    expect(blockEndModel({ model, oldId: 'strength_old', newId: 'strength_new', light: false, today: '2026-12-07', now: AT })).toEqual(model);
  });
});

describe('Liever niet', () => {
  // E5.2
  it('E5.2: het blok loopt vier weken door en het voorstel is weg; alleen het blok verandert', () => {
    const old = block();
    const later = blockEndDeclined(old, '2026-12-01', AT);
    expect(later.plannedEndDate).toBe('2026-12-28');
    expect(later.plannedBlockWeeks).toBe(12);
    expect({ ...later, plannedEndDate: old.plannedEndDate, plannedBlockWeeks: old.plannedBlockWeeks, updatedAt: old.updatedAt }).toEqual(old);
    const model = lightDeclined(undefined, old.id, '2026-12-01');
    expect(blockEndView(input({ strategies: [later], model, today: '2026-12-01' }))).toBeUndefined();
    const v = strengthBlockView({ strategies: [later], templates, strengthModel: undefined, today: '2026-12-07' });
    expect(v.factLine).toBe('2 keer per week, blok tot 28 december');
    expect(v.week).toBe(10);
  });

  it('lang voorbij: vier weken vanaf vandaag', () => {
    const later = blockEndDeclined(block(), '2027-01-20', AT);
    expect(later.plannedEndDate).toBe('2027-02-16');
  });

  it('de lichte week blijft dan vier weken weg', () => {
    const model = lightDeclined(undefined, 'strength_old', '2026-12-07');
    expect(normalizeStrengthSettings(model)?.forgePlan?.strength_old?.lightAsked).toBe('2026-12-07');
  });
});

describe('het losse voorstel (het maximum)', () => {
  const running = block({ startDate: '2026-08-03', plannedBlockWeeks: 20, plannedEndDate: '2026-12-21' });

  it('komt los na 8 weken zonder lichte week, terwijl het blok loopt', () => {
    const v = blockEndView(input({ strategies: [running], today: '2026-09-28' }));
    expect(v?.kind).toBe('licht');
    expect(v?.lightLine).toBe('De week van 28 september: de helft van je sets, zelfde gewicht. Houd bij elke set 2 herhalingen meer over.');
    expect(blockEndView(input({ strategies: [running], today: '2026-09-27' }))).toBeUndefined();
  });

  it('Akkoord schrijft één rij; daarna geen voorstel', () => {
    const model = lightAccepted(undefined, 'strength_old', '2026-09-28', AT);
    expect(model.forgePlan?.strength_old?.lightWeeks).toHaveLength(1);
    expect(blockEndView(input({ strategies: [running], model, today: '2026-09-30' }))).toBeUndefined();
  });

  it('niet als het blok afloopt voor de lichte week om is: dat doet het blokeinde', () => {
    expect(blockEndView(input({ strategies: [block()], today: '2026-11-30' }))).toBeUndefined();
  });

  it('niet bij Beginner', () => {
    expect(blockEndView(input({ strategies: [running], today: '2026-10-05', levels: one('beginner') }))).toBeUndefined();
  });
});

// Lookout fase 5: het blad toonde "Erbij" in maart 2027 voor een blok dat eind oktober begon. Met een planning die bij
// het oude blok past (dezelfde drie trainingen per week) verandert er niets: dan staat er geen Erbij. Een regel Erbij of
// Weg komt alleen als de planning al van het oude blok afweek; de plaatsing kijkt naar alle weken vanaf over twee
// weken, ook na het einde van het nieuwe blok (zoals bij elk Akkoord op een krachtblok).
describe('wat het nieuwe blok met een passende planning doet', () => {
  const old = block({ startDate: '2026-12-07', plannedEndDate: '2027-02-01', sessionsPerWeek: 3, sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'] });
  for (const today of ['2026-10-31', '2027-02-01', '2027-02-04']) {
    it(`op ${today} verandert er niets`, () => {
      const next = blockEndNext({ old, templates, id: 'strength_new', today, now: AT });
      const plan = computeStrengthPlacementPlan(next, plannedSessions, templates, DEFAULT_GOAL_ENGINE_CONFIG.availability, today, [], program, DEFAULT_GOAL_ENGINE_CONFIG.strategy.sameDayPairingPreference);
      const effect = blockEffect({ changes: plan.changes, sessions: plannedSessions, templates, pickedIds: next.sessionTemplateIds.slice(0, next.sessionsPerWeek), addedIds: [], removedIds: [], asOf: today });
      expect(plan.changes).toEqual([]);
      expect(effect.firstWeek).toEqual([]);
      expect(effect.weeksNotFitting).toBe(0);
    });
  }
});

// Krachtblok-wizard fase 6: Rustig terug beginnen op dezelfde plek. Nagemaakte pauze van zes weken.
describe('Rustig terug beginnen (fase 6)', () => {
  const pauseLog = { id: 'l-oud', templateId: 'tpl_upper_a', type: 'strength', completedDate: '2026-10-26', completedAt: '2026-10-26T10:00:00.000Z', variant: 'full', durationMinutes: 60 } as unknown as BlockEndInput['logs'][number];
  const next = [{ id: 'p-next', templateId: 'tpl_upper_a', scheduledDate: '2026-12-08', status: 'planned' }] as unknown as NonNullable<BlockEndInput['planned']>;
  const running = block({ plannedEndDate: '2027-01-31', plannedBlockWeeks: 17 });

  it('loopt het blok nog, dan een eigen blad met de pauze en het plan', () => {
    const v = blockEndView(input({ strategies: [running], logs: [pauseLog], planned: next }))!;
    expect(v.kind).toBe('herstart');
    expect(v.title).toBe('Rustig terug beginnen');
    expect(v.factLine).toBe('Je laatste krachttraining was 6 weken geleden.');
    expect(v.restart?.weeks).toEqual([0.5, 0.75]);
    expect(v.lightLine).toContain('de helft van je sets');
  });

  it('zonder geplande sessies of zonder pauze geen herstart', () => {
    expect(blockEndView(input({ strategies: [running], logs: [pauseLog] }))?.kind).not.toBe('herstart');
    const recent = { ...pauseLog, completedDate: '2026-11-30' } as typeof pauseLog;
    expect(blockEndView(input({ strategies: [running], logs: [recent], planned: next }))?.kind).not.toBe('herstart');
  });

  it('R45: liep het blok af in de pauze, dan is de schakelaar aan het blokeinde de herstart, ook bij 4 weken', () => {
    const four = block({ plannedBlockWeeks: 4, plannedEndDate: '2026-11-30' });
    const v = blockEndView(input({ strategies: [four], logs: [pauseLog], planned: next, levels: one('beginner') }))!;
    expect(v).toMatchObject({ kind: 'blokeinde', lightOffered: true, lightDefault: true, lightToggle: 'Begin rustig terug', lightWeekStart: '2026-12-07' });
    expect(v.runRestLine).toBeUndefined();
    const after = blockEndModel({ model: undefined, oldId: 'strength_old', newId: 'strength_new', light: true, today: '2026-12-07', now: AT, restart: v.restart! });
    expect(after.forgePlan?.strength_new?.lightWeeks?.map((r) => [r.weekStart, r.setsFactor, r.from])).toEqual([['2026-12-07', 0.5, 'pauze'], ['2026-12-14', 0.75, 'pauze']]);
    expect(lightPlanOn(after, '2026-12-15')).toEqual({ setsFactor: 0.75, rirExtra: 0, restart: true });
    // Met de schakelaar uit geen rijen, wel een antwoord op de pauze (Warden fase 6, punt 1).
    const off = blockEndModel({ model: undefined, oldId: 'strength_old', newId: 'strength_new', light: false, today: '2026-12-07', now: AT, restart: v.restart! });
    expect(off.forgePlan?.strength_new).toBeUndefined();
    expect(off.forgePlan?.strength_old).toEqual({ restartAsked: '2026-10-26' });
  });

  it('Warden punt 1: na Akkoord met de schakelaar uit komt het nieuwe blok niet met Rustig terug', () => {
    const four = block({ plannedBlockWeeks: 4, plannedEndDate: '2026-11-30' });
    const v = blockEndView(input({ strategies: [four], logs: [pauseLog], planned: next }))!;
    const off = blockEndModel({ model: undefined, oldId: 'strength_old', newId: 'strength_new', light: false, today: '2026-12-07', now: AT, restart: v.restart! });
    const fresh = blockEndNext({ old: four, templates, id: 'strength_new', today: '2026-12-07', now: AT })!;
    const after = blockEndView(input({ strategies: [{ ...four, status: 'completed' }, fresh], model: off, logs: [pauseLog], planned: next }));
    expect(after?.kind).not.toBe('herstart');
    expect(after?.restart).toBeUndefined();
  });

  it('Warden punt 7: aan het blokeinde geen lichte week zolang er een herstartweek loopt', () => {
    const model: StrengthSettings = { forgePlan: { strength_old: { lightWeeks: [{ weekStart: '2026-12-07', setsFactor: 0.5, from: 'pauze', at: '2026-12-01T09:00:00.000Z' }] } } };
    const v = blockEndView(input({ model }))!;
    expect(v.kind).toBe('blokeinde');
    expect(v.lightOffered).toBe(false);
    // Gestopt telt niet meer.
    const stopped: StrengthSettings = { forgePlan: { strength_old: { lightWeeks: [{ weekStart: '2026-12-07', setsFactor: 0.5, from: 'pauze', at: '2026-12-01T09:00:00.000Z', undoneAt: '2026-12-02T09:00:00.000Z' }] } } };
    expect(blockEndView(input({ model: stopped }))!.lightOffered).toBe(true);
  });

  it('zonder pauze blijft de schakelaar de lichte week', () => {
    expect(blockEndView(input())!.lightToggle).toBe('Begin met een lichte week');
  });
});
