import { compareExercise, type ForgePoint } from './forgeHistory';

export const FORGE_FALLBACK_LINE = 'Je krachttraining: vooruitgang per oefening en het voorstel voor de volgende keer.';
export const FORGE_OFF_LINE = 'Kracht meerekenen staat uit.';
export const FORGE_NO_DATA_LINE = 'Nog geen krachttrainingen ingelezen uit MacroFactor.';
// Without a connection to MacroFactor the sets come from Forge.
export const FORGE_NO_SETS_LINE = 'Nog geen krachttraining met sets. Na je eerste training in Forge staat hier je vooruitgang.';

type ForgeEntryState = 'off' | 'empty' | 'rising' | 'steady' | 'unknown';

export interface ForgeEntryInput {
  enabled: boolean;
  // Oldest first.
  series: ForgePoint[][];
  // How many exercises have a proposal for the next training.
  proposals: number;
  today: string;
  // The furthest moment of comparison: the second one of the setting.
  weeks: number;
  macroFactor?: boolean;
}

export interface ForgeEntry {
  state: ForgeEntryState;
  line: string;
}

export function forgeEntryLine(input: ForgeEntryInput): ForgeEntry {
  if (!input.enabled) return { state: 'off', line: FORGE_OFF_LINE };
  const filled = input.series.filter((p) => p.length > 0);
  if (filled.length === 0) return { state: 'empty', line: input.macroFactor ? FORGE_NO_DATA_LINE : FORGE_NO_SETS_LINE };
  let rising = 0;
  let compared = 0;
  for (const points of filled) {
    const cmp = compareExercise(points, input.today, [input.weeks]);
    const m = cmp.moments[0];
    if (m?.status !== 'ok' || m.change === undefined) continue;
    compared += 1;
    if (m.change > 0) rising += 1;
  }
  const proposal = input.proposals > 0 ? ' Voor je volgende training staat een voorstel klaar.' : '';
  if (rising > 0) {
    const what = rising === 1 ? '1 oefening ging' : `${rising} oefeningen gingen`;
    return { state: 'rising', line: `${what} omhoog in ${input.weeks} weken.${proposal}` };
  }
  if (compared > 0) return { state: 'steady', line: `Geen oefening ging omhoog in ${input.weeks} weken.${proposal}` };
  return { state: 'unknown', line: FORGE_FALLBACK_LINE };
}
