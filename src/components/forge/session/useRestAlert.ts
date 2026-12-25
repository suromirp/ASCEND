// The end of the rest: vibrates and sounds once, and a while later the bar goes away. One timer per end time, no
// clock that refreshes the screen.

import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { restAlertChannels, restVibrationFor } from '../../../engine/settings/restVibration';
import { preTickDelay, preTickStillDue, restCue, vibrateInstead } from '../../../engine/settings/restSounds';
import type { ResolvedStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettingsShape';
import { haptics } from '../../../utils/haptics';
import { playRestBell, preloadRestSound } from '../../../utils/restBell';
import type { Rest } from './forgeWorkoutHelpers';

/** In ms; the bar stays for a moment after the end. */
export const REST_DONE_LINGER_MS = 8000;

type RestBellSettings = Pick<ResolvedStrengthSettings, 'restAlert' | 'restSound' | 'restVolume' | 'restPreTick' | 'restNextExercise'>;

/** Gives back the ref with which a new rest forgets the signal of the earlier end time (`alerted.current = null`). */
export function useRestAlert(rest: Rest | undefined, setRest: Dispatch<SetStateAction<Rest | undefined>>, bell: RestBellSettings) {
  const alerted = useRef<number | null>(null);
  const { restAlert, restSound, restVolume, restPreTick, restNextExercise } = bell;

  // Loads a recording beforehand, so that the bell sounds on time; silent when that fails.
  useEffect(() => {
    if (restAlertChannels(restAlert).sound) preloadRestSound(restSound);
  }, [restAlert, restSound]);

  useEffect(() => {
    if (!rest) return;
    const end = rest.endsAt;
    const channels = restAlertChannels(restAlert);
    const cue = restCue(rest.nextExercise, restNextExercise);
    const fire = window.setTimeout(() => {
      if (alerted.current === end) return;
      alerted.current = end;
      if (Date.now() - end < 3000) {
        // What you feel has the rhythm of the chosen sound, with or without the sound itself.
        if (channels.vibrate) haptics.pattern(restVibrationFor(restSound, cue));
        if (channels.sound) {
          void playRestBell(restSound, { volume: restVolume, cue }).then((outcome) => {
            if (vibrateInstead(channels, outcome)) haptics.pattern(restVibrationFor(restSound, cue));
          });
        }
      }
    }, Math.max(0, end - Date.now()));
    const preDelay = preTickDelay(rest, Date.now(), restPreTick && (channels.sound || channels.vibrate));
    const pre = preDelay === null ? undefined : window.setTimeout(() => {
      // A timer stands still while the app is away, so check again when it fires, and never after the end.
      if (alerted.current === end || !preTickStillDue(end, Date.now())) return;
      const tick = restVibrationFor(restSound, 'pre');
      if (channels.vibrate) haptics.pattern(tick);
      if (channels.sound) {
        void playRestBell(restSound, { volume: restVolume, cue: 'pre' }).then((outcome) => {
          if (vibrateInstead(channels, outcome)) haptics.pattern(tick);
        });
      }
    }, preDelay);
    const drop = window.setTimeout(() => setRest((r) => (r && r.endsAt === end ? undefined : r)), Math.max(0, end + REST_DONE_LINGER_MS - Date.now()));
    return () => {
      window.clearTimeout(fire);
      window.clearTimeout(pre);
      window.clearTimeout(drop);
    };
  }, [rest, setRest, restAlert, restSound, restVolume, restPreTick, restNextExercise]);
  return alerted;
}
