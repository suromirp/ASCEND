// What the settings say about the goal: a race has no milestones and is still a goal.
import { describe, expect, it } from 'vitest';
import { rowContext, rowSummary } from './settingsSummary';
import { groupSummary } from './summary/summaryGroups';
import { statusCells } from './settingsStatus';
import { isRowShown } from '../../data/settingsLayout';
import type { SettingsFacts } from './summary/summaryTypes';

function emptyFacts(over: Partial<SettingsFacts>): SettingsFacts {
  return {
    today: '2026-12-22', settings: { strengthTrackedExternally: false, introSoundEnabled: true }, templates: [],
    dailyTimeBudget: {}, timeBudgetOn: true, pairing: 'automatic', position: { weekInProgram: 1, totalWeeks: 16, phaseName: 'BASIS', phaseWeek: 1, phaseWeeks: 8 },
    goal: null, treks: 0, vacations: 0, activeInjuries: 0, ambition: { chosen: 'standaard', effective: 'standaard' },
    weight: null, watch: null, strengthDurations: [], folderSupported: false, folderChosen: false, storage: undefined,
    snapshots: 0, buildLabel: 'test', longSundayVisible: false,
    ...over,
  };
}

const RACE = { name: '10 km', date: '2027-02-28' };
const MAIN = { name: 'GR5', date: '2027-07-04' };
const cell = (f: ReturnType<typeof emptyFacts>) => statusCells({ today: f.today, position: f.position, goal: f.goal ?? f.raceGoal ?? null, lastExportedAt: undefined })[1];
const shown = (id: string, f: ReturnType<typeof emptyFacts>) => isRowShown(id, f.settings, rowContext(f));

describe('the goal in the settings', () => {
  it('race goal only: every place names the race', () => {
    const f = emptyFacts({ goal: null, raceGoal: RACE, goalUse: { timedRace: true, strength: false, limit: false } });
    expect(rowSummary('doelen', f).value).toBe('10 km, 28 feb');
    expect(groupSummary('doel', f).sub).toContain('10 km op 28');
    expect(cell(f)).toMatchObject({ value: '10 km', dim: false });
    expect(shown('klaar-weging', f)).toBe(true);
    expect(shown('klaar-groei', f)).toBe(true);
    // Rows that need a main goal or a trek stay away.
    for (const id of ['na-hoofddoel', 'klaar-marge', 'bundel-tochten', 'weekbudget']) expect(shown(id, f), id).toBe(false);
  });

  it('main goal only', () => {
    const f = emptyFacts({ goal: MAIN, raceGoal: null });
    expect(rowSummary('doelen', f).value).toBe('GR5, 4 jul');
    expect(groupSummary('doel', f).sub).toContain('GR5 op');
    expect(cell(f).value).toBe('GR5');
    expect(shown('na-hoofddoel', f)).toBe(true);
    // A trek has no target time and no limit, so these choices would change nothing.
    for (const id of ['klaar-weging', 'klaar-groei', 'klaar-marge', 'doeltijd-voorstel']) expect(shown(id, f), id).toBe(false);
  });

  it('both: the main goal is named', () => {
    const f = emptyFacts({ goal: MAIN, raceGoal: RACE });
    expect(rowSummary('doelen', f).value).toBe('GR5, 4 jul');
    expect(groupSummary('doel', f).sub).toContain('GR5 op');
    expect(cell(f).value).toBe('GR5');
  });

  it('none: it says there is no goal', () => {
    const f = emptyFacts({ goal: null, raceGoal: null });
    expect(rowSummary('doelen', f).value).toBe('Geen doel');
    expect(groupSummary('doel', f).value).toBe('Geen doel');
    expect(cell(f)).toMatchObject({ value: 'Geen', detail: 'kies een doel' });
    for (const id of ['na-hoofddoel', 'klaar-weging', 'klaar-groei']) expect(shown(id, f), id).toBe(false);
  });
});
