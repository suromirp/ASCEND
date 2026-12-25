// Other names for the phases of a plan with a race and without mountains, because the stored names belong to a
// trek. Only the shown name and description change, and they are never stored: pass a program from here to nothing
// that saves it. A phase takes the name of its first week, so one that runs on into the race block is still called
// "Aanloop". With the ladder of a beginner the weeks up to the race have one name, so that the count does not start
// again while the training stays the same, and a block without tempo is not called "Wedstrijdblok".

import type { Phase, Program } from '../../models/program';
import type { GoalMilestone, TrainingGoal } from '../../models/goals';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';
import { mainGoal } from '../goals/mainGoal';
import { steeringGoals } from '../goals/wishGoal';
import { isRaceGoal } from '../goals/goalLabels';
import { plansHikes } from '../forge/muscles/mountainMuscles';
import { raceBlocks } from '../running/raceBlock';
import { blockTempoFrom } from '../running/ladderRaces';
import { raceLadderEnd, raceLadderTempoFrom, type RaceLadder } from '../today/calmStart';
import { phasesText } from '../../text/phases';
import { PHASE_BASE, PHASE_MOUNTAIN, PHASE_EXPEDITION, PHASE_MAINTENANCE, PHASE_BUILD } from './programLayout';

export interface RacePhaseNaming {
  // The Monday on which the race block begins. With the ladder this is the first week of the block with tempo, and it
  // is missing when the race comes first.
  blockStart?: string;
  // The Monday of the race week. Missing when only the ladder is left to name.
  raceWeek?: string;
  // Only with the ladder of a beginner: its first Monday, the first day after it and the first day with tempo.
  ladder?: { start: string; end: string; tempoFrom: string };
}

const LONG_AGO = '1970-01-01';

const ladderFields = (ladder: RaceLadder) => ({ start: ladder.start, end: raceLadderEnd(ladder), tempoFrom: raceLadderTempoFrom(ladder) });

/** Null keeps the stored names: with a trek goal or a ladder, or without a race. */
export function racePhaseNaming(
  goals: readonly TrainingGoal[],
  milestones: readonly Pick<GoalMilestone, 'goalId'>[],
  settings: { goalWithoutDate?: unknown } | undefined,
  today: string,
  ladder?: RaceLadder,
): RacePhaseNaming | null {
  if (mainGoal(goals, milestones, 'activeFirst')) return null;
  // With the ladder and no goal left open, the plan is still the one of the race, also after that goal is archived.
  const ladderOnly = !!ladder && steeringGoals(goals, settings).every((g) => g.status === 'completed' || g.status === 'archived');
  if (!ladderOnly && plansHikes(goals, milestones, settings)) return null;
  // A race that is over counts too, so that the names do not jump back after it.
  const blocks = raceBlocks([...goals], undefined, undefined, LONG_AGO).filter((b) => b.priority !== 'verkenning');
  if (blocks.length === 0) {
    // The ladder runs on after its race, also when that goal is closed or archived.
    if (!ladder) return null;
    // The weeks after the race only get a name when no other kind of goal ever shared this plan.
    const last = goals.every(isRaceGoal) ? ladder.races.at(-1) : undefined;
    return { ...(last ? { raceWeek: mondayOfWeek(last.date) } : {}), ladder: ladderFields(ladder) };
  }
  const upcoming = blocks.filter((b) => b.raceDate >= today).sort((a, b) => a.raceDate.localeCompare(b.raceDate))[0];
  const chosen = upcoming ?? blocks.sort((a, b) => b.raceDate.localeCompare(a.raceDate))[0];
  if (!ladder) return { blockStart: chosen.blockStart, raceWeek: chosen.raceWeek };
  const blockStart = blockTempoFrom(chosen, ladder);
  return { ...(blockStart ? { blockStart } : {}), raceWeek: chosen.raceWeek, ladder: ladderFields(ladder) };
}

const RENAMED = new Set([PHASE_BASE, PHASE_BUILD, PHASE_MOUNTAIN, PHASE_EXPEDITION]);

/** `firstMonday` is the Monday on which the phase begins. */
export function phaseNameFor(phase: Pick<Phase, 'id' | 'name' | 'description'>, firstMonday: string, naming: RacePhaseNaming | null): { name: string; description?: string; racePhase?: Phase['racePhase'] } {
  const own = { name: phase.name, ...(phase.description !== undefined ? { description: phase.description } : {}) };
  if (!naming) return own;
  const lastDay = naming.raceWeek ? addDays(naming.raceWeek, 6) : '';
  const ladder = naming.ladder;
  // While the ladder runs, before and after a race, and up to a race that comes before the first tempo.
  const onLadder = !!ladder && firstMonday >= ladder.start
    && (firstMonday < ladder.end || (!!naming.raceWeek && firstMonday <= lastDay && ladder.tempoFrom >= naming.raceWeek));
  if (!naming.raceWeek && !onLadder) return own;
  const inBlock = !!naming.blockStart && firstMonday >= naming.blockStart && firstMonday <= lastDay;
  // Maintenance only gets another name when it begins inside the race block or on the ladder, or the block would run
  // on under the name "Onderhoud". Before and after it keeps its own.
  const quietBeforeTempo = !!ladder && firstMonday >= ladder.end && firstMonday <= lastDay && !inBlock;
  if (!(RENAMED.has(phase.id) || (phase.id === PHASE_MAINTENANCE && (inBlock || onLadder || quietBeforeTempo)))) return own;
  const key = onLadder ? 'calm'
    : firstMonday > lastDay ? 'afbouw'
    : inBlock ? 'blok'
    : phase.id === PHASE_BASE ? 'basis' : 'aanloop';
  // Read through the catalogue at the moment of use, for the language on the screen.
  const { name, description } = phasesText[key];
  if (key !== 'calm' || !ladder || !naming.raceWeek || naming.raceWeek >= ladder.end) return { name, description, racePhase: key };
  const week = Math.floor(daysBetween(ladder.start, naming.raceWeek) / 7) + 1;
  return { name, description: `${description} ${phasesText.calm.race(week)}`, racePhase: key };
}

/**
 * The program as the app shows it, never a copy to store. Neighbouring phases with the same shown name form one
 * group, and the phases themselves stay, so that nothing that reads a phase shifts.
 */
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

/** In a group the length is that of the whole group. */
export function shownPhaseWeeks(position: { phase: Pick<Phase, 'weekCount' | 'group'>; weekInPhase: number }): { week: number; of: number } {
  const g = position.phase.group;
  return g ? { week: position.weekInPhase + g.offset, of: g.weeks } : { week: position.weekInPhase, of: position.phase.weekCount };
}

/** Joins neighbouring items with the same name; the first one keeps its id. */
export function mergeSameName<T extends { name: string }>(items: readonly T[], merge: (a: T, b: T) => T): T[] {
  const out: T[] = [];
  for (const it of items) {
    const last = out[out.length - 1];
    if (last && last.name === it.name) out[out.length - 1] = merge(last, it);
    else out.push(it);
  }
  return out;
}

/** Whether the phase has a race name, and so not the trek name that belongs to its id. */
export function isRacePhase(phase: Pick<Phase, 'racePhase'>): boolean {
  return !!phase.racePhase;
}
