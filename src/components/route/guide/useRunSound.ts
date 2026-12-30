// Another sound while you run, from the round button on the map. Silence is for this run only; the other choices are the
// ones of the start screen and stay.

import { useState } from 'react';
import { resolveCueChoice, soundsMissing, type CueChoice, type CueKind } from '../../../engine/route/turns/cueChoice';
import type { RunStep } from '../../../engine/running/runSteps';
import { cueSounds, longerSounds, stepSounds } from '../../../integrations/cueSounds';
import { routeCues } from '../../../integrations/routeCues';
import { guideText } from '../../../text/guide';
import { locale } from '../../../text/language';
import { withTimeout } from '../../../utils/withTimeout';
import { playCue } from './playCue';

export type RunSound = CueKind | 'off';

const CHANGE_MS = 8_000;

export function useRunSound(choice: CueChoice, silent: boolean, onChoice: (next: CueChoice) => void, steps?: readonly RunStep[], saysLonger = false) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  // Until the phone says it itself with its next place.
  const [picked, setPicked] = useState<RunSound>();
  const now: RunSound = picked ?? (silent ? 'off' : choice.kind);

  async function pick(sound: RunSound) {
    const phone = routeCues();
    if (busy || !phone || phone === 'missing') return;
    if (sound === now) return setOpen(false);
    setBusy(true);
    setProblem(undefined);
    try {
      const next = sound === 'off' ? choice : resolveCueChoice({ ...choice, kind: sound });
      const sounds = sound === 'off' ? {} : await withTimeout(cueSounds(next), CHANGE_MS);
      // Silence means straight on, so a sound that does not load keeps the one you had.
      if (sound !== 'off' && soundsMissing(next, sounds)) throw new Error('no sound');
      await withTimeout(phone.change({ sounds: sound === 'off' ? sounds : { ...sounds, ...(steps ? stepSounds(next, steps, sounds) : {}), ...(saysLonger ? longerSounds(next, sounds) : {}) }, vibrate: sound !== 'off' && next.vibrate, language: locale() }), CHANGE_MS);
      setPicked(sound);
      if (sound !== 'off') {
        onChoice(next);
        // No turn: that would send you somewhere.
        void playCue(next, 'on');
      }
      setOpen(false);
    } catch {
      setProblem(guideText.soundFailed);
    } finally {
      setBusy(false);
    }
  }
  const toggle = () => {
    setProblem(undefined);
    setOpen(!open);
  };
  return { open, now, busy, problem, pick, toggle, close: () => setOpen(false) };
}
