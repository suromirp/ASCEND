import { describe, expect, it } from 'vitest';
import type { TrainingAvailability } from '../models/goalEngineConfig';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import type { PlannedSession, SessionTemplate } from '../models/training';
import { NO_CHANGE_LINE, blockEffect, noDayLine } from './strengthBlockChange';
import { computeStrengthPlacementPlan } from './strengthScheduling';

// Het gevolg van een wijziging in het Krachtblok, in gewone woorden (randgevallen 9 en 10 van
// docs/onderhoud/2026-12-04-krachtblok-fix-ontwerp.md). Nagemaakte week; vandaag is woensdag 9 september 2026,
// de voorspelling begint maandag 21 september.
const ASOF = '2026-09-09';
const availability: TrainingAvailability = { allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], dailyTimeBudget: {}, longSessionDays: ['sun'], temporaryExceptions: [] };
const tpl = (id: string, name: string, heavy: boolean): SessionTemplate => ({
  id,
  name,
  type: 'strength',
  durationVariants: { full: 60 },
  baseStressProfile: { lowerBodyLoad: heavy ? 'heavy' : 'none', impact: heavy ? 'light' : 'none', eccentricLoad: heavy ? 'moderate' : 'none', intensity: 'moderate' },
});
const TEMPLATES = [tpl('tpl_upper_a', 'Bovenlichaam A', false), tpl('tpl_lower_a', 'Benen A', true), tpl('tpl_upper_b', 'Bovenlichaam B', false)];
const MONDAYS = ['2026-09-21', '2026-09-28', '2026-10-05'];
const day = (monday: string, n: number) => { const d = new Date(`${monday}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const planned = (id: string, templateId: string, monday: string, n: number, status: PlannedSession['status'] = 'planned'): PlannedSession => ({ id, templateId, scheduledDate: day(monday, n), weekStartDate: monday, status, order: 0 });
const weeks = (templateIds: string[]): PlannedSession[] => MONDAYS.flatMap((m, w) => templateIds.map((t, i) => planned(`p${w}_${i}`, t, m, i * 2)));

const strategy = (ids: string[]): StrengthProgramStrategy => ({
  id: 's1', source: 'manual', startDate: '2026-09-01', plannedBlockWeeks: 8, plannedEndDate: '2026-10-27', sessionsPerWeek: ids.length, splitType: 'upper_lower', sessionTemplateIds: ids, status: 'active', createdAt: '2026-09-01T08:00:00.000Z', updatedAt: '2026-09-01T08:00:00.000Z',
});

describe('blockEffect', () => {
  it('9. een voorstel zonder wijzigingen zegt dat de planning al klopt', () => {
    const sessions = weeks(['tpl_upper_a', 'tpl_lower_a']);
    const plan = computeStrengthPlacementPlan(strategy(['tpl_upper_a', 'tpl_lower_a']), sessions, TEMPLATES, availability, ASOF, []);
    const e = blockEffect({ changes: plan.changes, sessions, templates: TEMPLATES, pickedIds: ['tpl_upper_a', 'tpl_lower_a'], addedIds: [], removedIds: [], asOf: ASOF });
    expect(e.where).toBe(NO_CHANGE_LINE);
    expect(e.headline).toBeUndefined();
    expect(e.firstWeek).toEqual([]);
    expect(e.warning).toBeUndefined();
  });

  it('9. een training erbij verandert drie weken en toont hoogstens drie regels van de eerste week', () => {
    const sessions = weeks(['tpl_upper_a', 'tpl_lower_a']);
    const picked = ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'];
    const plan = computeStrengthPlacementPlan(strategy(picked), sessions, TEMPLATES, availability, ASOF, []);
    const e = blockEffect({ changes: plan.changes, sessions, templates: TEMPLATES, pickedIds: picked, addedIds: ['tpl_upper_b'], removedIds: [], asOf: ASOF });
    expect(e.headline).toBe('Vanaf ma 21 september: Bovenlichaam B erbij.');
    expect(e.weeksChanged).toBe(3);
    expect(e.where).toBe('3 weken veranderen. Deze en volgende week blijven staan.');
    expect(e.firstWeek.length).toBeGreaterThan(0);
    expect(e.firstWeek.length).toBeLessThanOrEqual(3);
    expect(e.firstWeek[0]).toMatch(/^Erbij: \w+ \d+ \w+, Bovenlichaam B$/);
    expect(e.warning).toBeUndefined();
  });

  it('9. een training weg noemt hem met naam, en één week is enkelvoud', () => {
    const all = ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'];
    const sessions = weeks(all).filter((s) => s.weekStartDate === '2026-09-21');
    const plan = computeStrengthPlacementPlan(strategy(['tpl_upper_a', 'tpl_lower_a']), sessions, TEMPLATES, availability, ASOF, []);
    const e = blockEffect({ changes: plan.changes, sessions, templates: TEMPLATES, pickedIds: ['tpl_upper_a', 'tpl_lower_a'], addedIds: [], removedIds: ['tpl_upper_b'], asOf: ASOF });
    expect(e.headline).toBe('Vanaf ma 21 september: Bovenlichaam B weg.');
    expect(e.where).toBe('1 week verandert. Deze en volgende week blijven staan.');
    expect(e.firstWeek).toHaveLength(1);
    expect(e.firstWeek[0]).toMatch(/^Weg: \w+ \d+ \w+, Bovenlichaam B$/);
  });

  it('9. erbij en weg samen staan in één kopregel', () => {
    const e = blockEffect({ changes: [], sessions: [], templates: TEMPLATES, pickedIds: [], addedIds: ['tpl_lower_a'], removedIds: ['tpl_upper_b'], asOf: ASOF });
    expect(e.headline).toBe('Vanaf ma 21 september: Benen A erbij, Bovenlichaam B weg.');
  });

  it('9. een week waar niet alles past geeft de amber regel met het juiste aantal', () => {
    const picked = ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'];
    const sessions = [
      ...weeks(picked).filter((s) => s.weekStartDate === '2026-09-21'),
      planned('x1', 'tpl_upper_a', '2026-09-28', 0),
      planned('x2', 'tpl_lower_a', '2026-10-05', 0),
      planned('x3', 'tpl_upper_b', '2026-10-05', 2, 'skipped'),
    ];
    const e = blockEffect({ changes: [], sessions, templates: TEMPLATES, pickedIds: picked, addedIds: [], removedIds: [], asOf: ASOF });
    expect(e.weeksNotFitting).toBe(2);
    expect(e.warning).toBe('In 2 weken past niet alles. Die weken krijgen minder krachttrainingen.');
  });

  it('10. het gevolg bevat nooit de woorden van de motor', () => {
    const sessions = weeks(['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b']);
    const plan = computeStrengthPlacementPlan(strategy(['tpl_upper_a', 'tpl_lower_a']), sessions, TEMPLATES, availability, ASOF, []);
    const e = blockEffect({ changes: plan.changes, sessions, templates: TEMPLATES, pickedIds: ['tpl_upper_a', 'tpl_lower_a'], addedIds: [], removedIds: ['tpl_upper_b'], asOf: ASOF });
    const text = [e.headline, e.where, ...e.firstWeek, e.warning].join(' ');
    for (const word of ['hoort niet meer bij', 'Krachtblok-herverdeling', 'Die weken kloppen']) expect(text).not.toContain(word);
  });
});

describe('noDayLine (I-359)', () => {
  const NO_DAY = 'In 2 weken is er geen dag voor nog een krachttraining: elke dag heeft al een training, is geen trainingsdag van je of ligt te dicht op een zware dag. Daar past hij alleen als je een andere training verplaatst of schrapt.';
  it('haalt de zin ook uit een voorstel mét wijzigingen', () => {
    const consequences = `Ook deze en volgende week veranderen. Eerst een voorstel, pas na Akkoord verandert er iets. ${NO_DAY}`;
    expect(noDayLine(consequences)).toBe(NO_DAY);
    expect(noDayLine(NO_DAY)).toBe(NO_DAY);
  });
  it('geeft niets als alles past', () => {
    expect(noDayLine('Die weken kloppen al met je krachtblok.')).toBeUndefined();
    expect(noDayLine(undefined)).toBeUndefined();
  });
});
