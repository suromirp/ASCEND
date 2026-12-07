// ASCEND: wat het blad Je niveau zegt (Krachtblok-wizard fase 4, ontwerp 4.5; E4.1, E4.3, R37). Puur. Het niveau zelf
// en de regel die het schrijft staan in engine/strengthLevel.ts; dit kiest de zinnen en de rijen.
//
// De zin bij elke rij is wat je ervaring is, dezelfde woorden als de vraag bij de start. Niets belooft hier wat het
// niveau verandert aan je planning: de motor leest het niveau nog niet bij het samenstellen van een blok.

import type { StrengthLevel } from '../data/goalGrowth';
import type { SessionLog } from '../models/training';
import { STRENGTH_EXPERIENCE_CHOICES, type StartStrengthSteps } from './firstPlan';
import { resolveFigure } from './figureSettings';
import { levelLabel, levelNow, levelReasonLine } from './strengthLevel';
import { milestoneDate } from './strengthMilestones';
import { cleanLevelHistory, withLevelEntry, type LevelEntry, type StrengthSettings } from './strengthSettings';

export const LEVEL_TITLE = 'Je niveau';
export const LEVEL_LINE = 'Het niveau verandert weinig en je kunt altijd terug.';
export const LEVEL_WHEN = 'Een andere keuze geldt vanaf je volgende blok.';
export const LEVEL_SAVE_FAILED = 'Dat lukte niet. Je niveau is niet veranderd.';
// De tijdsgrens van een keuze in het blad.
export const LEVEL_SAVE_MS = 8000;

export interface LevelSheetRow {
  level: StrengthLevel;
  label: string;
  note: string;
  selected: boolean;
}

export interface LevelSheetView {
  level: StrengthLevel;
  // Waar het niveau van nu op rust: een regel (de start, een voorstel, je eigen keuze) of wat de app aanneemt.
  reason: string;
  rows: LevelSheetRow[];
  line: string;
  when: string;
}

export function levelSheetView(args: { settings: Pick<StrengthSettings, 'levelHistory'> | undefined; logs: readonly SessionLog[]; today: string }): LevelSheetView {
  const { settings, logs, today } = args;
  const now = levelNow({ levelHistory: cleanLevelHistory(settings?.levelHistory) }, logs, today);
  return {
    level: now.level,
    reason: levelReasonLine(now, (iso) => milestoneDate(iso, today)),
    rows: STRENGTH_EXPERIENCE_CHOICES.map((c) => ({ level: c.level, label: levelLabel(c.level), note: c.note, selected: c.level === now.level })),
    line: LEVEL_LINE,
    when: LEVEL_WHEN,
  };
}

// De korte regel op stap 1 van de Krachtblok-pagina: "Je niveau: Gevorderd."
export const levelStepLine = (level: StrengthLevel): string => `Je niveau: ${levelLabel(level)}.`;

// De stappen van de start: kracht gekozen, en het figuur is niet bekend (de terugval van resolveFigure).
export function startStrengthSteps(strength: boolean | undefined, settings: { figure?: unknown } | undefined): StartStrengthSteps {
  return { strength: strength === true, figureFallback: resolveFigure(settings).source === 'fallback' };
}

// Het antwoord op de ervaringsvraag mee in het krachtmodel van het eerste voorstel (E4.1): één regel achteraan, nooit
// een bestaande aangeraakt. Zonder antwoord (Niet nu) niets.
export function withStartLevel(model: StrengthSettings | undefined, entry: LevelEntry | undefined): StrengthSettings | undefined {
  return entry ? withLevelEntry(model, entry) : undefined;
}
