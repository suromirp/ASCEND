import { describe, expect, it } from 'vitest';
import { legRestHours, stressProfileOf } from './sportStress';
import { anySportDefinition, COUNTED_SPORTS, sportOfExternalType, countedSportOfExternalType, SPORT_IDS } from '../../data/sports';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { legSpacingDays, isLegHeavyTemplate } from '../planning/scheduler';
import { resolveEffectiveStressProfile } from '../body/stressProfile';
import { templateSport } from './sports';

const { templates } = buildDefaultProgramData();
const tpl = (id: string) => templates.find((t) => t.id === id)!;

describe('the new sports as data', () => {
  it('swimming, padel, football and yoga only count, ASCEND does not plan them', () => {
    expect(COUNTED_SPORTS.map((s) => s.id)).toEqual(['swimming', 'padel', 'football', 'yoga']);
    expect(COUNTED_SPORTS.map((s) => s.pictogram)).toEqual(['zwemmen', 'padel', 'voetbal', 'rekken']);
    for (const s of COUNTED_SPORTS) {
      expect(s.plannable).toBe(false);
      expect(s.roles).toEqual(['fixed', 'count', 'off']);
      expect(s.colorToken).toBe('var(--color-sage)');
    }
  });

  it('importing stays off: they do not belong to the ordinary sports', () => {
    expect(SPORT_IDS).toEqual(['running', 'hiking', 'cycling']);
    expect(sportOfExternalType('Swim')).toBeUndefined();
    expect(countedSportOfExternalType('Swim')).toBe('swimming');
    expect(countedSportOfExternalType('Soccer')).toBe('football');
    expect(countedSportOfExternalType('Tennis')).toBeUndefined();
  });
});

describe('stressProfileOf', () => {
  it('swimming: no impact and no braking, the upper body works', () => {
    const p = stressProfileOf(anySportDefinition('swimming'));
    expect(p).toMatchObject({ lowerBodyLoad: 'none', impact: 'none', eccentricLoad: 'none', upperBodyLoad: 'heavy', intensity: 'moderate', cardioLoad: 'moderate' });
  });

  it('padel: stop and start makes it a heavy leg day', () => {
    expect(stressProfileOf(anySportDefinition('padel'))).toMatchObject({ lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'moderate' });
  });

  it('football: heavy impact and heavy braking', () => {
    expect(stressProfileOf(anySportDefinition('football'), 'high')).toMatchObject({ lowerBodyLoad: 'heavy', impact: 'heavy', eccentricLoad: 'heavy', intensity: 'high', cardioLoad: 'heavy' });
  });

  it('cycling keeps the profile of the bike trek, so the leg index stays equal', () => {
    const bike = resolveEffectiveStressProfile(tpl('tpl_bike'));
    const p = stressProfileOf(anySportDefinition('cycling'), 'low');
    expect(p).toMatchObject({ lowerBodyLoad: bike.lowerBodyLoad, impact: bike.impact, eccentricLoad: bike.eccentricLoad, intensity: bike.intensity, upperBodyLoad: bike.upperBodyLoad });
  });
});

describe('legRestHours', () => {
  it('the sports: football match 72, football training and padel 48, swimming and cycling nothing', () => {
    expect(legRestHours(stressProfileOf(anySportDefinition('football'), 'high'))).toBe(72);
    expect(legRestHours(stressProfileOf(anySportDefinition('football'), 'moderate'))).toBe(48);
    expect(legRestHours(stressProfileOf(anySportDefinition('padel'), 'high'))).toBe(48);
    expect(legRestHours(stressProfileOf(anySportDefinition('swimming')))).toBe(0);
    expect(legRestHours(stressProfileOf(anySportDefinition('cycling')))).toBe(0);
  });

  it('gives for every template the same rest as the existing rule after a heavy leg day', () => {
    // The rest after a sport is checked against a hard run and against strength.
    for (const next of [tpl('tpl_hills_descent'), tpl('tpl_lower_a')]) {
      for (const t of templates.filter(isLegHeavyTemplate)) {
        const hours = legRestHours(resolveEffectiveStressProfile(t), { hike: templateSport(t) === 'hiking' });
        expect({ id: t.id, next: next.id, hours }).toEqual({ id: t.id, next: next.id, hours: (legSpacingDays(t, next) + 1) * 24 });
      }
    }
  });

  it('the mountain trek stays 72 hours', () => {
    expect(legRestHours(resolveEffectiveStressProfile(tpl('tpl_mountain_hike')), { hike: true })).toBe(72);
  });
});
