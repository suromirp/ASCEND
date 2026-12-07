// ASCEND: wat het blad Mijlpalen en de rij op Forge zeggen (Krachtblok-wizard fase 4, ontwerp 4.4; E4.12, E4.16, R25,
// R36). Puur: geen React, geen opslag, geen klok. De rijen komen uit storage/strengthMilestones.ts, de zinnen uit
// engine/strengthMilestones.ts; dit zet ze op volgorde en kiest wat er staat. Nooit een geschat maximum, nooit een
// rangwoord, nooit "level" of "punten", en nergens dat vrije gewichten beter zijn.

import { LIFT_MILESTONES, MILESTONE_REPS, PART_LABEL, STRENGTH_PARTS, partOfExerciseId, type StrengthPart } from '../data/strengthMilestones';
import type { SessionLog } from '../models/training';
import type { WeightEntry } from '../models/metrics';
import type { StrengthMilestoneRow } from '../models/strengthMilestone';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import { weightsInUse } from './bodyWeight';
import { resolveFigure, type Figure } from './figureSettings';
import {
  bodyKgOn, bodyWeightNote, clearedLine, doneLine, exerciseProgress, FIGURE_NOTE, milestoneDate, milestoneFigure, milestonesOfLog,
  nextLiftLine, nextProgressLine, parseMilestoneId, partOfRow, type MilestoneInput,
} from './strengthMilestones';
import { resolveLevelMode } from './strengthLevel';
import { formatNumberNL } from '../utils/number';

// De zinnen van het blad, op één plek zodat een test ze kan scannen.
export const MILESTONES_TITLE = 'Mijlpalen';
export const MILESTONES_EMPTY = 'Nog geen mijlpalen. Ze komen vanzelf uit je trainingen.';
export const MILESTONES_FAILED = 'Je mijlpalen konden niet geladen worden.';
export const MILESTONES_TOOL_NOTE = 'Een toestel telt per sportschool anders. Daarom tellen alleen stang en halters voor de treden.';
export const FIGURE_SHEET_LINE = 'Dit is dezelfde keuze als je figuur op Lichaam.';
export const FIGURE_SAVE_FAILED = 'Dat lukte niet. Probeer het zo nog eens.';
// Het aantal regels bij "Hierna", zodat het blad rustig blijft.
export const UPCOMING_MAX = 8;

const byNewest = (a: StrengthMilestoneRow, b: StrengthMilestoneRow) => b.clearedDate.localeCompare(a.clearedDate) || b.id.localeCompare(a.id);

const kg = (n: number): string => `${formatNumberNL(n, 2)} kg`;

// De laatst gehaalde, voor de rij op Forge: "Squat: 100 kg voor 5, 3 december".
export function latestMilestoneLine(rows: readonly StrengthMilestoneRow[], today: string): string | undefined {
  const row = [...rows].sort(byNewest)[0];
  if (!row) return undefined;
  const date = milestoneDate(row.clearedDate, today);
  const p = parseMilestoneId(row.milestoneId);
  if (p?.kind === 'lift' && p.lift) {
    if (p.lift.measure === 'reps') return `${p.lift.label}: ${row.reps ?? 0} keer, ${date}`;
    return `${p.lift.label}: ${kg(row.weightKg ?? 0)} voor ${row.reps ?? MILESTONE_REPS}, ${date}`;
  }
  if (p?.kind === 'vooruitgang') return `${row.exerciseName ?? 'Oefening'}: ${kg(row.weightKg ?? 0)} voor ${row.reps ?? MILESTONE_REPS}, ${date}`;
  if (p?.kind === 'volhouden') return `${p.count} krachttrainingen, ${date}`;
  if (p?.kind === 'blok') return `Je eerste Krachtblok afgemaakt, ${date}`;
  return `Mijlpaal, ${date}`;
}

// De regels bij Hierna, met het onderdeel waar ze bij horen (een tilmijlpaal of een oefening van dat onderdeel; een
// oefening zonder onderdeel heeft er geen). Volgorde: eerst de tilmijlpalen, dan eigen vooruitgang.
export interface UpcomingLine { part?: StrengthPart; text: string }

export function upcomingLines(args: { rows: readonly StrengthMilestoneRow[]; logs: readonly SessionLog[]; weights: readonly WeightEntry[]; figure: Figure | undefined; today: string }): UpcomingLine[] {
  const { rows, logs, weights, figure, today } = args;
  const progress = exerciseProgress(logs, today);
  const body = bodyKgOn(today, weights);
  const upcoming: UpcomingLine[] = [];
  for (const lift of LIFT_MILESTONES) {
    const best = progress.filter((p) => lift.exerciseIds.includes(p.key)).flatMap((p) => p.sessions.map((s) => s.kg)).sort((a, b) => b - a)[0];
    const line = nextLiftLine(lift, figure, body, rows, best);
    if (line) upcoming.push({ part: lift.part, text: line });
  }
  const done = new Set(rows.map((r) => r.milestoneId));
  for (const p of progress) {
    if (done.has(`vooruitgang:${p.key}`)) continue;
    const line = nextProgressLine(p);
    const part = partOfExerciseId(p.key);
    if (line) upcoming.push({ ...(part ? { part } : {}), text: line });
  }
  return upcoming;
}

// Een groep van het blad in de stand Per onderdeel: een kop per onderdeel, de rest onder Algemeen (volhouden, het
// eerste blok, oefeningen zonder onderdeel). De romp heeft geen groep en geen niveau (E4b.10).
export interface MilestoneGroup {
  part?: StrengthPart;
  heading: string;
  cleared: { id: string; text: string }[];
  upcoming: string[];
}
export const MILESTONES_GENERAL = 'Algemeen';

export interface MilestonesView {
  // Staat er nog niets: de lege tekst met "Hierna" eronder.
  empty: boolean;
  // Alleen als het figuur niet bekend is (bron terugval): de rij die man of vrouw laat kiezen (E4.5a).
  figureAsk?: string;
  // Geen gewicht, of een gewicht buiten de treden (R25, E4.7).
  bodyNote?: string;
  cleared: { id: string; text: string }[];
  upcoming: string[];
  // Alleen in de stand Per onderdeel (E4b.1: in Eén niveau staat er niets van onderdelen).
  groups?: MilestoneGroup[];
  // Altijd mee: waarom alleen stang en halters voor de treden tellen.
  toolNote: string;
}

export interface MilestonesViewInput {
  rows: readonly StrengthMilestoneRow[];
  logs: readonly SessionLog[];
  weights: readonly WeightEntry[];
  // Uit milestoneFigure(resolveFigure(...)): undefined bij de terugval.
  figure: Figure | undefined;
  today: string;
  // De stand van je niveau; zonder of onbekend geldt één niveau.
  levelMode?: unknown;
}

export function milestonesView(input: MilestonesViewInput): MilestonesView {
  const { rows, logs, weights, figure, today } = input;
  const all = upcomingLines({ rows, logs, weights, figure, today }).slice(0, UPCOMING_MAX);
  const sorted = [...rows].sort(byNewest);
  const cleared = sorted.map((r) => ({ id: r.id, text: clearedLine(r, today) }));
  const note = bodyWeightNote(bodyKgOn(today, weights));
  let groups: MilestoneGroup[] | undefined;
  if (resolveLevelMode(input.levelMode) === 'onderdeel') {
    const order: (StrengthPart | undefined)[] = [...STRENGTH_PARTS, undefined];
    groups = order
      .map((part) => ({
        ...(part ? { part } : {}),
        heading: part ? PART_LABEL[part] : MILESTONES_GENERAL,
        cleared: sorted.filter((r) => partOfRow(r) === part).map((r) => ({ id: r.id, text: clearedLine(r, today) })),
        upcoming: all.filter((u) => u.part === part).map((u) => u.text),
      }))
      .filter((g) => g.cleared.length > 0 || g.upcoming.length > 0);
  }
  return {
    empty: rows.length === 0,
    ...(figure ? {} : { figureAsk: FIGURE_NOTE }),
    ...(note ? { bodyNote: note } : {}),
    cleared,
    upcoming: all.map((u) => u.text),
    ...(groups ? { groups } : {}),
    toolNote: MILESTONES_TOOL_NOTE,
  };
}

// Wat de opslag nodig heeft om te zoeken, uit de app-stand. De wegingen volgen de instellingen van het lichaam, het
// figuur de instelling Figuur, de blokken de krachtblokken.
export function milestoneInputFrom(args: {
  logs: readonly SessionLog[];
  settings: { weightEntries?: WeightEntry[]; weightFromMacroFactor?: boolean; weightFromHealthConnect?: boolean; figure?: unknown };
  strategies: readonly Pick<StrengthProgramStrategy, 'startDate' | 'plannedEndDate'>[];
  today: string;
}): MilestoneInput {
  const { logs, settings, strategies, today } = args;
  return {
    logs,
    weights: weightsInUse(settings.weightEntries, settings.weightFromMacroFactor, settings.weightFromHealthConnect),
    figure: milestoneFigure(resolveFigure(settings)),
    blocks: strategies.map((s) => ({ startDate: s.startDate, ...(s.plannedEndDate ? { plannedEndDate: s.plannedEndDate } : {}) })),
    today,
  };
}

// De regels op de afronding van een training: alleen de mijlpalen die dit log haalde (R36), hoogstens twee (R29).
export const AFTER_TRAINING_MAX = 2;
export function afterTrainingLines(added: readonly StrengthMilestoneRow[], logId: string): string[] {
  return milestonesOfLog(added, logId).sort(byNewest).slice(0, AFTER_TRAINING_MAX).map(doneLine);
}
