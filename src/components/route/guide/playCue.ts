import { onlySpoken, type CueChoice } from '../../../engine/route/turns/cueChoice';
import { cueAudio } from '../../../integrations/cueSounds';
import { routeCues } from '../../../integrations/routeCues';
import type { CueSound } from '../../../models/turnCue';
import { guideText } from '../../../text/guide';
import { locale } from '../../../text/language';
import { withTimeout } from '../../../utils/withTimeout';

const PLAY_MS = 8_000;
/** The distance in an example. */
export const EXAMPLE_M = 20;

/** Lets you hear one cue. Gives a sentence when it sounded different from what you chose, or not at all. */
export async function playCue(choice: CueChoice, key: CueSound): Promise<string | undefined> {
  const phone = routeCues();
  if (!phone || phone === 'missing') return undefined;
  if (onlySpoken(key) && choice.kind !== 'word') return guideText.silence;
  try {
    const sound = await withTimeout(cueAudio(choice, key), PLAY_MS);
    if (choice.kind !== 'silent' && !sound.wav && !sound.say) return guideText.notHeard;
    const voice = await withTimeout(phone.preview(key, sound, { vibrate: choice.vibrate, language: locale(), metres: EXAMPLE_M }), PLAY_MS);
    return choice.kind === 'word' && !voice ? guideText.noVoice : undefined;
  } catch {
    return guideText.notHeard;
  }
}
