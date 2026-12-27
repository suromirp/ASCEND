// What the sheet Mijlpalen and the row on Forge say. The sentences come from strengthMilestones.ts; this puts them in
// order and chooses what is shown. Never an estimated maximum, never a word of rank, "level" or "punten", and never
// that free weights are better.

import { LIFT_MILESTONES, MILESTONE_REPS, PART_LABEL, STRENGTH_PARTS, partOfExerciseId, type StrengthPart } from '../../../data/strengthMilestones';
import type { SessionLog } from '../../../models/training';
import type { WeightEntry } from '../../../models/metrics';
import type { StrengthMilestoneRow } from '../../../models/strengthMilestone';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import { weightsInUse } from '../../body/bodyWeight';
import { resolveFigure, type Figure } from '../../settings/figureSettings';
import {
  bodyKgOn, bodyWeightNote, clearedLine, doneLine, exerciseProgress, FIGURE_NOTE, milestoneDate, milestoneFigure, milestonesOfLog,
  nextLiftLine, nextProgressLine, parseMilestoneId, partOfRow, type MilestoneInput,
} from './strengthMilestones';
import { resolveLevelMode } from './strengthLevel';
import { resolveStrengthSettings } from './strengthSettings/strengthSettings';
import type { ResolvedStrengthSettings, StrengthSettings } from './strengthSettings/strengthSettingsShape';
import { formatNumberNL } from '../../../utils/number';

/** The sentences of the sheet are in one place, so a test can scan them. */
export const MILESTONES_TITLE = 'Mijlpalen';
export const MILESTONES_EMPTY = 'Nog geen mijlpalen. Ze komen vanzelf uit je trainingen.';
export const MILESTONES_FAILED = 'Je mijlpalen konden niet geladen worden.';
export const MILESTONES_TOOL_NOTE = 'Een toestel telt per sportschool anders. Daarom tellen alleen stang en halters voor de treden.';
export const FIGURE_SHEET_LINE = 'Dit is dezelfde keuze als je figuur op Lichaam.';
export const FIGURE_SAVE_FAILED = 'Dat lukte niet. Probeer het zo nog eens.';
// The number of lines at "Hierna", so the sheet stays calm.
const UPCOMING_MAX = 8;

const byNewest = (a: StrengthMilestoneRow, b: StrengthMilestoneRow) => b.clearedDate.localeCompare(a.clearedDate) || b.id.localeCompare(a.id);

const kg = (n: number): string => `${formatNumberNL(n, 2)} kg`;

/** The last one reached, for the row on Forge: "Squat: 100 kg voor 5, 3 december". */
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

/**
 * The lines at "Hierna", with the part they belong to (an exercise without a part has none). First the lift
 * milestones, then own progress.
 */
export interface UpcomingLine { part?: StrengthPart; text: string }

export function upcomingLines(args: { rows: readonly StrengthMilestoneRow[]; logs: readonly SessionLog[]; weights: readonly WeightEntry[]; figure: Figure | undefined; today: string; strength?: ResolvedStrengthSettings }): UpcomingLine[] {
  const { rows, logs, weights, figure, today } = args;
  const progress = exerciseProgress(logs, today, args.strength);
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

// A group of the sheet with a level per part: a heading per part, the rest under Algemeen (endurance, the first
// block, exercises without a part). The trunk has no group and no level.
interface MilestoneGroup {
  part?: StrengthPart;
  heading: string;
  cleared: { id: string; text: string }[];
  upcoming: string[];
}
export const MILESTONES_GENERAL = 'Algemeen';

export interface MilestonesView {
  /** Nothing reached yet: the empty text with "Hierna" below it. */
  empty: boolean;
  /** Only when the figure is not known: the row that lets you choose. */
  figureAsk?: string;
  /** No body weight, or one outside the steps. */
  bodyNote?: string;
  cleared: { id: string; text: string }[];
  upcoming: string[];
  /** Only with a level per part. */
  groups?: MilestoneGroup[];
  /** Always there: why only a bar and dumbbells count for the steps. */
  toolNote: string;
}

export interface MilestonesViewInput {
  rows: readonly StrengthMilestoneRow[];
  logs: readonly SessionLog[];
  weights: readonly WeightEntry[];
  /** From milestoneFigure(resolveFigure(...)): undefined with the fallback. */
  figure: Figure | undefined;
  today: string;
  /** As in MilestoneInput: how two dumbbells are written down. */
  strength?: ResolvedStrengthSettings;
  /** Absent or unknown means one level. */
  levelMode?: unknown;
}

export function milestonesView(input: MilestonesViewInput): MilestonesView {
  const { rows, logs, weights, figure, today } = input;
  const all = upcomingLines({ rows, logs, weights, figure, today, strength: input.strength }).slice(0, UPCOMING_MAX);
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

/** What the storage needs to search, from the state of the app. The weighings follow the settings of the body. */
export function milestoneInputFrom(args: {
  logs: readonly SessionLog[];
  settings: { weightEntries?: WeightEntry[]; weightFromMacroFactor?: boolean; weightFromHealthConnect?: boolean; figure?: unknown; strengthModel?: StrengthSettings };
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
    strength: resolveStrengthSettings(settings.strengthModel),
  };
}

/** The lines at the end of a training: only the milestones this log reached, at most two. */
export const AFTER_TRAINING_MAX = 2;
export function afterTrainingLines(added: readonly StrengthMilestoneRow[], logId: string): string[] {
  return milestonesOfLog(added, logId).sort(byNewest).slice(0, AFTER_TRAINING_MAX).map(doneLine);
}
