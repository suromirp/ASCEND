import { describe, expect, it } from 'vitest';
import { placementOf } from '../../data/settingsLayout';
import { effectiveGoalKind, hasTrekGoal, isJourneyLink, trekDepartureDate, visibleInSearch, NO_TREK_LINE } from './journeyAccess';
import { searchSettings } from '../settings/settingsSearch';
import { SETTINGS_INDEX } from '../../data/settingsIndex';
import type { TrainingGoal } from '../../models/goals';

const goal = (over: Partial<TrainingGoal>): TrainingGoal => ({
  id: 'g1', name: 'Voorbeeld', status: 'active', priority: 'primary', targetDate: '2027-07-01', requirements: [], ...over,
} as unknown as TrainingGoal);

const none = new Set<string>();
const today = '2026-11-14';

describe('hasTrekGoal', () => {
  it('without goals there is no trek goal', () => {
    expect(hasTrekGoal([], none, today)).toBe(false);
  });

  it('a running race is no trek goal', () => {
    expect(hasTrekGoal([goal({ kind: 'run_race' })], none, today)).toBe(false);
  });

  it('a trek with huts or tent is a trek goal', () => {
    expect(hasTrekGoal([goal({ kind: 'trek_hut' })], none, today)).toBe(true);
    expect(hasTrekGoal([goal({ kind: 'trek_tent' })], none, today)).toBe(true);
  });
});

describe('a goal without kind', () => {
  const old = goal({ kind: undefined });
  it('the main goal (with milestones) counts as trek', () => {
    expect(effectiveGoalKind(old, true)).toBe('trek_hut');
    expect(hasTrekGoal([old], new Set(['g1']), today)).toBe(true);
  });

  it('another goal without kind does not count', () => {
    expect(effectiveGoalKind(old, false)).toBeUndefined();
    expect(hasTrekGoal([old], none, today)).toBe(false);
  });

  it('only a running goal as main goal is no trek', () => {
    expect(hasTrekGoal([goal({ kind: 'run_race' })], new Set(['g1']), today)).toBe(false);
  });
});

describe('searching without a trek goal', () => {
  const ids = (q: string, trek: boolean) => searchSettings(q, visibleInSearch(SETTINGS_INDEX, trek)).map((r) => r.item.id);

  it('without a trek goal no Reisplanner and Paklijst in the results', () => {
    for (const q of ['reisplanner', 'paklijst', 'rugzak']) {
      const found = ids(q, false);
      expect(found, q).not.toContain('reisplanner');
      expect(found, q).not.toContain('paklijst');
    }
  });

  it('with a trek goal they are there', () => {
    expect(ids('reisplanner', true)).toContain('reisplanner');
    expect(ids('paklijst', true)).toContain('paklijst');
  });

  it('Bergschoenen inlopen opens the setting, not the screen /reis', () => {
    const place = placementOf('bergschoenen');
    expect(place).toBeDefined();
    expect(place?.link).toBeUndefined();
    expect(isJourneyLink('bergschoenen')).toBe(false);
  });

  it('other settings stay findable', () => {
    expect(ids('weekbudget', false).length).toBeGreaterThan(0);
    expect(isJourneyLink('forge')).toBe(false);
  });
});

describe('the help without a trek', () => {
  it('is a sentence without dash characters', () => {
    expect(NO_TREK_LINE).not.toMatch(/[–—]/);
  });
});

describe('trek goal: paused and departure date', () => {
  it('a paused trek goal does not count', () => {
    expect(hasTrekGoal([goal({ kind: 'trek_hut', status: 'paused' })], none, today)).toBe(false);
  });

  it('the departure date is that of the trek, also when your main goal is a race', () => {
    const race = goal({ id: 'r', kind: 'run_race', targetDate: '2027-03-01' });
    const trek = goal({ id: 't', kind: 'trek_hut', targetDate: '2027-07-01' });
    expect(trekDepartureDate([race, trek], new Set(['r']), today)).toBe('2027-07-01');
    expect(trekDepartureDate([race], new Set(['r']), today)).toBeUndefined();
    expect(trekDepartureDate([goal({ kind: 'trek_hut', status: 'paused' })], none, today)).toBeUndefined();
  });

  it('the Kennisbank is a reference to a trek screen', () => {
    expect(isJourneyLink('kennisbank')).toBe(true);
  });
});
