import { describe, expect, it } from 'vitest';
import type { StrengthMilestoneRow } from '../../../models/strengthMilestone';
import type { FirstPlanSetup } from '../../planning/firstPlan';
import {
  LEVEL_LINE, LEVEL_SAVE_FAILED, LEVEL_SAVE_SLOW, LEVEL_TITLE, LEVEL_WHEN, PROPOSAL_ROW_TITLE, PROPOSAL_SAVE_FAILED,
  levelProposalView, levelSheetView, levelStepLine, proposalMilestoneLine, startStrengthSteps, withStartLevel,
} from './levelSheet';
import { startSettingsPatch } from '../../settings/startPlanSettings';
import type { LevelEntry } from './strengthSettings/levelHistory';

const TODAY = '2026-12-07';
const entry = (level: LevelEntry['level'], from: string, source: LevelEntry['source'] = 'profiel'): LevelEntry => ({ level, from, source });

describe('sheet Je niveau', () => {
  it('shows three rows with the level of now chosen', () => {
    const v = levelSheetView({ settings: { levelHistory: [entry('gevorderd', '2026-11-01', 'zelf')] }, logs: [], today: TODAY });
    expect(v.level).toBe('gevorderd');
    expect(v.rows.map((r) => r.label)).toEqual(['Beginner', 'Gevorderd', 'Ervaren']);
    expect(v.rows.filter((r) => r.selected).map((r) => r.level)).toEqual(['gevorderd']);
    expect(v.line).toBe(LEVEL_LINE);
    expect(v.when).toBe(LEVEL_WHEN);
  });

  it('without a line and without trainings the level is unknown and counts as Beginner', () => {
    expect(levelSheetView({ settings: undefined, logs: [], today: TODAY }).level).toBe('beginner');
  });

  it('the line on step 1 names the level', () => {
    expect(levelStepLine('gevorderd')).toBe('Je niveau: Gevorderd.');
  });

  it('all sentences keep to the voice: no level, rank, points, your max or dashes', () => {
    const v = levelSheetView({ settings: undefined, logs: [], today: TODAY });
    const texts = [LEVEL_TITLE, LEVEL_LINE, LEVEL_WHEN, LEVEL_SAVE_FAILED, LEVEL_SAVE_SLOW, PROPOSAL_ROW_TITLE, PROPOSAL_SAVE_FAILED, v.reason, levelStepLine('ervaren'), ...v.rows.flatMap((r) => [r.label, r.note])];
    for (const t of texts) {
      expect(t, t).not.toMatch(/\b(level|rang|punten)\b|je max/i);
      expect(t, t).not.toMatch(/[–—]/);
    }
  });
});

describe('the start', () => {
  it('shows the figure step only when strength is chosen and the figure is unknown', () => {
    expect(startStrengthSteps(true, {})).toEqual({ strength: true, figureFallback: true });
    expect(startStrengthSteps(true, { figure: 'man' })).toEqual({ strength: true, figureFallback: false });
    expect(startStrengthSteps(undefined, {}).strength).toBe(false);
    expect(startStrengthSteps(false, {}).strength).toBe(false);
  });

  it('withStartLevel puts one line at the end and does not touch the old ones', () => {
    const old = [entry('beginner', '2026-01-01')];
    const next = withStartLevel({ levelHistory: old } as never, entry('gevorderd', TODAY));
    expect(next?.levelHistory).toEqual([...old, entry('gevorderd', TODAY)]);
    expect(withStartLevel({ levelHistory: old } as never, undefined)).toBeUndefined();
  });

  it('startSettingsPatch never passes the strength model along, not even with an answer', () => {
    const base = { settings: { figure: 'vrouw' } } as unknown as FirstPlanSetup;
    expect(startSettingsPatch(base)).not.toHaveProperty('strengthModel');
    expect(startSettingsPatch(base)).toMatchObject({ figure: 'vrouw' });
    const asked = { ...base, levelEntry: entry('ervaren', TODAY) } as FirstPlanSetup;
    expect(startSettingsPatch(asked)).not.toHaveProperty('strengthModel');
  });

  it('the marathon fields only go along with a distance', () => {
    const base = { settings: { marathonRaceType: undefined, marathonTargetDate: '2027-04-01' } } as unknown as FirstPlanSetup;
    expect(startSettingsPatch(base)).not.toHaveProperty('marathonTargetDate');
    const withRace = { settings: { marathonRaceType: 'marathon', marathonTargetDate: '2027-04-01' } } as unknown as FirstPlanSetup;
    expect(startSettingsPatch(withRace)).toMatchObject({ marathonRaceType: 'marathon', marathonTargetDate: '2027-04-01' });
  });
});

describe('the proposal', () => {
  it('without milestones there is no proposal', () => {
    expect(levelProposalView({ settings: undefined, logs: [], rows: [] as StrengthMilestoneRow[], figure: undefined, today: TODAY })).toBeUndefined();
  });

  it('the milestone line gets the day behind it', () => {
    expect(proposalMilestoneLine({ milestone: 'Gehaald: Squat 100 kg voor 5', milestoneDate: '2026-12-03' }, () => '3 december')).toBe('Gehaald: Squat 100 kg voor 5, 3 december.');
    expect(proposalMilestoneLine({ milestone: 'Gehaald.', milestoneDate: '2026-12-03' }, () => '3 december')).toBe('Gehaald, 3 december.');
  });
});
