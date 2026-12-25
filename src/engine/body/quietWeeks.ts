// The quiet weeks around a day, for cause `eased` in dayRules.ts: an accepted calmer return (reentry.ts) and the
// light week of a wave in the program. In those weeks nothing is added and no set goes near failure.

import { phaseWaveLength, type Program } from '../../models/program';
import { addDays, mondayOfWeek, resolveProgramWeek } from '../../utils/dates';
import type { EasedRange } from '../week/dayRules';
import { PHASE_TAPER, waveWeek } from '../planning/programLayout';
import { reentryAdjustments } from './reentry';

/** The weeks of `around` and the week after it. */
export function quietWeeks(input: { program?: Program | null; reentryWeeks?: unknown; around: string }): EasedRange[] {
  const out: EasedRange[] = reentryAdjustments(input.reentryWeeks).map((w) => ({ from: w.from, until: w.until }));
  if (input.program) {
    for (const monday of [mondayOfWeek(input.around), addDays(mondayOfWeek(input.around), 7)]) {
      const position = resolveProgramWeek(input.program, monday);
      if (!position || position.phase.id === PHASE_TAPER || position.phase.wave?.light === false) continue;
      if (waveWeek(position) === phaseWaveLength(position.phase)) out.push({ from: monday, until: addDays(monday, 6) });
    }
  }
  return out;
}
