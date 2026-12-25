import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { decideReturn } from '../../../utils/trainingReturn';
import { settingsPageRoute } from '../../../data/settingsLayout';
import { useAppData } from '../../../state/AppDataContext';
import { draftsToPrune, leftSession, resolveLeftAfter, sessionIsDead, type LeftSession, type SessionWorld } from '../../../engine/forge/session/forgeSession';
import { todayISO, toISODate } from '../../../utils/dates';
import { clearDraft } from '../../../utils/loggerDraft';
import {
  clearSessionPointer, forgeDraftKeys, forgeOpenSnapshot, openRequestSnapshot, readPointer, readSession, rememberTrainingReturn, removeDraftKey, requestOpenSession, sessionSnapshot, subscribeForgeOpen,
  subscribeOpenRequest, subscribeSession, trainingReturn, type SessionState,
} from '../../../utils/forgeSessionStore';

/** What exists now: the trainings, the planned sessions, and which of those are logged. */
export function useSessionWorld(): SessionWorld & { loading: boolean; skippedIds: ReadonlySet<string> } {
  const { loading, bootError, plannedSessions, sessionLogs, templates } = useAppData();
  return useMemo(
    () => ({
      // A start error or an empty list of trainings counts as loading, so that nothing is ever cleaned up then.
      loading: loading || !!bootError || templates.length === 0,
      plannedIds: new Set(plannedSessions.map((p) => p.id)),
      loggedIds: new Set(sessionLogs.map((l) => l.plannedSessionId).filter((id): id is string => !!id)),
      templateIds: new Set(templates.map((t) => t.id)),
      // Skipped in your planning: a session of it is a draft that asks for a choice, and never goes silently.
      skippedIds: new Set(plannedSessions.filter((p) => p.status === 'skipped').map((p) => p.id)),
    }),
    [loading, bootError, plannedSessions, sessionLogs, templates],
  );
}

// A session whose training is gone, or that already is in the logbook, no longer counts; `useSessionHousekeeping`
// cleans up what is left.
function useLiveSession(): SessionState | undefined {
  const snap = useSyncExternalStore(subscribeSession, sessionSnapshot);
  const world = useSessionWorld();
  const session = useMemo(() => (snap ? readSession() : undefined), [snap]);
  return session && !world.loading && sessionIsDead(session.pointer, world) ? undefined : session;
}

/**
 * Used once in the app: a pointer without a draft or of a dead session goes with its draft, and at the start also the
 * drafts of sessions that are logged or gone, except the running one.
 */
export function useSessionHousekeeping(): void {
  const snap = useSyncExternalStore(subscribeSession, sessionSnapshot);
  const world = useSessionWorld();
  useEffect(() => {
    if (world.loading || !snap) return;
    const pointer = readPointer();
    if (!pointer) return;
    const session = readSession();
    if (!session || sessionIsDead(pointer, world)) {
      clearDraft(pointer.key, 'local');
      clearSessionPointer(pointer.key);
    }
  }, [snap, world]);
  const pruned = useRef(false);
  useEffect(() => {
    if (world.loading || pruned.current) return;
    pruned.current = true;
    const keep = readPointer()?.key;
    draftsToPrune(forgeDraftKeys(), world, todayISO(), keep).forEach(removeDraftKey);
  }, [world]);
}

export function useSessionPill(): SessionState | undefined {
  const live = useLiveSession();
  const open = useSyncExternalStore(subscribeForgeOpen, forgeOpenSnapshot);
  return open ? undefined : live;
}

export function useOpenRequest(): boolean {
  return useSyncExternalStore(subscribeOpenRequest, openRequestSnapshot);
}

// Often enough to see midnight and the limit in hours, without reckoning every second.
function useMinute(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  return now;
}

const dayOf = (ms: number) => toISODate(new Date(ms));

/**
 * Whether the running session was left, so that the pill shows no running clock. It reads the draft itself, so that a
 * set that was just ticked in another tab counts.
 */
export function useLeftSession(session: SessionState | undefined): LeftSession | undefined {
  const check = useLeftCheck();
  const now = useMinute();
  return session ? check(session, now) : undefined;
}

/**
 * The check itself, for a moment of choice. While the app loads nothing is a draft, because it is not known yet
 * whether the planned session was skipped.
 */
export function useLeftCheck(): (session: SessionState, now: number) => LeftSession | undefined {
  const { settings } = useAppData();
  const world = useSessionWorld();
  const afterHours = resolveLeftAfter(settings);
  return (session, now) => {
    if (world.loading) return undefined;
    const fresh = readSession() ?? session;
    const skipped = !!fresh.pointer.plannedSessionId && world.skippedIds.has(fresh.pointer.plannedSessionId);
    return leftSession(fresh, now, { afterHours, dayOf, skipped });
  };
}

/**
 * After the jump from the calibration card to the settings, the back button (and only that) opens the training again.
 * Any other way out leaves it alone and forgets the way back.
 */
export function useTrainingReturn(): void {
  const { pathname } = useLocation();
  const type = useNavigationType();
  const seen = useRef(false);
  useEffect(() => {
    const d = decideReturn({ pending: trainingReturn() !== undefined, seen: seen.current, onSettings: pathname === settingsPageRoute('forge'), type });
    seen.current = d.seen;
    if (d.action === 'openen') requestOpenSession();
    // When it opens, `ForgeSessionHost` clears it after reading.
    if (d.action === 'wissen') rememberTrainingReturn(undefined);
  }, [pathname, type]);
}
