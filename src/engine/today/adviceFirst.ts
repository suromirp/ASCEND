// A small fixed class of proposals that touch the whole week or plan comes forward once as its own sheet at opening.
// The card on Vandaag stays. "Niet nu" is not an answer: it never touches `adviceResponses` or declinedRules, it only
// brings the sheet back on the next day. What was shown is kept per advice id in `AppSettings.firstSheet`, never as a
// flag on a log.

import type { Advice } from './adviceShared';
import { dayRules } from '../week/dayRules';
import type { LeavePeriod } from '../../models/leave';
import type { IllnessEpisode } from '../../models/illness';

// Most important first. A new rule in this class needs a decision in ascend-admin/docs/decisions/.
export const FIRST_SHEET_RULES: readonly string[] = ['REENTRY', 'NO-GOAL-WAVES', 'BEGINNER-LADDER'];

// After this many times "Niet nu" only the card is left. Fixed, not a setting.
export const FIRST_SHEET_MAX_SNOOZES = 3;
// The oldest ids drop out.
const FIRST_SHEET_MAX_IDS = 40;

interface FirstSheetMemory {
  shownOn: string;
  snoozes: number;
}
export type FirstSheetMap = Record<string, FirstSheetMemory>;

/**
 * The first proposal that changes the whole plan and waits for an answer. Vandaag shows it above the mission, because
 * lower down nobody finds it and the plan keeps its old form. A proposal about one day or one week stays in the card.
 */
export function planProposal(advice: readonly Advice[]): Advice | undefined {
  return advice.find((a) => !a.blockedBy && (!!a.planUpdate || !!a.raceLeadIn || !!a.reentry || !!a.beginnerLadder || !!a.noGoalWaves));
}

// A rule outside the class comes after every rule inside it.
export function firstSheetRank(ruleId: string): number {
  const i = FIRST_SHEET_RULES.indexOf(ruleId);
  return i < 0 ? FIRST_SHEET_RULES.length : i;
}

// Never shown: yes. Shown and then "Niet nu": again on the next day, up to the limit. Shown and answered, viewed or
// left alone: no more.
export function mayShowFirstSheet(memory: FirstSheetMap | undefined, id: string, today: string): boolean {
  const m = memory?.[id];
  if (!m) return true;
  return m.snoozes >= 1 && m.snoozes < FIRST_SHEET_MAX_SNOOZES && m.shownOn < today;
}

export interface FirstSheetState {
  // The setting "Belangrijk advies als blad"; absent means on.
  on: boolean;
  today: string;
  memory?: FirstSheetMap;
  // Without a programme or planning (an empty app) there is no sheet.
  hasPlan: boolean;
  trainingOpen: boolean;
  draftOpen: boolean;
  otherSheetOpen: boolean;
  paused: boolean;
}

// Works on the combined list, which also holds the waves and the ladder that do not come from computeAdvice.
export function firstSheetAdvice(advice: readonly Advice[], state: FirstSheetState): Advice | undefined {
  if (!state.on || !state.hasPlan || state.trainingOpen || state.draftOpen || state.otherSheetOpen || state.paused) return undefined;
  return advice
    .filter((a) => FIRST_SHEET_RULES.includes(a.ruleId) && !a.blockedBy && mayShowFirstSheet(state.memory, a.id, state.today))
    .sort((a, b) => firstSheetRank(a.ruleId) - firstSheetRank(b.ruleId) || b.priority - a.priority || a.id.localeCompare(b.id))[0];
}

export function pausedToday(today: string, leave: readonly LeavePeriod[] | undefined, illness: readonly IllnessEpisode[] | undefined): boolean {
  return dayRules({ today, leave, illness }).holds(today, 'ill', 'ill_light', 'off', 'trek');
}

// Milliseconds after start-up, so that the sheets that belong to starting up (the welcome question) join the row
// first.
export const FIRST_SHEET_SETTLE_MS = 1500;

export function rememberFirstSheetShown(memory: FirstSheetMap | undefined, id: string, today: string): FirstSheetMap {
  return trimMemory({ ...memory, [id]: { shownOn: today, snoozes: memory?.[id]?.snoozes ?? 0 } });
}

// The accept or view failed or took too long, so nothing changed and the sheet returns at the next opening. `was` is
// the memory from before showing.
export function forgetFirstSheetShown(memory: FirstSheetMap | undefined, id: string, was: FirstSheetMap | undefined): FirstSheetMap {
  const { [id]: _gone, ...rest } = memory ?? {};
  const before = was?.[id];
  return before ? { ...rest, [id]: before } : rest;
}

// The day stays the day it was shown, so the sheet returns tomorrow at the earliest.
export function rememberFirstSheetNotNow(memory: FirstSheetMap | undefined, id: string, today: string): FirstSheetMap {
  const was = memory?.[id];
  return trimMemory({ ...memory, [id]: { shownOn: was?.shownOn ?? today, snoozes: Math.min(FIRST_SHEET_MAX_SNOOZES, (was?.snoozes ?? 0) + 1) } });
}

function trimMemory(memory: FirstSheetMap): FirstSheetMap {
  const entries = Object.entries(memory);
  if (entries.length <= FIRST_SHEET_MAX_IDS) return memory;
  return Object.fromEntries(entries.sort((a, b) => b[1].shownOn.localeCompare(a[1].shownOn) || a[0].localeCompare(b[0])).slice(0, FIRST_SHEET_MAX_IDS));
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

// Reads defensively, for an import too: a damaged entry drops out and counts in `skipped`. Absent gives undefined, so
// that what is on the device stays.
export function readFirstSheet(raw: unknown): { value: FirstSheetMap | undefined; skipped: number } {
  if (raw === undefined || raw === null) return { value: undefined, skipped: 0 };
  if (typeof raw !== 'object' || Array.isArray(raw)) return { value: undefined, skipped: 1 };
  const value: FirstSheetMap = {};
  let skipped = 0;
  for (const [id, item] of Object.entries(raw as Record<string, unknown>)) {
    const r = typeof item === 'object' && item !== null && !Array.isArray(item) ? (item as Record<string, unknown>) : undefined;
    const snoozes = r?.snoozes;
    if (!r || id.length === 0 || id.length > 200 || typeof r.shownOn !== 'string' || !ISO_DAY.test(r.shownOn)
      || typeof snoozes !== 'number' || !Number.isInteger(snoozes) || snoozes < 0 || snoozes > FIRST_SHEET_MAX_SNOOZES) {
      skipped++;
      continue;
    }
    value[id] = { shownOn: r.shownOn, snoozes };
  }
  return { value: trimMemory(value), skipped };
}

// For restoring a backup: the furthest state per id wins, so a sheet already shown on one device does not return.
export function mergeFirstSheet(current: FirstSheetMap | undefined, incoming: FirstSheetMap | undefined): FirstSheetMap | undefined {
  if (!current && !incoming) return undefined;
  const out: FirstSheetMap = { ...incoming };
  for (const [id, m] of Object.entries(current ?? {})) {
    const theirs = out[id];
    out[id] = theirs ? { shownOn: m.shownOn > theirs.shownOn ? m.shownOn : theirs.shownOn, snoozes: Math.max(m.snoozes, theirs.snoozes) } : m;
  }
  return trimMemory(out);
}

// The accept waits at most this long for the planning run; then the sheet says that it takes longer.
export const FIRST_SHEET_TIMEOUT_MS = 15_000;
export const FIRST_SHEET_FAILED_NOTE = 'Het lukte niet om je planning nu bij te werken. Er is niets aangepast; probeer het zo nog eens.';
export const FIRST_SHEET_DONE_NOTE = 'Opgeslagen.';
// The notice with undo sits behind the sheet and shrinks to a round chip after a few seconds, so the sentence does
// not promise a full notice.
export const FIRST_SHEET_APPLIED_NOTE = 'Gelukt, het staat in je planning. Onderin vind je wat er veranderde en kun je het ongedaan maken.';
export const FIRST_SHEET_VIEW_FAILED_NOTE = 'Het voorstel openen lukte niet. Er is niets aangepast; je vindt het ook op Vandaag.';
export const FIRST_SHEET_SLOW_NOTE = 'Dit duurt langer dan normaal. Zodra het klaar is, zie je onderin wat er veranderde, met ongedaan maken.';
