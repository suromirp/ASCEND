// "Je deed zwemmen. Hoe telt dit?" A sport without a role does not count yet, and the plan does not change until you
// answer. It is a question and not an overview, so it is not part of "Kaarten op Vandaag".

import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SPORTS_ROUTE } from '../../../pages/settings/sportsRoute';
import { useAppData } from '../../../state/AppDataContext';
import { getWatchState, onWatchChange, type WatchActivityState } from '../../../storage/integrations/externalActivities';
import { ASK_ADVICE, ASK_ROLES, adviceFelt, pendingSportLogs, pendingSports, sportQuestionLine, type SportLogQuestion, type SportQuestion } from '../../../engine/history/sportAsk';
import { parseSportHandling, resolveSportCounting } from '../../../engine/history/sportRole';
import { activityToDraft } from '../../../engine/integrations/activityImport/activityDraft';
import { durationLabel } from '../../../engine/integrations/activityImport/activityDescription';
import { sportDidLine } from '../../../engine/history/sportDidLine';
import { sportTemplate } from '../../../engine/history/sportTemplate';
import { FELT_LABEL, FELT_RPE, type FeltWord } from '../../../engine/planning/sessionLoad';
import { reportIfGone, saveLogThenChoice, thrownSaveNote } from '../../../state/logSave';
import { anySportDefinition, type SportRole } from '../../../data/sports';
import { todayISO } from '../../../utils/dates';
import { Icon } from '../../core/icons';
import { Pictogram } from '../../core/pictograms';
import { ChoiceList, Sheet, SheetButtons } from '../../settings/Sheet';
import { FeltChoice } from './FeltChoice';
import { autoCustomSports, customIdOf, customQuestionLine, customTemplate, FEEL_ADVICE, FEEL_LABEL, parseCustomSports, pendingCustomSports, type CustomFeel, type CustomQuestion, type CustomSport } from '../../../engine/history/customSport';

// The longest a save may take; after that there is a visible outcome.
const SAVE_TIMEOUT_MS = 8000;

export function SportAskLine() {
  const { settings, updateSettings, sessionLogs } = useAppData();
  const [state, setState] = useState<WatchActivityState | null>(null);
  const [open, setOpen] = useState<SportQuestion | SportLogQuestion | null>(null);
  const [openCustom, setOpenCustom] = useState<CustomQuestion | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () => void getWatchState().then((s) => alive && setState(s)).catch(() => undefined);
    load();
    const stop = onWatchChange(load);
    return () => {
      alive = false;
      stop();
    };
  }, []);

  // With "Vragen bij een nieuwe sport" off a new type counts at once, with the advised traits.
  const auto = useMemo(() => (state?.use.activities ? autoCustomSports(state.activities, settings) : []), [state, settings]);
  const autoKey = auto.map((c) => c.type).join('|');
  const added = useRef(new Set<string>());
  useEffect(() => {
    if (!autoKey || added.current.has(autoKey)) return;
    added.current.add(autoKey);
    const current = parseCustomSports(settings.customSports).value ?? [];
    void updateSettings({ customSports: [...current, ...auto.filter((c) => !current.some((k) => k.type === c.type))] });
  }, [autoKey, auto, settings.customSports, updateSettings]);

  // An activity from the watch goes first, then a training you filled in yourself, which also works without a watch.
  const logQuestion = useMemo(() => pendingSportLogs(sessionLogs, settings, todayISO())[0], [sessionLogs, settings]);
  const question: SportQuestion | SportLogQuestion | undefined = (state?.use.activities ? pendingSports(state.activities, settings, todayISO())[0] : undefined) ?? logQuestion;
  const custom = !question && state?.use.activities ? pendingCustomSports(state.activities, settings, todayISO())[0] : undefined;
  if (!question && !custom && !open && !openCustom) return null;
  const def = question ? anySportDefinition(question.sport) : undefined;
  return (
    <>
      {question && def && (
        <button
          type="button"
          onClick={() => setOpen(question)}
          className="flex min-h-[44px] w-full items-center gap-2 px-1 text-left text-sm active:opacity-70"
          style={{ color: 'var(--color-ink-dim)' }}
          data-sheet-from
        >
          {def.pictogram && <span style={{ color: def.colorToken }}><Pictogram name={def.pictogram} size={24} /></span>}
          <span className="min-w-0 flex-1">{sportQuestionLine(question)}</span>
          <span className="shrink-0"><Icon name="verder" size={16} /></span>
        </button>
      )}
      {custom && (
        <button
          type="button"
          onClick={() => setOpenCustom(custom)}
          className="flex min-h-[44px] w-full items-center gap-2 px-1 text-left text-sm active:opacity-70"
          style={{ color: 'var(--color-ink-dim)' }}
          data-sheet-from
        >
          <span className="min-w-0 flex-1">{customQuestionLine(custom)}</span>
          <span className="shrink-0"><Icon name="verder" size={16} /></span>
        </button>
      )}
      {open && <SportAskSheet question={open} onClose={() => setOpen(null)} />}
      {openCustom && <CustomSportAskSheet question={openCustom} onClose={() => setOpenCustom(null)} />}
    </>
  );
}

// Where you feel it most fills in the traits; then the question whether it counts.
function CustomSportAskSheet({ question, onClose }: { question: CustomQuestion; onClose: () => void }) {
  const { settings, updateSettings, logSession, reportStorageError } = useAppData();
  const alive = useAlive();
  // From the start of the closing the sheet no longer counts as visible, so an error goes to the notice at the top.
  const leaving = useRef(false);
  const counting = resolveSportCounting(settings.sportCounting);
  const [feel, setFeel] = useState<CustomFeel>(FEEL_ADVICE);
  const [role, setRole] = useState<'count' | 'off'>('count');
  const [felt, setFelt] = useState<FeltWord>('pittig');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  // When not everything was saved: failed, too slow (the log can still land), or only the choice is missing.
  const [error, setError] = useState<ReturnType<typeof thrownSaveNote> | null>(null);
  const askFelt = counting.askFelt && question.activity.rpe === undefined && role === 'count';
  const day = question.activity.start.slice(0, 10);

  async function save(close: () => void) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const sport: CustomSport = { id: customIdOf(question.type), label: question.label, type: question.type, feel, role };
      // First the log, then the choice: when the log fails nothing has changed and the question is still there.
      const input = role === 'count'
        ? {
            ...activityToDraft(question.activity, customTemplate(sport)),
            ...(askFelt ? { rpe: FELT_RPE[felt], ...(touched ? {} : { rpeAssumed: true as const }) } : {}),
            quiet: true,
          }
        : undefined;
      await saveLogThenChoice(logSession, input, () => {
        const current = parseCustomSports(settings.customSports).value ?? [];
        return updateSettings({ customSports: [...current.filter((c) => c.type !== sport.type), sport] });
      }, SAVE_TIMEOUT_MS, (err, late) => reportIfGone(!late && alive.current && !leaving.current, err, reportStorageError));
      close();
    } catch (err) {
      setError(thrownSaveNote(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet eyebrow="Sporten" title={question.label} line={`${sportDidLine('iets nieuws', day, todayISO(), durationLabel(question.activity.durationSec))} Hoe telt dit?`} onClose={onClose} onLeave={() => { leaving.current = true; }}>
      {(close) => (
        <>
          <p className="st-lab">Merk je dit vooral in je benen, in je armen en schouders, of in je hele lijf?</p>
          <ChoiceList<CustomFeel>
            label="Waar merk je het vooral?"
            options={(['legs', 'arms', 'whole'] as CustomFeel[]).map((f) => ({ value: f, label: FEEL_LABEL[f] }))}
            value={feel}
            advice={FEEL_ADVICE}
            onPick={setFeel}
          />
          <div style={{ marginTop: 16 }}>
            <ChoiceList<'count' | 'off'>
              label={`Hoe telt ${question.label.toLowerCase()}?`}
              options={(['count', 'off'] as const).map((r) => ({ value: r, label: ROLE_TEXT[r]!.label, note: ROLE_TEXT[r]!.note }))}
              value={role}
              advice="count"
              onPick={setRole}
            />
          </div>
          {askFelt && (
            <div style={{ marginTop: 16 }}>
              <FeltChoice
                value={felt}
                onPick={(w) => {
                  setFelt(w);
                  setTouched(true);
                }}
                note={touched ? 'Hoe zwaarder het voelde, hoe meer het meetelt voor je benen.' : `Gekozen: ${FELT_LABEL[felt].toLowerCase()}. Tik als het anders was.`}
              />
            </div>
          )}
          {error && <p className={error.kind === 'failed' ? 'st-hint warn' : 'st-hint'} style={{ marginLeft: 0 }} role="status">{error.text}</p>}
          <SheetButtons>
            <button type="button" className="st-btn" onClick={close}>Niet nu</button>
            <button type="button" className="st-btn gold" disabled={busy} onClick={() => void save(close)}>{busy ? 'Bezig…' : 'Opslaan'}</button>
          </SheetButtons>
        </>
      )}
    </Sheet>
  );
}

// Whether the sheet is still visible. A write error that comes when it is gone, or after the limit, goes to the notice
// at the top.
function useAlive() {
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  return alive;
}

const ROLE_TEXT: Partial<Record<SportRole, { label: string; note: string }>> = {
  fixed: { label: 'Vaste dag', note: 'Jij kiest de dag. De rest wordt eromheen gepland.' },
  count: { label: 'Telt mee als ik het doe', note: 'Je plant het zelf. Wat je doet telt mee in je benen en je week.' },
  off: { label: 'Negeren', note: 'Telt niet mee in je planning. Loggen kan wel.' },
};

function SportAskSheet({ question, onClose }: { question: SportQuestion | SportLogQuestion; onClose: () => void }) {
  const { settings, updateSettings, logSession, reportStorageError } = useAppData();
  const alive = useAlive();
  // From the start of the closing the sheet no longer counts as visible, so an error goes to the notice at the top.
  const leaving = useRef(false);
  const navigate = useNavigate();
  const def = anySportDefinition(question.sport);
  const counting = resolveSportCounting(settings.sportCounting);
  const [role, setRole] = useState<SportRole>(ASK_ADVICE);
  const [felt, setFelt] = useState<FeltWord>(adviceFelt(question.sport));
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  // When not everything was saved: failed, too slow (the log can still land), or only the choice is missing.
  const [error, setError] = useState<ReturnType<typeof thrownSaveNote> | null>(null);
  // Asks how heavy it was only when the watch gave no answer and you want the question. A log you filled in yourself
  // is already there, so then only the choice, and no second log.
  const activity = 'activity' in question ? question.activity : undefined;
  const askFelt = !!activity && counting.askFelt && activity.rpe === undefined && role === 'count';
  const day = activity ? activity.start.slice(0, 10) : (question as SportLogQuestion).log.completedDate;
  const minutes = activity ? undefined : (question as SportLogQuestion).log.durationMinutes;
  const length = activity ? durationLabel(activity.durationSec) : minutes && minutes > 0 ? durationLabel(minutes * 60) : '';

  async function save(close: () => void) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      // First the log, then the role: when the log fails nothing has changed and the question is still there.
      const input = role === 'count' && activity
        ? {
            ...activityToDraft(activity, sportTemplate(question.sport)),
            ...(askFelt ? { rpe: FELT_RPE[felt], ...(touched ? {} : { rpeAssumed: true as const }) } : {}),
            quiet: true,
          }
        : undefined;
      await saveLogThenChoice(logSession, input, () => {
        const current = parseSportHandling(settings.sportHandling).value ?? {};
        return updateSettings({ sportHandling: { ...current, [question.sport]: { role } } });
      }, SAVE_TIMEOUT_MS, (err, late) => reportIfGone(!late && alive.current && !leaving.current, err, reportStorageError));
      close();
    } catch (err) {
      setError(thrownSaveNote(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet eyebrow="Sporten" title={def.label} line={`${sportDidLine(def.label.toLowerCase(), day, todayISO(), length)} Hoe telt dit?`} onClose={onClose} onLeave={() => { leaving.current = true; }}>
      {(close) => (
        <>
          <ChoiceList<SportRole>
            label={`Hoe telt ${def.label.toLowerCase()}?`}
            options={ASK_ROLES.map((r) => ({ value: r, label: ROLE_TEXT[r]!.label, note: ROLE_TEXT[r]!.note }))}
            value={role}
            advice={ASK_ADVICE}
            onPick={setRole}
          />
          <p className="st-hint" style={{ marginLeft: 0 }}>Dit is nog niet te plannen. Een vaste dag of meetellen kan wel.</p>
          {askFelt && (
            <div style={{ marginTop: 16 }}>
              <FeltChoice
                value={felt}
                onPick={(w) => {
                  setFelt(w);
                  setTouched(true);
                }}
                note={touched ? 'Hoe zwaarder het voelde, hoe meer het meetelt voor je benen.' : `Gekozen: ${FELT_LABEL[felt].toLowerCase()}. Tik als het anders was.`}
              />
            </div>
          )}
          {activity && question.count > 1 && role === 'count' && (
            <p className="st-hint" style={{ marginLeft: 0 }}>{`De andere ${question.count - 1 === 1 ? 'activiteit' : `${question.count - 1} activiteiten`} van ${def.label.toLowerCase()} zie je daarna op Vandaag om op te slaan.`}</p>
          )}
          {error && <p className={error.kind === 'failed' ? 'st-hint warn' : 'st-hint'} style={{ marginLeft: 0 }} role="status">{error.text}</p>}
          <SheetButtons>
            <button type="button" className="st-btn" onClick={close}>Niet nu</button>
            {role === 'fixed' ? (
              <button type="button" className="st-btn gold" onClick={() => { close(); navigate(SPORTS_ROUTE, { state: { openSport: question.sport, fixed: true } }); }}>Kies je dagen</button>
            ) : (
              <button type="button" className="st-btn gold" disabled={busy} onClick={() => void save(close)}>{busy ? 'Bezig…' : 'Opslaan'}</button>
            )}
          </SheetButtons>
        </>
      )}
    </Sheet>
  );
}
