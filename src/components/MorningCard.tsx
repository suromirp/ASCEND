import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { syncWatchActivities } from '../storage/externalActivities';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAppData } from '../state/AppDataContext';
import type { EnergyFeeling, LegFeeling, MorningCheckIn } from '../models/checkIn';
import { checkInFor, recentPainSpot } from '../engine/wellbeing';
import { LEGS, SOURCE_TEXT, isCompactAsk, legsChoicesShown, legsConfirmQuestion, morningCardView, morningConsequence, sleepFetchView } from '../engine/morningCard';
import { quietJudgeable } from '../engine/shortNight';
import { resolveLegEase } from '../engine/legEaseSettings';
import { NO_SLEEP_TEXT } from '../engine/wellnessCheck';
import { MORNING_RULE_QUESTION, TIRED_CHOICES, ruleWord } from '../engine/morningRule';
import { signalOn } from '../engine/signalSettings';
import { wantsMorningLink, withoutShortcut } from '../engine/shortcutAction';
import { todayISO } from '../utils/dates';
import { timeLimit, withTimeout } from '../utils/withTimeout';
import { Card, Eyebrow, SecondaryButton, Stat } from './ui';
import { TextButton } from './TextButton';
import { Icon } from './icons';
import { MorningCheckInSheet } from './MorningCheckInSheet';
import { ShortNightAsk } from './ShortNightAsk';
import { useMorningPrefill } from './useMorningPrefill';
import { markMorningAnswered } from './useMorningCardVisible';
import { useHeightMorph, useScrollToAdvice } from './motion';
import { effectiveTimeBudget } from '../engine/timeBudget';

// De ochtendvraag bovenaan Vandaag, boven de missiekaart (docs/beslissingen/2026-10-23-
// ochtendkaart-en-melding.md, docs/visie/Ochtendkaart vernieuwd.md). Drie standen:
// de vraag (voorstel als brede knop, de andere keuzes als pillen), het gevolg (één regel
// over wat je antwoord voor vandaag doet) en de ingeklapte rij met Wijzigen en
// Ongedaan maken. Het gevolg klapt na 6 seconden in, na 12 bij een voorstel. De kaart
// heeft zelf geen mint gloed en geen gevulde knop: de missiekaart houdt het ene accent.
// Met een pijnplek van de laatste 14 dagen opent elke tik het blad, want die plek wil
// een cijfer. De kaart blijft tot je hebt ingevuld, tot de middag of tot de eerste
// training van vandaag is gelogd.
// Met de instelling "Twee van drie" staat onder elk horlogegetal één woord van de ochtendregel
// (engine/morningRule.ts), afwijkend in amber. Wijken er twee af, dan vraagt de kaart of je moe
// bent, naast de keuzes; het antwoord wordt de energie van deze ochtend. Geen voorstel, geen planning.

const SAVE_LIMIT_MS = 8000;
// Opnieuw ophalen bij intervals.icu wacht niet langer dan dit.
const FETCH_LIMIT_MS = 15000;
const SAVE_FAILED = 'Opslaan lukte niet. Probeer het nog eens.';
const UNDO_FAILED = 'Ongedaan maken lukte niet. Probeer het nog eens.';
const FOLD_MS = 6000;
const FOLD_PROPOSAL_MS = 12000;

interface CardState {
  // Je hebt in dit bezoek antwoord gegeven of via het blad gewijzigd: dan staat het gevolg er.
  answered: boolean;
  folded: boolean;
}
type CardAction = { type: 'answered' } | { type: 'fold' } | { type: 'reset' };
function cardReducer(state: CardState, action: CardAction): CardState {
  if (action.type === 'answered') return { answered: true, folded: false };
  if (action.type === 'fold') return { ...state, folded: true };
  return { answered: false, folded: false };
}

// Een keuze als pil van minstens 44 px, die nooit breekt. `selected` voor een gekozen antwoord.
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
  // Je antwoord op "Ben je moe?" van de ochtendregel: de energie van deze ochtend.
  const [tired, setTired] = useState<EnergyFeeling | undefined>(undefined);
  // Nee op "Voelen je benen fris?": dan kies je zelf uit de woorden eronder.
  const [legsDenied, setLegsDenied] = useState(false);
  const [sheet, setSheet] = useState<{ legs?: LegFeeling } | null>(null);
  const [state, dispatch] = useReducer(cardReducer, { answered: false, folded: false });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  // Met een voorstel start de vraag compact (zie hieronder); Anders klapt de volle vraag open.
  const [opened, setOpened] = useState(false);
  const [undoError, setUndoError] = useState(false);
  const [held, setHeld] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [bodyHeight, setBodyHeight] = useState(0);
  const gevolgRef = useRef<HTMLDivElement>(null);
  const foldFrom = useRef(0);
  const scrollToAdvice = useScrollToAdvice();
  const { stats, heading, line } = morningCardView(reading, { sleepExpected: sleepOn, linked });
  const suggested = prefill.legs;
  const spot = recentPainSpot(today, sessionLogs, settings.morningCheckIns);
  const answered = checkInFor(today, settings.morningCheckIns);
  const fold = () => {
    foldFrom.current = gevolgRef.current?.getBoundingClientRect().height ?? 0;
    dispatch({ type: 'fold' });
  };
  const rememberHeight = () => { setBodyHeight(bodyRef.current?.parentElement?.getBoundingClientRect().height ?? 0); };

  // Eén tik: je benen, met energie en slaap van het horloge als die er zijn. De tik wacht
  // op het opslaan, met een grens in tijd; mislukt het, dan blijft de vraag staan.
  const answer = async (legs: LegFeeling) => {
    if (saving) return;
    if (spot) { setSheet({ legs }); return; }
    const others = (settings.morningCheckIns ?? []).filter((c) => c.date !== today);
    // Of je het voorstel van de benen bevestigde of zelf koos: telt voor je eigen beenindex (engine/legIndexLearning.ts).
    const legsFrom = suggested && legs === suggested.value ? 'voorstel' as const : 'zelf' as const;
    const entry: MorningCheckIn = { date: today, legs, legsFrom, energy: tired ?? prefill.energy?.value, sleep: prefill.sleep?.value, ...(prefill.sleep ? { sleepSuggested: true } : {}) };
    setSaving(true);
    setSaveError(false);
    rememberHeight();
    markMorningAnswered(today);
    try {
      await withTimeout(updateSettings({ morningCheckIns: [...others, entry].sort((a, b) => a.date.localeCompare(b.date)).slice(-60) }), SAVE_LIMIT_MS, 'Opslaan');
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
  // Ongedaan maken wacht op het opslaan, met dezelfde grens in tijd; mislukt het, dan blijft
  // je antwoord staan en zegt de kaart het.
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

  // Wat het antwoord voor vandaag doet: dezelfde regels als het blad en Vandaag.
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

  // Het gevolg klapt vanzelf in, niet zolang je vinger op de kaart ligt. De timer is geen animatie
  // en loopt dus in elke stand van Beweging.
  useEffect(() => {
    if (phase !== 'gevolg' || held) return;
    const id = window.setTimeout(() => fold(), hasProposal ? FOLD_PROPOSAL_MS : FOLD_MS);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, held, hasProposal]);

  // Geen slaap van het horloge, wel een horloge: die komt via Garmin Connect soms later bij intervals.icu.
  // De knop staat er ook als er die ochtend helemaal niets kwam (engine/morningCard.ts#sleepFetchView).
  const [attemptAt, setAttemptAt] = useState<string | undefined>(undefined);
  const { showButton: missingSleep, lastLooked } = sleepFetchView({ reading, linked, sleepOn, lookedAt: [...lookedAt, attemptAt], now: new Date() });
  // De stille weg naar "Niet goed gemeten": een tik op Slaap, bij een nacht waar de app niet naar vraagt.
  const quietNight = quietJudgeable(reading);
  const [askQuiet, setAskQuiet] = useState(false);
  const askingQuiet = askQuiet && !!quietNight;
  const [fetching, setFetching] = useState<'busy' | 'tried' | 'failed' | 'slow' | null>(null);
  // De tijdgrens van het ophalen: gewist als de ronde eerder klaar is (utils/withTimeout.ts#timeLimit) en als de kaart weggaat.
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
  // Een getal van de kaart; het Slaap-getal is een tik naar "Niet goed gemeten" als de app niet zelf vraagt.
  // Onder dat getal staat "Klopt dit?", of het woord van de ochtendregel met ", klopt dit?" erachter (alleen bij Slaap).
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
  // Opnieuw ophalen met de laatste poging eronder (I-89).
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

  // Ingeklapt: één rij met wat je koos en wat het doet, Wijzigen en Ongedaan maken altijd binnen één tik.
  if (phase === 'klein' && answered && consequence) {
    return (
      <>
        <HeightMorph key="klein" from={foldFrom.current}><Card className="mx-fold flex flex-col gap-0 py-2">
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

  // Direct na het antwoord: één regel gevolg, op de plek van de vraag.
  if (phase === 'gevolg' && consequence) {
    return (
      <>
        <HeightMorph key="gevolg" from={bodyHeight} innerRef={gevolgRef}><Card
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

  // Compact: met een voorstel van je beenindex is de vraag één rij met Klopt en Anders, zodat de
  // missiekaart op een klein scherm in beeld blijft. De ochtendregel, de vraag "Ben je moe?" en de
  // andere keuzes staan achter Anders. Zonder voorstel staat de volle vraag er meteen.
  // Zonder enig getal (de Garmin heeft nog niet gesynchroniseerd) blijft de compacte rij staan; alleen
  // een horloge dat wel iets gaf maar geen slaap, krijgt de volle vraag.
  const compact = !!suggested && !!suggestedText && isCompactAsk({ hasSuggestion: true, shortNight: !!reading?.night || askingQuiet, missingSleep: missingSleep && !!reading, opened });
  // Na Ja bij moe staat alleen de vraag over de benen; de andere keuzes komen pas na Nee (I-274, engine/morningCard.ts#legsChoicesShown).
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

// Laat de kaart vloeiend van de hoogte van de vorige stand naar zijn eigen hoogte lopen (useHeightMorph).
function HeightMorph({ from, innerRef, children }: { from: number; innerRef?: React.RefObject<HTMLDivElement | null>; children: React.ReactNode }) {
  const ref = useHeightMorph(from);
  return (
    <div ref={ref}>
      <div ref={innerRef}>{children}</div>
    </div>
  );
}

// Een tik op het Slaap-getal opent de vraag "Klopt dat?" bij een nacht waar de app zelf niet naar vraagt.
// Een tikvlak van minstens 44 px; zonder `on` blijft het gewoon het getal.
function SleepTap({ on, value, onTap, children }: { on: boolean; value: string; onTap: () => void; children: React.ReactNode }) {
  if (!on) return <>{children}</>;
  return (
    <button type="button" onClick={onTap} aria-label={`Slaap ${value}. Tik als dit niet goed gemeten is.`} className="-my-2 min-h-[44px] w-full py-2 text-left active:opacity-70">
      {children}
    </button>
  );
}

// Het woord van de ochtendregel onder een getal: afwijkend in amber, anders gedimd.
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

// De melding "Goedemorgen. Hoe voel je je?" opent Vandaag op `#/?actie=ochtend`
// (public/morning-notice-sw.js). Het adres wordt één keer gelezen en weggehaald, en
// het blad gaat open, ook als de kaart er niet (meer) staat. Is de ochtend al
// ingevuld, dan gebeurt er niets behalve het opruimen van het adres.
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
    // Alleen als het adres de actie bevat.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search]);

  return open ? <MorningCheckInSheet onClose={() => setOpen(false)} onSaved={() => markMorningAnswered(today)} /> : null;
}
