import { useForgeWords } from './useForgeWords';
import { forgeLabels } from '../../../engine/forge/session/forgeWords';
import { useEffect, useRef, useState } from 'react';
import { lastWorkMoment, workMoments } from '../../../engine/forge/session/forgeWorkout/workoutLog';
import { progress, type WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import { asksPain } from '../../history/logForm/formRules';
import type { SessionTemplate } from '../../../models/training';
import type { PainReport } from '../../../models/checkIn';
import { sittingStart } from '../../../engine/history/trainingDay';
import { trainingDayText } from '../../../text/trainingDay';
import { addDays, formatDateNL, localTimeOf, toISODate, todayISO, weekdayInTextNL, weekdayLongNL } from '../../../utils/dates';
import { TimeoutError, withTimeout } from '../../../utils/withTimeout';
import { NumberField } from '../../core/NumberField';
import { PainReportFields } from '../../body/PainReportFields';
import { Chip, PrimaryButton, SecondaryButton } from '../../core/ui';
import { finishDayChoices, finishDayDefault, finishDuration } from '../../../engine/forge/session/forgeSession';
import { durationTooShort, entryMinutes, SHORT_DURATION_TEXT } from '../../../engine/forge/session/inputLimits';
import { ForgeSheet, SheetFoot } from './parts';
import { forgeExitLabel, waitThenShow, forgeFinishNote, type ForgeFinishNote, type ForgeFinishNoteKind } from './forgeFinishLog';
import { waitForEarlierSave } from '../../../state/logSave';

const FEEL_LABEL: Record<'better' | 'normal' | 'worse', string> = { better: 'Beter', normal: 'Normaal', worse: 'Slechter' };

// How long saving may take before the screen says that it takes longer.
const SAVE_LIMIT_MS = 15_000;

export interface FinishExtra {
  minutes: number;
  rpe?: number;
  feel?: 'better' | 'normal' | 'worse';
  pain: PainReport[];
  notes: string;
  doneOn: string;
}

export function FinishSheet({
  template,
  readOnly,
  workout,
  elapsedSeconds,
  startedAt,
  defaultMinutes,
  plannedSessionId,
  scheduledDate,
  onClose,
  onSave,
}: {
  template: SessionTemplate;
  readOnly: boolean;
  workout: WorkoutExercise[];
  elapsedSeconds: number;
  // The start of the clock.
  startedAt?: number;
  defaultMinutes: number;
  plannedSessionId?: string;
  scheduledDate?: string;
  onClose: () => void;
  // `seen` says whether someone can still read this sheet: not when it is gone, closing, or already said that saving
  // takes longer.
  onSave: (extra: FinishExtra, seen: () => boolean) => Promise<boolean>;
}) {
  const today = todayISO();
  const effortLabel = forgeLabels(useForgeWords()).effort;
  const { done, total } = progress(workout);
  const anyTicked = workout.some((e) => e.rows.some((r) => r.done));
  // After a very long active time the clock is suspect. The usual duration is then filled in, and a line says what
  // the clock said.
  // The clock stands still at Afronden. It only goes back, when you answer about a long break after that.
  const [clocked, setClocked] = useState(elapsedSeconds);
  if (elapsedSeconds < clocked) setClocked(elapsedSeconds);
  const dur = finishDuration(clocked, defaultMinutes);
  const [typed, setTyped] = useState<{ minutes: number | undefined }>();
  const minutes = typed ? typed.minutes : readOnly || !anyTicked ? defaultMinutes : dur.minutes;
  const [rpe, setRpe] = useState<number | undefined>();
  const [feel, setFeel] = useState<FinishExtra['feel']>();
  const [pain, setPain] = useState<PainReport[]>([]);
  // Pain without a place: saving stays off until there is a place or a no.
  const [painWhere, setPainWhere] = useState(false);
  const [notes, setNotes] = useState('');
  // The day you began, also past midnight, and for a draft of yesterday the day of that work. The training stays
  // linked; only the day of the new log follows the work. A set you unticked and ticked
  // again counts at the first time.
  const [lastTickAt] = useState(() => lastWorkMoment(workout));
  const dayOf = (ms: number) => toISODate(new Date(ms));
  const [beganAt] = useState(() => sittingStart(workMoments(workout), startedAt));
  const tick = lastTickAt !== undefined ? { lastTickAt, ...(beganAt !== undefined ? { beganAt } : {}) } : {};
  const [proposedDay] = useState(() => finishDayDefault({ today, plannedSessionId, scheduledDate, ...tick, dayOf }));
  const [doneOn, setDoneOn] = useState(proposedDay);
  // For a planned training: the planned day, the day of your last set and today, only when there is something to
  // choose.
  const dayChoices = plannedSessionId ? finishDayChoices({ today, scheduledDate, ...tick, dayOf }) : [];
  // Only when the proposed day is not the day of your last set, because then the choice needs its reason.
  const overnight = lastTickAt !== undefined && beganAt !== undefined && doneOn === proposedDay && doneOn < dayOf(lastTickAt)
    ? trainingDayText.why(weekdayLongNL(dayOf(beganAt)), localTimeOf(new Date(beganAt).toISOString()), weekdayLongNL(doneOn))
    : undefined;
  const [saving, setSaving] = useState(false);
  const [outcome, setOutcome] = useState<ForgeFinishNote | null>(null);
  const [outcomeKind, setOutcomeKind] = useState<ForgeFinishNoteKind>();
  const show = (kind: ForgeFinishNoteKind) => {
    setOutcomeKind(kind);
    setOutcome(forgeFinishNote(kind));
  };
  // An earlier attempt for this training is still running. Saving stays off until it is done or fails, with a time
  // limit (`waitForEarlierSave`).
  const [waiting, setWaiting] = useState(false);
  const busy = useRef(false);
  // Gone or closing: nobody reads the sentence here.
  const away = useRef(false);
  useEffect(() => {
    away.current = false;
    return () => {
      away.current = true;
    };
  }, []);
  const notTicked = total - done;
  // Below 1 minute is no training: saving stays off, with one sentence.
  const tooShort = durationTooShort(minutes);

  async function save() {
    if (busy.current || tooShort || painWhere) return;
    busy.current = true;
    setSaving(true);
    setOutcome(null);
    setOutcomeKind(undefined);
    // After the limit the sheet already said that it takes longer, so a no that still comes goes to the top of the
    // app.
    let late = false;
    let sawWriteError = false;
    try {
      const ok = await withTimeout(onSave({ minutes: entryMinutes(minutes), rpe, feel, pain, notes, doneOn }, () => {
        // Only asked after a write error, so this tells the sheet that saving really failed.
        sawWriteError = true;
        return !late && !away.current;
      }), SAVE_LIMIT_MS);
      if (ok === true) return;
      show('already');
    } catch (err) {
      late = err instanceof TimeoutError;
      const kind = late ? 'slow' : sawWriteError ? 'failed' : 'stillRunning';
      show(kind);
      if (kind === 'stillRunning') {
        // `busy` stays on against a double tap. The button is off through `waiting`, without the text "Opslaan…".
        setSaving(false);
        setWaiting(true);
        // `busy` always goes off again there, also when the sheet went away meanwhile.
        if (!(await waitThenShow({ busy, away, wait: () => waitForEarlierSave({ plannedSessionId }), show }))) return;
        setWaiting(false);
      }
    }
    busy.current = false;
    setSaving(false);
  }

  return (
    <ForgeSheet
      title={readOnly ? 'Training afvinken' : 'Training afronden'}
      sub={readOnly ? 'Je vinkt de training af.' : `${done} van ${total} werksets gedaan.${notTicked > 0 && anyTicked ? ' Wat niet is afgevinkt, wordt niet bewaard.' : ''}`}
      onClose={onClose}
      onLeave={() => { away.current = true; }}
    >
      {(close) => (
        <div className="flex flex-col gap-4">
          {!readOnly && !anyTicked && (
            <p className="text-xs leading-snug" style={{ color: 'var(--color-warning)' }}>Je hebt nog geen set afgevinkt. Dan wordt alleen de training afgevinkt, zonder sets.</p>
          )}
          {!readOnly && anyTicked && dur.clamped && (
            <p className="text-xs leading-snug" style={{ color: 'var(--color-warning)' }}>De klok zegt {dur.clockSaid}. Klopt dat niet, dan staat hier je gewone duur.</p>
          )}
          {(dayChoices.length > 0 || !plannedSessionId) && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span style={{ color: 'var(--color-ink-dim)' }}>Gedaan op</span>
              {plannedSessionId ? (
                dayChoices.map((d) => (
                  <Chip key={d} tone="quiet" selected={doneOn === d} onClick={() => setDoneOn(d)}>
                    {d === today ? 'vandaag' : `${weekdayInTextNL(d)} ${formatDateNL(d)}`}
                  </Chip>
                ))
              ) : (
                <input type="date" value={doneOn} max={today} min={addDays(today, -60)} onChange={(e) => e.target.value && setDoneOn(e.target.value)} className="min-h-[44px] rounded-lg border bg-transparent px-2 py-1.5" style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink)', colorScheme: 'dark' }} />
              )}
            </div>
          )}
          {overnight && <p className="-mt-2 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{overnight}</p>}
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm" style={{ color: 'var(--color-ink)' }}>Duur</span>
            <div className="w-32"><NumberField value={minutes} onChange={(m) => setTyped({ minutes: m })} unit="min" tall /></div>
          </div>
          {tooShort && <p className="-mt-2 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{SHORT_DURATION_TEXT}</p>}
          <div>
            <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{effortLabel} van de hele training, als je wilt</p>
            <div className="mt-2 grid grid-cols-5 gap-2" role="radiogroup" aria-label="Zwaarte van 1 tot 10">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <button key={n} type="button" role="radio" aria-checked={rpe === n} onClick={() => setRpe(rpe === n ? undefined : n)} className="min-h-[44px] rounded-lg border font-sans text-sm tabular-nums" style={{ borderColor: rpe === n ? 'var(--color-ink)' : 'var(--color-card-border)', background: rpe === n ? 'var(--color-surface)' : 'transparent', color: rpe === n ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}>
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Ten opzichte van normaal</p>
            <div className="mt-2 flex gap-2">
              {(['better', 'normal', 'worse'] as const).map((f) => (
                <button key={f} type="button" aria-pressed={feel === f} onClick={() => setFeel(feel === f ? undefined : f)} className="min-h-[44px] flex-1 rounded-lg border text-sm" style={{ borderColor: feel === f ? 'var(--color-ink)' : 'var(--color-card-border)', color: feel === f ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}>
                  {FEEL_LABEL[f]}
                </button>
              ))}
            </div>
          </div>
          {/* At every strength training, also upper body, because a shoulder steers the planning too. */}
          {asksPain(template) && <PainReportFields value={pain} onChange={setPain} onWhereMissing={setPainWhere} />}
          <div>
            <label htmlFor="forge-notes" className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Notitie bij deze training</label>
            <textarea id="forge-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className="mt-1 w-full rounded-xl border px-3 py-2 text-sm" style={{ background: 'var(--color-charcoal)', borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }} />
          </div>
          {outcome && <p className="text-xs leading-snug" role="status" style={{ color: outcome.warn ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>{outcome.text}</p>}
          <SheetFoot>
            <div className="flex gap-3">
              <SecondaryButton onClick={close}>{forgeExitLabel(outcomeKind)}</SecondaryButton>
              <PrimaryButton
                fullWidth={false}
                disabled={saving || waiting || tooShort || painWhere}
                onClick={() => void save()}
              >
                {saving ? 'Opslaan…' : readOnly ? 'Afvinken' : 'Opslaan'}
              </PrimaryButton>
            </div>
          </SheetFoot>
        </div>
      )}
    </ForgeSheet>
  );
}
