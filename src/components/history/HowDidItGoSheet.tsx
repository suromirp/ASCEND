// Filling in a run or walk yourself, in two steps. Only Annuleren throws away a draft with something in it. The cross,
// the backdrop, dragging, the back button and a reload keep it; an empty draft always goes.

import { useRef, useState, useEffect, type ReactNode } from 'react';
import type { Program } from '../../models/program';
import type { SessionTemplate, SessionVariant } from '../../models/training';
import { useAppData } from '../../state/AppDataContext';
import { useSheetClose } from '../../utils/useSheetClose';
import { useBackToClose } from '../../utils/useBackToClose';
import { durationNeedsCheck, entryMinutes, longDurationText } from '../../engine/forge/session/inputLimits';
import { formatDateNL, weekdayShortNL } from '../../utils/dates';
import { SheetFrame } from '../core/SheetFrame';
import { SheetHeader } from '../core/SheetHeader';
import { SheetRow, SheetRows } from '../core/SheetRows';
import { PrimaryButton, SecondaryButton } from '../core/ui';
import { useLogForm, type LogForm } from './logForm/useLogForm';
import { blocksSave } from './logForm/manualLog';
import type { EnabledSports } from '../../engine/history/sports';
import { DetailsField, DoneOnRow, DurationField, FeelField, LegsField, ModalityFields, NotesField, OtherDoneField, PainField, PlaceChoice, RpeField, VariantField } from './logForm/LogFormParts';
import { chosenPlaceLabel, placeLabel, SheetMode, showsPlace } from './logForm/formRules';
import { failedNote, logOrAlready, reportIfGone, waitForEarlierSave } from '../../state/logSave';
import { afterEarlierSave, alreadyLogged, clearsDraft, footState, HOW_TEXT, saveButton, submitLog, type CloseWay, type FootState } from './logForm/howDidItGo';

export function HowDidItGoSheet({
  template,
  plannedSessionId,
  scheduledDate,
  program,
  initialVariant = 'full',
  onClose,
  onSaved,
  switcher,
}: {
  template: SessionTemplate;
  plannedSessionId?: string;
  scheduledDate?: string;
  program?: Program | null;
  initialVariant?: SessionVariant;
  onClose: () => void;
  // Runs before onClose: the sheet lay over the Briefing, which then closes too.
  onSaved?: () => void;
  // For a loose training: the choice of the exact training, at the top of step 1.
  switcher?: ReactNode;
}) {
  const { logSession, reportStorageError, settings, sessionLogs } = useAppData();
  const form = useLogForm({ template, plannedSessionId, scheduledDate, program, initialVariant, startAtForm: true });
  const savingRef = useRef(false);
  // After the time limit the sheet may close while the save is still going; the draft then stays.
  const slowRef = useRef(false);
  const closedRef = useRef(false);
  const finish = () => { if (!closedRef.current) { closedRef.current = true; onClose(); } };
  // Also true when the sheet disappears from outside without closing itself.
  const goneRef = useRef(false);
  useEffect(() => {
    goneRef.current = false;
    return () => {
      goneRef.current = true;
    };
  }, []);
  // Only Annuleren clears a draft with something in it. During a save the sheet stays open until the time limit.
  const wayRef = useRef<CloseWay>('backdrop');
  const canClose = () => !savingRef.current || slowRef.current;
  // From the start of the closing nobody reads the line at the bottom, although the sheet is there for another 200 ms.
  const leavingRef = useRef(false);
  const { closing, requestClose, sheetRef } = useSheetClose(() => {
    if (!savingRef.current && clearsDraft(wayRef.current, form.filled())) form.clearDraft();
    finish();
  }, 200, canClose, () => { leavingRef.current = true; });
  const closeAs = (way: CloseWay) => () => { if (!canClose()) return; wayRef.current = way; requestClose(); };
  const close = closeAs('cross');
  const [step, setStep] = useState<1 | 2>(1);
  // The back button in step 2 first returns to step 1.
  useBackToClose(step === 2, () => setStep(1));
  const [confirmLong, setConfirmLong] = useState(false);
  const [saving, setSaving] = useState(false);
  const [slow, setSlow] = useState(false);
  const [failed, setFailed] = useState(false);
  // An earlier attempt for this training is still going: that is no failure, so the same waiting line and Sluiten.
  const [still, setStill] = useState(false);
  // The earlier attempt did not answer within the limit: Opslaan is on again, with the line for that.
  const [waited, setWaited] = useState(false);
  // The text of a failure, fixed at the moment of the outcome.
  const [failedText, setFailedText] = useState<string>();
  const [otherOpen, setOtherOpen] = useState(false);
  // Your watch ticked it off while the sheet was open: save nothing, so there is no second log. `alreadyNow` covers
  // the time before the logbook is read again.
  const [alreadyNow, setAlreadyNow] = useState(false);
  const alreadyDone = !saving && (alreadyNow || alreadyLogged(plannedSessionId, sessionLogs));
  const foot = footState({ alreadyDone, confirmLong });
  const { shape, values } = form;
  // Under 1 minute is no training, and pain without a place is no answer: Opslaan is off and the reason stands next to
  // the question.
  const blocked = blocksSave(values, template) || form.painWhereMissing;

  // Waits visibly for an earlier attempt for this training. Opslaan is off until that one is done or fails,
  // EARLIER_SAVE_LIMIT_MS at most, and then there is a visible outcome.
  function waitForEarlier(id: string) {
    setStill(true);
    void waitForEarlierSave({ plannedSessionId: id }).then((after) => {
      if (closedRef.current || goneRef.current) return;
      setStill(false);
      const next = afterEarlierSave(after);
      if (next === 'already') setAlreadyNow(true);
      else if (next === 'waited') setWaited(true);
      else {
        setFailedText(failedNote(HOW_TEXT.failed));
        setFailed(true);
      }
    });
  }

  async function save(confirmed = false) {
    // After the limit Opslaan is on again for a planned training: a tap then waits for the attempt that is still
    // going, without a second log.
    if (savingRef.current && slowRef.current && plannedSessionId && !still) {
      waitForEarlier(plannedSessionId);
      return;
    }
    if (savingRef.current || alreadyDone || blocked) return;
    const input = form.buildInput();
    // A very long duration first asks "Klopt dit?", once.
    if (!confirmed && durationNeedsCheck(input.durationMinutes)) {
      setConfirmLong(true);
      return;
    }
    setConfirmLong(false);
    setFailed(false);
    setStill(false);
    setWaited(false);
    setSaving(true);
    let writeError: unknown;
    await submitLog({
      busy: savingRef,
      // The line at the bottom says it, so there is no notice at the top as well.
      save: () => logOrAlready(logSession, input, (err) => { writeError = err; }),
      onSlow: () => { slowRef.current = true; setSlow(true); },
      onSaved: () => { form.clearDraft(); onSaved?.(); finish(); },
      // The log is certainly there: show the line for already done, not the one for a failure.
      onAlready: () => setAlreadyNow(true),
      // The sheet stays open with everything you filled in. When it is already closed nobody sees the line, so the
      // error goes to the notice at the top.
      onFailed: () => {
        reportIfGone(!leavingRef.current && !closedRef.current && !goneRef.current, writeError, reportStorageError);
        // A no without a write error for a planned training means the first attempt holds it, so it is no failure.
        if (writeError === undefined && plannedSessionId) {
          waitForEarlier(plannedSessionId);
          return;
        }
        setFailedText(failedNote(plannedSessionId ? HOW_TEXT.failed : HOW_TEXT.failedLoose));
        setFailed(true);
      },
    });
    slowRef.current = false;
    setSaving(false);
    setSlow(false);
  }

  // Shows where the sheet saves your training without opening step 2.
  const day = values.doneOn === form.today ? 'Vandaag' : `${weekdayShortNL(values.doneOn)} ${formatDateNL(values.doneOn)}`;
  const place = showsPlace(form, template) ? chosenPlaceLabel(template, values.modalityKey, settings.enabledSports) : undefined;
  const dayLine = [day, place].filter(Boolean).join(' · ');
  const footer = <SheetFoot state={foot} saving={saving} slow={slow} failed={failed} still={still} waited={waited} failedText={failedText} loose={!plannedSessionId} rest={shape.isRest} blocked={blocked} minutes={entryMinutes(values.duration)} onClose={closeAs(foot === 'already' ? 'already' : slow || still || waited ? 'cross' : 'cancel')} onAdjust={() => { setConfirmLong(false); setStep(1); }} onSave={(confirmed) => void save(confirmed)} />;

  if (step === 2) {
    return (
      <SheetFrame closing={closing} sheetRef={sheetRef} onClose={close} label={`${template.name}, ${HOW_TEXT.more.toLowerCase()}`} scrollKey="more" foot={footer}
        head={<SheetHeader eyebrow={HOW_TEXT.title} title={template.name} facts={HOW_TEXT.more} onBack={() => setStep(1)} onClose={close} />}>
        {foot !== 'already' && <StepTwo form={form} template={template} scheduledDate={scheduledDate} enabledSports={settings.enabledSports} otherOpen={otherOpen} onToggleOther={() => setOtherOpen((o) => !o)} />}
      </SheetFrame>
    );
  }

  return (
    <SheetFrame closing={closing} sheetRef={sheetRef} onClose={close} label={`${template.name}, ${HOW_TEXT.title.toLowerCase()}`} scrollKey="main" foot={footer}
      head={<SheetHeader eyebrow={HOW_TEXT.title} title={template.name} facts={dayLine} onClose={close} />}>
      {switcher && foot !== 'already' && <div className="mt-2">{switcher}</div>}
      {foot !== 'already' && <StepOne form={form} template={template} plannedSessionId={plannedSessionId} scheduledDate={scheduledDate} onDuration={() => setConfirmLong(false)} onMore={() => setStep(2)} />}
    </SheetFrame>
  );
}

function StepOne({ form, template, plannedSessionId, scheduledDate, onDuration, onMore }: { form: LogForm; template: SessionTemplate; plannedSessionId?: string; scheduledDate?: string; onDuration: () => void; onMore: () => void }) {
  return (
    <SheetMode.Provider value>
    <div className="quiet-form mt-4 flex flex-col gap-4">
      {/* A loose training asks for the day first. A planned one from a past day asks it in step 2. */}
      {!plannedSessionId && <DoneOnRow form={form} scheduledDate={scheduledDate} />}
      {form.shape.isRest ? (
        <p className="text-sm" style={{ color: 'var(--color-ink)' }}>{HOW_TEXT.restLine}</p>
      ) : (
        <>
          <DurationField form={form} onChange={onDuration} />
          <FeelField form={form} template={template} />
          <PainField form={form} template={template} />
          <RpeField form={form} />
        </>
      )}
      <SheetRows>
        <SheetRow title={HOW_TEXT.more} onClick={onMore} />
      </SheetRows>
    </div>
    </SheetMode.Provider>
  );
}

// The other fields, with "Gedaan op" for a planned training of a past day.
export function StepTwo({ form, template, scheduledDate, enabledSports, otherOpen, onToggleOther }: {
  form: LogForm; template: SessionTemplate; scheduledDate?: string; enabledSports?: Partial<EnabledSports>; otherOpen: boolean; onToggleOther: () => void;
}) {
  return (
    <SheetMode.Provider value>
    <div className="quiet-form mt-4 flex flex-col gap-4">
      {form.plannedInPast && <DoneOnRow form={form} scheduledDate={scheduledDate} />}
      {showsPlace(form, template) && (
        <div>
          <p className="mb-2 text-xs" style={{ color: 'var(--color-ink-dim)' }}>{placeLabel(template)}</p>
          <PlaceChoice form={form} template={template} enabledSports={enabledSports} />
        </div>
      )}
      <VariantField form={form} template={template} />
      {!form.shape.isRest && (
        <>
          <DetailsField form={form} template={template} />
          <ModalityFields form={form} />
          <LegsField form={form} template={template} />
          <OtherDoneField form={form} open={otherOpen} onToggle={onToggleOther} />
          <NotesField form={form} />
        </>
      )}
    </div>
    </SheetMode.Provider>
  );
}

// Already done (only Sluiten), "Klopt dit?" for a very long duration, or Annuleren and Opslaan with what the save
// says.
export function SheetFoot({ state, saving, slow, failed, still = false, waited = false, failedText, loose = false, rest, blocked = false, minutes, onClose, onAdjust, onSave }: {
  state: FootState; saving: boolean; slow: boolean; failed: boolean; still?: boolean; waited?: boolean; failedText?: string; loose?: boolean; rest: boolean; blocked?: boolean; minutes: number; onClose: () => void; onAdjust: () => void; onSave: (confirmed: boolean) => void;
}) {
  if (state === 'already') {
    return (
      <div role="status">
        <p className="mb-3 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{HOW_TEXT.already}</p>
        <SecondaryButton onClick={onClose} className="w-full">{HOW_TEXT.close}</SecondaryButton>
      </div>
    );
  }
  if (state === 'confirm') {
    return (
      <div role="alert">
        <p className="text-sm font-medium" style={{ color: 'var(--color-ink)' }}>{HOW_TEXT.confirm}</p>
        <p className="mt-0.5 text-xs leading-snug" style={{ color: 'var(--color-warning)' }}>{longDurationText(minutes)}.</p>
        <div className="mt-3 flex gap-3">
          <SecondaryButton onClick={onAdjust}>{HOW_TEXT.adjust}</SecondaryButton>
          <PrimaryButton fullWidth={false} onClick={() => onSave(true)} disabled={saving}>{HOW_TEXT.confirmSave}</PrimaryButton>
        </div>
      </div>
    );
  }
  const button = saveButton({ saving, slow, still, loose, blocked });
  return (
    <div>
      {(slow || failed || still || waited) && (
        <p role="status" className="mb-2 text-xs leading-snug" style={{ color: failed ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>{failed ? failedText ?? (loose ? HOW_TEXT.failedLoose : HOW_TEXT.failed) : still ? HOW_TEXT.stillWaiting : waited ? HOW_TEXT.waited : loose ? HOW_TEXT.slowLoose : HOW_TEXT.slow}</p>
      )}
      <div className="flex gap-3">
        <SecondaryButton onClick={onClose} disabled={saving && !slow} className="min-w-[112px] flex-none px-4">{slow || still || waited ? HOW_TEXT.close : HOW_TEXT.cancel}</SecondaryButton>
        <PrimaryButton onClick={() => onSave(false)} disabled={!button.on}>{button.busyLabel ? HOW_TEXT.saving : rest ? HOW_TEXT.rest : HOW_TEXT.save}</PrimaryButton>
      </div>
    </div>
  );
}
