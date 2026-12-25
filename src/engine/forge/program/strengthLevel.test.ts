import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../../models/training';
import type { SetLog } from '../../../models/sessionMeasures';
import type { StrengthMilestoneRow } from '../../../models/strengthMilestone';
import { addDays } from '../../../utils/dates';
import { strengthLevelFor } from './strengthReadiness';
import { acceptLevelProposal, assumedLevel, chooseLevel, declineLevelProposal, levelEntry, levelForBlock, levelNow, levelProposal, levelReasonLine, levelsByPart, proposalText, reachedLevel, resolveLevelMode, startsWithStrength, type ProposalInput } from './strengthLevel';
import { normalizeStrengthSettings } from './strengthSettings/strengthSettings';
import { strengthModelKey } from './strengthSettings/strengthModelKey';
import { withLevelEntry } from './strengthSettings/strengthSettingsChange';
import type { LevelEntry } from './strengthSettings/levelHistory';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';
import { reachedMilestones } from './strengthMilestones';

const TODAY = '2026-12-06';
let n = 0;
function log(date: string, entries: { id: string; name?: string; sets: SetLog[] }[]): SessionLog {
  n += 1;
  return { id: `log-${n}`, templateId: 'kracht-a', type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual', strengthData: entries.map((e) => ({ exerciseId: e.id, exerciseName: e.name ?? e.id, sets: e.sets })) } as SessionLog;
}
// `count` trainings, one per `every` days, ending on `last`.
function series(count: number, every: number, last: string, id = 'leg-press'): SessionLog[] {
  return Array.from({ length: count }, (_, i) => log(addDays(last, -(count - 1 - i) * every), [{ id, sets: [{ reps: 10, weightKg: 50 }] }]));
}
const row = (id: string, clearedDate: string, extra: Partial<StrengthMilestoneRow> = {}): StrengthMilestoneRow => {
  const [milestoneId, figure] = id.split('|');
  return { id, milestoneId, clearedDate, sourceSessionLogId: 'x', ...(figure ? { figure: figure as 'man' } : {}), ...extra };
};
const entry = (level: LevelEntry['level'], from: string, source: LevelEntry['source'] = 'zelf', part?: LevelEntry['part']): LevelEntry => ({ level, from, source, ...(part ? { part } : {}) });

describe('the level of now', () => {
  it('the last line without part; a line with part does not count in the Eén niveau mode', () => {
    const history = [entry('beginner', '2026-01-01', 'profiel'), entry('gevorderd', '2026-06-01', 'voorstel'), entry('ervaren', '2026-07-01', 'zelf', 'benen')];
    expect(levelNow({ levelHistory: history }, [], TODAY).level).toBe('gevorderd');
    expect(levelEntry(history, 'benen')?.level).toBe('ervaren');
    expect(levelsByPart({ levelHistory: history }, [], TODAY)).toEqual({ boven: 'gevorderd', benen: 'gevorderd' });
    expect(levelsByPart({ levelHistory: history, levelMode: 'onderdeel' }, [], TODAY)).toEqual({ boven: 'gevorderd', benen: 'ervaren' });
  });

  it('without levelMode or with an unknown value: one level', () => {
    expect(resolveLevelMode(undefined)).toBe('een');
    expect(resolveLevelMode('per-spier')).toBe('een');
    expect(resolveLevelMode('onderdeel')).toBe('onderdeel');
    const history = [entry('beginner', '2026-07-01', 'zelf', 'benen')];
    expect(levelsByPart({ levelHistory: history, levelMode: 'raar' as 'een' }, series(84, 4, TODAY), TODAY)).toEqual({ boven: 'gevorderd', benen: 'gevorderd' });
  });

  it('no line is ever changed or removed: every action adds at most one line at the end', () => {
    const start: StrengthSettings = { levelHistory: [entry('beginner', '2026-01-01', 'profiel')] };
    const before = JSON.stringify(start.levelHistory);
    const chosen = chooseLevel(start, 'gevorderd', '2026-02-01', 'zelf');
    expect(chosen.levelHistory?.slice(0, 1)).toEqual(JSON.parse(before));
    expect(chosen.levelHistory).toHaveLength(2);
    expect(JSON.stringify(start.levelHistory)).toBe(before);
    // The same choice again writes nothing.
    expect(chooseLevel(chosen, 'gevorderd', '2026-03-01', 'zelf').levelHistory).toEqual(chosen.levelHistory);
    // Exactly the same entry twice in a row (the start twice on a day) is written once.
    const twice = withLevelEntry(withLevelEntry({}, entry('beginner', TODAY, 'profiel')), entry('beginner', TODAY, 'profiel'));
    expect(twice.levelHistory).toHaveLength(1);
    expect(withLevelEntry(twice, entry('beginner', addDays(TODAY, 1), 'profiel')).levelHistory).toHaveLength(2);
    // An invalid entry changes nothing.
    expect(withLevelEntry(chosen, { level: 'meester' as 'ervaren', from: '2026-03-01', source: 'zelf' }).levelHistory).toEqual(chosen.levelHistory);
  });

  it('normalize keeps lines with part and drops an unknown part, level or source, in order', () => {
    const raw = { levelHistory: [entry('beginner', '2026-01-01', 'profiel'), { level: 'gevorderd', from: '2026-02-01', source: 'zelf', part: 'romp' }, entry('ervaren', '2026-03-01', 'zelf', 'benen'), { level: 'x', from: '2026-01-01', source: 'zelf' }, { level: 'ervaren', from: '2026-02-30', source: 'zelf' }, { level: 'ervaren', from: '2026-02-03', source: 'iemand' }], levelAsked: { 'lift:squat:1|man': '2026-04-01', kapot: 'gisteren' }, levelMode: 'onderdeel' };
    expect(normalizeStrengthSettings(raw)).toEqual({ levelHistory: [entry('beginner', '2026-01-01', 'profiel'), entry('ervaren', '2026-03-01', 'zelf', 'benen')], levelAsked: { 'lift:squat:1|man': '2026-04-01' }, levelMode: 'onderdeel' });
    expect(normalizeStrengthSettings({ levelMode: 'alles' })).toEqual({});
  });
});

describe('the assumption without a line', () => {
  it('Beginner below 36 trainings or 84 days, because then it is unknown', () => {
    expect(assumedLevel([], TODAY).level).toBe('beginner');
    expect(assumedLevel(series(35, 4, TODAY), TODAY).level).toBe('beginner');
    expect(assumedLevel(series(36, 1, TODAY), TODAY).level).toBe('beginner');
    expect(assumedLevel(series(36, 4, TODAY), TODAY).level).toBe('gevorderd');
    expect(levelReasonLine(levelNow(undefined, [], TODAY), (d) => d)).toBe('Beginner. Je deed nog weinig krachttrainingen in de app, dus je begint voorzichtig.');
  });

  it('a first block starts careful below eight trainings, unless you said you know strength', () => {
    expect(startsWithStrength(undefined, [], TODAY)).toBe(true);
    expect(startsWithStrength(undefined, series(7, 4, TODAY), TODAY)).toBe(true);
    expect(startsWithStrength(undefined, series(8, 4, TODAY), TODAY)).toBe(false);
    expect(startsWithStrength({ levelHistory: [entry('gevorderd', TODAY, 'zelf')] }, [], TODAY)).toBe(false);
    expect(startsWithStrength({ levelHistory: [entry('beginner', TODAY, 'zelf')] }, [], TODAY)).toBe(true);
  });

  it('Gevorderd, or Ervaren with more than 730 days and at least 100 trainings in 12 months', () => {
    // 100 trainings in the last year plus one training 731 days ago.
    const year = series(100, 3, TODAY);
    const old = log(addDays(TODAY, -731), [{ id: 'leg-press', sets: [{ reps: 10, weightKg: 50 }] }]);
    expect(assumedLevel([...year, old], TODAY)).toMatchObject({ level: 'ervaren', yearCount: 100, historyDays: 731 });
    // Exactly 730 days: not yet.
    const edge = log(addDays(TODAY, -730), [{ id: 'leg-press', sets: [{ reps: 10, weightKg: 50 }] }]);
    expect(assumedLevel([...year, edge], TODAY).level).toBe('gevorderd');
    // 99 trainings in the year: not yet.
    expect(assumedLevel([...series(99, 3, TODAY), old], TODAY).level).toBe('gevorderd');
  });

  it('the sentence for the assumption and for a line', () => {
    const now = levelNow(undefined, series(84, 4, TODAY), TODAY);
    expect(levelReasonLine(now, (d) => d)).toBe('Gevorderd. Dat neemt de app aan uit 84 krachttrainingen in het afgelopen jaar.');
    const set = levelNow({ levelHistory: [{ level: 'gevorderd', from: '2026-12-03', source: 'voorstel', reason: 'lift:squat:2|man' }] }, [], TODAY);
    expect(levelReasonLine(set, () => '3 december')).toBe('Gevorderd. Sinds 3 december, na je mijlpaal op de squat.');
  });

  it('strengthLevelFor stays the same', () => {
    expect(strengthLevelFor(730)).toBe('gevorderd');
    expect(strengthLevelFor(731)).toBe('ervaren');
  });
});

describe('when up', () => {
  const two = [row('lift:squat:1|man', '2026-10-01'), row('lift:bankdrukken:1|man', '2026-11-01')];
  const reach = (logs: SessionLog[], rows: StrengthMilestoneRow[], part?: 'boven' | 'benen', figure: 'man' | 'vrouw' | undefined = 'man') => reachedLevel({ logs, rows, figure, today: TODAY, part });

  it('Gevorderd: 36 trainings over at least 12 weeks and two lifting milestones of step 1', () => {
    expect(reach(series(36, 3, TODAY), two).level).toBe('gevorderd');
    expect(reach(series(35, 3, TODAY), two).level).toBe('beginner');
    // 36 trainings in 83 days is too short; in 84 it is enough.
    const short = series(36, 1, TODAY).map((l, i) => (i === 0 ? { ...l, completedDate: addDays(TODAY, -83) } : l));
    expect(reach(short, two).level).toBe('beginner');
    const ok = series(36, 1, TODAY).map((l, i) => (i === 0 ? { ...l, completedDate: addDays(TODAY, -84) } : l));
    expect(reach(ok, two).level).toBe('gevorderd');
  });

  it('two lifting milestones on the same exercise are one; another column does not count', () => {
    expect(reach(series(36, 3, TODAY), [row('lift:squat:1|man', '2026-10-01'), row('lift:squat:2|man', '2026-11-01')]).level).toBe('beginner');
    expect(reach(series(36, 3, TODAY), two, undefined, 'vrouw').level).toBe('beginner');
    expect(reach(series(36, 3, TODAY), two.map((r) => ({ ...r, figure: 'x' }))).level).toBe('beginner');
    expect(reachedLevel({ logs: series(36, 3, TODAY), rows: two, figure: undefined, today: TODAY }).level).toBe('beginner');
  });

  it('or own progress on two exercises, also only on machines', () => {
    const progress = [row('vooruitgang:leg-press', '2026-10-01'), row('vooruitgang:lat-pulldown', '2026-11-01')];
    expect(reach(series(36, 3, TODAY), progress).level).toBe('gevorderd');
    expect(reach(series(36, 3, TODAY), progress.slice(0, 1)).level).toBe('beginner');
  });

  it('Ervaren: 730 days, 100 trainings in 12 months, and two lifting milestones of step 2 or 300 trainings', () => {
    const logs = [...series(100, 3, TODAY), log(addDays(TODAY, -731), [{ id: 'leg-press', sets: [{ reps: 10, weightKg: 50 }] }])];
    expect(reach(logs, [row('lift:squat:2|man', '2026-01-01'), row('lift:deadlift:2|man', '2026-02-01')]).level).toBe('ervaren');
    expect(reach(logs, [row('lift:squat:2|man', '2026-01-01'), row('lift:deadlift:1|man', '2026-02-01')]).level).toBe('gevorderd');
    expect(reach(logs, []).level).toBe('beginner');
    // A reached row stays reached, also when the logs look different later.
    expect(reach(logs, [row('volhouden:300', '2026-02-01')]).level).toBe('ervaren');
    // With 300 trainings (volhouden:300) over more than two years.
    const many = series(300, 3, TODAY);
    expect(reach(many, [row('volhouden:300', TODAY)]).level).toBe('ervaren');
    // 300 counted trainings also count without the row, in both modes; the row also counts per part.
    expect(reach(many, []).level).toBe('ervaren');
    expect(reach(series(300, 3, TODAY, 'back-squat'), [], 'benen').level).toBe('ervaren');
    const upper = [...series(100, 3, TODAY, 'bench-press'), log(addDays(TODAY, -731), [{ id: 'bench-press', sets: [{ reps: 10, weightKg: 50 }] }])];
    expect(reach(upper, [row('volhouden:300', '2026-02-01')], 'boven').level).toBe('ervaren');
    expect(reach(upper, [], 'boven').level).toBe('beginner');
    expect(reach(series(299, 3, TODAY), []).level).toBe('beginner');
  });

  it('per part: only trainings and milestones of that part; the deadlift belongs to legs', () => {
    const legs = series(36, 3, TODAY, 'back-squat');
    const rows = [row('lift:squat:1|man', '2026-10-01'), row('lift:deadlift:1|man', '2026-11-01')];
    expect(reach(legs, rows, 'benen').level).toBe('gevorderd');
    expect(reach(legs, rows, 'boven').level).toBe('beginner');
    expect(reach(series(36, 3, TODAY, 'bench-press'), rows, 'benen').level).toBe('beginner');
  });
});

describe('the proposal', () => {
  const logs = series(40, 3, TODAY);
  const rows = [row('lift:squat:1|man', '2026-11-20', { weightKg: 80, reps: 5, bodyKg: 80 }), row('lift:bankdrukken:1|man', '2026-12-01', { weightKg: 60, reps: 5, bodyKg: 80 })];
  const input = (settings: ProposalInput['settings'], more: Partial<ProposalInput> = {}): ProposalInput => ({ settings, logs, rows, figure: 'man', today: TODAY, ...more });
  const beginner: StrengthSettings = { levelHistory: [entry('beginner', '2026-06-01', 'profiel')] };

  it('comes when the condition is met and the level is lower', () => {
    const p = levelProposal(input(beginner));
    expect(p?.steps).toEqual([{ from: 'beginner', to: 'gevorderd', rows }]);
    expect(p?.newest.id).toBe('lift:bankdrukken:1|man');
    // Without an entry the app assumes gevorderd, and then there is no proposal.
    expect(levelProposal(input(undefined))).toBeUndefined();
    expect(levelProposal(input({ levelHistory: [entry('gevorderd', '2026-06-01', 'profiel')] }))).toBeUndefined();
  });

  it('Akkoord writes one line with source voorstel; Liever niet nothing to the level', () => {
    const p = levelProposal(input(beginner))!;
    const yes = acceptLevelProposal(beginner, p, TODAY);
    expect(yes.levelHistory).toEqual([...beginner.levelHistory!, { level: 'gevorderd', from: TODAY, source: 'voorstel', reason: 'lift:bankdrukken:1|man' }]);
    const no = declineLevelProposal(beginner, p, TODAY);
    expect(no.levelHistory).toEqual(beginner.levelHistory);
    expect(no.levelAsked).toEqual({ 'lift:squat:1|man': TODAY, 'lift:bankdrukken:1|man': TODAY });
  });

  it('after Liever niet: a milestone again a week later gives no proposal within eight weeks', () => {
    const no = declineLevelProposal(beginner, levelProposal(input(beginner))!, TODAY);
    const later = [...rows, row('lift:deadlift:1|man', addDays(TODAY, 7))];
    expect(levelProposal(input(no, { rows: later, today: addDays(TODAY, 7) }))).toBeUndefined();
    expect(levelProposal(input(no, { rows: later, today: addDays(TODAY, 55) }))).toBeUndefined();
    expect(levelProposal(input(no, { rows: later, today: addDays(TODAY, 56) }))?.newest.id).toBe('lift:deadlift:1|man');
    // After eight weeks without a new milestone: no.
    expect(levelProposal(input(no, { today: addDays(TODAY, 100) }))).toBeUndefined();
  });

  it('you set it lower yourself: no proposal on milestones that were already there, but there is on a new one', () => {
    const self: StrengthSettings = { levelHistory: [entry('gevorderd', '2026-06-01', 'voorstel'), entry('beginner', TODAY, 'zelf')] };
    expect(levelProposal(input(self))).toBeUndefined();
    expect(levelProposal(input(self, { today: addDays(TODAY, 10), rows: [...rows, row('lift:deadlift:1|man', addDays(TODAY, 10))] }))?.steps[0].to).toBe('gevorderd');
  });

  it('Beginner chosen yourself after your lifting milestones: a consistency milestone after that is no reason', () => {
    // Lift milestones in the summer, then you set it to beginner yourself, and later you reach 50 trainings.
    const self: StrengthSettings = { levelHistory: [entry('beginner', '2026-08-01', 'zelf')] };
    const summer = [row('lift:squat:1|man', '2026-06-10', { weightKg: 80, reps: 5, bodyKg: 80 }), row('lift:bankdrukken:1|man', '2026-07-10', { weightKg: 60, reps: 5, bodyKg: 80 }), row('volhouden:50', '2026-11-20')];
    expect(levelProposal(input(self, { rows: summer }))).toBeUndefined();
    // A first block or own progress towards ervaren is no reason either; a lift milestone is, and then the text names
    // its weight and reps.
    expect(levelProposal(input(self, { rows: [...summer, row('volhouden:blok', '2026-11-25')] }))).toBeUndefined();
    const lift = row('lift:roeien:1|man', '2026-11-30', { weightKg: 50, reps: 6, bodyKg: 80 });
    const p = levelProposal(input(self, { rows: [...summer, lift] }));
    expect(p?.newest.id).toBe('lift:roeien:1|man');
    expect(proposalText(p!, logs, 'hypertrofie', TODAY).fact).toBe('Je roeit nu 50 kg voor 6.');
  });

  it('a milestone on the day of your choice counts, unless it was already in a proposal', () => {
    const self: StrengthSettings = { levelHistory: [entry('beginner', '2026-12-01', 'zelf')] };
    expect(levelProposal(input(self))?.newest.id).toBe('lift:bankdrukken:1|man');
    const asked: StrengthSettings = { ...self, levelAsked: { 'lift:bankdrukken:1|man': '2026-12-01' } };
    expect(levelProposal(input(asked, { today: addDays('2026-12-01', 56) }))).toBeUndefined();
  });

  it('a choice and a milestone on the same day: the time decides, not the date', () => {
    const at = '2026-12-01T10:00:00.000Z';
    const self: StrengthSettings = { levelHistory: [{ ...entry('beginner', '2026-12-01', 'zelf'), at }] };
    const before = [rows[0], { ...rows[1], recordedAt: '2026-12-01T09:00:00.000Z' }];
    const after = [rows[0], { ...rows[1], recordedAt: '2026-12-01T18:00:00.000Z' }];
    // Reached earlier that day, and beginner chosen after it: no proposal.
    expect(levelProposal(input(self, { rows: before }))).toBeUndefined();
    // Reached after your choice: yes.
    expect(levelProposal(input(self, { rows: after }))?.newest.id).toBe('lift:bankdrukken:1|man');
    // An old row or an old entry without a moment: the day itself counts.
    expect(levelProposal(input(self))?.newest.id).toBe('lift:bankdrukken:1|man');
    expect(levelProposal(input({ levelHistory: [entry('beginner', '2026-12-01', 'zelf')] }, { rows: before }))?.newest.id).toBe('lift:bankdrukken:1|man');
    // A broken moment counts as no moment.
    expect(levelProposal(input({ levelHistory: [{ ...entry('beginner', '2026-12-01', 'zelf'), at: 'gisteren' }] }, { rows: before }))?.newest.id).toBe('lift:bankdrukken:1|man');
  });

  it('the time of a line is kept on reading; a broken time is dropped', () => {
    const at = '2026-12-01T10:00:00.000Z';
    expect(normalizeStrengthSettings({ levelHistory: [{ ...entry('beginner', '2026-12-01'), at }, { ...entry('gevorderd', '2026-12-02'), at: 5 }] })?.levelHistory).toEqual([{ ...entry('beginner', '2026-12-01'), at }, entry('gevorderd', '2026-12-02')]);
  });

  it('after an import with many old milestones: at most one proposal', () => {
    const old = [row('lift:squat:1|man', '2025-01-01'), row('lift:bankdrukken:1|man', '2025-02-01'), row('lift:roeien:1|man', '2025-03-01'), row('volhouden:50', '2025-04-01')];
    const p = levelProposal(input(beginner, { rows: old }));
    expect(p).toBeUndefined();
    const fresh = levelProposal(input({ levelHistory: [entry('beginner', '2024-06-01', 'profiel')] }, { rows: old }));
    expect(fresh?.steps).toHaveLength(1);
  });

  it('per part: two parts at once give one proposal with two steps', () => {
    const both = [...series(40, 3, TODAY, 'back-squat'), ...series(40, 3, TODAY, 'bench-press')];
    const parted = [row('lift:squat:1|man', '2026-11-01'), row('lift:deadlift:1|man', '2026-11-02'), row('lift:bankdrukken:1|man', '2026-11-03'), row('lift:roeien:1|man', '2026-11-04')];
    const p = levelProposal(input({ levelMode: 'onderdeel', levelHistory: [entry('beginner', '2026-06-01', 'profiel')] }, { logs: both, rows: parted }));
    expect(p?.steps.map((s) => [s.part, s.from, s.to])).toEqual([['boven', 'beginner', 'gevorderd'], ['benen', 'beginner', 'gevorderd']]);
    const yes = acceptLevelProposal({ levelHistory: [] }, p!, TODAY);
    expect(yes.levelHistory?.map((e) => e.part)).toEqual(['boven', 'benen']);
  });

  it('the text names a real set and the level, no set number as long as the level is not tied to the planning', () => {
    const squatLogs = [log('2026-09-02', [{ id: 'back-squat', sets: [{ reps: 5, weightKg: 80 }] }]), ...series(40, 3, TODAY)];
    const p = { steps: [{ from: 'beginner' as const, to: 'gevorderd' as const, rows: [] }], newest: row('lift:squat:2|man', '2026-12-03', { weightKg: 100, reps: 5, bodyKg: 80 }) };
    const t = proposalText(p, squatLogs, 'hypertrofie', TODAY);
    expect(t).toEqual({
      eyebrow: 'Kracht',
      title: 'Je bent sterker geworden',
      fact: 'Je squat nu 100 kg voor 5. In september was dat 80 kg.',
      milestone: 'Gehaald: 1,25 keer je gewicht op de squat.',
      milestoneDate: '2026-12-03',
      question: 'Wil je je niveau daarop aanpassen?',
      changes: ['Je niveau wordt Gevorderd.'],
      when: 'Vanaf je volgende blok.',
    });
    const legs = proposalText({ ...p, steps: [{ ...p.steps[0], part: 'benen' }] }, squatLogs, 'hypertrofie', TODAY);
    expect(legs.title).toBe('Je benen zijn sterker geworden');
    expect(legs.changes).toEqual(['Benen en bil wordt Gevorderd.']);
    const up = proposalText({ ...p, steps: [{ from: 'gevorderd', to: 'ervaren', rows: [] }] }, squatLogs, 'hypertrofie', TODAY);
    expect(up.changes).toEqual(['Je niveau wordt Ervaren.']);
    for (const line of [t, legs, up].flatMap((x) => [x.title, x.fact ?? '', x.milestone, x.question, ...x.changes, x.when])) {
      expect(line).not.toMatch(/je max|maximum|\b1RM\b|level|rang|punten|elite|[–—]/i);
      expect(line).not.toMatch(/sets per week|lichte week/);
    }
  });

  it('follows from real logs: from sets to milestones to a proposal', () => {
    const lifts = Array.from({ length: 40 }, (_, i) => log(addDays(TODAY, -(39 - i) * 3), [{ id: 'back-squat', sets: [{ reps: 5, weightKg: 85 }] }, { id: 'bench-press', sets: [{ reps: 5, weightKg: 65 }] }]));
    const found = reachedMilestones({ logs: lifts, weights: [{ date: '2026-01-01', kg: 80, source: 'manual' }], figure: 'man', today: TODAY });
    expect(found.map((r) => r.id)).toEqual(expect.arrayContaining(['lift:squat:1|man', 'lift:bankdrukken:1|man']));
    // Reached after the entry of the start (beginner in June): a proposal for gevorderd.
    const p = levelProposal({ settings: { levelHistory: [entry('beginner', '2026-06-01', 'profiel')] }, logs: lifts, rows: found, figure: 'man', today: TODAY });
    expect(p?.steps[0].to).toBe('gevorderd');
    // With beginner answered only today at the start, all those milestones were already there: no proposal.
    const today = { levelHistory: [entry('beginner', TODAY, 'profiel')] };
    expect(levelProposal({ settings: today, logs: lifts, rows: found, figure: 'man', today: TODAY })).toBeUndefined();
    const tomorrow = addDays(TODAY, 1);
    expect(levelProposal({ settings: today, logs: lifts, rows: [...found, row('lift:roeien:1|man', tomorrow)], figure: 'man', today: tomorrow })?.newest.id).toBe('lift:roeien:1|man');
  });
});

describe('a higher level applies from the next block and touches no weight', () => {
  it('a block calculates with what applied on its first day', () => {
    const s: StrengthSettings = { levelHistory: [entry('beginner', '2026-06-01', 'profiel'), entry('gevorderd', '2026-11-15', 'voorstel')] };
    expect(levelForBlock(s, [], '2026-11-02')).toBe('beginner');
    expect(levelForBlock(s, [], '2026-11-15')).toBe('gevorderd');
    expect(levelForBlock(s, [], '2026-12-07')).toBe('gevorderd');
  });

  it('level, asked and state are not in strengthModelKey', () => {
    const base: StrengthSettings = { enabled: true, progression: 'weight_first' };
    const key = strengthModelKey(base);
    expect(strengthModelKey({ ...base, levelHistory: [entry('ervaren', TODAY, 'zelf')], levelAsked: { a: TODAY }, levelMode: 'onderdeel' })).toBe(key);
  });
});
