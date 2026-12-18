// ASCEND — Program domain models
//
// PROGRAM → PHASE (block) → WEEK → SESSION → EXERCISE
//
// Weeks are intentionally NOT a persisted entity. A week is just seven days
// starting on a Monday; which phase/week-number it belongs to is derived
// from Program.startDate + Phase.weekCount at read time (see
// utils/dates.ts#resolveProgramWeek). This avoids a second source of truth
// that could drift from the calendar.

// The training wave inside every phase: wennen, opbouw, zwaarste week,
// deload (3:1). Lives here, with the taper's id, because the position of a
// week (utils/dates.ts#resolveProgramWeek) needs both and engine/programLayout.ts
// re-exports them.
export const WAVE_LENGTH = 4;
export const PHASE_TAPER = 'phase_taper';

export interface Phase {
  id: string;
  name: string; // e.g. "FOUNDATION"
  order: number;
  weekCount: number;
  description?: string;
  // Alleen in een golf zonder doel (engine/programLayout.ts#layoutWaves): de lengte van de golf
  // (instelling Golven) en of de laatste week een lichte week is. Zonder dit veld golven van vier
  // met een rustweek, zoals altijd. Afgeleid en bij elke planningsronde opnieuw gezet.
  wave?: { length: number; light: boolean };
  // Alleen voor weergave, nooit opgeslagen (engine/phaseNames.ts#displayProgram): deze fase hoort met naburige fases van
  // dezelfde getoonde naam bij één groep. `weeks` is de lengte van de hele groep, `offset` het aantal weken ervoor.
  group?: { weeks: number; offset: number };
}

// De lengte van de golf in deze fase.
export function phaseWaveLength(phase: Pick<Phase, 'wave'>): number {
  const n = phase.wave?.length;
  return typeof n === 'number' && Number.isInteger(n) && n >= 2 && n <= 8 ? n : WAVE_LENGTH;
}

// Is deze week van de fase de lichte week (de rustweek) van haar golf?
export function isLightWeekOf(phase: Pick<Phase, 'id' | 'wave'>, weekInPhase: number): boolean {
  if (phase.id === PHASE_TAPER || phase.wave?.light === false) return false;
  const len = phaseWaveLength(phase);
  return ((weekInPhase - 1) % len) + 1 === len;
}

export interface Program {
  id: string;
  name: string;
  startDate: string; // ISO date, Monday of program week 1
  phases: Phase[];
  // Rest weeks you chose to train through (Monday ISO dates): that week
  // counts as a normal build week (engine/restWeek.ts). Optional,
  // additive: older programs and backups simply don't have it.
  skippedRestWeeks?: string[];
  // Weeks that carry the load of the week before instead of stepping up
  // ("Deze week nog een keer", Monday ISO dates, engine/repeatWeek.ts): the
  // build-up of the rest of that wave runs one step behind, the rest week
  // and every later wave stay on the calendar. Optional, additive: older
  // programs and backups simply don't have it.
  repeatedWeeks?: string[];
  // A rest week skipped or put back, or a repeat set or taken back, in the
  // middle of a week: the days of that week before `until` keep how the week
  // stood then, so a training that is done or past never changes
  // (engine/weekLoadChange.ts, docs/beslissingen/2026-10-24-rustweek-via-voorstel.md).
  // Optional, additive: older programs and backups simply don't have it.
  heldWeekDays?: HeldWeekDays[];
  // The rucksack target (kg) of the main goal, copied here by
  // storage/database.ts#syncProgramHorizon like the phases are laid out from
  // its date: the pack ladder of the hikes and rucksack walks climbs toward
  // it (engine/packLadder.ts). Absent = the default with a tent. Optional,
  // additive: older programs and backups simply don't have it.
  packTargetKg?: number;
  // The next running race of a Top or Voortop goal, copied here by
  // storage/database.ts#syncProgramHorizon like the pack target: until that race the long run
  // grows every `stepWeeks` weeks by 10% (the 110% cap of the session still holds) instead of 10%
  // per wave of four weeks (engine/runGrowth.ts, docs/beslissingen/2026-10-26-planning-met-labels.md).
  // Absent = the usual build-up. Optional, additive: older programs and backups don't have it.
  runBuild?: {
    raceDate: string; stepWeeks: number; peakMinutes: number;
    // Per choice of "Groei van de lange loop" (engine/runGrowth.ts). Absent = 10% a step, the peak
    // alternates, the cap of the long run is 110% of your longest of 30 days.
    stepPercent?: number; alternatePeak?: boolean; spikeLimit?: number;
    // Heel rustig: only the taper before the race, no gradual growth (engine/runGrowth.ts).
    taperOnly?: boolean;
  };
  // Zonder doel: de richting die het plan volgt (docs/visie/Zonder doel.md, 3.3), door
  // storage/database.ts#syncProgramHorizon gekopieerd uit AppSettings.direction zoals het
  // rugzakdoel uit het doel. Alleen aanwezig als je geen doel hebt en een richting koos;
  // engine/programLayout.ts leest het voor de minuten van een week. Afgeleid en elke ronde
  // opnieuw gezet, dus een oud bestand zonder dit veld werkt zoals het was.
  direction?: ProgramDirection;
}

export type ProgramDirectionId = 'maintain' | 'improve' | 'stronger' | 'easy';

export interface ProgramDirection {
  id: ProgramDirectionId;
  // De factor per week van de golf (engine/directionPlan.ts): het weekbudget gedeeld door wat het
  // weekpatroon gewoon telt. Elke duurtraining krijgt haar gewone lengte maal de factor van de week.
  factors?: number[];
}

// For the days of `week` (a Monday) before `until`: whether the rest week was
// trained through and whether the week repeated the one before, as it stood
// before a change in the middle of that week.
export interface HeldWeekDays {
  week: string;
  until: string;
  restSkipped?: true;
  repeated?: true;
}

export interface ResolvedProgramPosition {
  phase: Phase;
  phaseIndex: number;
  weekInPhase: number; // 1-based
  weekInProgram: number; // 1-based
  totalWeeksInProgram: number;
  // The rest week of this wave is trained through (Program.skippedRestWeeks).
  restSkipped?: true;
  // The load of this week is the load of the week before: this week repeats
  // it (`repeated`), or comes after a repeat in the same wave (`loadShift`).
  // weekInPhase and weekInProgram stay the calendar's; the build-up reads
  // them through engine/programLayout.ts#loadWeekInPhase / loadWeekInProgram.
  loadShift?: 1;
  repeated?: true;
}
