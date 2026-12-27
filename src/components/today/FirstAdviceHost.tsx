// "Niet nu", a tap on the backdrop and the back button are not an answer to the advice: only `firstSheet` remembers
// them.

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useAppData } from '../../state/AppDataContext';
import type { Advice } from '../../engine/today/adviceEngine';
import type { FirstSheetMap } from '../../engine/today/adviceFirst';
import {
  FIRST_SHEET_APPLIED_NOTE, FIRST_SHEET_DONE_NOTE, FIRST_SHEET_FAILED_NOTE, FIRST_SHEET_SETTLE_MS, FIRST_SHEET_SLOW_NOTE, FIRST_SHEET_TIMEOUT_MS, FIRST_SHEET_VIEW_FAILED_NOTE, firstSheetAdvice, pausedToday,
  forgetFirstSheetShown, rememberFirstSheetNotNow, rememberFirstSheetShown,
} from '../../engine/today/adviceFirst';
import { WAITING_LINE } from '../../engine/today/oneAnswerPerDay';
import { needsFirstPlan } from '../../engine/planning/freshStart';
import { effortWords } from '../../engine/forge/session/forgeWords';
import { useSheetRow, useInSheetRow } from '../../state/sheetRow';
import { forgeOpenSnapshot, subscribeForgeOpen } from '../../utils/forgeSessionStore';
import { useSheetClose } from '../../utils/useSheetClose';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';
import { todayISO } from '../../utils/dates';
import { useOpenRequest, useSessionPill } from '../forge/session/useForgeSession';
import { useForgeWords } from '../forge/session/useForgeWords';
import { useAdviceAccept } from './useAdviceAccept';
import { AdviceSource } from '../planning/AdviceSource';
import { Portal } from '../core/Portal';
import { adviceLead, firstSentence } from '../../engine/today/adviceText';
import { APPLIED_NOTE } from '../goals/horizonOutcome';
import { ProposalChangeList } from '../planning/ProposalSheet';
import { Card, Eyebrow, PrimaryButton, SecondaryButton, SheetGrip } from '../core/ui';
import { TextButton } from '../core/TextButton';

export function FirstAdviceHost({ ready }: { ready: boolean }) {
  const { advice, settings, updateSettings, program, plannedSessions, openDraftId, leavePeriods } = useAppData();
  const row = useSheetRow();
  const pill = useSessionPill();
  const forgeOpen = useSyncExternalStore(subscribeForgeOpen, forgeOpenSnapshot);
  const request = useOpenRequest();
  const [settled, setSettled] = useState(false);
  const [shown, setShown] = useState<Advice | null>(null);
  // At most one sheet per time the app opens.
  const opened = useRef(false);
  // The state from before showing: a failed "Akkoord" puts it back, so that the sheet returns at the next opening.
  const before = useRef<FirstSheetMap | undefined>(undefined);
  const today = todayISO();

  useEffect(() => {
    if (!ready) return;
    const t = window.setTimeout(() => setSettled(true), FIRST_SHEET_SETTLE_MS);
    return () => window.clearTimeout(t);
  }, [ready]);

  const candidate = useMemo(() => {
    if (!ready || !settled) return undefined;
    return firstSheetAdvice(advice, {
      on: settings.firstAdviceSheet !== false,
      today,
      memory: settings.firstSheet,
      hasPlan: !needsFirstPlan({ programs: program ? 1 : 0, plannedSessions: plannedSessions.length }),
      trainingOpen: !!pill || forgeOpen || request,
      draftOpen: !!openDraftId,
      otherSheetOpen: row.length > 0,
      paused: pausedToday(today, leavePeriods, settings.illnessEpisodes),
    });
  }, [ready, settled, advice, settings.firstAdviceSheet, settings.firstSheet, settings.illnessEpisodes, today, program, plannedSessions.length, pill, forgeOpen, request, openDraftId, row.length, leavePeriods]);

  useEffect(() => {
    if (!candidate || opened.current) return;
    opened.current = true;
    before.current = settings.firstSheet;
    setShown(candidate);
    // Shown is shown: without a "Niet nu" this advice does not come back as a sheet.
    void updateSettings({ firstSheet: rememberFirstSheetShown(settings.firstSheet, candidate.id, today) });
  }, [candidate, settings.firstSheet, today, updateSettings]);

  if (!shown) return null;
  return (
    <FirstAdviceSheet
      key={shown.id}
      advice={shown}
      onNotNow={() => void updateSettings({ firstSheet: rememberFirstSheetNotNow(settings.firstSheet, shown.id, today) })}
      onFailed={() => void updateSettings({ firstSheet: forgetFirstSheetShown(settings.firstSheet, shown.id, before.current) })}
      onDone={() => setShown(null)}
    />
  );
}

// settle: "Akkoord" is done, or waits for a proposal that has to come first (two goals that clash). viewing: the
// proposal of "Bekijk" is on top and this sheet is hidden.
type Phase = 'ask' | 'busy' | 'settle' | 'viewing' | 'done';

function FirstAdviceSheet({ advice, onNotNow, onFailed, onDone }: { advice: Advice; onNotNow: () => void; onFailed: () => void; onDone: () => void }) {
  const { respondToAdvice } = useAppData();
  const words = useForgeWords();
  const { horizon, accept, changeLines } = useAdviceAccept(advice);
  const glance = !!advice.lead && !!advice.proposal;
  const [phase, setPhase] = useState<Phase>('ask');
  const [outcome, setOutcome] = useState<string | null>(null);
  // Only what is stored is called stored: a proposal that came first may be closed without an answer.
  const [stored, setStored] = useState(false);
  // Closing without an answer counts as "Niet nu", but not after "Bekijk" or "Akkoord".
  const answered = useRef(false);
  const { closing, requestClose, sheetRef } = useSheetClose(() => {
    if (!answered.current) onNotNow();
    onDone();
  // Not while it calculates, and not while the proposal of "Bekijk" is on top: that one closes itself first.
  }, 200, () => phase !== 'busy' && phase !== 'settle' && !horizon.sheet);
  useInSheetRow('first-advice', true);

  // With no proposal on screen (any more) the outcome is shown, or the sheet closes when there is nothing to say: the
  // proposal was closed without an answer.
  const after = (phase === 'settle' || phase === 'viewing') && !horizon.sheet && !horizon.busy;
  const showDone = phase === 'done' || (after && (stored || !!horizon.note || !!outcome));
  const closeNow = after && !showDone;
  useEffect(() => {
    if (closeNow) requestClose();
  }, [closeNow, requestClose]);

  async function agree() {
    answered.current = true;
    setPhase('busy');
    try {
      const own = await withTimeout(accept(true, () => setStored(true)), FIRST_SHEET_TIMEOUT_MS);
      if (!own) {
        await withTimeout(respondToAdvice(advice, 'accepted'), FIRST_SHEET_TIMEOUT_MS);
        setStored(true);
      }
      setPhase('settle');
    } catch (err) {
      // On a timeout the planning round goes on; the notice at the bottom tells when it is done.
      setOutcome(err instanceof TimeoutError ? FIRST_SHEET_SLOW_NOTE : FIRST_SHEET_FAILED_NOTE);
      // Not answered and nothing applied (or still under way): the sheet comes back at the next opening.
      onFailed();
      setPhase('done');
    }
  }

  async function view() {
    answered.current = true;
    setPhase('busy');
    try {
      await withTimeout(accept(false), FIRST_SHEET_TIMEOUT_MS);
      setPhase('viewing');
    } catch {
      // Never stuck on calculating: after the time limit or an error there is an outcome and a way out.
      setOutcome(FIRST_SHEET_VIEW_FAILED_NOTE);
      onFailed();
      setPhase('done');
    }
  }

  const busy = !showDone && (phase === 'busy' || phase === 'settle');
  // When this sheet already lists what changes, "Bekijk" would open the same list again. Only a calmer return and the
  // ladder keep "Bekijk", because the other lengths are in the proposal.
  const listShown = (glance || changeLines.length > 0) && !advice.reentry && !advice.beginnerLadder && !advice.raceLeadIn;
  return (
    <>
      {(phase !== 'viewing' || showDone) && (
        <Portal>
          <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={busy ? undefined : requestClose}>
            <div ref={sheetRef} className={`relative max-h-[85vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="first-advice-title">
              <SheetGrip />
              <Card className="flex flex-col gap-4 rounded-b-none border-b-0 pb-6">
                <div>
                  <Eyebrow>Voorstel</Eyebrow>
                  <p id="first-advice-title" className="mt-1.5 text-base font-semibold" style={{ color: 'var(--color-ink)' }}>{advice.title}</p>
                  {glance ? (
                    <>
                      <p className="mt-2 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{adviceLead(advice)}</p>
                      {advice.proposal && <div className="mt-3"><ProposalChangeList proposal={advice.proposal} /></div>}
                      {advice.tip && <p className="mt-2 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{advice.tip}</p>}
                    </>
                  ) : (
                    // With a list of changes only the fact, because the list would repeat the effect.
                    <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{changeLines.length > 0 ? firstSentence(effortWords(advice.effect, words)) : effortWords(advice.effect, words)}</p>
                  )}
                  {!glance && changeLines.length > 0 && (
                    <ul className="mt-3 flex flex-col gap-1.5 text-sm leading-snug" style={{ color: 'var(--color-ink)' }} aria-label="Wat er verandert">
                      {changeLines.map((l) => <li key={l}>{l}</li>)}
                    </ul>
                  )}
                  {!!advice.waiting?.length && <p className="mt-2 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{WAITING_LINE}</p>}
                </div>
                {advice.rule && !showDone && <AdviceSource rule={advice.rule} />}
                {showDone ? (
                  <>
                    <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }} role="status">{outcome ?? (horizon.note === APPLIED_NOTE ? FIRST_SHEET_APPLIED_NOTE : horizon.note) ?? FIRST_SHEET_DONE_NOTE}</p>
                    <SecondaryButton onClick={requestClose}>Begrepen</SecondaryButton>
                  </>
                ) : (
                  <div className="flex flex-col gap-3">
                    <PrimaryButton onClick={() => void agree()} disabled={busy}>{busy ? 'Bezig…' : 'Akkoord'}</PrimaryButton>
                    {!listShown && <SecondaryButton onClick={() => void view()} disabled={busy}>Bekijk voorstel</SecondaryButton>}
                    <TextButton tone="dim" onClick={requestClose} disabled={busy} className="min-h-[44px] self-center">Niet nu</TextButton>
                  </div>
                )}
              </Card>
            </div>
          </div>
        </Portal>
      )}
      {horizon.sheet}
    </>
  );
}
