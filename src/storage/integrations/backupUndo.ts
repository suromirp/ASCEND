// What undoing one import does with the settings, beside writing back those of the copy. A copy knows only its own
// import, so putting back an older one undoes the later imports first, one at a time (backupApply.ts#restoreSnapshot).

import { MAX_MORNING_CHECK_INS, MAX_WEEK_CHECKS } from '../../models/checkIn';
import { MAX_ZONE_ANSWERS } from '../../models/zoneAnswer';
import type { AppSettings } from '../settings/databaseSettings';
import { stableJson } from '../../engine/planning/weeklyPrescriptionDiff';
import { normalizeBackupToCurrentModel } from './backupNormalize';
import type { PreImportSnapshot } from './backupTypes';
import { joinedTyped, type TypedStrength } from './backupTyped';

type Row = Record<string, unknown>;

// Lists of the user's answers, each with what makes a row the same one, the order they are kept in, and how many the app
// keeps. The list of heart rate changes is not here: it belongs to the numbers, which go back to the copy.
const ANSWER_LISTS: Record<string, { id: (row: unknown) => string; by?: string; keep?: number }> = {
  morningCheckIns: { id: (row) => String((row as Row).date), by: 'date', keep: MAX_MORNING_CHECK_INS },
  weeklyHealthChecks: { id: (row) => String((row as Row).weekStart), by: 'weekStart', keep: MAX_WEEK_CHECKS },
  zoneAnswers: { id: (row) => `${(row as Row).logId}|${(row as Row).lthrTo}`, by: 'date', keep: MAX_ZONE_ANSWERS },
  strapWorn: { id: String, keep: MAX_ZONE_ANSWERS },
  shelterAsked: { id: String },
};

/** The later row wins on the same id. */
function joined(key: string, ...lists: unknown[][]): unknown[] | undefined {
  const { id, by } = ANSWER_LISTS[key];
  const list = [...new Map(lists.flat().map((row) => [id(row), row])).values()];
  if (by) list.sort((a, b) => String((a as Row)[by]).localeCompare(String((b as Row)[by])));
  return list.length > 0 ? list : undefined;
}

const rowsOf = (settings: object | undefined, key: string): unknown[] => {
  const value = (settings as Row | undefined)?.[key];
  return Array.isArray(value) ? value : [];
};

/**
 * The answers after an import: those of the file and those of the device, and on the same one the device wins. Undefined
 * for a list that neither has.
 */
export function joinedAnswers(incoming: Partial<AppSettings>, current: AppSettings): Partial<AppSettings> {
  const out: Record<string, unknown> = {};
  for (const [key, { keep }] of Object.entries(ANSWER_LISTS)) {
    const list = joined(key, rowsOf(incoming, key), rowsOf(current, key));
    if (list) out[key] = keep ? list.slice(-keep) : list;
  }
  const answers = out as Partial<AppSettings>;
  // An accepted threshold that the import takes back must be offered again, so its answer goes with the number.
  const lthr = incoming.heartRate ? incoming.heartRate.lthr : current.heartRate?.lthr;
  if (lthr !== current.heartRate?.lthr && answers.zoneAnswers) {
    const ofFile = new Set(rowsOf(incoming, 'zoneAnswers').map(stableJson));
    answers.zoneAnswers = answers.zoneAnswers.filter((a) => a.answer !== 'accepted' || a.lthrTo === lthr || ofFile.has(stableJson(a)));
  }
  return answers;
}

export interface SettingsUndo {
  copy: Partial<AppSettings>;
  /** Settings that go: the import brought them, or the copy holds a value that cannot be read. */
  absent: string[];
  /** Preferences that return to the advice when the copy lacks them. Undefined: all of them. */
  preferences?: string[];
  /** Per list the rows the import brought. Undefined: a copy of an older version, which does not know. */
  imported?: Record<string, Set<string>>;
  /** The notes, rests and gyms right after the import. Undefined: a copy of an older version. */
  typedAfter?: TypedStrength;
}

/** What the import is going to bring, for the copy made before it. */
export function broughtBy(incoming: Partial<AppSettings>, own: AppSettings): Pick<PreImportSnapshot, 'absentSettings' | 'importedRows' | 'typedAfter'> {
  const importedRows: Record<string, unknown[]> = {};
  for (const key of Object.keys(ANSWER_LISTS)) {
    const { id } = ANSWER_LISTS[key];
    const had = new Set(rowsOf(own, key).map(id));
    importedRows[key] = rowsOf(incoming, key).filter((row) => !had.has(id(row)));
  }
  return { absentSettings: Object.keys(incoming).filter((key) => !(key in own)), importedRows, typedAfter: joinedTyped(incoming.strengthModel, own.strengthModel) };
}

export function settingsUndo(snapshot: PreImportSnapshot): SettingsUndo {
  const copy = normalizeBackupToCurrentModel(snapshot.envelope).settings ?? {};
  const unread = Object.keys(snapshot.envelope.payload.settings ?? {}).filter((key) => !(key in copy));
  const rows = snapshot.importedRows;
  return {
    copy,
    absent: [...(snapshot.absentSettings ?? []), ...unread],
    preferences: snapshot.knownPreferences,
    typedAfter: snapshot.typedAfter,
    imported: rows && Object.fromEntries(Object.keys(ANSWER_LISTS).map((key) => [key, new Set((rows[key] ?? []).map(stableJson))])),
  };
}

/**
 * The rows of the copy, with every row the user added or changed since. When the copy does not know what its import
 * brought, no row goes and the copy wins on the same row.
 */
function listsAfterUndo(undo: SettingsUndo, current: AppSettings): Record<string, unknown[] | undefined> {
  const out: Record<string, unknown[] | undefined> = {};
  for (const [key, { id }] of Object.entries(ANSWER_LISTS)) {
    const ofCopy = rowsOf(undo.copy, key);
    const known = new Set(ofCopy.map(id));
    const since = rowsOf(current, key).filter((row) => (undo.imported ? !undo.imported[key].has(stableJson(row)) : !known.has(id(row))));
    out[key] = joined(key, ofCopy, since);
  }
  return out;
}

/** `restored`: the settings after undoing, before these lists. */
export function withUndoneLists(undo: SettingsUndo, current: AppSettings, restored: AppSettings): AppSettings {
  const next: AppSettings = { ...restored, ...listsAfterUndo(undo, current) };
  // An answer that set the threshold goes back with that number, otherwise the new threshold is never offered again.
  if (current.heartRate?.lthr !== restored.heartRate?.lthr) {
    const ofCopy = new Set(rowsOf(undo.copy, 'zoneAnswers').map(stableJson));
    next.zoneAnswers = next.zoneAnswers?.filter((a) => a.answer !== 'accepted' || ofCopy.has(stableJson(a)));
    if (next.zoneAnswers?.length === 0) next.zoneAnswers = undefined;
  }
  // The changes of the heart rates explain the numbers, so they go back together.
  if (stableJson(current.heartRate) !== stableJson(restored.heartRate)) next.heartRateHistory = undo.copy.heartRateHistory;
  return next;
}
