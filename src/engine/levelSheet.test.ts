import { describe, expect, it } from 'vitest';
import type { StrengthMilestoneRow } from '../models/strengthMilestone';
import type { FirstPlanSetup } from './firstPlan';
import {
  LEVEL_LINE, LEVEL_SAVE_FAILED, LEVEL_TITLE, LEVEL_WHEN, PROPOSAL_ROW_TITLE, PROPOSAL_SAVE_FAILED,
  levelProposalView, levelSheetView, levelStepLine, proposalMilestoneLine, startStrengthSteps, withStartLevel,
} from './levelSheet';
import { startSettingsPatch } from './startPlanSettings';
import type { LevelEntry } from './strengthSettings';

const TODAY = '2026-12-07';
const entry = (level: LevelEntry['level'], from: string, source: LevelEntry['source'] = 'profiel'): LevelEntry => ({ level, from, source });

describe('blad Je niveau', () => {
  it('toont drie rijen met het niveau van nu gekozen', () => {
    const v = levelSheetView({ settings: { levelHistory: [entry('gevorderd', '2026-11-01', 'zelf')] }, logs: [], today: TODAY });
    expect(v.level).toBe('gevorderd');
    expect(v.rows.map((r) => r.label)).toEqual(['Beginner', 'Gevorderd', 'Ervaren']);
    expect(v.rows.filter((r) => r.selected).map((r) => r.level)).toEqual(['gevorderd']);
    expect(v.line).toBe(LEVEL_LINE);
    expect(v.when).toBe(LEVEL_WHEN);
  });

  it('zonder regel neemt de app Gevorderd aan, nooit Beginner uit logs alleen', () => {
    expect(levelSheetView({ settings: undefined, logs: [], today: TODAY }).level).toBe('gevorderd');
  });

  it('de regel op stap 1 noemt het niveau', () => {
    expect(levelStepLine('gevorderd')).toBe('Je niveau: Gevorderd.');
  });

  it('alle zinnen houden zich aan de stem: geen level, rang, punten, je max of gedachtestreepjes', () => {
    const v = levelSheetView({ settings: undefined, logs: [], today: TODAY });
    const texts = [LEVEL_TITLE, LEVEL_LINE, LEVEL_WHEN, LEVEL_SAVE_FAILED, PROPOSAL_ROW_TITLE, PROPOSAL_SAVE_FAILED, v.reason, levelStepLine('ervaren'), ...v.rows.flatMap((r) => [r.label, r.note])];
    for (const t of texts) {
      expect(t, t).not.toMatch(/\b(level|rang|punten)\b|je max/i);
      expect(t, t).not.toMatch(/[–—]/);
    }
  });
});

describe('de start', () => {
  it('toont de figuurstap alleen als kracht gekozen is en het figuur onbekend is', () => {
    expect(startStrengthSteps(true, {})).toEqual({ strength: true, figureFallback: true });
    expect(startStrengthSteps(true, { figure: 'man' })).toEqual({ strength: true, figureFallback: false });
    expect(startStrengthSteps(undefined, {}).strength).toBe(false);
    expect(startStrengthSteps(false, {}).strength).toBe(false);
  });

  it('withStartLevel zet één regel achteraan en raakt de oude niet aan', () => {
    const old = [entry('beginner', '2026-01-01')];
    const next = withStartLevel({ levelHistory: old } as never, entry('gevorderd', TODAY));
    expect(next?.levelHistory).toEqual([...old, entry('gevorderd', TODAY)]);
    expect(withStartLevel({ levelHistory: old } as never, undefined)).toBeUndefined();
  });

  it('startSettingsPatch schrijft het niveau alleen met een antwoord', () => {
    const base = { settings: { figure: 'vrouw' } } as unknown as FirstPlanSetup;
    expect(startSettingsPatch(base, undefined)).not.toHaveProperty('strengthModel');
    expect(startSettingsPatch(base, undefined)).toMatchObject({ figure: 'vrouw' });
    const asked = { ...base, levelEntry: entry('ervaren', TODAY) } as FirstPlanSetup;
    expect(startSettingsPatch(asked, undefined).strengthModel?.levelHistory).toEqual([entry('ervaren', TODAY)]);
  });

  it('de marathonvelden gaan alleen mee met een afstand', () => {
    const base = { settings: { marathonRaceType: undefined, marathonTargetDate: '2027-04-01' } } as unknown as FirstPlanSetup;
    expect(startSettingsPatch(base, undefined)).not.toHaveProperty('marathonTargetDate');
    const withRace = { settings: { marathonRaceType: 'marathon', marathonTargetDate: '2027-04-01' } } as unknown as FirstPlanSetup;
    expect(startSettingsPatch(withRace, undefined)).toMatchObject({ marathonRaceType: 'marathon', marathonTargetDate: '2027-04-01' });
  });
});

describe('het voorstel', () => {
  it('zonder mijlpalen is er geen voorstel', () => {
    expect(levelProposalView({ settings: undefined, logs: [], rows: [] as StrengthMilestoneRow[], figure: undefined, today: TODAY })).toBeUndefined();
  });

  it('de mijlpaalregel krijgt de dag erachter', () => {
    expect(proposalMilestoneLine({ milestone: 'Gehaald: Squat 100 kg voor 5', milestoneDate: '2026-12-03' }, () => '3 december')).toBe('Gehaald: Squat 100 kg voor 5, 3 december.');
    expect(proposalMilestoneLine({ milestone: 'Gehaald.', milestoneDate: '2026-12-03' }, () => '3 december')).toBe('Gehaald, 3 december.');
  });
});
