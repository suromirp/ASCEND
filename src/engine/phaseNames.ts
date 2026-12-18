// ASCEND: hoe de fasen van het programma heten voor een plan met een wedstrijd en zonder berg.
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
// Naburige fases met dezelfde getoonde naam vormen één groep (`Phase.group`): het wedstrijdblok is acht weken, de
// fases zijn er vier. De fases zelf (id, lengte, volgorde) blijven, zodat niets wat op fase leest verschuift.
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
  if (!changed) return program;
  let i = 0;
  while (i < phases.length) {
    let j = i;
    while (j + 1 < phases.length && phases[j + 1].name === phases[i].name) j++;
    if (j > i) {
      const weeks = phases.slice(i, j + 1).reduce((n, q) => n + q.weekCount, 0);
      let offset = 0;
      for (let k = i; k <= j; k++) { phases[k] = { ...phases[k], group: { weeks, offset } }; offset += phases[k].weekCount; }
    }
    i = j + 1;
  }
  return { ...program, phases };
}

// De lengte van de getoonde fase en de week daarin: bij een groep van fases de hele groep.
export function shownPhaseWeeks(position: { phase: Pick<Phase, 'weekCount' | 'group'>; weekInPhase: number }): { week: number; of: number } {
  const g = position.phase.group;
  return g ? { week: position.weekInPhase + g.offset, of: g.weeks } : { week: position.weekInPhase, of: position.phase.weekCount };
}

// Naburige regels met dezelfde naam samen (jaaroverzicht, Programma): `merge` telt ze op, de eerste houdt zijn id.
export function mergeSameName<T extends { name: string }>(items: readonly T[], merge: (a: T, b: T) => T): T[] {
  const out: T[] = [];
  for (const it of items) {
    const last = out[out.length - 1];
    if (last && last.name === it.name) out[out.length - 1] = merge(last, it);
    else out.push(it);
  }
  return out;
}

// Is dit een fase met een naam uit deze lijst (en dus niet de tochtnaam van haar id)?
export function isRacePhase(phase: Pick<Phase, 'name'>): boolean {
  return Object.values(TEXT).some((t) => t.name === phase.name);
}

