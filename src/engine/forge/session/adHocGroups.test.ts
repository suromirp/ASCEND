import { describe, expect, it } from 'vitest';
import { AD_HOC_GROUP_LABEL, AD_HOC_GROUP_ORDER, adHocChoices, adHocDefault, adHocGroupOf, adHocGroups } from './adHocGroups';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { SessionTemplate } from '../../../models/training';
import { withSportNames } from '../../history/sportTemplate';

const t = (id: string, name: string, type: SessionTemplate['type'], extra: Partial<SessionTemplate> = {}) => ({ id, name, type, durationVariants: { full: 30, short: 20, minimum: 10 }, ...extra }) as SessionTemplate;
const demo = buildDefaultProgramData().templates;

describe('Losse training: first the sport', () => {
  it('five buttons in the fixed order: Wandelen, Hardlopen, Fietsen, Kracht, Anders', () => {
    expect(AD_HOC_GROUP_ORDER).toEqual(['hiking', 'running', 'cycling', 'strength', 'other']);
    expect(AD_HOC_GROUP_ORDER.map((k) => AD_HOC_GROUP_LABEL[k])).toEqual(['Wandelen', 'Hardlopen', 'Fietsen', 'Kracht', 'Anders']);
  });

  it('only a button for a sport with a training', () => {
    expect(adHocGroups([t('r1', 'Duurloop', 'cardio')])).toEqual(['running']);
    expect(adHocGroups(demo)).toEqual(['hiking', 'running', 'cycling', 'strength']);
  });

  it('strength is a kind, even with a sport on it; a recovery walk is walking', () => {
    expect(adHocGroupOf(t('s', 'Kracht', 'strength', { sport: 'running' }))).toBe('strength');
    expect(adHocGroupOf(demo.find((x) => x.id === 'tpl_herstel')!)).toBe('hiking');
    expect(adHocGroupOf(t('p1', 'Padel', 'cardio', { countedSport: 'padel' } as Partial<SessionTemplate>))).toBe('other');
  });
});

describe('Losse training: the default of a sport', () => {
  it('in the demo programme: walk, easy endurance run, bike ride; strength without a default', () => {
    expect(adHocDefault(demo, 'hiking')?.name).toBe('Wandeling');
    expect(adHocDefault(demo, 'hiking')?.notes).toBeUndefined();
    expect(adHocDefault(demo, 'running')?.name).toBe('Rustige duurloop');
    expect(adHocDefault(demo, 'cycling')?.name).toBe('Fietstocht');
    expect(adHocDefault(demo, 'strength')).toBeUndefined();
    expect(adHocDefault(demo, 'other')).toBeUndefined();
  });

  it('without the fixed training the shortest easy one, never a heavy one or a test', () => {
    const list = [
      t('a', 'Intervallen', 'cardio', { sport: 'running', roles: ['hard_run'], durationVariants: { full: 20, short: 15, minimum: 10 } } as Partial<SessionTemplate>),
      t('b', 'Lange loop', 'cardio', { sport: 'running', durationVariants: { full: 90, short: 60, minimum: 30 } } as Partial<SessionTemplate>),
      t('c', 'Korte loop', 'cardio', { sport: 'running', durationVariants: { full: 30, short: 20, minimum: 10 } } as Partial<SessionTemplate>),
    ];
    expect(adHocDefault(list, 'running')?.name).toBe('Korte loop');
  });

  it('Welke training precies?: only that sport, by name', () => {
    expect(adHocChoices(demo, 'hiking').map((x) => x.name)).toEqual(['Bergop wandelen', 'Bergtocht', 'Herstelwandeling', 'IJktocht', 'Rugzakwandeling', 'Trap af', 'Wandeldag 1 van 2', 'Wandeling']);
    expect(adHocChoices(demo, 'running').every((x) => adHocGroupOf(x) === 'running')).toBe(true);
  });
});

describe('Losse training: Zwemmen, Padel and Voetbal are always under Anders', () => {
  it('also without a role: withSportNames puts them in the list of Anders', () => {
    const all = withSportNames(demo);
    expect(adHocGroups(all)).toContain('other');
    expect(adHocChoices(all, 'other').map((x) => x.name)).toEqual(['Padel', 'Voetbal', 'Yoga', 'Zwemmen']);
  });
  it('without withSportNames (the planning and the leg index) they are not there', () => {
    expect(adHocGroups(demo)).not.toContain('other');
  });
});
