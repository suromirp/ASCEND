// The draft of the log sheet, kept per session in sessionStorage so a reload loses nothing. It goes away after saving
// or cancelling. Without storage (private window, blocked data) the sheet works without a draft.

const PREFIX = 'ascend.afvinkconcept.';

/** One key per session: the planned session, else the training and the day. */
export function draftKey(templateId: string, plannedSessionId: string | undefined, scheduledDate: string | undefined): string {
  return `${PREFIX}${plannedSessionId ?? `${templateId}:${scheduledDate ?? 'los'}`}`;
}

/**
 * Forge keeps its draft in localStorage: during an hour in the gym the phone can close the app in the background, and
 * sessionStorage does not survive that.
 */
export type DraftStore = 'session' | 'local';
const storeOf = (store: DraftStore): Storage => (store === 'local' ? localStorage : sessionStorage);

export function saveDraft(key: string, value: unknown, store: DraftStore = 'session'): void {
  try {
    storeOf(store).setItem(key, JSON.stringify(value));
  } catch {
    // No storage: no draft.
  }
}

export function loadDraft<T extends object>(key: string, store: DraftStore = 'session'): Partial<T> | undefined {
  try {
    const raw = storeOf(store).getItem(key);
    if (!raw) return undefined;
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Partial<T>) : undefined;
  } catch {
    return undefined;
  }
}

export function clearDraft(key: string, store: DraftStore = 'session'): void {
  try {
    storeOf(store).removeItem(key);
  } catch {
    // Nothing to clear.
  }
}

/** The stored text of the draft; null when there is no draft or no storage. */
export function draftSnapshot(key: string, store: DraftStore = 'session'): string | null {
  try {
    return storeOf(store).getItem(key);
  } catch {
    return null;
  }
}

/**
 * Clears only when the draft still equals `snapshot`: a save that lands late must never clear what was changed since
 * in a reopened screen.
 */
export function clearDraftIfSame(key: string, snapshot: string | null, store: DraftStore = 'session'): void {
  if (draftSnapshot(key, store) === snapshot) clearDraft(key, store);
}

/** A number or '' from a draft; anything else falls back to the default. */
export function draftNumber<D extends number | ''>(value: unknown, fallback: D): number | '' | D {
  return typeof value === 'number' && Number.isFinite(value) ? value : value === '' ? '' : fallback;
}
