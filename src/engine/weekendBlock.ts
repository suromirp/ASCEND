// ASCEND: het weekendblok (I-375). Het programma zet heuvels op zaterdag en de lange duurloop (of de bergtocht)
// op zondag bewust achter elkaar (pairingOverride 'prefer', docs/beslissingen/2026-11-02-48-uur-lange-duurloop.md,
// punt 2). De instelling Weekendblok (Planning, Geavanceerd) zet die uitzondering uit; dan geldt ook hier 48 uur.
// Een eigen bestand, zodat scheduler.ts en candidatePlacement.ts dezelfde schakelaar lezen zonder kring.
//
// Puur: geen React, geen IndexedDB.

import type { SessionTemplate } from '../models/training';
import { templateSport } from './sports';

export function prefersEachOther(templateA: SessionTemplate, templateB: SessionTemplate): boolean {
  return (
    !!templateA.pairingOverride?.some((o) => o.withTemplateId === templateB.id && o.verdict === 'prefer') ||
    !!templateB.pairingOverride?.some((o) => o.withTemplateId === templateA.id && o.verdict === 'prefer')
  );
}

// The weekend block: a pair the program puts back to back on purpose with a run in it (hill intervals or the
// hills with descending, then the long run or the mountain hike). Two hike days of one tocht are not a weekend block.
export function isWeekendBlockPair(templateA: SessionTemplate, templateB: SessionTemplate): boolean {
  return prefersEachOther(templateA, templateB) && (templateSport(templateA) === 'running' || templateSport(templateB) === 'running');
}

// Setting (Planning → Geavanceerd → Weekendblok, I-375): on by default, as the program was made
// (docs/beslissingen/2026-11-02-48-uur-lange-duurloop.md, point 2). Off, the weekend block gets the 48 hours like
// every other pair of heavy leg days; the planner then only moves it through a proposal with Akkoord
// (the settings change goes through computeHorizonPlan). Set from the settings on every refresh.
let weekendBlock = true;
export function setWeekendBlock(on: boolean): void {
  weekendBlock = on;
}
export function isWeekendBlockOn(): boolean {
  return weekendBlock;
}
// The value for one synchronous call only (the preview of a proposal), put back at once.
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
