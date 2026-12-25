// The choice for a training that was left, or that still runs while you start another one. For a draft the silent
// time first becomes a pause, so that the duration only counts the time you trained. When the training was finished
// or removed elsewhere, the sheet says so and does not close silently. The planning and the logbook never change
// here.

import { useEffect, useRef, useState } from 'react';
import { GONE_NEXT_TEXT, SESSION_GONE_TEXT, afterChoiceClose, choiceSheetSeesGone, discardTap, leftActiveSeconds, leftSessionLines, setsPhrase, activeSeconds, whenPhrase, type DiscardStep, type LeftSession } from '../../../engine/forge/session/forgeSession';
import { discardSession, markPrompted, parkSession, promptKey, requestOpenSession, sessionStillThere, subscribeSession, type SessionState } from '../../../utils/forgeSessionStore';
import { PrimaryButton, SecondaryButton } from '../../core/ui';
import { TextButton } from '../../core/TextButton';
import { ForgeSheet } from './parts';

type Choice = 'finish' | 'resume' | null;

export function SessionChoiceSheet({
  session,
  left,
  onClose,
  onDiscarded,
  vanished = false,
}: {
  session: SessionState;
  // A draft that was left; without it this is a running training.
  left?: LeftSession;
  onClose: () => void;
  // After removing, or after "Begrepen" when the training was already gone: the caller goes on, for example by
  // starting a new training, instead of closing.
  onDiscarded?: () => void;
  // The pill saw the training disappear while this sheet was open.
  vanished?: boolean;
}) {
  const [step, setStep] = useState<DiscardStep>('kiezen');
  const [gone, setGone] = useState(false);
  const goneRef = useRef(false);
  const markGone = () => {
    goneRef.current = true;
    setGone(true);
  };
  const [openedAt] = useState(() => Date.now());
  const choice = useRef<Choice>(null);
  const discarded = useRef(false);
  // This sheet already asks, so the pill must not open the same sheet by itself behind it.
  const pk = promptKey(session, left?.lastActionAt);
  useEffect(() => markPrompted(pk), [pk]);
  const clock = { startedAt: session.startedAt, pauses: session.pauses, ...(session.lastActionAt !== undefined ? { lastActionAt: session.lastActionAt } : {}) };
  const activeSec = left ? leftActiveSeconds(clock) : activeSeconds(clock, openedAt);
  const lastAt = left?.lastActionAt ?? session.lastActionAt ?? session.startedAt;
  const lines = leftSessionLines({ name: session.pointer.name, doneSets: session.doneSets, activeSec, when: whenPhrase(lastAt), ...(left ? { reason: left.reason } : {}) });
  const finishLabel = `Afronden met ${setsPhrase(session.doneSets)}`;
  const resumeLabel = left ? 'Verder' : 'Naar de training';
  const stillThere = () => sessionStillThere(session.pointer.key, session.startedAt);
  // When the training disappears while this sheet is open (finished or removed in another tab), the sheet says so.
  const key = session.pointer.key;
  const startedAt = session.startedAt;
  const checkGone = useRef(() => {});
  useEffect(() => {
    checkGone.current = () => {
      if (choiceSheetSeesGone({ stillThere: sessionStillThere(key, startedAt), discarded: discarded.current, picked: choice.current !== null })) markGone();
    };
  });
  useEffect(() => subscribeSession(() => checkGone.current()), []);
  useEffect(() => {
    if (vanished) checkGone.current();
  }, [vanished]);

  // Forge only opens after this sheet closed, so that there are never two sheets over each other.
  const afterClose = () => {
    // When a new training waits, that goes before closing.
    const next = afterChoiceClose({ discarded: discarded.current, gone: goneRef.current, hasNext: !!onDiscarded, choice: choice.current });
    if (next === 'next') {
      onDiscarded?.();
      return;
    }
    onClose();
    if (next === 'close' || !choice.current) return;
    // For a draft first the silent time as a pause. When that fails because the draft is just gone, Forge opens
    // nothing.
    if (left && !parkSession(session.pointer, Date.now())) return;
    requestOpenSession(choice.current === 'finish' ? 'finish' : undefined);
  };

  // Only when the training is still there; else the sentence that it is gone, and the sheet stays.
  const pick = (c: Exclude<Choice, null>, close: () => void) => {
    if (!stillThere()) {
      markGone();
      return;
    }
    choice.current = c;
    close();
  };
  // Both buttons to remove go through this step: the first tap asks, the second removes.
  const tapDiscard = (close: () => void) => {
    const next = discardTap(step);
    setStep(next.step);
    if (!next.discard) return;
    if (!stillThere()) {
      markGone();
      return;
    }
    discardSession(session.pointer);
    discarded.current = true;
    close();
  };

  const title = gone ? 'Training is weg' : step === 'bevestigen' ? 'Training verwijderen?' : left ? 'Training niet afgerond' : 'Er loopt nog een training';
  return (
    <ForgeSheet title={title} onClose={afterClose}>
      {(close) =>
        gone ? (
          <div className="flex flex-col gap-4">
            <GoneNote next={!!onDiscarded} />
            <SecondaryButton onClick={close}>Begrepen</SecondaryButton>
          </div>
        ) : step === 'bevestigen' ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{lines.discard}</p>
            <div className="flex gap-3">
              <SecondaryButton onClick={() => setStep('kiezen')}>Annuleren</SecondaryButton>
              <TextButton tone="danger" onClick={() => tapDiscard(close)} className="flex-1 justify-center rounded-xl border" style={{ borderColor: 'var(--color-danger)' }}>
                Verwijderen
              </TextButton>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{lines.fact}</p>
            <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{lines.note}</p>
            <div className="flex flex-col gap-3">
              {left && session.doneSets > 0 ? (
                <>
                  <PrimaryButton onClick={() => pick('finish', close)}>{finishLabel}</PrimaryButton>
                  <SecondaryButton onClick={() => pick('resume', close)}>{resumeLabel}</SecondaryButton>
                </>
              ) : (
                <>
                  <PrimaryButton onClick={() => pick('resume', close)}>{resumeLabel}</PrimaryButton>
                  {session.doneSets > 0 && <SecondaryButton onClick={() => pick('finish', close)}>{finishLabel}</SecondaryButton>}
                </>
              )}
              <div className="flex items-center justify-between">
                <TextButton tone="danger" onClick={() => tapDiscard(close)}>Verwijderen</TextButton>
                <TextButton tone="dim" onClick={close}>{left ? 'Niet nu' : 'Annuleren'}</TextButton>
              </div>
            </div>
          </div>
        )
      }
    </ForgeSheet>
  );
}

// With a next training it also says what "Begrepen" does.
export function GoneNote({ next }: { next: boolean }) {
  return (
    <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>
      {SESSION_GONE_TEXT}
      {next ? ` ${GONE_NEXT_TEXT}` : ''}
    </p>
  );
}
