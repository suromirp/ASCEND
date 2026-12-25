// One entry for a MacroFactor export, CSV or xlsx, which may hold workouts and weight together. A sheet is recognised
// by its column names; the sheet name only settles what the columns leave open. The heading may stand below a title
// row. When nothing is recognised the message names the columns found per sheet, so that they can be added to the known
// names.

import {
  mapColumns,
  MacroFactorFormatError,
  parseCsv,
  readMacroFactorRows,
  REQUIRED,
  type MacroFactorReadResult,
} from './macrofactorImport';
import {
  isWorkoutLog,
  mapWeightColumns,
  readMacroFactorWeightRows,
  weightHintFromName,
  type MacroFactorWeightDay,
  type MacroFactorWeightResult,
} from './macrofactorWeight';
import { cellText, isXlsx, type Cell, type SheetTable } from './sheetTable';
import { isProgramTable, readProgramRows, type MacroFactorProgram } from './macrofactorProgram';
import { isOneRmSheetName, mergeOneRmResults, readOneRmRows, type MacroFactorOneRmResult } from './macrofactorOneRm';
import { locale } from '../../text/language';

export interface MacroFactorContent {
  workouts?: MacroFactorReadResult;
  weight?: MacroFactorWeightResult;
  program?: MacroFactorProgram;
  oneRm?: MacroFactorOneRmResult;
  // Sheets left alone (food, notes, settings and the like), said in one line and never as an error per sheet.
  ignoredSheets: number;
}

type Kind = 'workouts' | 'weight' | 'unknown';

const HEADER_SEARCH_ROWS = 10;
// A heading further down needs at least this many columns of the Workout Log.
const MIN_WORKOUT_COLUMNS = 3;

function locate(table: SheetTable): { kind: Kind; at: number } {
  const hint = weightHintFromName(table.name);
  const first = table.rows[0].map(cellText);
  // Any workout column in the first row makes it a workout log, so that the reader of the log reports a missing column.
  if (isWorkoutLog(first)) return { kind: 'workouts', at: 0 };
  const firstIndex = mapWeightColumns(first, hint);
  if (firstIndex.trend !== undefined || firstIndex.scale !== undefined) return { kind: 'weight', at: 0 };
  // A title row may come first: look further down, with stricter rules.
  for (let at = 1; at < Math.min(HEADER_SEARCH_ROWS, table.rows.length); at++) {
    const header = table.rows[at].map(cellText);
    if (isWorkoutLog(header)) {
      const found = REQUIRED.filter((id) => mapColumns(header).index[id] !== undefined).length;
      if (found >= MIN_WORKOUT_COLUMNS) return { kind: 'workouts', at };
      continue;
    }
    const index = mapWeightColumns(header, hint);
    if (index.date !== undefined && (index.trend !== undefined || index.scale !== undefined)) return { kind: 'weight', at };
  }
  return { kind: 'unknown', at: 0 };
}

function mergeWeight(a: MacroFactorWeightResult | undefined, b: MacroFactorWeightResult): MacroFactorWeightResult {
  if (!a) return b;
  const byDate = new Map<string, MacroFactorWeightDay>(a.days.map((d) => [d.date, d]));
  for (const day of b.days) byDate.set(day.date, { ...byDate.get(day.date), ...day });
  const days = [...byDate.values()].sort((x, y) => x.date.localeCompare(y.date));
  return { days, skippedRows: a.skippedRows + b.skippedRows, hasTrend: days.some((d) => d.trendKg !== undefined), hasFat: days.some((d) => d.fatPct !== undefined) };
}

function mergeWorkouts(a: MacroFactorReadResult | undefined, b: MacroFactorReadResult): MacroFactorReadResult {
  if (!a) return b;
  const ids = new Set(a.workouts.map((w) => w.externalId));
  const workouts = [...a.workouts, ...b.workouts.filter((w) => !ids.has(w.externalId))];
  workouts.sort((x, y) => x.start.localeCompare(y.start) || x.name.localeCompare(y.name));
  return { workouts, skippedRows: a.skippedRows + b.skippedRows };
}

function headingsOf(rows: Cell[][]): string {
  const headings = (rows[0] ?? []).map((c) => cellText(c).trim()).filter(Boolean);
  return headings.slice(0, 14).join(', ') + (headings.length > 14 ? ', ...' : '') || 'geen';
}

function unknownLayoutMessage(tables: SheetTable[]): string {
  const sheets = tables.map((t, i) => `${t.name || `Blad ${i + 1}`} (${headingsOf(t.rows)})`).join('; ');
  return (
    'Geen bekend werkblad in dit bestand. Het bestand moet een blad met gewicht (datum met trendgewicht en/of weegschaalgewicht) of een Workout Log (datum, training, oefening, gewicht, herhalingen) hebben. ' +
    `Gevonden werkbladen en kolommen: ${sheets}. Geef deze kolomnamen door, dan kunnen ze herkend worden.`
  );
}

// The "xlsx" of MacroFactor is CSV in disguise: every row is one cell that holds the whole comma separated line.
function unwrapCsvInCells(table: SheetTable): SheetTable {
  const lines = table.rows
    .map((row) => row.map(cellText).filter((t) => t.trim() !== ''))
    .filter((cells) => cells.length > 0);
  if (lines.length === 0) return table;
  const oneCellEach = lines.every((cells) => cells.length === 1);
  if (!oneCellEach || !lines[0][0].includes(',')) return table;
  return { ...table, rows: parseCsv(lines.map((cells) => cells[0]).join('\n')) };
}

// The Food Log has the same disguise and is never used: say so instead of listing all its nutrient columns.
const isFoodLog = (table: SheetTable) => {
  const header = (table.rows[0] ?? []).map((c) => cellText(c).toLowerCase());
  return header.some((h) => h.includes('food name')) || (header.some((h) => h.startsWith('calories')) && header.some((h) => h.startsWith('protein')));
};
const FOOD_LOG_MESSAGE =
  'Dit is je Food Log (wat je at). Die wordt niet gebruikt. Kies in MacroFactor bij Granular Export onder Metrics & Analytics Weight Trend en Scale Weight voor je gewicht, of Export Workout Log voor je krachttrainingen.';

const NOTHING_USABLE_MESSAGE = 'Geen gewicht en geen krachttrainingen in dit bestand. Kies de Workout Log, of Weight Trend en Scale Weight.';

export function readMacroFactorTables(input: SheetTable[]): MacroFactorContent {
  const tables = input.map(unwrapCsvInCells);
  const usable = tables.filter((t) => t.rows.length > 0);
  if (usable.length > 0 && usable.every(isFoodLog)) throw new MacroFactorFormatError(FOOD_LOG_MESSAGE);
  if (usable.length === 0) throw new MacroFactorFormatError('Het bestand is leeg.');
  const content: MacroFactorContent = { ignoredSheets: 0 };
  const problems: { table: SheetTable; error: MacroFactorFormatError }[] = [];
  const unknown: SheetTable[] = [];

  for (const table of usable) {
    if (isProgramTable(table.rows)) {
      const program = readProgramRows(table.rows);
      if (program) {
        content.program ??= program;
        continue;
      }
    }
    // The sheets for 3-RM and 10-RM have the same shape, so only the name of the sheet tells them apart.
    if (isOneRmSheetName(table.name)) {
      const oneRm = readOneRmRows(table.rows);
      if (oneRm) {
        content.oneRm = mergeOneRmResults(content.oneRm, oneRm);
        continue;
      }
    }
    const located = locate(table);
    const at = located.at;
    // With one table the reader of the Workout Log gives the message: it names what is missing and what was found.
    const kind: Kind = located.kind === 'unknown' && usable.length === 1 ? 'workouts' : located.kind;
    if (kind === 'unknown') {
      unknown.push(table);
      continue;
    }
    const rows = table.rows.slice(at);
    try {
      if (kind === 'weight') content.weight = mergeWeight(content.weight, readMacroFactorWeightRows(rows, table.name));
      else content.workouts = mergeWorkouts(content.workouts, readMacroFactorRows(rows));
    } catch (err) {
      if (!(err instanceof MacroFactorFormatError)) throw err;
      problems.push({ table, error: err });
    }
  }

  if (content.workouts || content.weight || content.program || content.oneRm) {
    // A sheet that could not be read while another could counts as left alone.
    content.ignoredSheets = problems.length + unknown.length + (input.length - usable.length);
    return content;
  }
  const details = problems.length > 0 ? problems.map((p) => `${p.table.name || 'Werkblad'}: ${p.error.message}`).join('\n') : unknownLayoutMessage(unknown);
  throw new MacroFactorFormatError(NOTHING_USABLE_MESSAGE, problems[0]?.error.missing ?? [], details);
}

export function readMacroFactorText(text: string, fileName?: string): MacroFactorContent {
  return readMacroFactorTables([{ name: fileName ?? '', rows: parseCsv(text) }]);
}

/**
 * An xlsx is a zip and starts with "PK"; anything else is a CSV in UTF-8. The xlsx reader and its zip library load only
 * here.
 */
export async function readMacroFactorBytes(bytes: Uint8Array, fileName?: string): Promise<MacroFactorContent> {
  if (isXlsx(bytes)) {
    const { readXlsx, XlsxError } = await import('./xlsx');
    try {
      return readMacroFactorTables(await readXlsx(bytes));
    } catch (err) {
      if (err instanceof XlsxError) throw new MacroFactorFormatError(err.message);
      throw err;
    }
  }
  return readMacroFactorText(new TextDecoder('utf-8').decode(bytes), fileName);
}

export interface ImportSummaryInput {
  program?: { name: string; days: number; weeks: number };
  weight?: { kg: number; date: string; basis: 'trend' | 'scale'; added: number; offInSettings: boolean; fatDays?: number };
  workoutCount?: number;
  // For how many exercises, and how many new days were stored.
  oneRm?: { exercises: number; added: number };
  ignoredSheets: number;
  // The page reads only the weight: workouts, 1RM and program in the file are left alone, with one line that Forge
  // keeps them.
  weightOnly?: { strengthInFile: boolean };
}

const daysWord = (n: number) => (n === 1 ? '1 dag' : `${n} dagen`);

export function importSummary(input: ImportSummaryInput, formatDate: (iso: string) => string): string[] {
  const lines: string[] = [];
  if (input.weight) {
    const w = input.weight;
    const kg = new Intl.NumberFormat(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(w.kg);
    const what = w.basis === 'trend' ? 'trendgewicht' : 'weegschaal';
    const stored = w.added > 0 ? `${daysWord(w.added)} opgeslagen.` : 'stond al in ASCEND.';
    const off = w.offInSettings ? ' Let op: Gewicht uit MacroFactor gebruiken staat uit, dus er wordt nog niet mee gerekend.' : '';
    lines.push(`Gewicht: ${kg} kg op ${formatDate(w.date)} (${what}), ${stored}${off}`);
    if (w.fatDays && w.fatDays > 0) lines.push(`Vetpercentage: ${w.fatDays === 1 ? '1 meting' : `${w.fatDays} metingen`} uit je weegschaal gelezen.`);
  } else {
    lines.push('Gewicht: niet in dit bestand.');
  }
  if (input.weightOnly) {
    if (input.weightOnly.strengthInFile) lines.push('Krachttrainingen blijven liggen: die hou je bij in Forge.');
  } else if (input.workoutCount && input.workoutCount > 0) {
    lines.push(`Trainingen: ${input.workoutCount === 1 ? '1 krachttraining' : `${input.workoutCount} krachttrainingen`} gevonden. Hieronder koppel je ze.`);
  } else {
    lines.push('Trainingen: geen in dit bestand. Voor je sets en RIR deel je de Workout Log.');
  }
  if (input.program) {
    const p = input.program;
    lines.push(`Programma: ${p.name}, ${p.days === 1 ? '1 training' : `${p.days} trainingen`} per week, ${p.weeks === 1 ? '1 week' : `${p.weeks} weken`}. Hieronder zie je het voorstel.`);
  }
  if (input.oneRm) {
    const { exercises, added } = input.oneRm;
    lines.push(
      added > 0
        ? `1RM van MacroFactor: ${added === 1 ? '1 meting' : `${added} metingen`} bij ${exercises === 1 ? '1 oefening' : `${exercises} oefeningen`} opgeslagen. Je ziet ze naast je eigen schatting op Forge.`
        : '1RM van MacroFactor: stond al in ASCEND.',
    );
  }
  if (input.ignoredSheets > 0) lines.push('Voeding en andere gegevens blijven liggen.');
  return lines;
}
