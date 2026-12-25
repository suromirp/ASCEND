import { describe, expect, it } from 'vitest';
import { displayProgram, isRacePhase, mergeSameName, phaseNameFor, racePhaseNaming, shownPhaseWeeks } from './phaseNames';
import { raceLadderOf } from '../running/ladderRaces';
import { resolveProgramWeek } from '../../utils/dates';
import { layoutPhasesWithoutGoal } from './programLayout';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { GoalMilestone, TrainingGoal } from '../../models/goals';
import type { Program } from '../../models/program';
import type { SessionLog } from '../../models/training';

const TODAY = '2026-12-02';
const race = {
  id: 'race', name: 'Wedstrijd', status: 'active', targetDate: '2027-03-06', createdAt: '', updatedAt: '',
  requirements: [
    { id: 'r1', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' },
  ],
} as TrainingGoal;
const trek = { id: 'trek', name: 'Tocht', status: 'active', targetDate: '2027-08-18', createdAt: '', updatedAt: '', requirements: [] } as unknown as TrainingGoal;
const ladder = [{ goalId: 'trek' }] as unknown as GoalMilestone[];

const program = (today = TODAY): Program => {
  const base = buildDefaultProgramData().program as Program;
  return { ...base, startDate: '2026-11-16', phases: layoutPhasesWithoutGoal('2026-11-16', today) };
};
const names = (p: Program | null) => p!.phases.map((x) => x.name);

describe('phase names for a race without a mountain', () => {
  it('a 10 km without a ladder: Basis, Aanloop and Wedstrijdblok', () => {
    const naming = racePhaseNaming([race], [], undefined, TODAY);
    expect(naming).toEqual({ blockStart: '2027-01-04', raceWeek: '2027-03-01' });
    const shown = displayProgram(program(), naming);
    // Four weeks after the start comes the lead-in, and then two parts of the race block.
    expect(names(shown)).toEqual(['BASIS', 'AANLOOP', 'WEDSTRIJDBLOK', 'WEDSTRIJDBLOK']);
  });

  it('neighbouring phases with the same name count as one group of eight weeks', () => {
    const shown = displayProgram(program(), racePhaseNaming([race], [], undefined, TODAY))!;
    expect(shown.phases.map((p) => p.group)).toEqual([undefined, undefined, { weeks: 8, offset: 0 }, { weeks: 8, offset: 4 }]);
    expect(shownPhaseWeeks({ phase: shown.phases[3], weekInPhase: 2 })).toEqual({ week: 6, of: 8 });
    expect(shownPhaseWeeks({ phase: shown.phases[1], weekInPhase: 2 })).toEqual({ week: 2, of: 4 });
    const rows = mergeSameName(shown.phases.map((p) => ({ name: p.name, n: p.weekCount })), (a, b) => ({ ...a, n: a.n + b.n }));
    expect(rows.map((r) => `${r.name}:${r.n}`)).toEqual(['BASIS:4', 'AANLOOP:4', 'WEDSTRIJDBLOK:8']);
  });

  it('the layout and the planning stay the same: only name and explanation', () => {
    const raw = program();
    const shown = displayProgram(raw, racePhaseNaming([race], [], undefined, TODAY))!;
    expect(shown.phases.map(({ id, order, weekCount }) => ({ id, order, weekCount }))).toEqual(raw.phases.map(({ id, order, weekCount }) => ({ id, order, weekCount })));
    expect({ ...shown, phases: [] }).toEqual({ ...raw, phases: [] });
    expect(raw.phases[2].name).toBe('BERGCAPACITEIT');
  });

  it('after the race a phase is called Afbouw, and the name does not jump back', () => {
    const naming = racePhaseNaming([race], [], undefined, '2027-03-11');
    expect(naming).not.toBeNull();
    expect(phaseNameFor({ id: 'phase_4', name: 'EXPEDITIEKLAAR' }, '2027-03-08', naming).name).toBe('AFBOUW');
    expect(phaseNameFor({ id: 'phase_onderhoud', name: 'ONDERHOUD' }, '2027-03-08', naming).name).toBe('ONDERHOUD');
  });

  it('an Onderhoud phase that starts in the race block is called Wedstrijdblok', () => {
    const naming = racePhaseNaming([race], [], undefined, TODAY);
    expect(phaseNameFor({ id: 'phase_onderhoud', name: 'ONDERHOUD' }, '2027-01-18', naming).name).toBe('WEDSTRIJDBLOK');
    expect(phaseNameFor({ id: 'phase_onderhoud', name: 'ONDERHOUD' }, '2026-12-21', naming).name).toBe('ONDERHOUD');
  });

  it('a trek goal or ladder keeps the old names', () => {
    expect(racePhaseNaming([race, trek], ladder, undefined, TODAY)).toBeNull();
    expect(racePhaseNaming([trek], ladder, undefined, TODAY)).toBeNull();
    const raw = program();
    expect(displayProgram(raw, null)).toBe(raw);
  });

  describe('with the ladder of a beginner', () => {
    const start = '2026-11-16';
    const beginner = (targetDate: string, today = TODAY) => {
      const goal = { ...race, targetDate } as TrainingGoal;
      const ladder = raceLadderOf({ calmStart: start, calmLadder: 'agreed' }, [goal], [], TODAY);
      return displayProgram(program(today), racePhaseNaming([goal], [], undefined, today, ladder))!;
    };
    const at = (p: Program, monday: string) => {
      const pos = resolveProgramWeek(p, monday)!;
      return `${pos.phase.name}:${shownPhaseWeeks(pos).week}/${shownPhaseWeeks(pos).of}`;
    };

    it('a race inside the ladder: no race block, and week 8 of the plan counts as 8', () => {
      const shown = beginner('2027-01-24');
      // The ladder waits two weeks for the race, so it runs into the fourth block.
      expect(names(shown)).toEqual(['RUSTIGE OPBOUW', 'RUSTIGE OPBOUW', 'RUSTIGE OPBOUW', 'RUSTIGE OPBOUW']);
      expect(at(shown, '2027-01-04')).toBe('RUSTIGE OPBOUW:8/16');
      expect(shown.phases[0].description).not.toMatch(/weekendblok|heuvels/i);
      expect(isRacePhase(shown.phases[0])).toBe(true);
    });

    it('a race far away: twelve weeks of ladder, then the lead-in and the race block', () => {
      const shown = beginner('2027-04-10');
      expect(names(shown).slice(0, 4)).toEqual(['RUSTIGE OPBOUW', 'RUSTIGE OPBOUW', 'RUSTIGE OPBOUW', 'AANLOOP']);
      // The maintenance weeks of a later day: a phase that starts once there is tempo and inside the block.
      expect(phaseNameFor({ id: 'phase_onderhoud', name: 'ONDERHOUD' }, '2027-03-08', racePhaseNaming([{ ...race, targetDate: '2027-04-10' } as TrainingGoal], [], undefined, TODAY, raceLadderOf({ calmStart: start, calmLadder: 'agreed' }, [{ ...race, targetDate: '2027-04-10' } as TrainingGoal], [], TODAY))).name).toBe('WEDSTRIJDBLOK');
      const later = beginner('2027-05-15');
      expect(names(later)).toEqual(['RUSTIGE OPBOUW', 'RUSTIGE OPBOUW', 'RUSTIGE OPBOUW', 'AANLOOP']);
    });

    it('a race before the first tempo week gets no race block', () => {
      // The ladder ends in week 12 and two quiet weeks follow, so a race in week 14 has no tempo before it.
      expect(names(beginner('2027-02-20'))).not.toContain('WEDSTRIJDBLOK');
    });

    it('after an early race the ladder goes on under the same name and count', () => {
      // Race in week 5: the ladder waits and ends later.
      const shown = beginner('2026-12-19', '2027-01-06');
      expect(at(shown, '2027-01-11')).toBe('RUSTIGE OPBOUW:9/16');
      expect(at(shown, '2027-02-22')).toBe('RUSTIGE OPBOUW:15/16');
    });

    it('keeps the name when the race goal is closed or archived', () => {
      const archived = { ...race, targetDate: '2026-12-19', status: 'archived' } as unknown as TrainingGoal;
      const logged = [{ templateId: 'tpl_race', completedDate: '2026-12-19', durationMinutes: 60 }] as unknown as SessionLog[];
      const ladder = raceLadderOf({ calmStart: start, calmLadder: 'agreed' }, [archived], logged, TODAY);
      const shown = displayProgram(program(), racePhaseNaming([archived], [], undefined, '2027-01-06', ladder))!;
      expect(at(shown, '2027-01-11')).toBe('RUSTIGE OPBOUW:9/16');
    });

    it('keeps the name when the archived goal has lost its date and nothing is logged', () => {
      // Archiving clears the day of a goal.
      const archived = { ...race, targetDate: undefined, status: 'archived' } as unknown as TrainingGoal;
      const ladder = raceLadderOf({ calmStart: start, calmLadder: 'agreed' }, [archived], [], TODAY);
      const shown = displayProgram(program(), racePhaseNaming([archived], [], undefined, '2027-01-06', ladder))!;
      expect(at(shown, '2027-01-11')).toBe('RUSTIGE OPBOUW:9/12');
      expect(shown.phases[3].name).toBe(program().phases[3].name);
    });

    it('a later trek that is archived keeps its own names after the ladder', () => {
      const old = { ...race, targetDate: undefined, status: 'archived' } as unknown as TrainingGoal;
      const later = { ...trek, status: 'archived', targetDate: undefined } as unknown as TrainingGoal;
      const logged = [{ templateId: 'tpl_race', completedDate: '2026-12-19', durationMinutes: 60 }] as unknown as SessionLog[];
      const ladder = raceLadderOf({ calmStart: start, calmLadder: 'agreed' }, [old, later], logged, TODAY);
      const today = '2027-05-18';
      const naming = racePhaseNaming([old, later], [], undefined, today, ladder);
      expect(phaseNameFor({ id: 'phase_4', name: 'EXPEDITIEKLAAR' }, '2027-05-24', naming).name).toBe('EXPEDITIEKLAAR');
    });

    it('two races: the weeks before and after the first one keep one name', () => {
      const first = { ...race, targetDate: '2026-12-26' } as TrainingGoal;
      const second = { ...race, id: 'race2', targetDate: '2027-04-03' } as TrainingGoal;
      for (const today of [TODAY, '2027-01-06']) {
        const ladder = raceLadderOf({ calmStart: start, calmLadder: 'agreed' }, [first, second], [], TODAY);
        const shown = displayProgram(program(), racePhaseNaming([first, second], [], undefined, today, ladder))!;
        expect(at(shown, '2027-01-11'), today).toBe('RUSTIGE OPBOUW:9/16');
      }
    });

    it('no Wedstrijdblok for a block of weeks that are all before the first tempo', () => {
      // Race in week 18: weeks 13 and 14 are quiet, tempo starts in week 15.
      const shown = beginner('2027-03-27');
      expect(at(shown, '2027-02-08').split(':')[0]).toBe('AANLOOP');
    });

    it('says in which week the race falls when it is inside the ladder', () => {
      expect(beginner('2027-01-24').phases[0].description).toContain('Je wedstrijd valt in week 10.');
      expect(beginner('2027-05-15').phases[0].description).not.toContain('Je wedstrijd');
    });

    it('the counter stays the same after the race', () => {
      expect(at(beginner('2027-01-24', '2027-01-27'), '2027-01-04')).toBe('RUSTIGE OPBOUW:8/16');
    });
  });

  it('without a race the names stay as they were', () => {
    expect(racePhaseNaming([], [], undefined, TODAY)).toBeNull();
  });
});
