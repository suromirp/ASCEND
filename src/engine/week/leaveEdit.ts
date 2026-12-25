// Editing a stored period in Week. Other dates or another kind touches the planning, so that is one proposal with
// Akkoord. Only another note is saved at once, or a proposal would appear without a single change.

import type { LeaveKind, LeavePeriod, NoGymDetails } from '../../models/leave';
import { resolveNoGym } from '../forge/exercises/noGymDetails';

/** 'note' means that only the words of the period differ, so the edit is saved at once. */
export type LeaveEditScope = 'none' | 'note' | 'plan';

export interface LeaveEditDraft {
  kind: LeaveKind;
  startDate: string;
  endDate: string;
  note: string;
  // Only for a period without a gym.
  noGym?: NoGymDetails;
}

// What the planning reads of a period without a gym.
const sameNoGym = (a: LeavePeriod, b: LeavePeriod) => {
  if (a.kind !== 'no_gym') return true;
  const x = resolveNoGym(a);
  const y = resolveNoGym(b);
  return x.amount === y.amount && x.strength === y.strength && x.hills === y.hills;
};

const cleanNote = (note: string | undefined) => (note ?? '').trim();

/** What the edit touches: nothing, only the note, or the planning. */
export function leaveEditScope(before: LeavePeriod, after: LeavePeriod): LeaveEditScope {
  if (before.kind !== after.kind || before.startDate !== after.startDate || before.endDate !== after.endDate || !sameNoGym(before, after)) return 'plan';
  return cleanNote(before.note) === cleanNote(after.note) ? 'none' : 'note';
}

/**
 * The texts for an edit that only changes words: the line in the sheet, and the title and reason of the notice
 * after saving.
 */
export function leaveWordsChange(_before: LeavePeriod, _after: LeavePeriod): { line: string; title: string; why: string } {
  return { line: 'Alleen de notitie is anders. Dat bewaar je meteen; je planning blijft zoals ze is.', title: 'Notitie bewaard', why: 'Alleen de notitie van je periode is anders.' };
}

/**
 * The period as it will be. It keeps its id, so what it moved, let go or placed is found again. The details of a
 * trek stay only while it stays a trek.
 */
export function editedPeriod(before: LeavePeriod, draft: LeaveEditDraft): LeavePeriod {
  const note = cleanNote(draft.note);
  const next: LeavePeriod = { id: before.id, kind: draft.kind, startDate: draft.startDate, endDate: draft.endDate };
  if (note) next.note = note;
  if (draft.kind === 'trek' && before.trek) next.trek = before.trek;
  if (draft.kind === 'no_gym') next.noGym = draft.noGym ?? resolveNoGym(before);
  return next;
}

/**
 * The part of the periods that the planning reads, for the key that decides whether the planning runs again. The
 * note and the name are only words, so they are left out.
 */
export function leaveKey(periods: LeavePeriod[] | undefined): unknown[] {
  return (periods ?? []).map((p) => [p.id, p.kind, p.startDate, p.endDate, p.trek?.terrain ?? null, p.trek?.importance ?? null, ...(p.kind === 'no_gym' ? [resolveNoGym(p).amount, resolveNoGym(p).strength, resolveNoGym(p).hills] : [])]);
}

/**
 * The stored list with a new note on one period. An empty note is removed. With `hills`, a period without a gym
 * gets that choice too, while how much and the strength stay as they were.
 */
export function withNote(periods: LeavePeriod[], periodId: string, note: string, hills?: boolean): LeavePeriod[] {
  const clean = cleanNote(note);
  return periods.map((p) => {
    if (p.id !== periodId) return p;
    const next: LeavePeriod = { ...p };
    if (clean) next.note = clean;
    else delete next.note;
    if (hills !== undefined && p.kind === 'no_gym') next.noGym = { ...resolveNoGym(p), hills };
    return next;
  });
}
