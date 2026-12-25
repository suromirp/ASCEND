import { useEffect, useRef, useState } from 'react';
import { activeMinutes, activeSeconds, formatSessionClock, isPaused, nextPillLast, pillSlot, sessionIdentity, setsPhrase } from '../../../engine/forge/session/forgeSession';
import { useAppHold } from '../../../utils/useAppHold';
import { promptKey, requestOpenSession, wasPrompted, type SessionState } from '../../../utils/forgeSessionStore';
import { Icon } from '../../core/icons';
import { Pictogram } from '../../core/pictograms';
import { useAppData } from '../../../state/AppDataContext';
import { sportPictogram } from '../../history/sportKind';
import { SessionChoiceSheet } from './SessionChoiceSheet';
import { useLeftCheck, useLeftSession, useSessionWorld } from './useForgeSession';

// The pill above the tab bar: there while a training runs and the full screen of Forge is not open.
const nowMs = () => Date.now();

// Draws again every second while the clock runs. The moment itself is read while drawing, so that the clock is right
// at once after going on.
function useSecond(running: boolean): number {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [running]);
  return nowMs();
}

/**
 * The place of the pill in the app: the live session, or its last state when it disappeared while the choice sheet
 * was open, so that the sheet can say that the training is gone.
 */
export function SessionPillSlot({ session }: { session: SessionState | undefined }) {
  // While the sheet is open this stays the training it opened for; another training only comes after closing.
  const [last, setLast] = useState(session);
  const [sheetOpen, setSheetOpen] = useState(false);
  const keep = nextPillLast({ live: session, last, sheetOpen, keyOf: sessionIdentity });
  if (keep !== last) setLast(keep);
  const slot = pillSlot({ live: session, last: last ?? session, sheetOpen, keyOf: sessionIdentity });
  if (!slot) return null;
  return <SessionPill key={sessionIdentity(slot.session)} session={slot.session} gone={slot.gone} onSheet={setSheetOpen} />;
}

export function SessionPill({ session, gone = false, onSheet }: { session: SessionState; gone?: boolean; onSheet?: (open: boolean) => void }) {
  const { templates } = useAppData();
  const template = templates.find((t) => t.id === session.pointer.templateId);
  // A training that was left is a draft: no running clock, and a tap opens the choice instead of Forge.
  const left = useLeftSession(session);
  const check = useLeftCheck();
  // While the training runs or is paused the app does not reload itself for a new version.
  useAppHold(!left && !gone);
  // The sheet opens by itself at the start and on a return to the app, once per draft. Never on the check every
  // minute while you use the app, and not when another choice sheet already asks.
  const [choosing, setChoosing] = useState(() => !!left && !wasPrompted(promptKey(session, left.lastActionAt)));
  const checkRef = useRef(() => {});
  useEffect(() => {
    checkRef.current = () => {
      const now = check(session, Date.now());
      if (now && !wasPrompted(promptKey(session, now.lastActionAt))) setChoosing(true);
    };
  });
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') checkRef.current();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
  // At the start the app is still loading; once it is ready, that still counts as opening.
  const { loading } = useSessionWorld();
  // Tells the place in the app whether the sheet is open, so that it holds on when the training disappears.
  useEffect(() => {
    onSheet?.(choosing);
  }, [choosing, onSheet]);
  useEffect(() => {
    if (!loading) checkRef.current();
  }, [loading]);
  const clock = { startedAt: session.startedAt, pauses: session.pauses };
  const paused = isPaused(clock);
  const now = useSecond(!paused && !left);
  const seconds = activeSeconds(clock, now);
  const minutes = activeMinutes(clock, now);
  const label = left
    ? `Training ${session.pointer.name}, niet afgerond, ${setsPhrase(session.doneSets)}. Afronden, verder of verwijderen`
    : `Training ${session.pointer.name}, ${minutes === 1 ? '1 minuut' : `${minutes} minuten`}, ${paused ? 'gepauzeerd' : 'loopt'}`;
  return (
    <>
    {!gone && (
    <div
      className="above-keyboard pointer-events-none fixed inset-x-0 z-30 mx-auto w-full max-w-md px-4"
      style={{ bottom: 'calc(4.5rem + max(var(--edge-bottom), 8px) + 8px)' }}
    >
      <button
        type="button"
        onClick={() => (left ? setChoosing(true) : requestOpenSession())}
        aria-label={label}
        className="mx-pill-in pointer-events-auto flex min-h-[44px] w-full items-center gap-3 rounded-full border pl-4 pr-4 text-left active:opacity-80"
        style={{ background: 'var(--color-raised)', borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}
        data-testid="session-pill"
      >
        <span style={{ color: 'var(--color-sport-strength)' }}><Pictogram name={template ? sportPictogram(template) : 'kracht'} size={22} /></span>
        <span className="min-w-0 flex-1 truncate font-display text-base leading-tight">{session.pointer.name}</span>
        {left ? (
          <span aria-hidden="true" className="flex shrink-0 items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--color-ink-dim)' }}>
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--color-warning)' }} />
            Niet afgerond
          </span>
        ) : paused ? (
          <span className="shrink-0" style={{ color: 'var(--color-ink-dim)' }}><Icon name="pauze" size={16} /></span>
        ) : (
          <span aria-hidden="true" className="mx-pill-dot h-2 w-2 shrink-0 rounded-full" style={{ background: 'var(--color-action)' }} />
        )}
        {!left && (
          <span aria-hidden="true" className="shrink-0 font-sans text-sm font-semibold tabular-nums" style={{ color: paused ? 'var(--color-ink-dim)' : 'var(--color-ink)' }}>
            {formatSessionClock(seconds, false)}
          </span>
        )}
      </button>
    </div>
    )}
    {choosing && <SessionChoiceSheet key={sessionIdentity(session)} session={session} {...(left ? { left } : {})} vanished={gone} onClose={() => setChoosing(false)} />}
    </>
  );
}
