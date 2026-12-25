import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import type { ShownPlace } from '../../engine/settings/shownSettings';
import { placementOf, settingsPageRoute, type SettingsPageId } from '../../data/settingsLayout';

// Jumping to a row: search, a link from another page and the gear pass this as the `state` of the route. `jumpTo` is
// the id of the row, or the old anchor `instelling-<id>`. `openSheet` opens the sheet of that row at once. `reason`
// says why the row is not there now. `from` is the tab you came from, whose group the overview lights up.
export interface SettingsJumpState {
  jumpTo?: string;
  openSheet?: boolean;
  reason?: string;
  from?: string;
  // The section of "Laat zien en vraagt" to scroll to.
  place?: ShownPlace;
}

const ANCHOR_PREFIX = 'instelling-';

// An old anchor (`instelling-forge`) or an id of the index becomes a row.
export function normalizeJumpTarget(raw: string | undefined): { page: SettingsPageId; row: string; sheet?: boolean } | undefined {
  if (!raw) return undefined;
  const id = raw.startsWith(ANCHOR_PREFIX) ? raw.slice(ANCHOR_PREFIX.length) : raw;
  return placementOf(id);
}

function jumpState(raw: unknown): SettingsJumpState {
  return raw && typeof raw === 'object' ? (raw as SettingsJumpState) : {};
}

export function useJumpState(): SettingsJumpState {
  return jumpState(useLocation().state);
}

export function jumpRoute(page: SettingsPageId, state: SettingsJumpState = {}): { to: string; state: SettingsJumpState } {
  // A row that moved to another page is found there; the page of the caller is only the fallback.
  return { to: settingsPageRoute(normalizeJumpTarget(state.jumpTo)?.page ?? page), state };
}

function flashRow(rowId: string) {
  const el = document.getElementById(`${ANCHOR_PREFIX}${rowId}`);
  if (!el) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  el.classList.remove('flash');
  // The class goes on in a next frame, so the animation starts again.
  window.requestAnimationFrame(() => el.classList.add('flash'));
  window.setTimeout(() => el.classList.remove('flash'), 1800);
}

// Scrolls to the row after drawing and lights it up.
export function useFlashOnMount(rowId: string | undefined) {
  const done = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!rowId || done.current === rowId) return;
    done.current = rowId;
    const t = window.setTimeout(() => flashRow(rowId), 80);
    return () => window.clearTimeout(t);
  }, [rowId]);
}
