import { useCallback, useState } from 'react';

// What stood open stays open the next time you look at a run. Only taste of this phone, so not in the settings or the
// backup.
const KEY = 'ascend.runDetailOpen';

function read(): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function useRemembered(): { has: (key: string) => boolean; toggle: (key: string) => void } {
  const [open, setOpen] = useState(read);
  const toggle = useCallback((key: string) => {
    setOpen((now) => {
      const next = now.includes(key) ? now.filter((k) => k !== key) : [...now, key];
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // No storage: it stays open only as long as this screen does.
      }
      return next;
    });
  }, []);
  const has = useCallback((key: string) => open.includes(key), [open]);
  return { has, toggle };
}
