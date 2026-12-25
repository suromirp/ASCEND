import type { Program, ResolvedProgramPosition } from '../../models/program';
import { resolveProgramWeek } from '../../utils/dates';
import { waveHeader } from '../planning/programLayout';
import { shownPhaseWeeks } from '../planning/phaseNames';
import { isBuildUpWeek, isRestWeekAt } from './weekLoadChange';

/**
 * Where you are in the program, phase first, so you read that the last number is the length of the phase: "Opbouw,
 * week 3 van 18". Every screen that names the position uses this.
 */
export function weekPositionLabel(position: Pick<ResolvedProgramPosition, 'weekInPhase' | 'phase'>): string {
  const name = position.phase.name.toLowerCase();
  const { week, of } = shownPhaseWeeks(position);
  return `${name.charAt(0).toUpperCase()}${name.slice(1)}, week ${week} van ${of}`;
}

/**
 * The name of a whole week in the weekly review: "Rustweek" when the program has a rest week there that you do not
 * train through, in a wave the text of the wave, and otherwise the week within the phase. Undefined outside the
 * program.
 */
export function weekNameAt(program: Program | null | undefined, monday: string): string | undefined {
  const position = program ? resolveProgramWeek(program, monday) : null;
  if (!program || !position) return undefined;
  const wave = waveHeader(position);
  if (wave) return wave;
  if (isRestWeekAt(program, monday) && !program.skippedRestWeeks?.includes(monday) && !isBuildUpWeek(position, monday)) return 'Rustweek';
  return weekPositionLabel(position);
}

/**
 * The heading of the page Week. The week number is large, so the small line names the phase and its length and does
 * not repeat the number. In a wave it is the text of the wave. Without a position the heading is only "Week".
 */
export function weekHeading(position: ResolvedProgramPosition | null | undefined): { title: string; number?: number; line: string } {
  if (!position) return { title: 'Week', line: '' };
  const wave = waveHeader(position);
  if (wave) {
    const m = /^Week (\d+) (.+)$/.exec(wave);
    return m ? { title: 'Week', number: Number(m[1]), line: m[2] } : { title: wave, line: '' };
  }
  const name = position.phase.name.toLowerCase();
  const { week, of: weeks } = shownPhaseWeeks(position);
  return { title: 'Week', number: week, line: `${name.charAt(0).toUpperCase()}${name.slice(1)} van ${weeks} ${weeks === 1 ? 'week' : 'weken'}` };
}
