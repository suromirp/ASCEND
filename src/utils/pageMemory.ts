// What a page remembers per history step (the `key` of the location) and not per page: back brings a step back as it
// was, a new tap opens the page clean. Kept in memory and written to sessionStorage after a short delay, so it
// survives a reload. Without storage only the memory works. The oldest keys go first.

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export interface PageMemoryOptions {
  prefix?: string;
  max?: number;
  /** Schedules a write; setTimeout by default, replaced in the tests. */
  schedule?: (fn: () => void) => void;
}

export function createPageMemory(getStorage: () => StorageLike | null, options: PageMemoryOptions = {}) {
  const prefix = options.prefix ?? 'ascend.pm.';
  const max = options.max ?? 150;
  const schedule = options.schedule ?? ((fn) => void setTimeout(fn, 250));
  const memory = new Map<string, unknown>();
  // Oldest first.
  let order: string[] | null = null;
  const dirty = new Set<string>();
  const removed = new Set<string>();
  let scheduled = false;

  function storage(): StorageLike | null {
    try {
      return getStorage();
    } catch {
      return null;
    }
  }

  function loadOrder(): string[] {
    if (order) return order;
    order = [];
    try {
      const raw = storage()?.getItem(`${prefix}index`);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) order = parsed.filter((k): k is string => typeof k === 'string');
    } catch {
      order = [];
    }
    return order;
  }

  function touch(key: string) {
    const list = loadOrder();
    const i = list.indexOf(key);
    if (i >= 0) list.splice(i, 1);
    list.push(key);
    while (list.length > max) {
      const oldest = list.shift()!;
      memory.delete(oldest);
      dirty.delete(oldest);
      removed.add(oldest);
    }
  }

  function flush() {
    scheduled = false;
    const s = storage();
    if (!s) {
      dirty.clear();
      removed.clear();
      return;
    }
    try {
      for (const key of removed) s.removeItem(prefix + key);
      removed.clear();
      for (const key of dirty) {
        if (memory.has(key)) s.setItem(prefix + key, JSON.stringify(memory.get(key)));
      }
      dirty.clear();
      s.setItem(`${prefix}index`, JSON.stringify(loadOrder()));
    } catch {
      // Storage full or refused: the memory goes on working.
      dirty.clear();
      removed.clear();
    }
  }

  return {
    get<T>(key: string): T | undefined {
      if (memory.has(key)) return memory.get(key) as T;
      try {
        const raw = storage()?.getItem(prefix + key);
        if (raw === null || raw === undefined) return undefined;
        const value = JSON.parse(raw) as T;
        memory.set(key, value);
        return value;
      } catch {
        return undefined;
      }
    },
    set(key: string, value: unknown): void {
      memory.set(key, value);
      dirty.add(key);
      removed.delete(key);
      touch(key);
      if (!scheduled) {
        scheduled = true;
        schedule(flush);
      }
    },
    // Writes at once, for when the page goes away or to the background.
    flush,
  };
}

/** The path is part of the key because the first step after a fresh start always has the key "default". */
export function stepKey(location: { key: string; pathname: string }): string {
  return `${location.key}|${location.pathname}`;
}

export function pageStateKey(location: { key: string; pathname: string }, name: string): string {
  return `state|${stepKey(location)}|${name}`;
}

export function scrollKey(location: { key: string; pathname: string }): string {
  return `scroll|${stepKey(location)}`;
}

/**
 * A stored value can come from an older version or name a week the page cannot show. Then the page starts with its
 * initial value.
 */
export function restoredPageValue<T>(stored: unknown, initial: T, isValid?: (value: unknown) => boolean): T {
  if (stored === undefined) return initial;
  if (initial !== null && initial !== undefined && typeof initial !== 'object' && typeof stored !== typeof initial) return initial;
  if (isValid && !isValid(stored)) return initial;
  return stored as T;
}

function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

const DAY_MS = 86_400_000;
const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / DAY_MS;

/** A Monday, at most two years from today. */
export function validWeekStart(value: unknown, today: string): boolean {
  if (!isIsoDate(value)) return false;
  if (new Date(`${value}T00:00:00Z`).getUTCDay() !== 1) return false;
  return Math.abs(dayNumber(value) - dayNumber(today)) <= 2 * 366;
}

/** A day, not after this month and at most ten years back. */
export function validMonthAnchor(value: unknown, today: string): boolean {
  if (!isIsoDate(value)) return false;
  if (value.slice(0, 7) > today.slice(0, 7)) return false;
  return dayNumber(today) - dayNumber(value) <= 10 * 366;
}

function sessionStorageOrNull(): StorageLike | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}

export const pageMemory = createPageMemory(sessionStorageOrNull);

if (typeof window !== 'undefined') {
  const flush = () => pageMemory.flush();
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
}
