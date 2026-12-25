import { describe, expect, it } from 'vitest';
import type { TrainingAvailability } from '../../../models/goalEngineConfig';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import type { PlannedSession, SessionTemplate } from '../../../models/training';
import { NO_CHANGE_LINE, blockEffect, noDayLine, otherTrainings } from './strengthBlockChange';
import { computeStrengthPlacementPlan } from './strengthScheduling';

// Today is a Wednesday; the forecast starts on a Monday, in week +2.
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
  it('a proposal without changes says that the planning is already right', () => {
    const sessions = weeks(['tpl_upper_a', 'tpl_lower_a']);
    const plan = computeStrengthPlacementPlan(strategy(['tpl_upper_a', 'tpl_lower_a']), sessions, TEMPLATES, availability, ASOF, []);
    const e = blockEffect({ changes: plan.changes, sessions, templates: TEMPLATES, pickedIds: ['tpl_upper_a', 'tpl_lower_a'], addedIds: [], removedIds: [], asOf: ASOF });
    expect(e.where).toBe(NO_CHANGE_LINE);
    expect(e.headline).toBeUndefined();
    expect(e.firstWeek).toEqual([]);
    expect(e.warning).toBeUndefined();
  });

  it('one more training changes three weeks and shows at most three lines of the first week', () => {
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

  it('one training less names it by name, and one week is singular', () => {
    const all = ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'];
    const sessions = weeks(all).filter((s) => s.weekStartDate === '2026-09-21');
    const plan = computeStrengthPlacementPlan(strategy(['tpl_upper_a', 'tpl_lower_a']), sessions, TEMPLATES, availability, ASOF, []);
    const e = blockEffect({ changes: plan.changes, sessions, templates: TEMPLATES, pickedIds: ['tpl_upper_a', 'tpl_lower_a'], addedIds: [], removedIds: ['tpl_upper_b'], asOf: ASOF });
    expect(e.headline).toBe('Vanaf ma 21 september: Bovenlichaam B weg.');
    expect(e.where).toBe('1 week verandert. Deze en volgende week blijven staan.');
    expect(e.firstWeek).toHaveLength(1);
    expect(e.firstWeek[0]).toMatch(/^Weg: \w+ \d+ \w+, Bovenlichaam B$/);
  });

  it('added and removed together are in one heading', () => {
    const e = blockEffect({ changes: [], sessions: [], templates: TEMPLATES, pickedIds: [], addedIds: ['tpl_lower_a'], removedIds: ['tpl_upper_b'], asOf: ASOF });
    expect(e.headline).toBe('Vanaf ma 21 september: Benen A erbij, Bovenlichaam B weg.');
  });

  it('new trainings with the names of the old ones are not "erbij" and "weg"', () => {
    const templates = [...TEMPLATES, tpl('nieuw_a', 'Bovenlichaam A', false)];
    expect(blockEffect({ changes: [], sessions: [], templates, pickedIds: [], addedIds: ['nieuw_a'], removedIds: ['tpl_upper_a'], asOf: ASOF }).headline).toBe('Vanaf ma 21 september: nieuwe trainingen met dezelfde namen.');
  });

  it('of new trainings only the names that differ come and go', () => {
    const templates = [...TEMPLATES, tpl('nieuw_a', 'Bovenlichaam A', false), tpl('nieuw_b', 'Benen B', false)];
    expect(blockEffect({ changes: [], sessions: [], templates, pickedIds: [], addedIds: ['nieuw_a', 'nieuw_b'], removedIds: ['tpl_upper_a', 'tpl_lower_a'], asOf: ASOF }).headline).toBe('Vanaf ma 21 september: nieuwe trainingen, Benen B erbij, Benen A weg.');
  });

  it('a run that goes or moves is counted by name, the trainings of the block are not', () => {
    const templates = [...TEMPLATES, { id: 'run', name: 'Rustige duurloop' }];
    const sessions = [...MONDAYS.map((m, i) => planned(`r${i}`, 'run', m, 3)), ...weeks(['tpl_upper_a'])];
    const changes = [
      ...['r0', 'r1', 'p0_0'].map((id) => ({ action: 'remove' as const, plannedSessionId: id, fromDate: '2026-09-24', reason: '' })),
      { action: 'move' as const, plannedSessionId: 'r2', fromDate: '2026-10-08', toDate: '2026-10-09', reason: '' },
    ];
    expect(otherTrainings({ changes, sessions, templates, blockIds: ['tpl_upper_a'] })).toEqual({ gone: [{ name: 'Rustige duurloop', count: 2 }], moved: [{ name: 'Rustige duurloop', count: 1 }] });
  });

  it('a week where not everything fits gives the amber line with the right number', () => {
    const picked = ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'];
    const sessions = [
      ...weeks(picked).filter((s) => s.weekStartDate === '2026-09-21'),
      planned('x1', 'tpl_upper_a', '2026-09-28', 0),
      planned('x2', 'tpl_lower_a', '2026-10-05', 0),
      planned('x3', 'tpl_upper_b', '2026-10-05', 2, 'skipped'),
    ];
    const e = blockEffect({ changes: [], sessions, templates: TEMPLATES, pickedIds: picked, addedIds: [], removedIds: [], asOf: ASOF });
    expect(e.weeksNotFitting).toBe(2);
    expect(e.warning).toBe('In de weken van 28 september en 5 oktober past niet alles, dus dan doe je minder vaak kracht.');
  });

  it('the consequence never contains the words of the engine', () => {
    const sessions = weeks(['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b']);
    const plan = computeStrengthPlacementPlan(strategy(['tpl_upper_a', 'tpl_lower_a']), sessions, TEMPLATES, availability, ASOF, []);
    const e = blockEffect({ changes: plan.changes, sessions, templates: TEMPLATES, pickedIds: ['tpl_upper_a', 'tpl_lower_a'], addedIds: [], removedIds: ['tpl_upper_b'], asOf: ASOF });
    const text = [e.headline, e.where, ...e.firstWeek, e.warning].join(' ');
    for (const word of ['hoort niet meer bij', 'Krachtblok-herverdeling', 'Die weken kloppen']) expect(text).not.toContain(word);
  });
});

describe('noDayLine', () => {
  const WHY = '. Elke dag heeft al een training, is geen trainingsdag van je of ligt te dicht op een zware dag, dus hij past alleen als je een andere training verplaatst of schrapt.';
  it('also takes the sentence out of a proposal with changes', () => {
    for (const where of ['3 van de komende weken', 'de week van 4 januari 2027', 'de weken van 28 december en 4 januari 2027']) {
      const noDay = `Je hebt geen dag voor nog een krachttraining in ${where}${WHY}`;
      const consequences = `Ook deze en volgende week veranderen. Eerst een voorstel, pas na Akkoord verandert er iets. ${noDay}`;
      expect(noDayLine(consequences)).toBe(noDay);
      expect(noDayLine(noDay)).toBe(noDay);
    }
  });
  it('gives nothing if everything fits', () => {
    expect(noDayLine('Die weken kloppen al met je krachtblok.')).toBeUndefined();
    expect(noDayLine(undefined)).toBeUndefined();
  });
});
