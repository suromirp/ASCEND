import type { TemplateRole } from '../models/training';

// The only place with the roles of the built-in templates. data/defaultProgram.ts puts them on the templates;
// engine/planning/templateRoles.ts falls back on them for a stored template without the field.
const IDS_BY_ROLE: Record<TemplateRole, string[]> = {
  long: ['tpl_long_run', 'tpl_mountain_hike'],
  key: ['tpl_long_run', 'tpl_mountain_hike'],
  test: ['tpl_test_run'],
  race: ['tpl_race'],
  easy_pace: ['tpl_easy_run', 'tpl_recovery_run', 'tpl_long_run'],
  hard_run: ['tpl_progression_run', 'tpl_fartlek', 'tpl_tempo_run', 'tpl_intervals', 'tpl_hill_intervals'],
  hard_load: ['tpl_hill_intervals', 'tpl_hills_descent', 'tpl_intervals', 'tpl_tempo_run'],
  hard_effort: ['tpl_hill_intervals', 'tpl_intervals', 'tpl_test_run', 'tpl_race'],
  ask_legs: ['tpl_test_run', 'tpl_race', 'tpl_tempo_run', 'tpl_intervals', 'tpl_hill_intervals', 'tpl_hills_descent'],
  before_race_out: ['tpl_hill_intervals', 'tpl_hills_descent', 'tpl_intervals', 'tpl_lower_a', 'tpl_lower_b', 'tpl_full_body'],
  walked_down: ['tpl_hill_intervals'],
  blocks: ['tpl_tempo_run', 'tpl_intervals'],
  hills: ['tpl_hill_intervals'],
  // Derived (engine/history/sportTemplate.ts), never a stored template.
  counted_sport: [],
  strength: ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b', 'tpl_full_body'],
  ruck: ['tpl_ruck_walk'],
  descent: ['tpl_hills_descent', 'tpl_stairs_down'],
  calibration: ['tpl_ijktocht'],
  plain_walk: ['tpl_walk'],
  start_only: ['tpl_walk_jog', 'tpl_walk_jog_long'],
  extra: ['tpl_strides_run', 'tpl_fartlek', 'tpl_progression_run', 'tpl_recovery_run', 'tpl_bergconditie', 'tpl_ruck_walk'],
};

const ROLE_ORDER = Object.keys(IDS_BY_ROLE) as TemplateRole[];

export function defaultRolesOf(templateId: string): TemplateRole[] {
  return ROLE_ORDER.filter((role) => IDS_BY_ROLE[role].includes(templateId));
}
