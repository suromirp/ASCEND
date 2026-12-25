import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { addDays } from '../../utils/dates';
import type { PlannedSession, SessionLog } from '../../models/training';
import { minutesText, resolveStravaTextParts, spanText, stravaCopyText, stravaGoalName, stravaText } from './activityText';
import type { GoalMilestone, TrainingGoal } from '../../models/goals';
import type { Program } from '../../models/program';
import { PHASE_BASE, PHASE_WAVE, PHASE_WAVE_START, PHASE_MAINTENANCE } from '../planning/programLayout';
import { PHASE_TAPER } from '../../models/program';
import { REASON_CHIPS, REASON_LABEL } from '../../data/influenceReasons';

const { templates, program } = buildDefaultProgramData();
const tpl = (id: string) => templates.find((t) => t.id === id)!;
// A made-up day in the second week of the program.
const day = addDays(program.startDate, 8);

const log = (templateId: string, over: Partial<SessionLog> = {}): SessionLog => ({
  id: `log_${templateId}`,
  templateId,
  type: tpl(templateId).type,
  completedDate: day,
  completedAt: `${day}T10:00:00.000Z`,
  variant: 'full',
  durationMinutes: 45,
  source: 'manual',
  ...over,
});
const planned = (templateId: string): PlannedSession => ({ id: `ps_${templateId}`, templateId, scheduledDate: day, weekStartDate: program.startDate, status: 'planned', order: 0 });
const text = (templateId: string, over: Partial<SessionLog> = {}) => stravaText({ log: log(templateId, over), template: tpl(templateId), planned: planned(templateId), program, goalName: 'GR5' });
const title = (templateId: string, over: Partial<SessionLog> = {}) => text(templateId, over).title;

describe('the pieces', () => {
  it('writes the length of a repeat short', () => {
    expect(spanText(20)).toBe('20 s');
    expect(spanText(60)).toBe('1 min');
    expect(spanText(90)).toBe('90 s');
    expect(spanText(180)).toBe('3 min');
    expect(spanText(150)).toBe('2 min 30 s');
    expect(minutesText(52)).toBe('52 min');
    expect(minutesText(150)).toBe('2 u 30 min');
    expect(minutesText(120)).toBe('2 u');
  });
});

describe('stravaText: the title', () => {
  it('an easy run is named after the zone', () => {
    expect(title('tpl_easy_run')).toBe('Zone 2 · rustige duurloop');
    expect(title('tpl_recovery_run')).toBe('Herstelloop · heel rustig');
    expect(title('tpl_herstel')).toBe('Herstelwandeling · rustig');
  });

  it('hill intervals: repeats and the length of one repeat', () => {
    expect(title('tpl_hill_intervals', { workout: { reps: 6, repSeconds: 90 } })).toBe('Heuvelintervallen · 6 × 90 s');
    expect(title('tpl_hill_intervals')).toMatch(/^Heuvelintervallen · \d+ × 1 min$/);
  });

  it('the number of the log goes before that of the progression', () => {
    expect(title('tpl_hills_descent', { workout: { reps: 4 } })).toBe('Heuvelsprints en afdalen · 4 × op en af');
    expect(title('tpl_intervals', { workout: { reps: 6, repSeconds: 180 } })).toBe('Intervallen · 6 × 3 min');
    expect(title('tpl_intervals')).toMatch(/^Intervallen · \d+ × 4 min$/);
    expect(title('tpl_fartlek', { workout: { reps: 6 } })).toBe('Fartlek · 6 × 1 min');
    expect(title('tpl_strides_run', { workout: { reps: 6 } })).toBe('Duurloop met versnellingen · 6 × 20 s');
    expect(title('tpl_progression_run', { workout: { blockMinutes: 10 } })).toBe('Progressieve duurloop · laatste 10 min stevig');
  });

  it('long endurance run: the measured metres of climb to tens, otherwise the zone', () => {
    expect(title('tpl_long_run', { cardioData: { durationMinutes: 75, distanceKm: 11.6, elevationGainM: 304, source: 'garmin' } })).toBe('Lange duurloop · 300 hoogtemeters');
    expect(title('tpl_long_run', { cardioData: { durationMinutes: 75, distanceKm: 11.6, elevationGainM: 30, source: 'garmin' } })).toBe('Lange duurloop · zone 2');
    expect(title('tpl_long_run')).toBe('Lange duurloop · zone 2');
  });

  it('an estimated climb (treadmill) does not count as metres of climb', () => {
    expect(title('tpl_bergconditie', { cardioData: { durationMinutes: 41, distanceKm: 4, elevationGainM: 200, estimatedElevation: true, source: 'manual' } })).toBe('Bergop wandelen');
    expect(title('tpl_bergconditie', { cardioData: { durationMinutes: 41, distanceKm: 4, elevationGainM: 200, source: 'garmin' } })).toBe('Bergop wandelen · 200 hoogtemeters');
  });

  it('a trek with backpack: metres of climb and the weight of the log, otherwise that of the backpack ladder', () => {
    expect(title('tpl_ruck_walk', { outdoorData: { durationMinutes: 150, distanceKm: 12, elevationGainM: 210, backpackWeightKg: 9, source: 'garmin' } })).toBe('Rugzakwandeling · 210 hoogtemeters · rugzak 9 kg');
    expect(title('tpl_ruck_walk')).toMatch(/^Rugzakwandeling · rugzak [\d,]+ kg$/);
  });

  it('strength, a test and a loose activity', () => {
    expect(title('tpl_upper_a')).toBe('Kracht · bovenlichaam A');
    expect(title('tpl_test_run')).toBe('Testloop 5 km');
    expect(stravaText({ log: log('tpl_easy_run', { templateId: 'weg' }) })).toEqual({ title: 'Hardlopen' });
  });

  it('names no planned repeats for a training without a plan', () => {
    const result = stravaText({ log: log('tpl_hills_descent'), template: tpl('tpl_hills_descent'), program });
    expect(result).toEqual({ title: 'Heuvelsprints en afdalen' });
  });

  it('never names distance, total time or pace, and never a dash', () => {
    // Numbers that may appear: the structure, the climb, the backpack, the week and the name of the test.
    const allowed = /\d+ × (\d+ min \d+ s|\d+ (s|min)|op en af)|laatste \d+ min|[\d.]+ hoogtemeters|rugzak [\d,]+ kg|Week \d+|Testloop 5 km|[Zz]one 2|GR5|Wandeldag 1 van 2/g;
    for (const t of templates) {
      for (const variant of ['full', 'short'] as const) {
        const result = text(t.id, { variant, durationMinutes: 83, outdoorData: { durationMinutes: 83, distanceKm: 13.7, elevationGainM: 120, source: 'garmin' } });
        const all = stravaCopyText(result, 'title-line');
        expect(all).not.toMatch(/[–—]/);
        expect(all.replace(allowed, ''), all).not.toMatch(/\d/);
        expect(all).not.toMatch(/\/km/);
        expect(result.title.length).toBeLessThanOrEqual(60);
      }
    }
  });

  it('a shortened training names no planned repeats', () => {
    expect(title('tpl_hill_intervals', { variant: 'short' })).toBe('Heuvelintervallen');
    expect(title('tpl_hill_intervals', { variant: 'short', workout: { reps: 3, repSeconds: 60 } })).toBe('Heuvelintervallen · 3 × 1 min');
  });

  it('metres of climb from 50 m after rounding, and never an estimate', () => {
    const climb = (m: number, estimated = false) => title('tpl_long_run', { cardioData: { durationMinutes: 75, elevationGainM: m, source: 'garmin', ...(estimated ? { estimatedElevation: true } : {}) } });
    expect(climb(45)).toBe('Lange duurloop · 50 hoogtemeters');
    expect(climb(44)).toBe('Lange duurloop · zone 2');
    expect(climb(300, true)).toBe('Lange duurloop · zone 2');
    expect(title('tpl_ruck_walk', { outdoorData: { durationMinutes: 90, elevationGainM: 300, estimatedElevation: true, backpackWeightKg: 8, source: 'manual' } })).toBe('Rugzakwandeling · rugzak 8 kg');
  });

  it('strength without a template is called Kracht', () => {
    expect(stravaText({ log: log('tpl_upper_a', { templateId: 'weg' }) })).toEqual({ title: 'Kracht' });
  });

  // "Wat speelde er" is private: the text for Strava has no note and never names a reason.
  it('never names a reason from Wat speelde er', () => {
    const words = new RegExp(`${REASON_CHIPS.map((r) => REASON_LABEL[r]).join('|')}|glazen|wiet|alcohol`, 'i');
    for (const t of templates) {
      const result = text(t.id, { outdoorData: { durationMinutes: 45, distanceKm: 5, elevationGainM: 50, source: 'garmin' } });
      expect(stravaCopyText(result, 'title-line')).not.toMatch(words);
    }
  });
});

describe('stravaText: the line why', () => {
  const at = (phaseId: string, over: Partial<Program> = {}, wave?: { length: number; light: boolean }): Program => ({
    id: 'p', name: 'P', startDate: program.startDate,
    phases: [{ id: phaseId, name: 'EIGEN FASE', order: 1, weekCount: 12, ...(wave ? { wave } : {}) }],
    ...over,
  });
  it('a race plan: the shown phases count as one, and the ladder has no rest week', () => {
    const shown = (racePhase: 'calm' | 'blok', phaseId: string) => {
      const prog = at(phaseId);
      return { ...prog, phases: prog.phases.map((p) => ({ ...p, racePhase, group: { weeks: 12, offset: 4 } })) };
    };
    expect(lineIn(shown('calm', 'phase_3'), 4)).toBe('Week 8 van de rustige opbouw');
    expect(lineIn(shown('calm', 'phase_onderhoud'), 1)).toBe('Week 5 van de rustige opbouw');
    expect(lineIn(shown('blok', 'phase_3'), 1)).toBe('Week 5 van het wedstrijdblok');
  });

  const lineIn = (prog: Program, week: number, goalName?: string) => {
    const date = addDays(prog.startDate, (week - 1) * 7 + 1);
    const ps: PlannedSession = { ...planned('tpl_easy_run'), scheduledDate: date, weekStartDate: addDays(prog.startDate, (week - 1) * 7) };
    return stravaText({ log: log('tpl_easy_run', { completedDate: date }), template: tpl('tpl_easy_run'), planned: ps, program: prog, goalName }).line;
  };

  it('the week of the phase and what you work towards', () => {
    expect(lineIn(at(PHASE_BASE), 3, 'GR5')).toBe('Week 3 van de basis, richting GR5');
    expect(lineIn(at(PHASE_BASE), 3)).toBe('Week 3 van de basis');
  });

  it('the rest week is called rustweek, unless you train through it', () => {
    const prog = at(PHASE_BASE);
    expect(lineIn(prog, 4, 'GR5')).toBe('Rustweek van de basis, richting GR5');
    expect(lineIn({ ...prog, skippedRestWeeks: [addDays(prog.startDate, 21)] }, 4, 'GR5')).toBe('Week 4 van de basis, richting GR5');
  });

  it('the last weeks, a wave without a goal and maintenance', () => {
    expect(lineIn(at(PHASE_TAPER), 2, 'GR5')).toBe('Week 2 naar de start, richting GR5');
    expect(lineIn(at(PHASE_WAVE), 6)).toBe('Week 2 van de golf');
    expect(lineIn(at(PHASE_WAVE), 8)).toBe('Rustweek van de golf');
    expect(lineIn(at(PHASE_MAINTENANCE), 5)).toBe('Onderhoud');
    expect(lineIn(at('phase_eigen'), 2)).toBe('Week 2 van eigen fase');
  });

  it('the beginner start has no rest week, and a fixed wave neither', () => {
    expect(lineIn(at(PHASE_WAVE_START), 4)).toBe('Week 4 van rustig beginnen');
    expect(lineIn(at(PHASE_WAVE, {}, { length: 3, light: true }), 3)).toBe('Rustweek van de golf');
    expect(lineIn(at(PHASE_WAVE, {}, { length: 3, light: true }), 5)).toBe('Week 2 van de golf');
    expect(lineIn(at(PHASE_WAVE, {}, { length: 4, light: false }), 4)).toBe('Week 4 van de golf');
  });

  it('a repeated week keeps the week of the calendar', () => {
    const prog = at(PHASE_BASE);
    expect(lineIn({ ...prog, repeatedWeeks: [addDays(prog.startDate, 7)] }, 2, 'GR5')).toBe('Week 2 van de basis, richting GR5');
  });

  it('no line for a loose training or a day outside the programme', () => {
    expect(stravaText({ log: log('tpl_easy_run'), template: tpl('tpl_easy_run'), program, goalName: 'GR5' }).line).toBeUndefined();
    expect(lineIn(at(PHASE_BASE), 14, 'GR5')).toBeUndefined();
    expect(stravaText({ log: log('tpl_easy_run'), template: tpl('tpl_easy_run'), planned: planned('tpl_easy_run'), program: null }).line).toBeUndefined();
  });

  it('the line is one line of at most 60 characters for an ordinary goal name', () => {
    const line = lineIn(at(PHASE_BASE), 3, 'Marathon in de zomer')!;
    expect(line).not.toMatch(/\n|[–—]/);
    expect(line.length).toBeLessThanOrEqual(60);
  });
});

describe('stravaGoalName', () => {
  const goal = (over: Partial<TrainingGoal>) => ({ id: 'g1', name: 'GR5 / ALPENKLAAR', status: 'active', targetDate: '2027-06-01', ...over }) as TrainingGoal;
  const ladder = [{ goalId: 'g1' }] as GoalMilestone[];

  it('takes the part before the slash of your active main goal', () => {
    expect(stravaGoalName([goal({})], ladder)).toBe('GR5');
    expect(stravaGoalName([goal({ name: 'Marathon in de zomer' })], ladder)).toBe('Marathon in de zomer');
  });

  it('whitespace becomes one space, and a very long name drops out', () => {
    expect(stravaGoalName([goal({ name: 'Mont\nBlanc  rondje' })], ladder)).toBe('Mont Blanc rondje');
    expect(stravaGoalName([goal({ name: 'Een hele lange naam van een doel die nergens past' })], ladder)).toBeUndefined();
    expect(stravaGoalName([goal({ name: ' / ' })], ladder)).toBeUndefined();
  });

  it('no name without an active main goal', () => {
    expect(stravaGoalName([], ladder)).toBeUndefined();
    expect(stravaGoalName([goal({ status: 'paused' })], ladder)).toBeUndefined();
    expect(stravaGoalName([goal({})], [])).toBeUndefined();
  });
});

describe('the setting and what goes on the clipboard', () => {
  const both = { title: 'Heuvelintervallen · 6 × 90 s', line: 'Week 3 van de basis, richting GR5' };

  it('default title and line; an unknown value is the default', () => {
    expect(resolveStravaTextParts(undefined)).toBe('title-line');
    expect(resolveStravaTextParts('title')).toBe('title');
    expect(resolveStravaTextParts('alles')).toBe('title-line');
  });

  it('only the title is exactly the title', () => {
    expect(stravaCopyText(both, 'title')).toBe('Heuvelintervallen · 6 × 90 s');
  });

  it('title and line end with an empty line for your own text', () => {
    expect(stravaCopyText(both, 'title-line')).toBe('Heuvelintervallen · 6 × 90 s\nWeek 3 van de basis, richting GR5\n');
    expect(stravaCopyText({ title: 'Hardlopen' }, 'title-line')).toBe('Hardlopen\n');
  });
});
