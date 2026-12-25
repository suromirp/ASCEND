import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { hasRole, idHasRole, idIsTestOrRace, isGymStrengthTemplate, isTestOrRace, templateRoles } from './templateRoles';
import type { TemplateRole } from '../../models/training';

describe('templateRoles', () => {
  const templates = buildDefaultProgramData().templates;

  it('sets the roles on the built-in templates', () => {
    const long = templates.find((t) => t.id === 'tpl_long_run')!;
    expect(long.roles).toEqual(expect.arrayContaining(['long', 'key', 'easy_pace']));
    expect(hasRole(templates.find((t) => t.id === 'tpl_race')!, 'race')).toBe(true);
  });

  it('gives hill intervals the role hills, for an own hill training too', () => {
    expect(templates.find((t) => t.id === 'tpl_hill_intervals')!.roles).toContain('hills');
    // A stored template without the field gets the role that belongs to its id.
    expect(hasRole({ id: 'tpl_hill_intervals' }, 'hills')).toBe(true);
    // A template of your own carries the role itself.
    expect(hasRole({ id: 'tpl_eigen_heuvels', roles: ['hills'] }, 'hills')).toBe(true);
    expect(hasRole({ id: 'tpl_eigen_heuvels' }, 'hills')).toBe(false);
    expect(hasRole({ id: 'tpl_easy_run' }, 'hills')).toBe(false);
  });

  it('falls back to the roles of the id for a stored template without the field', () => {
    expect(hasRole({ id: 'tpl_mountain_hike' }, 'long')).toBe(true);
    expect(hasRole({ id: 'tpl_easy_run' }, 'long')).toBe(false);
    expect(templateRoles({ id: 'tpl_unknown' })).toEqual([]);
  });

  it('lets the roles on the template win over the fallback', () => {
    expect(hasRole({ id: 'tpl_long_run', roles: [] }, 'long')).toBe(false);
    expect(hasRole({ id: 'tpl_padel', roles: ['long'] }, 'long')).toBe(true);
  });

  it('looks up by id with the templates included, otherwise with the fallback', () => {
    const own = new Map([['tpl_padel', { id: 'tpl_padel', roles: ['test' as const] }]]);
    expect(idHasRole('tpl_padel', 'test', own)).toBe(true);
    expect(idHasRole('tpl_padel', 'test')).toBe(false);
    expect(idHasRole('tpl_test_run', 'test')).toBe(true);
    expect(idHasRole('tpl_test_run', 'test', [{ id: 'tpl_test_run', roles: [] }])).toBe(false);
  });

  it('knows test and race together', () => {
    expect(isTestOrRace({ id: 'tpl_test_run' })).toBe(true);
    expect(isTestOrRace({ id: 'tpl_race' })).toBe(true);
    expect(idIsTestOrRace('tpl_easy_run')).toBe(false);
  });
});

// The ids per role stand here in full, so that a change of the table in `data/templateRoles.ts`
// stands out.
describe('roles equal to the old id lists', () => {
  const OLD: Record<string, string[]> = {
    long: ['tpl_long_run', 'tpl_mountain_hike'],
    key: ['tpl_long_run', 'tpl_mountain_hike'],
    test: ['tpl_test_run'],
    race: ['tpl_race'],
    easy_pace: ['tpl_easy_run', 'tpl_recovery_run', 'tpl_long_run'],
    hard_run: ['tpl_progression_run', 'tpl_fartlek', 'tpl_tempo_run', 'tpl_intervals', 'tpl_hill_intervals'],
    hard_load: ['tpl_hill_intervals', 'tpl_hills_descent', 'tpl_intervals', 'tpl_tempo_run'],
    hard_effort: ['tpl_hill_intervals', 'tpl_intervals', 'tpl_test_run', 'tpl_race'],
    ask_legs: ['tpl_test_run', 'tpl_race', 'tpl_tempo_run', 'tpl_intervals', 'tpl_hill_intervals', 'tpl_hills_descent'],
    before_race_out: ['tpl_hill_intervals', 'tpl_hills_descent', 'tpl_intervals', 'tpl_lower_a', 'tpl_lower_b'],
    walked_down: ['tpl_hill_intervals'],
    blocks: ['tpl_tempo_run', 'tpl_intervals'],
    hills: ['tpl_hill_intervals'],
    extra: ['tpl_strides_run', 'tpl_fartlek', 'tpl_progression_run', 'tpl_recovery_run', 'tpl_bergconditie', 'tpl_ruck_walk'],
  };
  const ids = [...new Set(Object.values(OLD).flat()), 'tpl_upper_a', 'tpl_bike', 'tpl_onbekend'];
  for (const [role, list] of Object.entries(OLD)) {
    it(role, () => {
      const got = ids.filter((id) => idHasRole(id, role as TemplateRole)).sort();
      expect(got).toEqual([...list].sort());
    });
  }
  it('ignores a broken roles field from a back-up', () => {
    expect(hasRole({ id: 'tpl_upper_a', roles: 'long' as unknown as TemplateRole[] }, 'long')).toBe(false);
    expect(hasRole({ id: 'tpl_long_run', roles: 3 as unknown as TemplateRole[] }, 'long')).toBe(true);
  });
});

describe('isGymStrengthTemplate', () => {
  const templates = buildDefaultProgramData().templates;
  it('counts every strength training in the gym, not Eigen gewicht and no run', () => {
    const gym = templates.filter(isGymStrengthTemplate).map((t) => t.id);
    expect(gym).toEqual(templates.filter((t) => t.type === 'strength' && t.id !== 'tpl_bodyweight').map((t) => t.id));
    expect(gym).toContain('tpl_upper_a');
    expect(gym).not.toContain('tpl_bodyweight');
    expect(templates.some((t) => t.id === 'tpl_bodyweight' && t.type === 'strength')).toBe(true);
    expect(isGymStrengthTemplate({ id: 'tpl_easy_run', type: 'cardio' })).toBe(false);
  });
});
