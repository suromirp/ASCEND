import { describe, expect, it } from 'vitest';
import { displayProgram, mergeSameName, phaseNameFor, racePhaseNaming, shownPhaseWeeks } from './phaseNames';
import { layoutPhasesWithoutGoal } from './programLayout';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { GoalMilestone, TrainingGoal } from '../models/goals';
import type { Program } from '../models/program';

const TODAY = '2026-12-16';
const race = {
  id: 'race', name: 'Wedstrijd', status: 'active', targetDate: '2027-03-20', createdAt: '', updatedAt: '',
  requirements: [
    { id: 'r1', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' },
  ],
} as TrainingGoal;
const trek = { id: 'trek', name: 'Tocht', status: 'active', targetDate: '2027-09-01', createdAt: '', updatedAt: '', requirements: [] } as unknown as TrainingGoal;
const ladder = [{ goalId: 'trek' }] as unknown as GoalMilestone[];

const program = (): Program => {
  const base = buildDefaultProgramData().program as Program;
  return { ...base, startDate: '2026-11-30', phases: layoutPhasesWithoutGoal('2026-11-30', TODAY) };
};
const names = (p: Program | null) => p!.phases.map((x) => x.name);

describe('fasenamen bij een wedstrijd zonder berg', () => {
  it('een 10 km zonder ladder: Basis, Aanloop en Wedstrijdblok', () => {
    const naming = racePhaseNaming([race], [], undefined, TODAY);
    expect(naming).toEqual({ blockStart: '2027-01-18', raceWeek: '2027-03-15' });
    const shown = displayProgram(program(), naming);
    // 30 nov + 4 weken = 28 dec (Aanloop), 25 jan en 22 feb (blok)
    expect(names(shown)).toEqual(['BASIS', 'AANLOOP', 'WEDSTRIJDBLOK', 'WEDSTRIJDBLOK']);
  });

  it('naburige fases met dezelfde naam tellen als één groep van acht weken', () => {
    const shown = displayProgram(program(), racePhaseNaming([race], [], undefined, TODAY))!;
    expect(shown.phases.map((p) => p.group)).toEqual([undefined, undefined, { weeks: 8, offset: 0 }, { weeks: 8, offset: 4 }]);
    expect(shownPhaseWeeks({ phase: shown.phases[3], weekInPhase: 2 })).toEqual({ week: 6, of: 8 });
    expect(shownPhaseWeeks({ phase: shown.phases[1], weekInPhase: 2 })).toEqual({ week: 2, of: 4 });
    const rows = mergeSameName(shown.phases.map((p) => ({ name: p.name, n: p.weekCount })), (a, b) => ({ ...a, n: a.n + b.n }));
    expect(rows.map((r) => `${r.name}:${r.n}`)).toEqual(['BASIS:4', 'AANLOOP:4', 'WEDSTRIJDBLOK:8']);
  });

  it('de indeling en de planning blijven gelijk: alleen naam en uitleg', () => {
    const raw = program();
    const shown = displayProgram(raw, racePhaseNaming([race], [], undefined, TODAY))!;
    expect(shown.phases.map(({ id, order, weekCount }) => ({ id, order, weekCount }))).toEqual(raw.phases.map(({ id, order, weekCount }) => ({ id, order, weekCount })));
    expect({ ...shown, phases: [] }).toEqual({ ...raw, phases: [] });
    expect(raw.phases[2].name).toBe('BERGCAPACITEIT');
  });

  it('na de race heet een fase Afbouw, en de naam springt niet terug', () => {
    const naming = racePhaseNaming([race], [], undefined, '2027-03-25');
    expect(naming).not.toBeNull();
    expect(phaseNameFor({ id: 'phase_4', name: 'EXPEDITIEKLAAR' }, '2027-03-22', naming).name).toBe('AFBOUW');
    expect(phaseNameFor({ id: 'phase_onderhoud', name: 'ONDERHOUD' }, '2027-03-22', naming).name).toBe('ONDERHOUD');
  });

  it('een tochtdoel of ladder houdt de oude namen', () => {
    expect(racePhaseNaming([race, trek], ladder, undefined, TODAY)).toBeNull();
    expect(racePhaseNaming([trek], ladder, undefined, TODAY)).toBeNull();
    const raw = program();
    expect(displayProgram(raw, null)).toBe(raw);
  });

  it('zonder wedstrijd blijven de namen zoals ze waren', () => {
    expect(racePhaseNaming([], [], undefined, TODAY)).toBeNull();
  });
});
