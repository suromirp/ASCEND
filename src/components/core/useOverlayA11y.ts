import { useEffect } from 'react';
import { OVERLAY_SELECTOR } from '../../utils/appBusy';
import { noteOverlayClosed } from '../../utils/overlayGuard';

// Makes every sheet and dialog (a full-screen `fixed inset-0` backdrop that closes on a tap) a real dialog for
// keyboard and screen reader, without touching each sheet: a role, focus that moves in and back out, and Escape for
// the topmost one.
function overlays(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(OVERLAY_SELECTOR));
}

export function useOverlayA11y(): void {
  useEffect(() => {
    const returnFocus = new Map<HTMLElement, Element | null>();
    const sync = () => {
      const open = overlays();
      for (const el of open) {
        if (returnFocus.has(el)) continue;
        returnFocus.set(el, document.activeElement);
        // A sheet that is a dialog itself (`role="dialog"` inside, as in SheetFrame) keeps that role: a second one on
        // the backdrop would make two dialogs of one sheet.
        if (!el.querySelector('[role="dialog"]')) {
          el.setAttribute('role', 'dialog');
          el.setAttribute('aria-modal', 'true');
        }
        // Focus goes to the sheet itself, never to its first button: that is often a destructive one ("Verwijderen"),
        // and it would show a focus ring right after opening. A field that asked for focus keeps it.
        if (el.contains(document.activeElement) && document.activeElement !== el) continue;
        if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
        el.style.outline = 'none';
        el.focus({ preventScroll: true });
      }
      for (const [el, previous] of returnFocus) {
        if (open.includes(el)) continue;
        returnFocus.delete(el);
        // The tab bar ignores a second tap right after this (utils/overlayGuard.ts).
        noteOverlayClosed();
        if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
      }
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // A part that handles Escape itself (cancelling a drag) says so with preventDefault.
      if (e.defaultPrevented) return;
      const top = overlays().at(-1);
      if (!top) return;
      e.preventDefault();
      // The same as tapping the backdrop: each sheet decides whether it may close right now (an import that is
      // running does not).
      top.click();
    };

    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('keydown', onKey);
    return () => {
      observer.disconnect();
      document.removeEventListener('keydown', onKey);
    };
  }, []);
}
