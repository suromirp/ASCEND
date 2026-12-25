import { useEffect } from 'react';

// A keyboard takes at least this much; an address bar that comes and goes takes less.
const KEYBOARD_PX = 150;

const typing = () => {
  const el = document.activeElement;
  return el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !/^(?:checkbox|radio|range|button|file)$/.test(el.type));
};

/**
 * `data-keyboard` on <html> while the keyboard is open. On Android the whole app shrinks for it, so everything fixed at
 * the bottom would stand on top of the keyboard and take room from the field you type in. An iPhone does not shrink the
 * app, so there nothing changes.
 */
export function useKeyboardAttribute(): void {
  useEffect(() => {
    let width = window.innerWidth;
    let full = window.innerHeight;
    const look = () => {
      // Turned: another full height.
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        full = window.innerHeight;
      }
      full = Math.max(full, window.innerHeight);
      document.documentElement.toggleAttribute('data-keyboard', typing() && full - window.innerHeight > KEYBOARD_PX);
    };
    window.addEventListener('resize', look);
    return () => window.removeEventListener('resize', look);
  }, []);
}
