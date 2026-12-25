import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { SessionLog } from '../../models/training';
import { activityToDraft } from '../integrations/activityImport/activityDraft';
import { proposeImport } from '../integrations/activityImport/proposeImport';
import type { ExternalActivity } from '../integrations/activityImport/externalActivity';
import { autoCustomSports, customIdOf, customLabelOf, customQuestionLine, customTemplate, parseCustomSports, pendingCustomSports, type CustomSport } from './customSport';
import { withCountingSports } from './sportTemplate';
import { legFatigueOn } from '../body/legFatigue';
import { logKindLabel, logSport } from './sports';
import { mapIntervalsActivity } from '../../integrations/intervals/activities';
import { countedSportOfExternalType } from '../../data/sports';
import { resolveEffectiveStressProfile } from '../body/stressProfile';

const { templates } = buildDefaultProgramData();
const D = '2026-11-05';
const tennis = (minutes = 75): ExternalActivity => ({ externalId: `test:tennis:${minutes}`, source: 'garmin', start: `${D}T19:00:00`, kind: 'other', durationSec: minutes * 60, treadmill: false, otherType: 'Tennis' });
const legsTennis: CustomSport = { id: 'custom_tennis', label: 'Tennis', type: 'Tennis', feel: 'legs', role: 'count' };

describe('yoga as a data row', () => {
  it('is recognised by its type, without code', () => {
    expect(countedSportOfExternalType('Yoga')).toBe('yoga');
  });
});

describe('the source names the type, ASCEND stores it under its own name', () => {
  it('an unknown type from intervals.icu becomes otherType; a known sport does not', () => {
    const raw = { id: 'i1', start_date_local: `${D}T19:00:00`, moving_time: 4500, type: 'Tennis' };
    expect(mapIntervalsActivity(raw)?.otherType).toBe('Tennis');
    expect(mapIntervalsActivity({ ...raw, type: 'Padel' })?.otherType).toBeUndefined();
    expect(mapIntervalsActivity({ ...raw, type: 'Run' })?.otherType).toBeUndefined();
    expect(customIdOf('Rock_Climbing')).toBe('custom_rock_climbing');
    expect(customLabelOf('VirtualRowing')).toBe('Virtual rowing');
  });
});

describe('you did something new', () => {
  it('asks how it counts, until you answer', () => {
    const qs = pendingCustomSports([tennis()], {}, D);
    expect(qs.map((q) => q.type)).toEqual(['Tennis']);
    expect(customQuestionLine(qs[0])).toBe('Je deed iets nieuws: tennis. Hoe telt dit?');
    expect(pendingCustomSports([tennis()], { customSports: [legsTennis] }, D)).toEqual([]);
    expect(pendingCustomSports([tennis()], { customSports: [{ ...legsTennis, role: 'off' }] }, D)).toEqual([]);
  });

  it('with Vragen bij een nieuwe sport off it counts right away, with the whole body as assumption', () => {
    expect(pendingCustomSports([tennis()], { sportCounting: { askNew: false } }, D)).toEqual([]);
    expect(autoCustomSports([tennis()], { sportCounting: { askNew: false } })).toEqual([{ id: 'custom_tennis', label: 'Tennis', type: 'Tennis', feel: 'whole', role: 'count' }]);
  });

  it('the answer fills in the traits: legs, arms and shoulders, or the whole body', () => {
    expect(resolveEffectiveStressProfile(customTemplate(legsTennis)).lowerBodyLoad).toBe('moderate');
    expect(resolveEffectiveStressProfile(customTemplate({ ...legsTennis, feel: 'arms' }))).toMatchObject({ lowerBodyLoad: 'none', upperBodyLoad: 'heavy' });
  });

  it('reads defensively', () => {
    expect(parseCustomSports([legsTennis, { type: 'Tennis', feel: 'legs', role: 'count' }, { type: 'X', feel: 'voeten', role: 'count' }, 'rommel'])).toEqual({ value: [legsTennis], skipped: 3 });
  });
});

describe('meetellen', () => {
  const all = withCountingSports(templates, { customSports: [legsTennis] });

  it('an own sport that counts becomes a proposal under its own template, not a run', () => {
    expect(proposeImport(tennis(), [], templates, [])).toBeUndefined();
    const p = proposeImport(tennis(), [], all, []);
    expect(p?.template?.id).toBe('sport_custom_tennis');
    const draft = activityToDraft(tennis(), p!.template!);
    expect(draft.customSport).toBe('custom_tennis');
    const log = { ...draft, id: 'x' } as SessionLog;
    expect(logSport(log)).toBeUndefined();
    expect(logKindLabel(log)).toBe('Tennis');
  });

  it('counts for your legs, with Negeren it does not', () => {
    const log: SessionLog = { id: 't1', templateId: 'sport_custom_tennis', type: 'cardio', customSport: 'custom_tennis', completedDate: D, completedAt: `${D}T20:30:00Z`, variant: 'custom', durationMinutes: 75, rpe: 6, source: 'garmin' };
    const on = legFatigueOn('2026-11-06', { logs: [log], plannedSessions: [], templates: all, today: D }).index;
    const off = legFatigueOn('2026-11-06', { logs: [log], plannedSessions: [], templates: withCountingSports(templates, { customSports: [{ ...legsTennis, role: 'off' }] }), today: D }).index;
    expect(on).toBeGreaterThan(0);
    expect(off).toBe(0);
  });
});
