import { describe, expect, it } from 'vitest';
import type { StrengthMilestoneRow } from '../../../models/strengthMilestone';
import type { SessionLog } from '../../../models/training';
import type { SetLog } from '../../../models/sessionMeasures';
import {
  LEVEL_MODE_LABEL, LEVEL_MODE_LINE, LEVEL_MODE_OPTIONS, PART_EMPTY_LINE, PART_NO_MILESTONE_LINE, PART_SHEET_WHEN, TRUNK_LINE,
  levelModeLabel, levelPartsFactLine, levelPartsStepLine, levelPartsSummaryLine, partRows, partRowsIfOn, partSheetView, withLevelMode,
} from './levelParts';
import { levelSheetView, levelStepLine } from './levelSheet';
import { MILESTONES_GENERAL, milestonesView } from './milestonesSheet';
import { assumedLevel, chooseLevel, levelLabel, levelNow, levelProposal, proposalText } from './strengthLevel';
import { strengthTrainings } from './strengthMilestones';
import type { LevelEntry } from './strengthSettings/levelHistory';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';
import { addDays } from '../../../utils/dates';

const TODAY = '2026-12-07';
let n = 0;
function log(date: string, id: string, sets: SetLog[] = [{ reps: 8, weightKg: 60 }]): SessionLog {
  n += 1;
  return { id: `l-${n}`, templateId: 'kracht-a', type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual', strengthData: [{ exerciseId: id, exerciseName: id, sets }] } as SessionLog;
}
const entry = (level: LevelEntry['level'], from: string, source: LevelEntry['source'] = 'zelf', part?: LevelEntry['part']): LevelEntry => ({ level, from, source, ...(part ? { part } : {}) });
const row = (id: string, clearedDate: string, extra: Partial<StrengthMilestoneRow> = {}): StrengthMilestoneRow => {
  const [milestoneId, figure] = id.split('|');
  return { id, milestoneId, clearedDate, sourceSessionLogId: 'x', ...(figure ? { figure: figure as 'man' } : {}), ...extra };
};
// An upper body log (bench press) and a legs log (leg press).
const upper = (date: string) => log(date, 'bench-press');
const legs = (date: string) => log(date, 'leg-press');
const LOGS = [upper('2026-10-01'), upper('2026-10-08'), legs('2026-10-15'), upper('2026-11-01')];

const noParts = (v: object) => JSON.stringify(v);

describe('the position Eén niveau is equal to phase 4', () => {
  it('without levelMode, with an unknown value and with een: no parts in the sheet', () => {
    for (const levelMode of [undefined, 'een', 'raar'] as (StrengthSettings['levelMode'] | undefined)[]) {
      const settings = { levelHistory: [entry('beginner', '2026-07-01', 'zelf', 'benen')], ...(levelMode ? { levelMode } : {}) } as StrengthSettings;
      const v = levelSheetView({ settings, logs: LOGS, today: TODAY });
      expect(v.mode).toBe('een');
      expect('parts' in v).toBe(false);
      expect(partRowsIfOn({ settings, logs: LOGS, today: TODAY })).toBeUndefined();
      expect(noParts(v)).not.toMatch(/Bovenlichaam|Benen en bil|romp/i);
      expect(levelStepLine(v.level)).toBe(`Je niveau: ${levelLabel(v.level)}.`);
    }
  });

  it('the sheet Mijlpalen has no groups in Eén niveau', () => {
    const input = { rows: [row('lift:bankdrukken:1|man', '2026-11-01', { weightKg: 60, reps: 5, figure: 'man' })], logs: LOGS, weights: [], figure: 'man' as const, today: TODAY };
    for (const levelMode of [undefined, 'een', 'raar']) expect(milestonesView({ ...input, levelMode }).groups).toBeUndefined();
    expect(milestonesView({ ...input, levelMode: 'onderdeel' }).groups).toBeDefined();
  });

  it('the switch has two positions, advice Eén niveau, and sentences without forbidden words', () => {
    expect(LEVEL_MODE_OPTIONS.map((o) => o.label)).toEqual(['Eén niveau', 'Per onderdeel']);
    expect(levelModeLabel('een')).toBe('Eén niveau');
    const texts = [LEVEL_MODE_LABEL, LEVEL_MODE_LINE, TRUNK_LINE, PART_EMPTY_LINE, PART_NO_MILESTONE_LINE, PART_SHEET_WHEN];
    for (const t of texts) {
      expect(t, t).not.toMatch(/\b(level|rang|punten)\b|je max|[–—]/i);
      expect(t.length).toBeGreaterThan(0);
    }
  });
});

describe('turning the position on and back', () => {
  it('writes only levelMode: no line added, no line changed', () => {
    const start: StrengthSettings = { levelHistory: [entry('gevorderd', '2026-08-01', 'profiel')] };
    const on = withLevelMode(start, 'onderdeel');
    expect(on.levelMode).toBe('onderdeel');
    expect(on.levelHistory).toEqual(start.levelHistory);
    // Every part starts at the entry without a part (the answer from the start).
    expect(partRows({ settings: on, logs: LOGS, today: TODAY }).map((r) => r.level)).toEqual(['gevorderd', 'gevorderd']);
  });

  it('without a line every part starts on its assumption from its own logs', () => {
    const rows = partRows({ settings: {}, logs: LOGS, today: TODAY });
    expect(rows.map((r) => r.level)).toEqual(['beginner', 'beginner']);
    expect(rows[0].reason).toBe('Je deed nog weinig krachttrainingen in de app, dus je begint voorzichtig.');
    // Enough trainings of the upper body say nothing about the legs.
    const many = Array.from({ length: 36 }, (_, i) => upper(addDays('2026-08-01', i * 3)));
    const known = partRows({ settings: {}, logs: [...many, legs('2026-10-15')], today: TODAY });
    expect(known.map((r) => r.level)).toEqual(['gevorderd', 'beginner']);
    expect(known[0].reason).toBe('Dat neemt de app aan uit 36 trainingen met bovenlichaam in het afgelopen jaar.');
  });

  it('back to Eén niveau: the level is the last line without part, the series per part stay', () => {
    let model: StrengthSettings = { levelHistory: [entry('gevorderd', '2026-08-01', 'profiel')] };
    model = withLevelMode(model, 'onderdeel');
    model = chooseLevel(model, 'beginner', '2026-11-01', 'zelf', 'benen');
    expect(levelNow(model, LOGS, TODAY, 'benen').level).toBe('beginner');
    const back = withLevelMode(model, 'een');
    expect(back.levelHistory).toEqual(model.levelHistory);
    expect(levelSheetView({ settings: back, logs: LOGS, today: TODAY }).level).toBe('gevorderd');
    expect('parts' in levelSheetView({ settings: back, logs: LOGS, today: TODAY })).toBe(false);
    // And on again: the entries of the legs count again.
    expect(partRows({ settings: withLevelMode(back, 'onderdeel'), logs: LOGS, today: TODAY })[1].level).toBe('beginner');
  });

  it('a back-up with series per part in the position Eén niveau: they do nothing', () => {
    const settings: StrengthSettings = { levelHistory: [entry('gevorderd', '2026-08-01', 'profiel'), entry('beginner', '2026-09-01', 'zelf', 'benen')] };
    expect(levelSheetView({ settings, logs: LOGS, today: TODAY }).level).toBe('gevorderd');
    expect(levelNow(settings, LOGS, TODAY).level).toBe('gevorderd');
  });
});

describe('the rows and the second sheet', () => {
  const settings: StrengthSettings = {
    levelMode: 'onderdeel',
    levelHistory: [entry('gevorderd', '2026-12-03', 'voorstel', 'boven'), entry('beginner', '2026-12-05', 'zelf', 'benen')],
  };

  it('two rows: name, level on the right, what it rests on, and a sentence for screen readers', () => {
    const rows = partRows({ settings: { ...settings, levelHistory: [{ ...settings.levelHistory![0], reason: 'lift:bankdrukken:1|man' }, settings.levelHistory![1]] }, logs: LOGS, today: TODAY });
    expect(rows.map((r) => [r.label, r.levelText])).toEqual([['Bovenlichaam', 'Gevorderd'], ['Benen en bil', 'Beginner']]);
    expect(rows[0].reason).toBe('Sinds 3 december, na je mijlpaal op de bankdruk.');
    expect(rows[1].reason).toBe('Dat koos je zelf op 5 december.');
    expect(rows[0].aria).toBe('Bovenlichaam, gevorderd, sinds 3 december, na je mijlpaal op de bankdruk.');
  });

  it('the line on step 1 names both parts with the question, step 4 and 5 only the fact', () => {
    const rows = partRows({ settings, logs: LOGS, today: TODAY });
    expect(levelPartsStepLine(rows)).toBe('Je niveau: bovenlichaam gevorderd, benen en bil beginner. Klopt dit?');
    expect(levelPartsFactLine(rows)).toBe('Je niveau: bovenlichaam gevorderd, benen en bil beginner.');
    expect(levelPartsSummaryLine(rows)).toBe('Niveau: bovenlichaam gevorderd, benen en bil beginner.');
    for (const t of [levelPartsStepLine(rows), levelPartsFactLine(rows), levelPartsSummaryLine(rows)]) {
      expect(t).not.toMatch(/\bsets?\b|romp|[–—]|\b(level|rang|punten)\b/i);
    }
  });

  it('the number on the sheet is the number of the engine', () => {
    const logs = [...LOGS, ...Array.from({ length: 40 }, (_, i) => legs(addDays(TODAY, -i * 3 - 1)))];
    for (const part of ['boven', 'benen'] as const) {
      const v = partSheetView({ part, settings: {}, logs, rows: [], weights: [], figure: 'man', today: TODAY });
      expect(v.trainingCount).toBe(strengthTrainings(logs, TODAY, part).length);
      expect(v.trainingCount).toBe(assumedLevel(logs, TODAY, part).yearCount + (strengthTrainings(logs, TODAY, part).length - assumedLevel(logs, TODAY, part).yearCount));
      expect(v.facts[0]).toContain(`${v.trainingCount} ${v.trainingCount === 1 ? 'training' : 'trainingen'} met`);
    }
  });

  it('shows achieved and next of that part, not the other', () => {
    const rows = [row('lift:bankdrukken:1|man', '2026-11-01', { weightKg: 60, reps: 5 }), row('lift:squat:1|man', '2026-11-05', { weightKg: 80, reps: 5 })];
    const v = partSheetView({ part: 'boven', settings: {}, logs: LOGS, rows, weights: [{ date: '2026-12-01', weightKg: 80 }] as never, figure: 'man', today: TODAY });
    expect(v.facts.some((f) => /^Laatst gehaald\. Bankdrukken/.test(f))).toBe(true);
    expect(v.facts.join(' ')).not.toMatch(/Squat/);
    expect(v.facts.some((f) => f.startsWith('Volgende stap. '))).toBe(true);
    expect(v.rows.filter((r) => r.selected)).toHaveLength(1);
  });

  it('a part without a single log: the empty state and a careful Beginner as assumption', () => {
    const v = partSheetView({ part: 'benen', settings: {}, logs: [upper('2026-11-01')], rows: [], weights: [], figure: undefined, today: TODAY });
    expect(v.empty).toBe(true);
    expect(v.level).toBe('beginner');
    expect(v.facts).toEqual([PART_EMPTY_LINE]);
  });

  it('without milestones (still loading) only the number', () => {
    const v = partSheetView({ part: 'boven', settings: {}, logs: LOGS, rows: undefined, weights: [], figure: undefined, today: TODAY });
    expect(v.facts).toHaveLength(1);
  });

  it('the trunk has a level on no screen', () => {
    const rows = partRows({ settings, logs: LOGS, today: TODAY });
    expect(rows.map((r) => r.part)).toEqual(['boven', 'benen']);
    expect(noParts(rows)).not.toMatch(/romp/i);
    expect(TRUNK_LINE).toBe('Je romp heeft geen eigen niveau. Daar verandert het niets.');
  });
});

describe('Mijlpalen per part', () => {
  it('groups with a heading per part and Algemeen for the rest', () => {
    const rows = [
      row('lift:bankdrukken:1|man', '2026-11-01', { weightKg: 60, reps: 5 }),
      row('lift:squat:1|man', '2026-11-05', { weightKg: 80, reps: 5 }),
      row('volhouden:50', '2026-11-10'),
    ];
    const v = milestonesView({ rows, logs: LOGS, weights: [], figure: 'man', today: TODAY, levelMode: 'onderdeel' });
    expect(v.groups?.map((g) => g.heading)).toEqual(['Bovenlichaam', 'Benen en bil', MILESTONES_GENERAL]);
    expect(v.groups?.[0].cleared).toHaveLength(1);
    expect(v.groups?.[2].cleared).toHaveLength(1);
    // The flat lists are the same as with one level.
    expect(v.cleared).toEqual(milestonesView({ rows, logs: LOGS, weights: [], figure: 'man', today: TODAY }).cleared);
  });
});

describe('the proposal per part', () => {
  it('is named after the part and names only what changes for that part', () => {
    const proposal = { steps: [{ part: 'benen' as const, from: 'beginner' as const, to: 'gevorderd' as const, rows: [] }], newest: row('lift:squat:1|man', '2026-12-05', { weightKg: 80, reps: 5 }) };
    const t = proposalText(proposal, LOGS, 'hypertrofie', TODAY);
    expect(t.title).toBe('Je benen zijn sterker geworden');
    expect(t.changes).toEqual(['Benen en bil wordt Gevorderd.']);
    expect(t.when).toBe('Vanaf je volgende blok.');
  });

  it('two parts at once become one sheet with two lines', () => {
    const settings: StrengthSettings = { levelMode: 'onderdeel', levelHistory: [entry('beginner', '2026-01-01', 'profiel', 'boven'), entry('beginner', '2026-01-01', 'profiel', 'benen')] };
    const logs = Array.from({ length: 40 }, (_, i) => [upper(addDays(TODAY, -i * 3 - 1)), legs(addDays(TODAY, -i * 3 - 2))]).flat();
    const rows = [
      row('lift:bankdrukken:1|man', '2026-12-04', { weightKg: 60, reps: 5 }),
      row('lift:roeien:1|man', '2026-12-05', { weightKg: 50, reps: 5 }),
      row('lift:squat:1|man', '2026-12-05', { weightKg: 80, reps: 5 }),
      row('lift:deadlift:1|man', '2026-12-06', { weightKg: 100, reps: 5 }),
    ];
    const p = levelProposal({ settings, logs, rows, figure: 'man', today: TODAY });
    expect(p?.steps.map((s) => s.part)).toEqual(['boven', 'benen']);
    expect(proposalText(p!, logs, 'hypertrofie', TODAY).title).toBe('Je bent sterker geworden');
  });
});
