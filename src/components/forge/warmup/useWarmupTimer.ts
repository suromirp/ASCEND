// The timer of the warm-up: one at a time, and an end time instead of a counter, so a phone that sleeps for a while
// does not fall behind. Closing the sheet stops it.

import { useCallback, useEffect, useRef, useState } from 'react';
import { restAlertChannels, restVibrationFor } from '../../../engine/settings/restVibration';
import { vibrateInstead } from '../../../engine/settings/restSounds';
import type { ResolvedStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettingsShape';
import { haptics } from '../../../utils/haptics';
import { playRestBell } from '../../../utils/restBell';

export interface WarmupTimerState {
  slotId: string;
  totalMs: number;
  // Running: the end time. Paused: what is left.
  endsAt?: number;
  leftMs?: number;
  sides: boolean;
}

type Bell = Pick<ResolvedStrengthSettings, 'restAlert' | 'restSound' | 'restVolume'>;

export function useWarmupTimer(bell: Bell, onEnd: (slotId: string) => void) {
  const [timer, setTimer] = useState<WarmupTimerState | undefined>();
  const [now, setNow] = useState(() => Date.now());
  const halfSignaled = useRef<string | null>(null);
  const endRef = useRef(onEnd);
  useEffect(() => {
    endRef.current = onEnd;
  }, [onEnd]);

  const timerRef = useRef(timer);
  useEffect(() => {
    timerRef.current = timer;
  }, [timer]);
  const bellRef = useRef(bell);
  useEffect(() => {
    bellRef.current = bell;
  }, [bell]);

  const running = timer?.endsAt !== undefined;
  useEffect(() => {
    if (!running) return;
    // A step ticks itself only when the timer just ran out. When you come back much later the app does not guess.
    const tick = () => {
      const n = Date.now();
      setNow(n);
      const tm = timerRef.current;
      if (!tm?.endsAt) return;
      const left = tm.endsAt - n;
      const key = `${tm.slotId}:${tm.totalMs}`;
      if (tm.sides && left <= tm.totalMs / 2 && left > 0 && halfSignaled.current !== key) {
        halfSignaled.current = key;
        haptics.tap();
      }
      if (left > 0) return;
      timerRef.current = undefined;
      setTimer(undefined);
      if (n - tm.endsAt >= 3000) return;
      const b = bellRef.current;
      const channels = restAlertChannels(b.restAlert);
      const pattern = restVibrationFor(b.restSound, 'set');
      if (channels.vibrate) haptics.pattern(pattern);
      if (channels.sound) {
        void playRestBell(b.restSound, { volume: b.restVolume, cue: 'set' }).then((outcome) => {
          if (vibrateInstead(channels, outcome)) haptics.pattern(pattern);
        });
      }
      endRef.current(tm.slotId);
    };
    const id = window.setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [running]);

  const start = useCallback((slotId: string, seconds: number, sides: boolean) => {
    const t = Date.now();
    setNow(t);
    setTimer({ slotId, totalMs: seconds * 1000, endsAt: t + seconds * 1000, sides });
  }, []);
  const stop = useCallback(() => setTimer(undefined), []);
  const pause = useCallback(() => setTimer((t) => (t?.endsAt ? { ...t, endsAt: undefined, leftMs: Math.max(0, t.endsAt - Date.now()) } : t)), []);
  const resume = useCallback(() => {
    const n = Date.now();
    setNow(n);
    setTimer((t) => (t && t.endsAt === undefined ? { ...t, endsAt: n + (t.leftMs ?? 0), leftMs: undefined } : t));
  }, []);
  const extend = useCallback(() => setTimer((t) => {
    if (!t) return t;
    return t.endsAt ? { ...t, endsAt: t.endsAt + 15_000, totalMs: t.totalMs + 15_000 } : { ...t, leftMs: (t.leftMs ?? 0) + 15_000, totalMs: t.totalMs + 15_000 };
  }), []);

  const leftMs = timer ? (timer.endsAt !== undefined ? Math.max(0, timer.endsAt - now) : timer.leftMs ?? 0) : 0;
  return { timer, leftMs, start, stop, pause, resume, extend };
}
