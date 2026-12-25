// Your own way of training for the planned training in the Briefing, read once, changed at once and stored behind it.
// When storing fails the choice goes back to what was there and one line says so.

import { useEffect, useRef, useState } from 'react';
import type { PlannedSession } from '../../../models/training';
import { ADVICE_TEXT, afterBackToAdvice } from '../../../engine/route/placeAdviceUi';
import { getTrainingPlace, peekTrainingPlaces } from '../../../storage/route/trainingPlace';
import { chooseTrainingPlace, clearTrainingPlaceChoice } from '../../../storage/integrations/watchWorkouts';
import { flatVersionText } from '../../../text/flatVersion';

export function useChosenPlace(session: PlannedSession | undefined, date: string) {
  // The engine decides whether the stored value is valid.
  const [stored, setStored] = useState<unknown>(() => (session ? peekTrainingPlaces()?.[session.id] : undefined));
  // What is really stored, and the choice shown now: two quick taps may both fail.
  const saved = useRef(stored);
  const shown = useRef(stored);
  const [failLine, setFailLine] = useState<string | undefined>();
  useEffect(() => {
    if (!session) return;
    let live = true;
    void getTrainingPlace(session.id).then((found) => {
      if (!live || found === undefined) return;
      saved.current ??= found;
      if (shown.current === undefined) show(found);
    });
    return () => {
      live = false;
    };
  }, [session]);

  function show(key: unknown) {
    shown.current = key;
    setStored(key);
  }

  // Store first, then the watch: another kind of workout (walking on the StairMaster) replaces the old one.
  function choose(key: string) {
    setFailLine(undefined);
    show(key);
    if (!session) return;
    const onSaved = (ok: boolean) => {
      if (ok) saved.current = key;
      // A newer choice of yours stays, and an old failure says nothing about it.
      if (ok || shown.current !== key) return;
      show(saved.current);
      setFailLine(flatVersionText.chooseFailed);
    };
    void chooseTrainingPlace(session.id, date, key, { onSaved }).catch(() => undefined);
  }

  function back() {
    const before = stored;
    setFailLine(undefined);
    show(undefined);
    if (!session) return;
    void clearTrainingPlaceChoice(session.id).then((r) => {
      const out = afterBackToAdvice(r.cleared, before);
      if (!out.failed) {
        saved.current = undefined;
        return;
      }
      show(saved.current);
      setFailLine(ADVICE_TEXT.backFailed);
    }).catch(() => undefined);
  }

  return { stored, failLine, choose, back };
}
