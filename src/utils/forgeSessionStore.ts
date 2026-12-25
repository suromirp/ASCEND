// The running training of Forge, at most one. The draft (utils/loggerDraft.ts) is the only source for rows, clock and
// pauses; the pointer here only says which draft, training and day, so the pill can find it. A session starts at the
// first real action and ends with "Afronden" or "Verwijderen", never by time.

import { cleanPauses, parkLeft, type Pause } from '../engine/forge/session/forgeSession';
import { hasCalibrationRow } from '../engine/forge/session/calibration';
import type { WorkoutExercise } from '../engine/forge/session/forgeWorkout/workoutRow';

const POINTER_KEY = 'ascend.forge.sessie';
const DRAFT_PREFIX = 'ascend.afvinkconcept.';
const EVENT = 'ascend:forge-sessie';

export interface SessionPointer {
  /** The key of the draft in localStorage, including ':forge'. */
  key: string;
  templateId: string;
  name: string;
  plannedSessionId?: string;
  scheduledDate?: string;
  variant?: string;
}

export interface SessionState {
  pointer: SessionPointer;
  startedAt: number;
  pauses: Pause[];
  lastActionAt?: number;
  /** Ticked work sets in the draft, for the pill and the sheet of a training that was left. */
  doneSets: number;
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function parsePointer(raw: string | null): SessionPointer | undefined {
  if (!raw) return undefined;
  try {
    const p = JSON.parse(raw) as Partial<SessionPointer> | null;
    if (!p || typeof p !== 'object') return undefined;
    if (typeof p.key !== 'string' || typeof p.templateId !== 'string' || typeof p.name !== 'string') return undefined;
    return {
      key: p.key,
      templateId: p.templateId,
      name: p.name,
      ...(typeof p.plannedSessionId === 'string' ? { plannedSessionId: p.plannedSessionId } : {}),
      ...(typeof p.scheduledDate === 'string' ? { scheduledDate: p.scheduledDate } : {}),
      ...(typeof p.variant === 'string' ? { variant: p.variant } : {}),
    };
  } catch {
    return undefined;
  }
}

// A draft without pauses is fine.
function sessionFromDraftRaw(pointer: SessionPointer, raw: string | null): SessionState | undefined {
  if (!raw) return undefined;
  try {
    const d = JSON.parse(raw) as { startedAt?: unknown; pauses?: unknown; lastActionAt?: unknown; savedAt?: unknown; exercises?: unknown } | null;
    if (!d || typeof d !== 'object' || typeof d.startedAt !== 'number' || !Array.isArray(d.exercises)) return undefined;
    // An older draft has no moment of action; then the moment of writing counts.
    const last = typeof d.lastActionAt === 'number' ? d.lastActionAt : typeof d.savedAt === 'number' ? d.savedAt : undefined;
    return {
      pointer,
      startedAt: d.startedAt,
      pauses: cleanPauses(d.pauses),
      ...(last !== undefined && Number.isFinite(last) ? { lastActionAt: last } : {}),
      doneSets: countDoneWork(d.exercises),
    };
  } catch {
    return undefined;
  }
}

// Counts the same rows as `progress` in engine/forge/session/forgeWorkout/workoutRow.ts.
function countDoneWork(exercises: unknown[]): number {
  let n = 0;
  for (const e of exercises) {
    const rows = (e as { rows?: unknown } | null)?.rows;
    if (!Array.isArray(rows)) continue;
    for (const r of rows) if (r && typeof r === 'object' && (r as { kind?: unknown }).kind === 'work' && (r as { done?: unknown }).done === true) n++;
  }
  return n;
}

// What the pill needs, as a short text that changes only when the pointer or the clock changes. The draft is parsed
// again only when its text changed.
let cache: { raw: string | null; draftRaw: string | null; snap: string; session?: SessionState } = { raw: null, draftRaw: null, snap: '' };

function compute(): { snap: string; session?: SessionState } {
  const raw = read(POINTER_KEY);
  if (!raw) {
    if (cache.raw !== null || cache.snap !== '') cache = { raw: null, draftRaw: null, snap: '' };
    return cache;
  }
  const pointer = parsePointer(raw);
  const draftRaw = pointer ? read(pointer.key) : null;
  if (cache.raw === raw && cache.draftRaw === draftRaw) return cache;
  const session = pointer ? sessionFromDraftRaw(pointer, draftRaw) : undefined;
  // `lastActionAt` is left out: it changes with every tap, and neither the pill nor the clean-up reads it.
  const snap = session ? `${raw}\u0001${session.startedAt}\u0001${JSON.stringify(session.pauses)}` : `${raw}\u0001`;
  // The same clock and pointer with another draft, such as a ticked set, gives the same snapshot, so there is nothing
  // to report.
  cache = { raw, draftRaw, snap, ...(session ? { session } : {}) };
  return cache;
}

export function readPointer(): SessionPointer | undefined {
  return parsePointer(read(POINTER_KEY));
}

/** A pointer without a draft is a session that has already ended. */
export function readSession(): SessionState | undefined {
  return compute().session;
}

export function sessionSnapshot(): string {
  return compute().snap;
}

// Only report when what the pill sees really changed.
let lastEmitted = '';
function emit() {
  const snap = sessionSnapshot();
  if (snap === lastEmitted) return;
  lastEmitted = snap;
  try {
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // No window: nobody to tell.
  }
}

/** Returns false and leaves the pointer alone when another session is running. */
export function writeSessionPointer(pointer: SessionPointer): boolean {
  const current = readPointer();
  if (current && current.key !== pointer.key) return false;
  try {
    const raw = JSON.stringify(pointer);
    if (localStorage.getItem(POINTER_KEY) !== raw) localStorage.setItem(POINTER_KEY, raw);
  } catch {
    // No storage: then there is only the draft.
  }
  emit();
  return true;
}

/** Only the pointer of this session goes; that of another one stays. */
export function clearSessionPointer(key: string): void {
  const p = readPointer();
  if (p && p.key !== key) return;
  try {
    localStorage.removeItem(POINTER_KEY);
  } catch {
    // Nothing to clear.
  }
  emit();
}

/**
 * A training that was left goes on or is finished (`parkLeft`): the silence since your last action becomes a pause in
 * the draft, and the sets stay as they were. Returns false when there is no draft.
 */
export function parkSession(pointer: SessionPointer, now: number): boolean {
  const raw = read(pointer.key);
  if (!raw) return false;
  try {
    const d = JSON.parse(raw) as Record<string, unknown> | null;
    if (!d || typeof d !== 'object' || typeof d.startedAt !== 'number' || !Array.isArray(d.exercises)) return false;
    const last = typeof d.lastActionAt === 'number' ? d.lastActionAt : typeof d.savedAt === 'number' ? d.savedAt : undefined;
    const next = parkLeft({ startedAt: d.startedAt, pauses: cleanPauses(d.pauses), ...(last !== undefined ? { lastActionAt: last } : {}) }, now);
    localStorage.setItem(pointer.key, JSON.stringify({ ...d, pauses: next.pauses, lastActionAt: next.lastActionAt, savedAt: now }));
  } catch {
    return false;
  }
  emit();
  return true;
}

/** Removes the draft and the pointer of this session. The Logboek does not change. */
export function discardSession(pointer: SessionPointer): void {
  removeDraftKey(pointer.key);
  clearSessionPointer(pointer.key);
}

/**
 * May an open Forge still write its draft? Not when it wrote before and the pointer is gone or names another session:
 * then it was removed or finished elsewhere, and writing would undo that.
 */
export function mayWriteDraft(wroteBefore: boolean, key: string): boolean {
  if (!wroteBefore) return true;
  return readPointer()?.key === key;
}

/**
 * Writes the draft with its pointer and returns whether this session has the pointer now. Pass that result, not the
 * attempt, as `wroteBefore` next time: when another session runs the pointer refuses, and the draft must still be
 * written on the next turn.
 */
export function saveSessionDraft(pointer: SessionPointer, draft: unknown, wroteBefore: boolean): boolean {
  if (!mayWriteDraft(wroteBefore, pointer.key)) return wroteBefore;
  try {
    localStorage.setItem(pointer.key, JSON.stringify(draft));
  } catch {
    // No storage: no draft.
  }
  return writeSessionPointer(pointer);
}

/** No when the session was finished or removed elsewhere. */
export function sessionStillThere(pointerKey: string, startedAt: number): boolean {
  const s = readSession();
  return !!s && s.pointer.key === pointerKey && s.startedAt === startedAt;
}

// The sheet of a draft opens by itself once per draft. The key includes the last action, so another night counts
// again.
const prompted = new Set<string>();
export const promptKey = (s: { pointer: { key: string }; startedAt: number }, lastActionAt: number | undefined) => `${s.pointer.key}\u0001${s.startedAt}\u0001${lastActionAt ?? ''}`;
export function markPrompted(key: string): void {
  prompted.add(key);
}
export function wasPrompted(key: string): boolean {
  return prompted.has(key);
}

/** Call this after the draft was written or removed. */
export function notifySession(): void {
  emit();
}

/**
 * For removing everything and for restoring a backup: the session belongs to the old plan, so it goes with all drafts
 * of trainings.
 */
export function clearForgeSessions(): void {
  for (const store of [safe(() => localStorage), safe(() => sessionStorage)]) {
    if (!store) continue;
    try {
      const keys: string[] = [];
      for (let i = 0; i < store.length; i++) {
        const k = store.key(i);
        if (k && (k === POINTER_KEY || k.startsWith(DRAFT_PREFIX))) keys.push(k);
      }
      keys.forEach((k) => store.removeItem(k));
    } catch {
      // Nothing to clear.
    }
  }
  emit();
}

function safe<T>(fn: () => T): T | undefined {
  try {
    return fn();
  } catch {
    return undefined;
  }
}

export function forgeDraftKeys(): string[] {
  const keys: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(DRAFT_PREFIX) && k.endsWith(':forge')) keys.push(k);
    }
  } catch {
    // No storage.
  }
  return keys;
}

export function removeDraftKey(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing to clear.
  }
}

export function subscribeSession(cb: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === POINTER_KEY || e.key.startsWith(DRAFT_PREFIX)) cb();
  };
  window.addEventListener(EVENT, cb);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener('storage', onStorage);
  };
}

// Whether the full screen of Forge is open; the pill only shows when it is not.

let openCount = 0;
const openListeners = new Set<() => void>();
const fireOpen = () => openListeners.forEach((l) => l());

export function registerForgeOpen(): () => void {
  openCount++;
  fireOpen();
  return () => {
    openCount--;
    fireOpen();
  };
}
export const forgeOpenSnapshot = () => openCount > 0;
export function subscribeForgeOpen(cb: () => void): () => void {
  openListeners.add(cb);
  return () => {
    openListeners.delete(cb);
  };
}

// A request to open the session, read by the host in App. With `finish` Forge opens on the sheet "Training afronden".
let requested = false;
let requestFinish = false;
const requestListeners = new Set<() => void>();
const fireRequest = () => requestListeners.forEach((l) => l());

export function requestOpenSession(mode?: 'finish'): void {
  requested = true;
  requestFinish = mode === 'finish';
  fireRequest();
}
export function clearOpenRequest(): void {
  if (!requested) return;
  requested = false;
  requestFinish = false;
  fireRequest();
}
export const openRequestFinishes = () => requestFinish;
export const openRequestSnapshot = () => requested;
export function subscribeOpenRequest(cb: () => void): () => void {
  requestListeners.add(cb);
  return () => {
    requestListeners.delete(cb);
  };
}

/**
 * Does another training that still runs hold a calibration set? That one counts only when it is finished, so this
 * training does not get a second one.
 */
export function otherDraftHasCalibration(ownKey: string): boolean {
  const pointer = readPointer();
  if (!pointer || pointer.key === ownKey) return false;
  try {
    const raw = read(pointer.key);
    const draft = raw ? (JSON.parse(raw) as { exercises?: unknown }) : undefined;
    return Array.isArray(draft?.exercises) && hasCalibrationRow(draft.exercises as Pick<WorkoutExercise, 'rows'>[]);
  } catch {
    return false;
  }
}

// The way back to the training after a jump to the settings. In memory only: the session starts at the first action,
// so there is no pointer yet.

export interface TrainingReturn {
  templateId: string;
  plannedSessionId?: string;
  scheduledDate?: string;
  variant?: string;
}
/** Who does not come back soon must not get a training they did not ask for. */
export const RETURN_VALID_MS = 2 * 60 * 1000;
let returnTo: { value: TrainingReturn; at: number } | undefined;
export const rememberTrainingReturn = (r: TrainingReturn | undefined, now: number = Date.now()): void => {
  returnTo = r ? { value: r, at: now } : undefined;
};
/** An expired value reads as empty. */
export const trainingReturn = (now: number = Date.now()): TrainingReturn | undefined =>
  returnTo && now - returnTo.at <= RETURN_VALID_MS ? returnTo.value : undefined;
