// ASCEND — hoe de fasen van het programma heten voor een plan met een wedstrijd en zonder berg.
//
// De vaste blokken van layoutPhasesWithoutGoal heten Basisfase, Opbouw, Bergcapaciteit, Expeditieklaar en
// Onderhoud: namen van een tochtprogramma. Voor een plan zonder tochtdoel en zonder ladder (bijvoorbeeld één
// 10 km) heten ze Basis, Aanloop, Wedstrijdblok, Afbouw en Onderhoud. Alleen de naam en de uitleg bij de fase
// veranderen; de indeling en de planning blijven exact gelijk (besluit 2026-12-18-fasenamen-zonder-berg.md).
// Eén functie hier beslist; de app toont het programma via displayProgram. Nooit opgeslagen.
//
// Eerlijk: een fase is een blok van vier weken en krijgt de naam van haar eerste week. Een blok dat voor het
// wedstrijdblok begint en erin doorloopt heet nog Aanloop; het blok erna Wedstrijdblok.

import type { Phase, Program } from '../models/program';
import type { GoalMilestone, TrainingGoal } from '../models/goals';
import { addDays, mondayOfWeek } from '../utils/dates';
import { mainGoal } from './mainGoal';
import { plansHikes } from './mountainMuscles';
import { raceBlocks } from './raceBlock';
import { PHASE_BASIS, PHASE_BERG, PHASE_EXPEDITIE, PHASE_OPBOUW } from './programLayout';

export interface RacePhaseNaming {
  blockStart: string; // maandag waarop het wedstrijdblok begint
  raceWeek: string; // maandag van de wedstrijdweek
}

const LONG_AGO = '1970-01-01';

// Alleen met een wedstrijd, zonder tochtdoel en zonder ladder. Anders null: de oude namen blijven.
export function racePhaseNaming(
  goals: readonly TrainingGoal[],
  milestones: readonly Pick<GoalMilestone, 'goalId'>[],
  settings: { goalWithoutDate?: unknown } | undefined,
  today: string,
): RacePhaseNaming | null {
  if (mainGoal(goals, milestones, 'activeFirst')) return null;
  if (plansHikes(goals, milestones, settings)) return null;
  // Ook een wedstrijd van gisteren telt: de namen springen na de race niet terug.
  const blocks = raceBlocks([...goals], undefined, undefined, LONG_AGO).filter((b) => b.priority !== 'verkenning');
  if (blocks.length === 0) return null;
  const upcoming = blocks.filter((b) => b.raceDate >= today).sort((a, b) => a.raceDate.localeCompare(b.raceDate))[0];
  const chosen = upcoming ?? blocks.sort((a, b) => b.raceDate.localeCompare(a.raceDate))[0];
  return { blockStart: chosen.blockStart, raceWeek: chosen.raceWeek };
}

const TEXT = {
  basis: { name: 'BASIS', description: 'Kracht, een rustige aerobe basis en het weekendblok met heuvels en een lange duurloop. Golven van vier weken: wennen, opbouw, zwaarste week, rustweek.' },
  aanloop: { name: 'AANLOOP', description: 'De weken voor je wedstrijdblok: je lopen bouwt op, de lange duurloop wordt langer en de rustige loop ook. Het tempowerk komt in het wedstrijdblok.' },
  blok: { name: 'WEDSTRIJDBLOK', description: 'De laatste acht weken voor je wedstrijd: per week één stevige training, testlopen onderweg en in de wedstrijdweek kortere trainingen.' },
  afbouw: { name: 'AFBOUW', description: 'De weken na je wedstrijd. Je plan loopt rustig door tot je een nieuw doel kiest.' },
} as const;

const RENAMED = new Set([PHASE_BASIS, PHASE_OPBOUW, PHASE_BERG, PHASE_EXPEDITIE]);

// De naam en uitleg van één fase, gegeven de maandag waarop ze begint.
export function phaseNameFor(phase: Pick<Phase, 'id' | 'name' | 'description'>, firstMonday: string, naming: RacePhaseNaming | null): { name: string; description?: string } {
  if (!naming || !RENAMED.has(phase.id)) return { name: phase.name, ...(phase.description !== undefined ? { description: phase.description } : {}) };
  if (firstMonday > addDays(naming.raceWeek, 6)) return TEXT.afbouw;
  if (firstMonday >= naming.blockStart) return TEXT.blok;
  return phase.id === PHASE_BASIS ? TEXT.basis : TEXT.aanloop;
}

// Het programma zoals de app het toont: alleen namen en uitleg van de fasen anders. Geen kopie voor opslag.
export function displayProgram(program: Program | null, naming: RacePhaseNaming | null): Program | null {
  if (!program || !naming) return program;
  let monday = mondayOfWeek(program.startDate);
  let changed = false;
  const phases = program.phases.map((p) => {
    const shown = phaseNameFor(p, monday, naming);
    monday = addDays(monday, p.weekCount * 7);
    if (shown.name === p.name && shown.description === p.description) return p;
    changed = true;
    return { ...p, ...shown };
  });
  return changed ? { ...program, phases } : program;
}

// Is dit een fase met een naam uit deze lijst (en dus niet de tochtnaam van haar id)?
export function isRacePhase(phase: Pick<Phase, 'name'>): boolean {
  return Object.values(TEXT).some((t) => t.name === phase.name);
}

