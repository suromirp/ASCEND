// The weekend block. The program puts the hills on Saturday and the long run, or the mountain hike, on Sunday back to
// back on purpose (`pairingOverride` 'prefer'). The setting Weekendblok turns that exception off. This is a file of its
// own, so `scheduler` and `candidatePlacement` read the same switch without an import cycle.

import type { SessionTemplate } from '../../models/training';
import { templateSport } from '../history/sports';

export function prefersEachOther(templateA: SessionTemplate, templateB: SessionTemplate): boolean {
  return (
    !!templateA.pairingOverride?.some((o) => o.withTemplateId === templateB.id && o.verdict === 'prefer') ||
    !!templateB.pairingOverride?.some((o) => o.withTemplateId === templateA.id && o.verdict === 'prefer')
  );
}

/**
 * A pair that the program puts back to back on purpose with a run in it. Two hike days of one trek are not a
 * weekend block.
 */
export function isWeekendBlockPair(templateA: SessionTemplate, templateB: SessionTemplate): boolean {
  return prefersEachOther(templateA, templateB) && (templateSport(templateA) === 'running' || templateSport(templateB) === 'running');
}

// On by default, as the program was made. When it is off, the weekend block gets the 48 hours like every other pair of
// heavy leg days, and the change goes through a proposal with Akkoord. Set from the settings on every refresh.
let weekendBlock = true;
export function setWeekendBlock(on: boolean): void {
  weekendBlock = on;
}
export function isWeekendBlockOn(): boolean {
  return weekendBlock;
}
/** The value for one synchronous call only, for the preview of a proposal, and put back at once. */
export function withWeekendBlock<T>(on: boolean | undefined, fn: () => T): T {
  if (on === undefined) return fn();
  const saved = weekendBlock;
  weekendBlock = on;
  try {
    return fn();
  } finally {
    weekendBlock = saved;
  }
}
