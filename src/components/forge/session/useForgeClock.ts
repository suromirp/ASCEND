// The clock of a session: starting at the first action, pausing, and the question after a long break.

import { useCallback, useEffect, useRef, useState } from 'react';
import { askBreakNow, breakAsPause, rememberDismiss, breakCounts, cleanPauses, isPaused, longBreakMs, pause as pauseClock, resolveBreakAsk, resume as resumeClock, type Pause } from '../../../engine/forge/session/forgeSession';
import { haptics } from '../../../utils/haptics';
import { lastActionOfDraft, type WorkoutDraft } from './forgeDraft';
import type { useAppData } from '../../../state/AppDataContext';

export function useForgeClock(restored: WorkoutDraft | undefined, readOnly: boolean, settings: ReturnType<typeof useAppData>['settings'], locked: boolean) {
  // The session starts at the first real action (ticking, typing, adding or removing a set, pausing) and keeps that
  // moment, also after closing, reloading and on a next day. Only opening is no session yet: no draft, no pointer, no
  // pill.
  const [startedAt, setStartedAt] = useState<number | null>(() => (restored ? restored.startedAt : null));
  const startedRef = useRef<number | null>(startedAt);
  // The last moment you did something; a long break is measured from here.
  const [firstAction] = useState<number>(() => (restored ? lastActionOfDraft(restored, restored.startedAt as number) : 0));
  const lastAction = useRef<number>(firstAction);
  const begin = useCallback((): number => {
    if (startedRef.current !== null) return startedRef.current;
    const now = Date.now();
    startedRef.current = now;
    lastAction.current = now;
    setStartedAt(now);
    return now;
  }, []);
  const [pauses, setPauses] = useState<Pause[]>(() => cleanPauses(restored?.pauses));
  const paused = startedAt !== null && isPaused({ startedAt, pauses });
  const breakAfter = resolveBreakAsk(settings);
  // Asked once per return, only when the clock was running.
  const [awayMs, setAwayMs] = useState<number | undefined>(() => (restored && !readOnly ? longBreakMs({ startedAt: restored.startedAt as number, pauses: cleanPauses(restored.pauses), lastActionAt: firstAction }, Date.now(), breakAfter) : undefined));

  // The silence the question is about. On a locked phone the question waits, because nobody sees it there, while you
  // may already go on with your sets; so it keeps its own start and end instead of the last action of now.
  const silence = useRef<{ from: number; to: number; gap: number } | undefined>(awayMs === undefined ? undefined : { from: firstAction, to: firstAction + awayMs, gap: awayMs });

  // Pausing and going on go into the draft at once.
  const togglePause = useCallback(() => {
    const start = begin();
    const now = Date.now();
    const next = isPaused({ startedAt: start, pauses }) ? resumeClock({ startedAt: start, pauses }, now) : pauseClock({ startedAt: start, pauses }, now);
    if (next.lastActionAt !== undefined) lastAction.current = next.lastActionAt;
    setPauses(next.pauses ?? []);
    haptics.tap();
  }, [begin, pauses]);
  // Whether the question is open, and for which silence (its last action) you closed it without an answer.
  const asking = useRef(awayMs !== undefined);
  const dismissedFor = useRef<number | undefined>(undefined);
  // Back in the app while this screen was open: then too the question, when the clock was running.
  const clockNow = useRef<{ startedAt: number; pauses: Pause[] } | null>(null);
  useEffect(() => {
    clockNow.current = startedAt === null ? null : { startedAt, pauses };
  });
  useEffect(() => {
    if (readOnly) return;
    const check = (source: 'tik' | 'terug') => {
      if (document.visibilityState !== 'visible') return;
      if (!clockNow.current) return;
      const gap = longBreakMs({ ...clockNow.current, lastActionAt: lastAction.current }, Date.now(), breakAfter);
      if (!askBreakNow({ gapMs: gap, source, lastActionAt: lastAction.current, ...(dismissedFor.current !== undefined ? { dismissedFor: dismissedFor.current } : {}) })) return;
      if (gap === undefined) return;
      const now = { from: lastAction.current, to: Date.now(), gap };
      // Two long silences behind one lock: the longest is asked.
      if (!silence.current || silence.current.from === now.from || now.gap > silence.current.gap) silence.current = now;
      if (locked) return;
      open();
    };
    const open = () => {
      if (!silence.current) return;
      asking.current = true;
      setAwayMs(silence.current.gap);
    };
    // Unlocked: what waited behind the lock is asked now.
    if (!locked) open();
    const onVisible = () => check('terug');
    document.addEventListener('visibilitychange', onVisible);
    // The screen can stay open for a night, because it keeps itself awake. Then there is no return, so a check every
    // minute looks whether the silence reached the limit.
    const id = window.setInterval(() => check('tik'), 60_000);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(id);
    };
  }, [readOnly, breakAfter, locked]);
  const answerBreak = (counts: boolean) => {
    if (startedAt === null) return;
    const now = Date.now();
    const { from, to } = silence.current ?? { from: lastAction.current, to: now };
    const before = { startedAt, pauses, lastActionAt: from };
    // Went on behind the lock already: the pause ends when you came back, not at the answer.
    const next = counts ? breakCounts(before, now) : breakAsPause(before, lastAction.current > from ? to : now);
    silence.current = undefined;
    lastAction.current = now;
    // Always a new list, also for "Ja", because the draft must get the new moment of acting.
    setPauses([...(next.pauses ?? [])]);
    asking.current = false;
    setAwayMs(undefined);
  };
  // Closed without an answer: remembers for which silence, so that the check every minute does not bring it back.
  const dismissBreak = () => {
    dismissedFor.current = rememberDismiss({ asking: asking.current, lastActionAt: lastAction.current, ...(dismissedFor.current !== undefined ? { dismissedFor: dismissedFor.current } : {}) });
    silence.current = undefined;
    asking.current = false;
    setAwayMs(undefined);
  };

  return { startedAt, pauses, paused, lastAction, awayMs, dismissBreak, begin, togglePause, answerBreak };
}
