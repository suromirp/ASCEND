import { RouteProposalLine } from './RouteProposalLine';
import { useNavigate } from 'react-router-dom';
import { WeatherLine } from './WeatherLine';
import { GuideRow } from './GuideRow';
import { HillsNearbyLine } from './HillsNearbyLine';
import { ClothingAdvice } from './ClothingAdvice';
import { paceLine } from '../engine/racePaces';
import { judgmentOptions, pacesFromLogs } from '../engine/testJudgment';
import { showSpotsFor, spotsPageFor } from '../engine/trainingSpots';
import { placeHasRoute, placeIsOutdoor } from '../engine/trainingPlace';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLogForm } from './logForm/useLogForm';
import { blocksSave } from './logForm/manualLog';
import { asksDoneOn } from './logForm/formRules';
import { DetailsField, DoneOnRow, DurationField, FeelField, LegsField, ModalityFields, NotesField, OtherDoneField, PainField, RpeField } from './logForm/LogFormParts';
import { HowDidItGoSheet } from './HowDidItGoSheet';
import { closeClearsDraft, loggerShowsClose, saveOnLogger } from '../state/logSave';
import { briefingEntry } from '../engine/briefing';
import { NumberField } from './NumberField';
import type { SessionTemplate, SessionVariant } from '../models/training';
import type { Program } from '../models/program';
import { durationForVariant, availableVariants, resolveVariantDuration } from '../engine/substitutions';
import { useAppData } from '../state/AppDataContext';
import { useRacePaceSentence } from './ascend/useGapLines';
import { getModalities } from '../data/modalities';
import { useSheetClose } from '../utils/useSheetClose';
import { Portal } from './Portal';
import { Card, Eyebrow, InfoButton, PrimaryButton, SecondaryButton, Segmented, ZoneBar } from './ui';
import { CountdownTimer } from './CountdownTimer';
import { formatDateNL, weekdayShortNL } from '../utils/dates';
import { TrainingGuideSheet } from './TrainingGuideSheet';
import { WatchSheet } from './WatchSheet';
import { useWatchSheet } from './useWatchSheet';
import { useShortTestManual } from './useShortTestManual';
import { StopSignals } from './SessionHeader';
import { SkyBand } from './SkyBand';
import { CheckGlyph } from './vandaag/glyphs';
import { ZONE_SENTENCE } from './vandaag/zone';
import { IntervalProfile, KeyNumbers, ModalityChoice, MoreText, StepList, StretchRow } from './duur/DuurParts';
import { WatchStatusRow } from './WatchStatusRow';
import { buildSessionBrief } from '../engine/sessionBrief';
import { loweredAscentFor } from '../engine/ascentAsk';
import { useAscentAsks } from './useAscentAsks';
import { useForgeWords } from './useForgeWords';
import { effortWords } from '../engine/forgeWords';
import { guideDayLabel } from '../data/trainingGuide';
import { useTrainingGuide } from '../state/useTrainingGuide';
import { durationNeedsCheck, entryMinutes, longDurationText } from '../engine/inputLimits';
import { ForgeWorkout } from './forge/ForgeWorkout';
import { Icon } from './icons';
import { TextButton } from './TextButton';
import { fuelCardLines, fuelForTraining, fuelOn } from '../engine/fuelOnTheGo';

const REST_TIMER_SECONDS = 90;
// De rij naar de pagina Trainingsplekken (uit het oude Info-blad).
const SPOTS_ROW = 'Waar kun je dit doen?';

const VARIANT_LABEL: Record<SessionVariant, string> = { full: 'Volledig', short: 'Kort', minimum: 'Minimum', custom: 'Aangepast' };
type LoggerProps = Parameters<typeof GeneralLogger>[0];

// Een krachttraining opent het workoutscherm van Forge (components/forge/). Zelf invullen voor een
// training te voet (lopen en wandelen, engine/briefing.ts#briefingEntry) is het blad Hoe ging het?
// (spoor 5 van docs/visie/Ontwerp trainingsscherm minimaal.md); de uitleg vooraf staat in de Briefing.
// Al het andere (de rustdag, fietsen, de trap) houdt dit scherm.
export function ExerciseLogger(props: LoggerProps) {
  if (props.template.type === 'strength') return <ForgeWorkout {...props} />;
  if (briefingEntry(props.template) && !props.preview) return <HowDidItGoSheet {...props} />;
  return <GeneralLogger {...props} />;
}

function GeneralLogger({
  template,
  plannedSessionId,
  scheduledDate,
  program,
  initialVariant = 'full',
  startAtForm = false,
  preview = false,
  switcher,
  onClose,
}: {
  template: SessionTemplate;
  plannedSessionId?: string;
  scheduledDate?: string;
  program?: Program | null;
  initialVariant?: SessionVariant;
  // Vanuit "Gedaan" op Vandaag: meteen bij het formulier "hoe ging het".
  startAtForm?: boolean;
  // "Hoe je het doet" voor een training van een latere dag: alleen lezen. Het
  // formulier en Opslaan ontbreken, er komt geen concept, onderaan staat Sluiten.
  preview?: boolean;
  // Losse training: Welke training precies? (AdHocLogSheet.tsx#TrainingSwitch), boven Hoe ging het?.
  switcher?: ReactNode;
  onClose: () => void;
}) {
  const { logSession, reportStorageError, settings, strengthExternal, templates, plannedSessions, sessionLogs } = useAppData();
  const navigate = useNavigate();
  // Vanaf het begin van het sluiten leest niemand de zin onderaan nog (state/logSave.ts#saveOnLogger).
  const leavingRef = useRef(false);
  const { closing, requestClose: closeSheet } = useSheetClose(onClose, 200, undefined, () => { leavingRef.current = true; });
  const quickComplete = template.type === 'strength' && strengthExternal;
  // De toestand van het formulier en het concept (logForm/useLogForm.ts), gedeeld met het blad Hoe ging het?.
  const form = useLogForm({ template, plannedSessionId, scheduledDate, program, initialVariant, startAtForm, preview, quickComplete });
  const { today, plan, conditioningSteps, exercises, shape, values, reachedForm } = form;
  const { variant, setLogs, guidanceMode, modalityKey } = values;
  const selectedModality = shape.selectedModality;
  // Annuleren of terug gooit het concept weg; herladen niet. Zolang er opgeslagen wordt blijft het staan
  // (state/logSave.ts#closeClearsDraft): komt het antwoord later als nee, dan staat je invulling er nog.
  const savingRef = useRef(false);
  const requestClose = () => {
    if (closeClearsDraft(savingRef.current)) form.clearDraft();
    closeSheet();
  };
  // The planned session behind this screen: the line about the watch is about it.
  const plannedSession = plannedSessionId ? plannedSessions.find((p) => p.id === plannedSessionId) : undefined;
  // Eten onderweg (engine/fuelOnTheGo.ts): de minuten van de geplande sessie, zoals De avond ervoor ze
  // leest, en anders die van de gekozen versie.
  const fullMinutes = scheduledDate ? resolveVariantDuration(template, 'full', scheduledDate, program) : durationForVariant(template, 'full');
  const variantMinutes = scheduledDate ? resolveVariantDuration(template, variant, scheduledDate, program) : durationForVariant(template, variant);
  const fuel = fuelOn(settings) ? fuelForTraining(template, variant === 'full' ? plannedSession?.plannedMinutes ?? fullMinutes : variantMinutes) : undefined;
  // Boven de grens eerst "Klopt dit?" vragen, een keer.
  const [confirmLong, setConfirmLong] = useState(false);
  const [saving, setSaving] = useState(false);
  // De uitkomst van Opslaan als er (nog) geen log staat: het duurt lang, het lukte niet, of hij stond er al.
  const [saveNote, setSaveNote] = useState<{ text: string; warn: boolean } | null>(null);
  const [restTimerFor, setRestTimerFor] = useState<string | null>(null);
  const [openExercise, setOpenExercise] = useState<string | null>(null);
  const [otherOpen, setOtherOpen] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [showWatch, setShowWatch] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (startAtForm) formRef.current?.scrollIntoView({ block: 'start' });
  }, [startAtForm]);
  const hasModalities = shape.hasModalities;
  // Route voorstellen: alleen buiten en te voet (engine/trainingPlace.ts#placeHasRoute). Dit scherm is zelf al een blad, dus het paneel klapt op zijn plek open.
  const showRoute = settings.routeProposal !== false && placeHasRoute(template, guidanceMode === 'ascend_guided' ? modalityKey : undefined);

  // Na een late uitkomst bestaat dit scherm misschien niet meer: dan sluit het niets.
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  async function handleSave(confirmed = false) {
    // De ref, niet alleen de state: twee tikken in hetzelfde frame zien de state nog niet (Warden).
    if (preview || saving || savingRef.current || blocked) return;
    // Onder 1 minuut staat Opslaan uit (punt B); heel lang vraagt eerst "Klopt dit?". Een echte rustdag: 0 minuten.
    const input = form.buildInput();
    if (!confirmed && durationNeedsCheck(input.durationMinutes)) {
      setConfirmLong(true);
      return;
    }
    setConfirmLong(false);
    setSaveNote(null);
    setSaving(true);
    // De uitkomst via state/logSave.ts#saveOnLogger: het concept gaat alleen weg als het log er staat. Staat er geen
    // log, dan blijft het scherm open met alles wat je invulde, en zegt een zin onderaan waarom. Na de grens in tijd
    // loopt het opslaan nog: je ziet dat, en de knop blijft uit tot het klaar is, zodat een tweede tik nooit een
    // tweede log maakt. Links staat dan Sluiten; het concept blijft staan (closeClearsDraft).
    // Het concept zoals het nu bewaard staat: een laat ja wist het alleen als het intussen niet veranderde.
    const snapshot = form.draftSnapshot();
    await saveOnLogger(logSession, input, {
      loose: !plannedSessionId,
      mounted: () => alive.current,
      showing: () => !leavingRef.current,
      busy: (on) => { savingRef.current = on; if (alive.current) setSaving(on); },
      clearDraft: () => form.clearDraftIf(snapshot),
      report: reportStorageError,
      apply: ({ close, note }) => {
        if (close) return onClose();
        setSaveNote(note);
      },
    });
  }

  const forgeWords = useForgeWords();
  const ascentAsks = useAscentAsks();
  const loweredAscentM = loweredAscentFor(ascentAsks, plannedSessionId, scheduledDate ?? today, today);
  const brief = buildSessionBrief(template, scheduledDate ?? today, program, {
    modalityKey: guidanceMode === 'ascend_guided' ? modalityKey : undefined,
    templates,
    ...(loweredAscentM !== undefined ? { loweredAscentM } : {}),
  });
  const guide = useTrainingGuide(template.id);
  const trainingDate = scheduledDate ?? today;
  // Je tempo (tempo en intervallen): uit je laatste testloop, onder de stappen, tenzij de kerngetallen het al noemen.
  const paceRaw = paceLine(template.id, pacesFromLogs(sessionLogs, judgmentOptions(settings, templates)).paces);
  const myPace = paceRaw && !brief.facts.some((f) => /per km|\/km/.test(`${f.value} ${f.label}`)) ? paceRaw : undefined;
  // Moment 4 van het gat tot je doeltijd (engine/gapMoments.ts): het wedstrijdtempo op je verwachte tijd, vanaf het wedstrijdblok.
  const racePaceRaw = useRacePaceSentence(trainingDate);
  const racePace = paceRaw ? racePaceRaw : undefined;
  // Waar kun je dit doen? (de pagina Trainingsplekken): dezelfde voorwaarde als het oude Info-blad.
  // Buiten of niet: dezelfde regel als de Briefing. Zonder gekozen plek geldt buiten.
  const chosenPlace = guidanceMode === 'ascend_guided' ? modalityKey : undefined;
  const outdoor = placeIsOutdoor(template.id, chosenPlace);
  const showSpots = showSpotsFor(template, plan?.keyTag, chosenPlace);
  // Het blad Je horloge (engine/watchSheet.ts): de knop onderaan heet Horloge als het blad iets te tonen
  // heeft, anders Waarom deze training als er een gids is, anders Annuleren. Hetzelfde blad staat ook achter de i
  // in de lucht; knop, i en blad dragen één naam (Info-blad, rest, 14 november).
  const garmin = useShortTestManual(template, plannedSession) ?? plan?.garmin;
  const watchView = useWatchSheet({ template, garmin, session: plannedSession, hasZonesNote: !!guide?.garminNote });
  const restChosen = selectedModality?.environment === 'rest';
  // Onder 1 minuut is geen training: Opslaan uit, de zin staat onder het veld Duur (punt B).
  // Alleen waar het veld Duur te zien is: bij Afvinken (quickComplete) zou de knop anders uit staan zonder uitweg.
  // Pijn Ja zonder plek: Opslaan uit, de vraag Waar? staat bij de pijnvraag (I-243).
  const blocked = (reachedForm && !quickComplete && blocksSave(values, template)) || form.painWhereMissing;
  const weekday = weekdayShortNL(scheduledDate ?? today);
  const dateLabel = `${weekday.charAt(0).toUpperCase()}${weekday.slice(1).toLowerCase()} ${formatDateNL(scheduledDate ?? today)}`;
  // Eén doorlopend blok: geen profiel, wel de zone (zoals de missiekaart).
  const singleZone = conditioningSteps.length === 1 && !conditioningSteps[0].noTarget ? conditioningSteps[0].intensity : undefined;
  // Na de grens in tijd: het opslaan loopt nog (alleen dan staat er een zin terwijl de knop uit is).
  const slow = loggerShowsClose(saving, saveNote);
  const saveLabel = saving ? 'Opslaan…' : quickComplete ? 'Afvinken' : restChosen ? 'Rustdag afvinken' : 'Opslaan';

  function goToForm() {
    form.setReachedForm(true);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <Portal>
      <div
        className={`fixed inset-0 z-50 overflow-y-auto ${closing ? 'animate-fade-out' : 'animate-fade-in'}`}
        style={{ background: 'var(--color-bg)' }}
      >
      <div className="mx-auto max-w-md px-4 pb-32">
        <SkyBand variant="low" gear={false}>
          <div className="flex items-start gap-2">
            <button type="button" onClick={requestClose} aria-label="Terug" className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center" style={{ color: 'var(--color-ink-dim)' }}>
              <Icon name="terug" size={24} />
            </button>
            <div className="min-w-0 flex-1 pt-1">
              <Eyebrow>{brief.headline}</Eyebrow>
              <div className="flex items-start justify-between gap-2">
                <h1 className="font-display text-3xl leading-tight" style={{ color: 'var(--color-ink)' }}>{template.name}</h1>
                {guide && <div className="mt-2 shrink-0" data-sheet-from=""><InfoButton label="Waarom deze training" onClick={() => setShowInfo(true)} /></div>}
              </div>
              {brief.purpose && <MoreText text={brief.purpose} className="mt-1" color="var(--color-ink)" />}
              <p className="mt-1 text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{[dateLabel, brief.weekLabel].filter(Boolean).join(' · ')}</p>
              {preview && <p className="mt-1 text-xs" style={{ color: 'var(--color-ink-dim)' }}>Zo staat hij klaar. Afvinken kan op de dag zelf.</p>}
            </div>
          </div>
        </SkyBand>

        <Card className="mt-1 flex flex-col gap-5">
          {/* Bij één doorlopend blok zeggen de zonebalk en zijn zin het al: zone en praattest niet nog eens als pil. */}
          <KeyNumbers facts={singleZone && !restChosen ? brief.facts.filter((f) => !/^(zone \d|praten kan)/i.test(f.value)) : brief.facts} />
          {!restChosen && plan && conditioningSteps.length > 1 ? (
            <IntervalProfile plan={plan} />
          ) : !restChosen && singleZone ? (
            <div className="flex flex-col gap-3">
              <ZoneBar active={singleZone} label={`Zone ${singleZone}`} />
              <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>
                <span className="font-semibold" style={{ color: 'var(--color-progress)' }}>Zone {singleZone}.</span> {ZONE_SENTENCE[singleZone]}
              </p>
            </div>
          ) : null}
          {(brief.sportSwitch || brief.tomorrow) && (
            <div className="-mt-2 flex flex-col gap-1">
              {brief.sportSwitch && <p className="text-xs" style={{ color: 'var(--color-status)' }}>{brief.sportSwitch}</p>}
              {brief.tomorrow && <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{brief.tomorrow}</p>}
            </div>
          )}
          {/* Weer, heuvels en kleding (uit het oude Info-blad, 14 november): altijd hier, ook als Vandaag ze al
              noemt, want ze horen bij wat je aantrekt. Alleen buiten (trainingPlace.ts#placeIsOutdoor, zoals de
              Briefing); zonder weer (offline) staat er niets. */}
          {outdoor && (
            <div className="-mt-2 flex flex-col gap-1.5 empty:hidden">
              <WeatherLine template={template} date={trainingDate} />
              <HillsNearbyLine template={template} date={trainingDate} />
              <ClothingAdvice template={template} date={trainingDate} compact />
            </div>
          )}
        </Card>

        {!preview && availableVariants(template).length > 1 && !restChosen && (
          <div className="mt-4">
            <Segmented
              tall
              label="Versie"
              value={variant}
              onChange={form.selectVariant}
              options={availableVariants(template).map((v) => ({ value: v, label: VARIANT_LABEL[v] }))}
            />
          </div>
        )}

        {!restChosen && !quickComplete && plan && conditioningSteps.length > 0 && (
          <Card className="mt-4">
            <Eyebrow>Zo doe je het</Eyebrow>
            <div className="mt-1"><StepList plan={plan} /></div>
            {myPace && <p className="mt-3 text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{myPace}</p>}
            {racePace && <p className="mt-2 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{racePace}</p>}
          </Card>
        )}

        {/* Een training zonder opbouw in stappen (Trap af): de uitleg van het sjabloon, zin voor zin. */}
        {!restChosen && !plan && brief.howTo && brief.howTo.length > 0 && (
          <Card className="mt-4">
            <Eyebrow>Zo doe je het</Eyebrow>
            <ul className="mt-2 flex flex-col gap-1.5">
              {brief.howTo.map((line, i) => (
                <li key={`${i}-${line}`} className="flex gap-2 text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>
                  <span aria-hidden="true" style={{ color: 'var(--color-ink-dim)' }}>·</span>
                  <span>{effortWords(line, forgeWords)}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {hasModalities && guidanceMode === 'ascend_guided' && (getModalities(template.id)?.length ?? 0) > 1 && (
          <Card className="mt-4">
            <Eyebrow>{template.type === 'recovery' ? 'Wat doe je vandaag?' : 'Waar train je?'}</Eyebrow>
            <div className="mt-3">
              <ModalityChoice templateId={template.id} selectedKey={modalityKey} onSelect={form.choosePlace} enabledSports={settings.enabledSports} label={template.type === 'recovery' ? 'Wat doe je vandaag?' : 'Waar train je?'} />
            </div>
          </Card>
        )}

        {!restChosen && !quickComplete && (template.warmup?.length || template.cooldown?.length || showRoute) ? (
          <div className="mt-4 flex flex-col divide-y divide-[var(--color-card-border)] rounded-2xl border px-4" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-card)' }}>
            {template.warmup && template.warmup.length > 0 && (
              <StretchRow icon="rekken" title="Eerst opwarmen" line={`${template.warmup.length} oefeningen`} stretches={template.warmup} />
            )}
            {template.cooldown && template.cooldown.length > 0 && (
              <StretchRow icon="rekken" title="Daarna rekken" line={`${template.cooldown.length} oefeningen`} stretches={template.cooldown} />
            )}
            {showRoute && <RouteProposalLine template={template} date={scheduledDate ?? today} row place={guidanceMode === 'ascend_guided' ? (modalityKey ?? null) : null} />}
            {plannedSession && !preview && <WatchStatusRow session={plannedSession} template={template} onLeave={closeSheet} className="py-2" plain />}
          </div>
        ) : plannedSession && !preview ? (
          <WatchStatusRow session={plannedSession} template={template} onLeave={closeSheet} className="mt-4" />
        ) : null}

        {/* Waar kun je dit doen?: een pagina, met de rij van de uitleg (GuideRow). Eerst het trainingsscherm dicht
            (het concept blijft bewaard), dan de pagina. */}
        {showSpots && !quickComplete && (
          <div className="st-list mt-4">
            <GuideRow row={{ id: 'plekken', title: SPOTS_ROW, page: true }} prefix="training" onClick={() => { closeSheet(); navigate(spotsPageFor(template.id)); }} />
          </div>
        )}

        {!restChosen && !quickComplete && fuel && (
          <Card className="mt-4">
            <Eyebrow>Eten onderweg</Eyebrow>
            <div className="mt-2 flex flex-col gap-1">
              {fuelCardLines(fuel).map((line, i) => (
                <p key={line} className={i === 0 ? 'text-sm leading-relaxed' : 'text-xs leading-relaxed'} style={{ color: i === 0 ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}>{line}</p>
              ))}
            </div>
          </Card>
        )}

        {template.type === 'strength' && !restChosen && !quickComplete && !preview && (
          <Card className="mt-4">
            <div className="flex flex-col gap-2">
                <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Vul alleen in wat je wilt bijhouden.</p>
                {exercises.map((ex) => {
                  const timed = /\d\s*(s|sec)\b/i.test(ex.reps);
                  const open = openExercise === ex.id;
                  return (
                    <div key={ex.id} className="rounded-xl border px-3 py-2.5" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)' }}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm" style={{ color: 'var(--color-ink)' }}>{ex.exerciseName}</span>
                        <span className="shrink-0 text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{ex.sets} × {ex.reps.replace(/(\d)\s*s\b/i, '$1 sec')}</span>
                      </div>
                      {!timed && (
                        <div className="mt-1 flex gap-4">
                          <TextButton onClick={() => setOpenExercise(open ? null : ex.id)} aria-expanded={open} icon="omlaag" flipped={open}>
                            {open ? 'Sluiten' : 'Sets invullen'}
                          </TextButton>
                          <TextButton onClick={() => setRestTimerFor(ex.exerciseName)} aria-label={`Rusttimer voor ${ex.exerciseName}`} icon="timer">
                            Rusttimer
                          </TextButton>
                        </div>
                      )}
                      {open && !timed && (
                        <div className="mt-2 flex flex-col gap-2">
                          {(setLogs[ex.id] ?? []).map((set, i) => (
                            <div key={i} className="flex items-center gap-2">
                              <span className="w-6 text-xs" style={{ color: 'var(--color-ink-dim)' }}>{i + 1}</span>
                              <div className="w-24">
                                <NumberField value={set.weightKg} onChange={(v) => form.updateSet(ex.id, i, { weightKg: v })} decimals={2} unit="kg" compact />
                              </div>
                              <span className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>×</span>
                              <input
                                type="number"
                                inputMode="numeric"
                                aria-label={`Herhalingen set ${i + 1}`}
                                placeholder="herh."
                                value={set.reps || ''}
                                onChange={(e) => form.updateSet(ex.id, i, { reps: Number(e.target.value) || 0 })}
                                className="w-20 rounded-lg border px-2 py-1.5 text-sm"
                                style={{ background: 'var(--color-bg)', borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </Card>
        )}

        {brief.stopSignals.length > 0 && !restChosen && (
          <Card className="mt-4">
            <Eyebrow warn>Stop of schakel terug als</Eyebrow>
            <StopSignals signals={brief.stopSignals} />
          </Card>
        )}

        {!preview && (
        <>
        <div ref={formRef} className="scroll-mt-4" />
        <h2 className="mt-8 font-display text-2xl leading-tight" style={{ color: 'var(--color-ink)' }}>Hoe ging het?</h2>
        {switcher && <div className="mt-1">{switcher}</div>}

        {asksDoneOn(form, plannedSessionId) && (
          <div className="mt-3"><DoneOnRow form={form} scheduledDate={scheduledDate} /></div>
        )}

        {restChosen ? (
          <Card className="mt-4">
            <p className="text-sm" style={{ color: 'var(--color-ink)' }}>Een echte rustdag. Er valt niets in te vullen.</p>
          </Card>
        ) : (
        <Card className="mt-4 flex flex-col gap-4">
          <DurationField form={form} onChange={() => setConfirmLong(false)} />
          <DetailsField form={form} template={template} />
          <RpeField form={form} />
          <PainField form={form} template={template} />
          <LegsField form={form} template={template} />
          <FeelField form={form} template={template} />
          <ModalityFields form={form} />
          <OtherDoneField form={form} open={otherOpen} onToggle={() => setOtherOpen((o) => !o)} />
          <NotesField form={form} />
        </Card>
        )}
        </>
        )}
      </div>

      <div
        className="fixed inset-x-0 bottom-0 z-10 border-t"
        style={{ background: 'var(--color-surface)', borderColor: 'var(--color-card-border)' }}
      >
        {preview ? (
          <div className="mx-auto flex max-w-md gap-3 px-4 pt-3" style={{ paddingBottom: 'max(var(--rand-onder), 12px)' }}>
            {watchView.hasWatchSheet ? (
              <div className="flex flex-none" data-sheet-from=""><SecondaryButton onClick={() => setShowWatch(true)} className="min-w-[88px] flex-none px-4">Horloge</SecondaryButton></div>
            ) : guide ? (
              <SecondaryButton onClick={() => setShowInfo(true)} className="min-w-[88px] flex-none px-4">Waarom deze training</SecondaryButton>
            ) : null}
            <PrimaryButton onClick={requestClose}>Sluiten</PrimaryButton>
          </div>
        ) : confirmLong ? (
          <div className="mx-auto max-w-md px-4 pt-3" style={{ paddingBottom: 'max(var(--rand-onder), 12px)' }} role="alert">
            <p className="text-sm font-medium" style={{ color: 'var(--color-ink)' }}>Klopt dit?</p>
            <p className="mt-0.5 text-xs leading-snug" style={{ color: 'var(--color-warning)' }}>{longDurationText(entryMinutes(values.duration))}.</p>
            <div className="mt-3 flex gap-3">
              <SecondaryButton onClick={() => setConfirmLong(false)}>Aanpassen</SecondaryButton>
              <PrimaryButton fullWidth={false} onClick={() => void handleSave(true)} disabled={saving}>Ja, opslaan</PrimaryButton>
            </div>
          </div>
        ) : (
        <>
        {saveNote && (
          <p role="status" className="mx-auto max-w-md px-4 pt-3 text-xs leading-snug" style={{ color: saveNote.warn ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>{saveNote.text}</p>
        )}
        <div className="mx-auto flex max-w-md gap-3 px-4 pt-3" style={{ paddingBottom: 'max(var(--rand-onder), 12px)' }}>
          {slow ? (
            // Na de grens: de uitweg die de zin noemt. Het concept blijft staan (closeClearsDraft).
            <SecondaryButton onClick={requestClose} className="min-w-[112px] flex-none px-4">Sluiten</SecondaryButton>
          ) : watchView.hasWatchSheet ? (
            <div className="flex flex-none" data-sheet-from=""><SecondaryButton onClick={() => setShowWatch(true)} className="min-w-[88px] flex-none px-4">Horloge</SecondaryButton></div>
          ) : guide ? (
            // Verdelen (I-9): de hoofdknop houdt zijn regel, deze neemt de rest en mag op 360 px in twee regels.
            <SecondaryButton onClick={() => setShowInfo(true)} className="min-w-[88px] leading-tight">Waarom deze training</SecondaryButton>
          ) : (
            <SecondaryButton onClick={requestClose} className="min-w-[112px] flex-none px-4">Annuleren</SecondaryButton>
          )}
          <div className="flex min-w-max flex-1">
            {reachedForm || restChosen || quickComplete ? (
              <PrimaryButton onClick={() => void handleSave()} disabled={saving || blocked}>{saveLabel}</PrimaryButton>
            ) : (
              <PrimaryButton onClick={goToForm}>
                <span className="inline-flex items-center justify-center gap-2"><CheckGlyph size={18} />Gedaan, invullen</span>
              </PrimaryButton>
            )}
          </div>
        </div>
        </>
        )}
      </div>
      </div>

      {showInfo && guide && (
        <TrainingGuideSheet title={template.name} guide={guide} template={template} dateIso={scheduledDate ?? today} {...(plannedSessionId ? { plannedSessionId } : {})} dayLabel={guideDayLabel(template, scheduledDate ?? today)} onClose={() => setShowInfo(false)} />
      )}

      {showWatch && watchView.hasWatchSheet && (
        <WatchSheet
          view={watchView}
          template={template}
          session={plannedSession}
          garmin={garmin}
          dayLabel={guideDayLabel(template, scheduledDate ?? today)}
          onClose={() => setShowWatch(false)}
          // Naar een pagina: eerst het trainingsscherm dicht. Het concept blijft bewaard (geen clearDraft).
          onLeave={closeSheet}
        />
      )}

      {restTimerFor && (
        <CountdownTimer initialSeconds={REST_TIMER_SECONDS} label={`Rust, ${restTimerFor}`} onClose={() => setRestTimerFor(null)} />
      )}
    </Portal>
  );
}
