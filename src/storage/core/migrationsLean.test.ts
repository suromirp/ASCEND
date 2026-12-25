import { describe, it, expect } from 'vitest';
import { buildTemplates } from '../../data/defaultProgram';

// Every id a backup of schema 8 can name instead of writing the template. Only add to this list: a template the app no
// longer uses stays in data/defaultProgram.ts, because the logs in an old backup point at it.
const NAMED_IN_BACKUPS = [
  'tpl_bergconditie', 'tpl_bike', 'tpl_bodyweight', 'tpl_easy_run', 'tpl_fartlek', 'tpl_herstel', 'tpl_hike_day_one',
  'tpl_hill_easy', 'tpl_hill_intervals', 'tpl_hills_descent', 'tpl_ijktocht', 'tpl_intervals', 'tpl_long_run',
  'tpl_full_body', 'tpl_lower_a', 'tpl_lower_b', 'tpl_mountain_hike', 'tpl_progression_run', 'tpl_race', 'tpl_recovery_run',
  'tpl_ruck_walk', 'tpl_stairs_down', 'tpl_strides_run', 'tpl_tempo_run', 'tpl_test_run', 'tpl_upper_a',
  'tpl_upper_b', 'tpl_walk', 'tpl_walk_jog', 'tpl_walk_jog_long',
];

describe('the built-in templates that a backup leaves out', () => {
  it('keep their id for good', () => {
    expect(buildTemplates().map((t) => t.id).sort()).toEqual([...NAMED_IN_BACKUPS].sort());
  });

  it('are the same at every call, or a backup would never find one equal', () => {
    expect(JSON.stringify(buildTemplates())).toBe(JSON.stringify(buildTemplates()));
  });
});
