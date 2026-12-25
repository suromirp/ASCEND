import { describe, it, expect, afterEach } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import { allowedPairs } from './allowedPair';
import { setLongRunThenLegs } from '../planning/scheduler';

const { templates } = buildDefaultProgramData();
const s = (id: string, templateId: string, date: string, status: PlannedSession['status'] = 'planned'): PlannedSession => ({
  id, templateId, scheduledDate: date, weekStartDate: '2026-10-26', status, order: 0,
});
const pairs = (list: PlannedSession[]) => allowedPairs(list, templates, []);

describe('allowedPairs', () => {
  afterEach(() => setLongRunThenLegs(false));

  // Strength may stand the day after the long run only with the setting for it, and never the other way round.
  it('no allowed pair by default anymore, in neither order', () => {
    expect(pairs([s('a', 'tpl_lower_a', '2026-11-01'), s('b', 'tpl_long_run', '2026-11-02')]).size).toBe(0);
    expect(pairs([s('a', 'tpl_long_run', '2026-10-27'), s('b', 'tpl_lower_a', '2026-10-28')]).size).toBe(0);
  });

  it('with the setting: the run first and leg strength after it, the leg day is the second, also across the week boundary', () => {
    setLongRunThenLegs(true);
    const map = pairs([s('a', 'tpl_long_run', '2026-11-01'), s('b', 'tpl_lower_a', '2026-11-02')]);
    expect([...map.keys()]).toEqual(['b']);
    expect(map.get('b')).toMatchObject({ withId: 'a', kind: 'strength-after-run', rowNote: 'mag na rustige loop' });
  });

  it('with the setting: leg strength first and then the long run stays no pair', () => {
    setLongRunThenLegs(true);
    expect(pairs([s('a', 'tpl_lower_a', '2026-11-01'), s('b', 'tpl_long_run', '2026-11-02')]).size).toBe(0);
  });

  it('with the setting: no pair after the weekend block, that would be three heavy leg days in a row', () => {
    setLongRunThenLegs(true);
    expect(pairs([s('h', 'tpl_hill_intervals', '2026-10-31'), s('a', 'tpl_long_run', '2026-11-01'), s('b', 'tpl_lower_a', '2026-11-02')]).size).toBe(0);
  });

  it('not with a hard run, a test or two strength trainings', () => {
    expect(pairs([s('a', 'tpl_lower_a', '2026-10-27'), s('b', 'tpl_tempo_run', '2026-10-28')]).size).toBe(0);
    expect(pairs([s('a', 'tpl_lower_a', '2026-10-27'), s('b', 'tpl_test_run', '2026-10-28')]).size).toBe(0);
    expect(pairs([s('a', 'tpl_lower_a', '2026-10-27'), s('b', 'tpl_lower_b', '2026-10-28')]).size).toBe(0);
  });

  it('not with a mountain trek, a day in between, the same day or a skipped training', () => {
    expect(pairs([s('a', 'tpl_mountain_hike', '2026-10-27'), s('b', 'tpl_lower_a', '2026-10-28')]).size).toBe(0);
    expect(pairs([s('a', 'tpl_lower_a', '2026-10-27'), s('b', 'tpl_long_run', '2026-10-29')]).size).toBe(0);
    expect(pairs([s('a', 'tpl_lower_a', '2026-10-27'), s('b', 'tpl_long_run', '2026-10-27')]).size).toBe(0);
    expect(pairs([s('a', 'tpl_lower_a', '2026-10-27', 'skipped'), s('b', 'tpl_long_run', '2026-10-28')]).size).toBe(0);
  });

  it('leg strength, run, leg strength: no pair even with the setting, the run is too close after the first leg day', () => {
    setLongRunThenLegs(true);
    expect(pairs([s('a', 'tpl_lower_a', '2026-10-27'), s('b', 'tpl_long_run', '2026-10-28'), s('c', 'tpl_lower_b', '2026-10-29')]).size).toBe(0);
  });

  it('two strength trainings with a day in between are no pair', () => {
    const list = [s('a', 'tpl_lower_a', '2026-10-27'), s('b', 'tpl_lower_b', '2026-10-29')];
    expect(pairs(list).size).toBe(0);
  });
});
