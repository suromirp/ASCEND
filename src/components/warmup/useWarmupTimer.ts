// De timer van de warming-up (docs/beslissingen/2026-11-29-warming-up-kracht.md): één tegelijk, een eindtijd en
// geen teller, zodat een telefoon die even slaapt niet achterloopt. Het blad dicht is de timer uit. Bij het einde
// een bel of trillen zoals bij de rusttimer, en de stap vinkt zichzelf af; alleen als hij echt afliep terwijl
// het blad open was (Date.now() kort na het einde), anders niet raden.

import { useCallback, useEffect, useRef, useState } from 'react';
import { restAlertChannels, restVibrationFor } from '../../engine/restVibration';
import { vibrateInstead } from '../../engine/restSounds';
import type { ResolvedStrengthSettings } from '../../engine/strengthSettings';
import { haptics } from '../../utils/haptics';
import { playRestBell } from '../../utils/restBell';

export interface WarmupTimerState {
  slotId: string;
  totalMs: number;
  // Loopt: de eindtijd. Pauze: wat er over is.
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
    // Elke tik rekent vanaf de eindtijd. Halverwege bij per kant: één korte tik. Het einde: de bel en de stap gedaan,
    // maar alleen als hij net afliep; kwam je pas later terug, dan niet raden.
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
