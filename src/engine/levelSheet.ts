// ASCEND: wat het blad Je niveau zegt (Krachtblok-wizard fase 4, ontwerp 4.5; E4.1, E4.3, R37). Puur. Het niveau zelf
// en de regel die het schrijft staan in engine/strengthLevel.ts; dit kiest de zinnen en de rijen.
//
// De zin bij elke rij is wat je ervaring is, dezelfde woorden als de vraag bij de start. Sinds I-430 stap 3 leest een
// nieuw blok het niveau bij Akkoord (forgePlan[blok].level); alleen Beginner verandert iets (focusPlan.ts#setsOf).
// Een lopend blok houdt het niveau van zijn start.

import type { StrengthLevel } from '../data/goalGrowth';
import type { SessionLog } from '../models/training';
import { STRENGTH_EXPERIENCE_CHOICES, type StartStrengthSteps } from './firstPlan';
import { resolveFigure, type Figure } from './figureSettings';
import type { StrengthMilestoneRow } from '../models/strengthMilestone';
import { partRowsIfOn, type PartRow } from './levelParts';
import { levelLabel, levelNow, levelProposal, resolveLevelMode, levelReasonLine, proposalText, type LevelProposal, type ProposalText } from './strengthLevel';
import { milestoneDate } from './strengthMilestones';
import { cleanLevelHistory, STRENGTH_AIM_ADVICE, withLevelEntry, type LevelEntry, type LevelMode, type StrengthSettings } from './strengthSettings';

export const LEVEL_TITLE = 'Je niveau';
export const LEVEL_LINE = 'Het niveau verandert weinig en je kunt altijd terug.';
export const LEVEL_WHEN = 'Een nieuw blok rekent met je niveau bij Akkoord. Als Beginner krijgen rug, borst en benen een lager doel.';
export const LEVEL_SAVE_FAILED = 'Dat lukte niet. Je niveau is niet veranderd.';
// Na de tijdsgrens is nog niet bekend of het lukte: het schrijven kan later nog klaar zijn. Dan geen bewering dat er
// niets veranderde; komt de uitkomst alsnog, dan verdwijnt de zin of komt LEVEL_SAVE_FAILED.
export const LEVEL_SAVE_SLOW = 'Nog niet bevestigd. Kijk zo of het staat.';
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
  // De stand: één niveau of per onderdeel (fase 4b). Zonder of onbekend: één niveau.
  mode: LevelMode;
  // Alleen in de stand Per onderdeel: de twee rijen. In Eén niveau ontbreekt dit veld (E4b.1).
  parts?: PartRow[];
  // Waar het niveau van nu op rust: een regel (de start, een voorstel, je eigen keuze) of wat de app aanneemt.
  reason: string;
  rows: LevelSheetRow[];
  line: string;
  when: string;
}

export function levelSheetView(args: { settings: Pick<StrengthSettings, 'levelHistory' | 'levelMode'> | undefined; logs: readonly SessionLog[]; today: string }): LevelSheetView {
  const { settings, logs, today } = args;
  const now = levelNow({ levelHistory: cleanLevelHistory(settings?.levelHistory) }, logs, today);
  const parts = partRowsIfOn({ settings, logs, today });
  return {
    level: now.level,
    mode: resolveLevelMode(settings?.levelMode),
    ...(parts ? { parts } : {}),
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

// --- het voorstel "Je bent sterker geworden" (E4.11) ---------------------------------------------------------------

export const PROPOSAL_ROW_TITLE = 'Je bent sterker geworden';
export const PROPOSAL_SAVE_FAILED = 'Dat lukte niet. Er is niets veranderd.';

export interface LevelProposalView {
  proposal: LevelProposal;
  text: ProposalText;
}

// Het voorstel van nu met zijn zinnen, of undefined. Schrijft en plant niets; Akkoord en Liever niet doen dat in het blad.
export function levelProposalView(args: {
  settings: StrengthSettings | undefined;
  logs: readonly SessionLog[];
  rows: readonly StrengthMilestoneRow[];
  figure: Figure | undefined;
  today: string;
}): LevelProposalView | undefined {
  const { settings, logs, rows, figure, today } = args;
  const proposal = levelProposal({ settings, logs, rows, figure, today });
  if (!proposal) return undefined;
  return { proposal, text: proposalText(proposal, logs, settings?.strengthAim ?? STRENGTH_AIM_ADVICE, today) };
}

// "Gehaald: Squat 100 kg voor 5, 3 december." Een zin die al op een punt eindigt krijgt de dag erachter.
export function proposalMilestoneLine(text: Pick<ProposalText, 'milestone' | 'milestoneDate'>, dateLabel: (iso: string) => string): string {
  return `${text.milestone.replace(/\.$/, '')}, ${dateLabel(text.milestoneDate)}.`;
}
