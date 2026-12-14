// ASCEND: je niveau per onderdeel, de zinnen en rijen van de schermen (Krachtblok-wizard fase 4b, ontwerp 4.8; E4b.1 tot
// en met E4b.10). Puur: geen React, geen opslag, geen klok. De rekenkern staat in engine/strengthLevel.ts (`part`,
// `levelMode`); dit kiest alleen wat er staat. Elke functie hier geeft in de stand Eén niveau (ook zonder `levelMode` of
// met een onbekende waarde) niets terug over onderdelen (E4.21).
//
// Het niveau hangt nog niet aan de planning (I-322): nergens een setgetal of een andere week.

import type { StrengthLevel } from '../data/goalGrowth';
import { PART_LABEL, STRENGTH_PARTS, type StrengthPart } from '../data/strengthMilestones';
import type { StrengthMilestoneRow } from '../models/strengthMilestone';
import type { WeightEntry } from '../models/metrics';
import type { SessionLog } from '../models/training';
import { STRENGTH_EXPERIENCE_CHOICES } from './firstPlan';
import type { Figure } from './figureSettings';
import { upcomingLines } from './milestonesSheet';
import { levelLabel, levelNow, resolveLevelMode, type LevelNow } from './strengthLevel';
import { clearedLine, milestoneDate, parseMilestoneId, partOfRow, strengthTrainings } from './strengthMilestones';
import { cleanLevelHistory, type LevelMode, type StrengthSettings } from './strengthSettings';

// --- de schakelaar ------------------------------------------------------------------------------------------------

export const LEVEL_MODE_LABEL = 'Hoe de app je niveau bijhoudt';
export const LEVEL_MODE_ADVICE: LevelMode = 'een';
export const LEVEL_MODE_OPTIONS: { value: LevelMode; label: string }[] = [
  { value: 'een', label: 'Eén niveau' },
  { value: 'onderdeel', label: 'Per onderdeel' },
];
export const LEVEL_MODE_LINE = 'Kies per onderdeel als je benen veel sterker of zwakker zijn dan je bovenlichaam.';
// De ene regel waarom de romp geen niveau heeft (E4b.10). Alleen in de stand Per onderdeel.
export const TRUNK_LINE = 'Je romp heeft geen eigen niveau. Daar verandert het niets.';
export const PART_EMPTY_LINE = 'Nog geen trainingen. De app neemt gevorderd aan.';
export const PART_NO_MILESTONE_LINE = 'Nog geen mijlpaal gehaald.';
export const PART_FAILED = 'Je niveau kon niet geladen worden.';

export const levelModeLabel = (mode: LevelMode): string => (mode === 'onderdeel' ? 'Per onderdeel' : 'Eén niveau');

// De stand aan of uit zetten schrijft alleen `levelMode`: geen regel in de lijst (E4b.2), en de reeksen blijven staan
// (E4b.7, R58). In `storage/strengthLevelWrite.ts#levelOnly` komt alleen dit veld erbij.
export const withLevelMode = (model: StrengthSettings | undefined, mode: LevelMode): StrengthSettings => ({ ...model, levelMode: mode });

// --- de twee rijen op het blad Je niveau ----------------------------------------------------------------------------

const lowerLabel = (part: StrengthPart): string => PART_LABEL[part].toLowerCase();

// "Dat koos je zelf op 5 december." / "Sinds 3 december, na je mijlpaal op de bankdruk." / "Dat neemt de app aan uit 41
// trainingen met bovenlichaam in het afgelopen jaar." Zonder het niveauwoord erin: dat staat rechts in de rij.
export function partReasonLine(now: LevelNow, part: StrengthPart, today: string): string {
  const entry = now.entry;
  if (entry) {
    const date = milestoneDate(entry.from, today);
    if (entry.source === 'zelf') return `Dat koos je zelf op ${date}.`;
    if (entry.source === 'profiel') return `Dat zei je bij de start, op ${date}.`;
    const p = entry.reason ? parseMilestoneId(entry.reason.split('|')[0]) : undefined;
    return `Sinds ${date}${p?.kind === 'lift' && p.lift ? `, na je mijlpaal op ${p.lift.inSentence}` : ''}.`;
  }
  const n = now.assumed?.yearCount ?? 0;
  return `Dat neemt de app aan uit ${n} ${n === 1 ? 'training' : 'trainingen'} met ${lowerLabel(part)} in het afgelopen jaar.`;
}

export interface PartRow {
  part: StrengthPart;
  label: string;
  level: StrengthLevel;
  // Het niveau als woord, voor rechts in de rij.
  levelText: string;
  // Waar het op rust.
  reason: string;
  // Voor schermlezers: "Bovenlichaam, gevorderd, sinds 3 december" (R62a).
  aria: string;
}

export function partRows(args: { settings: Pick<StrengthSettings, 'levelHistory'> | undefined; logs: readonly SessionLog[]; today: string }): PartRow[] {
  const { settings, logs, today } = args;
  const model = { levelHistory: cleanLevelHistory(settings?.levelHistory) };
  return STRENGTH_PARTS.map((part) => {
    const now = levelNow(model, logs, today, part);
    const reason = partReasonLine(now, part, today);
    const levelText = levelLabel(now.level);
    return { part, label: PART_LABEL[part], level: now.level, levelText, reason, aria: `${PART_LABEL[part]}, ${levelText.toLowerCase()}, ${reason.charAt(0).toLowerCase()}${reason.slice(1)}` };
  });
}

// "bovenlichaam gevorderd, benen en bil beginner": voor stap 1, 4 en 5.
export const levelPartsText = (rows: readonly Pick<PartRow, 'part' | 'level'>[]): string =>
  rows.map((r) => `${lowerLabel(r.part)} ${r.level}`).join(', ');

// De regel op stap 1 in de stand Per onderdeel (op 360 px twee regels). De stand Eén niveau houdt `levelStepLine`.
export const levelPartsStepLine = (rows: readonly Pick<PartRow, 'part' | 'level'>[]): string => `Je niveau: ${levelPartsText(rows)}. Klopt dit?`;
// Op stap 4: dezelfde feiten, zonder vraag. Stap 4 belooft geen sets: het niveau hangt nog niet aan je planning.
export const levelPartsFactLine = (rows: readonly Pick<PartRow, 'part' | 'level'>[]): string => `Je niveau: ${levelPartsText(rows)}.`;
// Op stap 5, achter het doel.
export const levelPartsSummaryLine = (rows: readonly Pick<PartRow, 'part' | 'level'>[]): string => `Niveau: ${levelPartsText(rows)}.`;

// Per scherm: de rijen als de stand Per onderdeel aan staat, anders niets.
export function partRowsIfOn(args: { settings: Pick<StrengthSettings, 'levelHistory' | 'levelMode'> | undefined; logs: readonly SessionLog[]; today: string }): PartRow[] | undefined {
  return resolveLevelMode(args.settings?.levelMode) === 'onderdeel' ? partRows(args) : undefined;
}

// --- het tweede blad -----------------------------------------------------------------------------------------------

export interface PartSheetRow {
  level: StrengthLevel;
  label: string;
  note: string;
  selected: boolean;
}

export interface PartSheetView {
  part: StrengthPart;
  eyebrow: string;
  title: string;
  level: StrengthLevel;
  // Het getal waar het niveau op rust, uit dezelfde functie als de motor (strengthTrainings met het onderdeel).
  trainingCount: number;
  // Korte regels met een getal: trainingen, laatst gehaald, volgende stap. Een onderdeel zonder trainingen: alleen de lege regel.
  facts: string[];
  empty: boolean;
  rows: PartSheetRow[];
  when: string;
}

export const PART_SHEET_WHEN = 'Een nieuw blok rekent met je niveau bij Akkoord. Als Beginner krijgen rug, borst en benen een lager doel.';

export function partSheetView(args: {
  part: StrengthPart;
  settings: Pick<StrengthSettings, 'levelHistory'> | undefined;
  logs: readonly SessionLog[];
  // De gehaalde mijlpalen; zonder (nog aan het laden) alleen het getal en de keuze.
  rows: readonly StrengthMilestoneRow[] | undefined;
  weights: readonly WeightEntry[];
  figure: Figure | undefined;
  today: string;
}): PartSheetView {
  const { part, settings, logs, rows, weights, figure, today } = args;
  const model = { levelHistory: cleanLevelHistory(settings?.levelHistory) };
  const now = levelNow(model, logs, today, part);
  const trainings = strengthTrainings(logs, today, part);
  const count = trainings.length;
  const facts: string[] = [];
  if (count === 0) facts.push(PART_EMPTY_LINE);
  else facts.push(`${count} ${count === 1 ? 'training' : 'trainingen'} met ${lowerLabel(part)}, de eerste op ${milestoneDate(trainings[0].completedDate, today)}.`);
  if (rows && count > 0) {
    const mine = rows.filter((r) => partOfRow(r) === part).sort((a, b) => b.clearedDate.localeCompare(a.clearedDate) || b.id.localeCompare(a.id));
    facts.push(mine.length === 0 ? PART_NO_MILESTONE_LINE : `Laatst gehaald. ${clearedLine(mine[0], today)}`);
    const next = upcomingLines({ rows, logs, weights, figure, today }).find((u) => u.part === part);
    if (next) facts.push(`Volgende stap. ${next.text}`);
  }
  return {
    part,
    eyebrow: 'Je niveau',
    title: PART_LABEL[part],
    level: now.level,
    trainingCount: count,
    facts,
    empty: count === 0,
    rows: STRENGTH_EXPERIENCE_CHOICES.map((c) => ({ level: c.level, label: levelLabel(c.level), note: c.note, selected: c.level === now.level })),
    when: PART_SHEET_WHEN,
  };
}
