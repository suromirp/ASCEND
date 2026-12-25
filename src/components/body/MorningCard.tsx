import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { syncWatchActivities } from '../../storage/integrations/externalActivities';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAppData } from '../../state/AppDataContext';
import { MAX_MORNING_CHECK_INS, type EnergyFeeling, type LegFeeling, type MorningCheckIn } from '../../models/checkIn';
import { checkInFor, recentPainSpot } from '../../engine/body/wellbeing';
import { LEGS, SOURCE_TEXT, isCompactAsk, legsChoicesShown, legsConfirmQuestion, morningCardView, morningConsequence, sleepFetchView } from '../../engine/body/morningCard';
import { quietJudgeable } from '../../engine/body/shortNight';
import { resolveLegEase } from '../../engine/settings/legEaseSettings';
import { NO_SLEEP_TEXT } from '../../engine/body/wellnessCheck';
import { MORNING_RULE_QUESTION, TIRED_CHOICES, ruleWord } from '../../engine/body/morningRule';
import { signalOn } from '../../engine/settings/signalSettings';
import { wantsMorningLink, withoutShortcut } from '../../engine/core/shortcutAction';
import { todayISO } from '../../utils/dates';
import { useAppHold } from '../../utils/useAppHold';
import { timeLimit, withTimeout } from '../../utils/withTimeout';
import { Card, Eyebrow, SecondaryButton, Stat } from '../core/ui';
import { TextButton } from '../core/TextButton';
import { Icon } from '../core/icons';
import { MorningCheckInSheet } from './MorningCheckInSheet';
import { ShortNightAsk } from './ShortNightAsk';
import { useMorningPrefill } from './useMorningPrefill';
import { markMorningAnswered } from './useMorningCardVisible';
import { useHeightMorph, useScrollToAdvice } from '../core/motion';
import { effectiveTimeBudget } from '../../engine/week/timeBudget';

// Three states: the question, the consequence, and the folded row with Wijzigen and Ongedaan maken. The card has no
// mint glow and no filled button, because the mission card holds the one accent. With a recent pain spot every tap
// opens the sheet, because that spot needs a score. When two of the three watch numbers are off, the card asks
// whether you are tired; the answer becomes the energy of this morning and never a change of the planning.

const SAVE_LIMIT_MS = 8000;
const FETCH_LIMIT_MS = 15000;
const SAVE_FAILED = 'Opslaan lukte niet. Probeer het nog eens.';
const UNDO_FAILED = 'Ongedaan maken lukte niet. Probeer het nog eens.';
const FOLD_MS = 6000;
const FOLD_PROPOSAL_MS = 12000;

interface CardState {
  // Answered during this visit, on the card or through the sheet, so the consequence is shown.
  answered: boolean;
  folded: boolean;
}
type CardAction = { type: 'answered' } | { type: 'fold' } | { type: 'reset' };
function cardReducer(state: CardState, action: CardAction): CardState {
  if (action.type === 'answered') return { answered: true, folded: false };
  if (action.type === 'fold') return { ...state, folded: true };
  return { answered: false, folded: false };
}

// A choice as a pill of at least 44 px that never wraps.
function MorningChoice({ children, onClick, disabled, selected }: { children: string; onClick: () => void; disabled?: boolean; selected?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      className="min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-3.5 text-sm active:opacity-70 disabled:opacity-40"
      style={{
        border: `1px solid ${selected ? 'var(--color-action)' : 'var(--color-control-border)'}`,
        color: selected ? 'var(--color-action)' : 'var(--color-ink)',
        background: selected ? 'color-mix(in srgb, currentColor 8%, transparent)' : 'transparent',
      }}
    >
      {children}
    </button>
  );
}

export function MorningCard() {
  const today = todayISO();
  const { settings, updateSettings, sessionLogs, plannedSessions, templates, program, goalEngineConfig, answeredAdviceIds, injuryNotes } = useAppData();
  const { prefill, afterEffort, reading, rule: watchRule, linked, sleepOn, lookedAt } = useMorningPrefill(today);
  const rule = signalOn(settings, 'morningRule') ? watchRule : undefined;
  // The answer to "Ben je moe?": the energy of this morning.
  const [tired, setTired] = useState<EnergyFeeling | undefined>(undefined);
  // No to "Voelen je benen fris?": then you choose from the words below it.
  const [legsDenied, setLegsDenied] = useState(false);
  const [sheet, setSheet] = useState<{ legs?: LegFeeling } | null>(null);
  const [state, dispatch] = useReducer(cardReducer, { answered: false, folded: false });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  // With a suggestion the question starts compact; Anders opens the full question.
  const [opened, setOpened] = useState(false);
  const [undoError, setUndoError] = useState(false);
  const [held, setHeld] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [bodyHeight, setBodyHeight] = useState(0);
  const consequenceRef = useRef<HTMLDivElement>(null);
  const [foldFrom, setFoldFrom] = useState(0);
  const scrollToAdvice = useScrollToAdvice();
  const { stats, heading, line } = morningCardView(reading, { sleepExpected: sleepOn, linked });
  const suggested = prefill.legs;
  const spot = recentPainSpot(today, sessionLogs, settings.morningCheckIns);
  const answered = checkInFor(today, settings.morningCheckIns);
  // Tapped but not saved yet: that goes along with the answer about your legs.
  useAppHold(!answered && (tired !== undefined || legsDenied));
  const fold = () => {
    setFoldFrom(consequenceRef.current?.getBoundingClientRect().height ?? 0);
    dispatch({ type: 'fold' });
  };
  const rememberHeight = () => { setBodyHeight(bodyRef.current?.parentElement?.getBoundingClientRect().height ?? 0); };

  // One tap saves the legs, with energy and sleep from the watch when they exist. When saving fails or takes too
  // long, the question stays.
  const answer = async (legs: LegFeeling) => {
    if (saving) return;
    if (spot) { setSheet({ legs }); return; }
    const others = (settings.morningCheckIns ?? []).filter((c) => c.date !== today);
    // Whether the suggestion was confirmed or chosen by hand counts for your own leg index (legIndexLearning.ts).
    const legsFrom = suggested && legs === suggested.value ? 'voorstel' as const : 'zelf' as const;
    const entry: MorningCheckIn = { date: today, legs, legsFrom, energy: tired ?? prefill.energy?.value, sleep: prefill.sleep?.value, ...(prefill.sleep ? { sleepSuggested: true } : {}) };
    setSaving(true);
    setSaveError(false);
    rememberHeight();
    markMorningAnswered(today);
    try {
      await withTimeout(updateSettings({ morningCheckIns: [...others, entry].sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX_MORNING_CHECK_INS) }), SAVE_LIMIT_MS, 'Opslaan');
      dispatch({ type: 'answered' });
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  };
  const onSheetSaved = () => {
    rememberHeight();
    markMorningAnswered(today);
    dispatch({ type: 'answered' });
  };
  // When undo fails or takes too long, the answer stays and the card says so.
  const undo = async () => {
    if (saving) return;
    setSaving(true);
    setUndoError(false);
    try {
      await withTimeout(updateSettings({ morningCheckIns: (settings.morningCheckIns ?? []).filter((c) => c.date !== today) }), SAVE_LIMIT_MS, 'Ongedaan maken');
      setOpened(false);
      dispatch({ type: 'reset' });
    } catch {
      setUndoError(true);
    } finally {
      setSaving(false);
    }
  };

  // The same rules as the sheet and Vandaag.
  const consequence = useMemo(() => {
    if (!answered) return undefined;
    const inputs = {
      logs: sessionLogs, plannedSessions, templates, injuries: injuryNotes, program,
      dailyTimeBudget: effectiveTimeBudget(goalEngineConfig.availability, settings.restDay),
      sameDayPairingPreference: goalEngineConfig.strategy.sameDayPairingPreference,
      respondedIds: answeredAdviceIds, asOf: today, legEase: resolveLegEase({ legEase: settings.legEase }),
      checkIns: settings.morningCheckIns,
    };
    return morningConsequence(answered, { inputs, answeredAdviceIds });
  }, [answered, sessionLogs, plannedSessions, templates, injuryNotes, program, goalEngineConfig, settings.restDay, answeredAdviceIds, settings.legEase, settings.morningCheckIns, today]);

  const phase: 'vraag' | 'gevolg' | 'klein' = !answered ? 'vraag' : state.answered && !state.folded ? 'gevolg' : 'klein';
  const hasProposal = !!consequence?.adviceId;

  // The consequence folds by itself, but not while a finger is on the card. The timer is not an animation, so it runs
  // in every setting of Beweging.
  useEffect(() => {
    if (phase !== 'gevolg' || held) return;
    const id = window.setTimeout(() => fold(), hasProposal ? FOLD_PROPOSAL_MS : FOLD_MS);
    return () => window.clearTimeout(id);
  }, [phase, held, hasProposal]);

  // Sleep can reach intervals.icu later than the morning through Garmin Connect, so the button also shows when
  // nothing came in at all that morning.
  const [attemptAt, setAttemptAt] = useState<string | undefined>(undefined);
  const { showButton: missingSleep, lastLooked } = sleepFetchView({ reading, linked, sleepOn, lookedAt: [...lookedAt, attemptAt], now: new Date() });
  // The quiet way to "Niet goed gemeten": a tap on Slaap, for a night the app does not ask about.
  const quietNight = quietJudgeable(reading);
  const [askQuiet, setAskQuiet] = useState(false);
  const askingQuiet = askQuiet && !!quietNight;
  const [fetching, setFetching] = useState<'busy' | 'tried' | 'failed' | 'slow' | null>(null);
  // Cleared when the round finishes earlier (timeLimit) and when the card goes away.
  const stopFetchLimit = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => stopFetchLimit.current?.(), []);
  async function fetchAgain() {
    setFetching('busy');
    setAttemptAt(new Date().toISOString());
    stopFetchLimit.current?.();
    const limit = timeLimit(syncWatchActivities({ force: true }), FETCH_LIMIT_MS);
    stopFetchLimit.current = limit.cancel;
    try {
      const result = await limit.result;
      setFetching(result === 'slow' ? 'slow' : result.status === 'error' ? 'failed' : 'tried');
    } catch {
      setFetching('failed');
    }
  }
  const fetchNote = fetching === 'busy' ? 'Even kijken bij intervals.icu...' : fetching === 'tried' ? 'Nog geen slaap bij intervals.icu' : fetching === 'failed' ? 'Ophalen lukte niet. Probeer het straks nog eens.' : fetching === 'slow' ? 'Dit duurt te lang. Probeer het straks nog eens.' : '';
  const suggestedText = suggested ? LEGS.find(([k]) => k === suggested.value)?.[1] : undefined;
  // The Slaap number is a tap to "Niet goed gemeten" when the app does not ask by itself.
  const renderStat = (st: (typeof stats)[number], first: boolean) => {
    const word = st.from === 'horloge' ? ruleWord(rule, st.key) : undefined;
    const tap = !!quietNight && st.key === 'sleep' && st.from === 'horloge';
    return (
      <div key={st.label} className={`min-w-0 ${first ? '' : 'pl-4'}`} style={{ borderColor: 'var(--color-card-border)' }}>
        <SleepTap on={tap} value={`${st.value}${st.unit ?? ''}`} onTap={() => { rememberHeight(); setAskQuiet(true); }}>
          <Stat as="span" label={st.label} value={st.value} unit={st.unit} />
          {tap && <StatWord word={word ? { word: `${word.word}, klopt dit?`, off: word.off } : { word: 'Klopt dit?', off: false }} />}
        </SleepTap>
        {!tap && st.from === 'horloge' && <StatWord word={word} />}
      </div>
    );
  };
  const fetchRow = missingSleep && (
    <>
      <div className="-my-2 flex flex-wrap items-center gap-x-3">
        {stats.length > 0 && <span className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{NO_SLEEP_TEXT}</span>}
        <TextButton size="xs" disabled={fetching === 'busy'} onClick={() => void fetchAgain()}>Opnieuw ophalen</TextButton>
        {fetchNote && <span className="text-xs leading-snug" role="status" style={{ color: 'var(--color-ink-dim)' }}>{fetchNote}</span>}
      </div>
      {lastLooked && <p className="-mt-1.5 text-xs leading-snug tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{lastLooked}</p>}
    </>
  );
  const sheetEl = sheet && <MorningCheckInSheet initialLegs={sheet.legs} initialEnergy={tired} onClose={() => setSheet(null)} onSaved={onSheetSaved} />;

  // Wijzigen and Ongedaan maken stay within one tap.
  if (phase === 'klein' && answered && consequence) {
    return (
      <>
        <HeightMorph key="klein" from={foldFrom}><Card className="mx-fold flex flex-col gap-0 py-2">
          <div className="flex items-center gap-2" title={consequence.summary} aria-label={consequence.summary}>
            <span className="shrink-0" style={{ color: 'var(--color-progress)' }}><Icon name="vinkje" size={20} /></span>
            {hasProposal ? (
              <button
                type="button"
                onClick={() => consequence.adviceId && scrollToAdvice(consequence.adviceId)}
                className="min-h-[44px] min-w-0 flex-1 text-left active:opacity-70"
              >
                <span className="line-clamp-2 text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{consequence.summary}</span>
              </button>
            ) : (
              <p className="line-clamp-2 text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{consequence.summary}</p>
            )}
          </div>
          <div className="flex flex-nowrap items-center justify-end gap-x-3">
            <TextButton onClick={() => setSheet({})}>Wijzigen</TextButton>
            <TextButton tone="dim" disabled={saving} onClick={() => void undo()}>Ongedaan maken</TextButton>
          </div>
          {undoError && <p className="pb-1 text-xs leading-snug" role="alert" style={{ color: 'var(--color-warning)' }}>{UNDO_FAILED}</p>}
        </Card></HeightMorph>
        {sheetEl}
      </>
    );
  }

  if (phase === 'gevolg' && consequence) {
    return (
      <>
        <HeightMorph key="gevolg" from={bodyHeight} innerRef={consequenceRef}><Card
          className="flex flex-col gap-3"
          onPointerDown={() => setHeld(true)}
          onPointerUp={() => setHeld(false)}
          onPointerCancel={() => setHeld(false)}
          onPointerLeave={() => setHeld(false)}
          onClick={(e) => { if (!(e.target as HTMLElement).closest('button')) fold(); }}
        >
          <div className="mx-swap flex flex-col gap-3" role="status">
            <Header heading={undefined} />
            <div className="flex items-start gap-2">
              <span className="mx-check-draw mt-0.5 shrink-0" style={{ color: 'var(--color-progress)' }}><Icon name="vinkje" size={20} /></span>
              <p className="text-base leading-snug" style={{ color: 'var(--color-ink)' }}>{consequence.answer}</p>
            </div>
            {consequence.line && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{consequence.line}</p>}
            {consequence.detail && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{consequence.detail}</p>}
            {consequence.adviceId && (
              <div className="mt-1 flex">
                <SecondaryButton onClick={() => consequence.adviceId && scrollToAdvice(consequence.adviceId)}>Bekijk voorstel</SecondaryButton>
              </div>
            )}
            <div className="flex justify-end">
              <TextButton tone="dim" disabled={saving} onClick={() => void undo()}>Ongedaan maken</TextButton>
            </div>
            {undoError && <p className="text-xs leading-snug" role="alert" style={{ color: 'var(--color-warning)' }}>{UNDO_FAILED}</p>}
          </div>
        </Card></HeightMorph>
        {sheetEl}
      </>
    );
  }

  // With a suggestion the question is one row with Klopt and Anders, so that the mission card stays in view on a
  // small screen. Without any number (the watch has not synchronised yet) the compact row stays; only a watch that
  // gave something but no sleep gets the full question.
  const compact = !!suggested && !!suggestedText && isCompactAsk({ hasSuggestion: true, shortNight: !!reading?.night || askingQuiet, missingSleep: missingSleep && !!reading, opened });
  // After Ja to being tired only the question about the legs shows; the other choices come after Nee.
  const legsPending = !legsChoicesShown({ hasSuggestion: !!suggested && !!suggestedText, tired, legsDenied });
  const anyOff = stats.some((st) => st.from === 'horloge' && ruleWord(rule, st.key)?.off);
  if (compact) {
    return (
      <>
        <Card className="flex flex-col gap-1.5 py-3">
          <div ref={bodyRef} className="flex flex-col gap-1.5">
            <Header heading={heading} title="Hoe voelen je benen?" iconOnly note={anyOff && suggestedText ? `Beenindex: ${suggestedText.toLowerCase()}` : undefined} />
            {stats.length > 0 && (
              <div className="grid divide-x" style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))`, borderColor: 'var(--color-card-border)' }}>
                {stats.map((st, i) => (
                  renderStat(st, i === 0)
                ))}
              </div>
            )}
            {stats.length === 0 && missingSleep && line && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{line}</p>}
            {stats.length === 0 && fetchRow}
            <div className="flex items-center gap-2">
              <SecondaryButton className="flex min-w-0 flex-1 items-center justify-center gap-2" disabled={saving} onClick={() => void answer(suggested.value)}>
                <Icon name="vinkje" size={18} />
                Klopt: {suggestedText.toLowerCase()}
              </SecondaryButton>
              <MorningChoice disabled={saving} onClick={() => { rememberHeight(); setOpened(true); }}>{rule?.askTired ? 'Moe of anders' : 'Anders'}</MorningChoice>
            </div>
            {spot && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>Eerst nog één vraag over je {spot.area.toLowerCase()}.</p>}
            {saveError && <p className="text-xs leading-snug" role="alert" style={{ color: 'var(--color-warning)' }}>{SAVE_FAILED}</p>}
          </div>
        </Card>
        {sheetEl}
      </>
    );
  }

  return (
    <>
      <HeightMorph key="vol" from={opened || askingQuiet ? bodyHeight : 0}><Card className="flex flex-col gap-3">
        <div ref={bodyRef} className="flex flex-col gap-3">
          <Header heading={heading} />
          <p className="font-display text-xl leading-snug" style={{ color: 'var(--color-ink)' }}>Hoe voelen je benen?</p>
          {afterEffort && <p className="-mt-1 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{afterEffort.line}</p>}
          {(stats.length > 0 || line || linked) && (
            <div style={{ minHeight: linked && stats.length > 0 ? 48 : undefined }}>
              {stats.length > 0 ? (
                <div className="grid divide-x" style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))`, borderColor: 'var(--color-card-border)' }}>
                  {stats.map((st, i) => (
                    renderStat(st, i === 0)
                  ))}
                </div>
              ) : (
                line && <p className="text-xs leading-snug tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{line}</p>
              )}
            </div>
          )}
          {reading && (reading.night || askingQuiet) && <ShortNightAsk reading={reading} today={today} quiet onCancel={() => setAskQuiet(false)} />}
          {fetchRow}
          {rule?.askTired && (
            <div className="flex items-center gap-2">
              <p className="min-w-0 flex-1 text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{MORNING_RULE_QUESTION}</p>
              {TIRED_CHOICES.map(([k, text]) => (
                <MorningChoice key={k} selected={tired === k} disabled={saving} onClick={() => setTired(tired === k ? undefined : k)}>{text}</MorningChoice>
              ))}
            </div>
          )}
          {suggested && suggestedText && tired === 'moe' && !legsDenied && (
            <div className="flex items-center gap-2">
              <p className="min-w-0 flex-1 text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{legsConfirmQuestion(suggested.value)}</p>
              <MorningChoice disabled={saving} onClick={() => void answer(suggested.value)}>Ja</MorningChoice>
              <MorningChoice disabled={saving} onClick={() => setLegsDenied(true)}>Nee</MorningChoice>
            </div>
          )}
          {suggested && suggestedText && tired !== 'moe' && (
            <div>
              <SecondaryButton className="flex w-full min-h-[48px] items-center justify-center gap-2" disabled={saving} onClick={() => void answer(suggested.value)}>
                <Icon name="vinkje" size={18} />
                Klopt: {suggestedText.toLowerCase()}
              </SecondaryButton>
              <p className="mt-1.5 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>Voorstel {SOURCE_TEXT[suggested.from]}. Of kies zelf:</p>
              {spot && <p className="mt-1 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>Eerst nog één vraag over je {spot.area.toLowerCase()}.</p>}
            </div>
          )}
          {!legsPending && (
          <div>
            <div className="flex flex-wrap gap-2">
              {LEGS.filter(([k]) => k !== suggested?.value).map(([k, text]) => (
                <MorningChoice key={k} disabled={saving} onClick={() => void answer(k)}>{text}</MorningChoice>
              ))}
            </div>
            {!suggested && spot && <p className="mt-1.5 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>Eerst nog één vraag over je {spot.area.toLowerCase()}.</p>}
            {saveError && <p className="mt-2 text-xs leading-snug" role="alert" style={{ color: 'var(--color-warning)' }}>{SAVE_FAILED}</p>}
          </div>
          )}
        </div>
        <TextButton tone="dim" size="xs" className="-my-2 self-start" onClick={() => setSheet({})}>
          Energie, slaap of pijn invullen
        </TextButton>
      </Card></HeightMorph>
      {sheetEl}
    </>
  );
}

// Lets the card run smoothly from the height of the previous state to its own.
function HeightMorph({ from, innerRef, children }: { from: number; innerRef?: React.RefObject<HTMLDivElement | null>; children: React.ReactNode }) {
  const ref = useHeightMorph(from);
  return (
    <div ref={ref}>
      <div ref={innerRef}>{children}</div>
    </div>
  );
}

// A tap on the Slaap number opens "Klopt dat?" for a night the app does not ask about. At least 44 px high.
function SleepTap({ on, value, onTap, children }: { on: boolean; value: string; onTap: () => void; children: React.ReactNode }) {
  if (!on) return <>{children}</>;
  return (
    <button type="button" onClick={onTap} aria-label={`Slaap ${value}. Tik als dit niet goed gemeten is.`} className="-my-2 min-h-[44px] w-full py-2 text-left active:opacity-70">
      {children}
    </button>
  );
}

function StatWord({ word }: { word: { word: string; off: boolean } | undefined }) {
  if (!word) return null;
  return (
    <span className="mt-0.5 block truncate text-xs leading-4" style={{ color: word.off ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>
      {word.word}
    </span>
  );
}

function Header({ heading, title = 'Goedemorgen', iconOnly = false, note }: { heading: string | undefined; title?: string; iconOnly?: boolean; note?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
      <div className="flex items-center gap-2 whitespace-nowrap" style={{ color: 'var(--color-page)' }}>
        <Icon name="vandaag" size={20} />
        <Eyebrow>{title}</Eyebrow>
      </div>
      {heading && (
        <span className="inline-flex min-w-0 items-center gap-1 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
          <Icon name="horloge" size={14} />
          {iconOnly ? <span className={note ? 'min-w-0 whitespace-nowrap text-right' : 'sr-only'}>{note ?? heading}</span> : heading}
        </span>
      )}
    </div>
  );
}

/**
 * The notification opens Vandaag at `#/?actie=ochtend` (public/morning-notice-sw.js). The address is read once and
 * removed, and the sheet opens even when the card is not there. A morning that is already filled in opens nothing.
 */
export function MorningDeepLink() {
  const { settings } = useAppData();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const today = todayISO();
  const filled = !!checkInFor(today, settings.morningCheckIns);

  useEffect(() => {
    if (!wantsMorningLink(location.search)) return;
    navigate({ pathname: location.pathname, search: withoutShortcut(location.search) }, { replace: true });
    if (!filled) setOpen(true);
    // Only when the address holds the action.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search]);

  return open ? <MorningCheckInSheet onClose={() => setOpen(false)} onSaved={() => markMorningAnswered(today)} /> : null;
}
