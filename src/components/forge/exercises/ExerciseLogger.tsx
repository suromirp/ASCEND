import { plural } from '../../../text/plural';
import { RouteProposalLine } from '../../route/RouteProposalLine';
import { useNavigate } from 'react-router-dom';
import { WeatherLine } from '../../weather/WeatherLine';
import { GuideRow } from '../../core/GuideRow';
import { HillsNearbyLine } from '../../route/HillsNearbyLine';
import { ClothingAdvice } from '../../weather/ClothingAdvice';
import { paceLine } from '../../../engine/running/racePaces';
import { judgmentOptions, pacesFromLogs } from '../../../engine/running/testJudgment';
import { showSpotsFor, spotsPageFor } from '../../../engine/route/trainingSpots';
import { placeHasRoute, placeIsOutdoor } from '../../../engine/route/trainingPlace';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLogForm } from '../../history/logForm/useLogForm';
import { blocksSave } from '../../history/logForm/manualLog';
import { asksDoneOn } from '../../history/logForm/formRules';
import { DetailsField, DoneOnRow, DurationField, FeelField, LegsField, ModalityFields, NotesField, OtherDoneField, PainField, RpeField } from '../../history/logForm/LogFormParts';
import { HowDidItGoSheet } from '../../history/HowDidItGoSheet';
import { closeClearsDraft, loggerShowsClose, saveOnLogger } from '../../../state/logSave';
import { briefingEntry } from '../../../engine/today/briefing/briefing';
import { NumberField } from '../../core/NumberField';
import type { SessionTemplate, SessionVariant } from '../../../models/training';
import type { Program } from '../../../models/program';
import { durationForVariant, availableVariants, resolveVariantDuration } from '../../../engine/planning/substitutions';
import { useAppData } from '../../../state/AppDataContext';
import { useRacePaceSentence } from '../../goals/ascend/useGapLines';
import { getModalities, flatChoice } from '../../../data/modalities';
import { useSheetClose } from '../../../utils/useSheetClose';
import { Portal } from '../../core/Portal';
import { Card, Eyebrow, InfoButton, PrimaryButton, SecondaryButton, Segmented, ZoneBar } from '../../core/ui';
import { CountdownTimer } from '../../core/CountdownTimer';
import { formatDateNL, weekdayShortNL } from '../../../utils/dates';
import { TrainingGuideSheet } from '../../today/TrainingGuideSheet';
import { WatchSheet } from '../../integrations/WatchSheet';
import { useWatchSheet } from '../../integrations/useWatchSheet';
import { useShortTestManual } from '../../running/useShortTestManual';
import { StopSignals } from '../../today/SessionHeader';
import { breakable } from '../../../utils/breakable';
import { SkyBand } from '../../core/SkyBand';
import { StatusStrip } from '../../core/StatusStrip';
import { CheckGlyph } from '../../today/yourDay/glyphs';
import { ZONE_SENTENCE } from '../../today/yourDay/zone';
import { IntervalProfile, KeyNumbers, ModalityChoice, MoreText, StepList, StretchRow } from '../../history/duration/DurationParts';
import { WatchStatusRow } from '../../integrations/WatchStatusRow';
import { buildSessionBrief, placePlan } from '../../../engine/today/sessionBrief';
import { climbLimit } from '../../../engine/running/flatVersion';
import { useAscentAsks } from '../../running/useAscentAsks';
import { useForgeWords } from '../session/useForgeWords';
import { effortWords } from '../../../engine/forge/session/forgeWords';
import { guideDayLabel } from '../../../data/trainingGuide';
import { useTrainingGuide } from '../../../state/useTrainingGuide';
import { durationNeedsCheck, entryMinutes, longDurationText } from '../../../engine/forge/session/inputLimits';
import { ForgeWorkout } from '../session/forgeWorkout/ForgeWorkout';
import { Icon } from '../../core/icons';
import { TextButton } from '../../core/TextButton';
import { fuelCardLines, fuelForTraining, fuelOn } from '../../../engine/running/fuelOnTheGo';

const REST_TIMER_SECONDS = 90;
const SPOTS_ROW = 'Waar kun je dit doen?';

const VARIANT_LABEL: Record<SessionVariant, string> = { full: 'Volledig', short: 'Kort', minimum: 'Minimum', custom: 'Aangepast' };
type LoggerProps = Parameters<typeof GeneralLogger>[0];

/**
 * Picks the screen: strength opens Forge, a training on foot opens "Hoe ging het?", and only the rest (rest day,
 * cycling, stairs) uses the logger below.
 */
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
  // From "Gedaan" on Vandaag: straight to the form.
  startAtForm?: boolean;
  // Strength only: Forge opens on "Verkorte versie".
  startShort?: boolean;
  // Read only, for a training of a later day: no form, no saving and no draft.
  preview?: boolean;
  // The choice which training it was, for a training without a plan; it stands above "Hoe ging het?".
  switcher?: ReactNode;
  onClose: () => void;
}) {
  const { logSession, reportStorageError, settings, strengthExternal, templates, plannedSessions, sessionLogs } = useAppData();
  const navigate = useNavigate();
  // Once closing starts, nobody reads the note at the bottom any more.
  const leavingRef = useRef(false);
  const { closing, requestClose: closeSheet } = useSheetClose(onClose, 200, undefined, () => { leavingRef.current = true; });
  const quickComplete = template.type === 'strength' && strengthExternal;
  const form = useLogForm({ template, plannedSessionId, scheduledDate, program, initialVariant, startAtForm, preview, quickComplete });
  const { today, exercises, shape, values, reachedForm } = form;
  const { variant, setLogs, guidanceMode, modalityKey } = values;
  // The steps in the words of the flat version; the other ways keep those of the training here.
  const flatWay = guidanceMode === 'ascend_guided' ? flatChoice(template.id, modalityKey) : undefined;
  const plan = form.plan && placePlan(form.plan, template.id, flatWay);
  const conditioningSteps = plan?.timeline.filter((s) => s.kind !== 'strength') ?? [];
  const selectedModality = shape.selectedModality;
  // Cancelling or going back drops the draft; a reload does not. While a save runs the draft stays, because the
  // answer can still be no.
  const savingRef = useRef(false);
  const requestClose = () => {
    if (closeClearsDraft(savingRef.current)) form.clearDraft();
    closeSheet();
  };
  const plannedSession = plannedSessionId ? plannedSessions.find((p) => p.id === plannedSessionId) : undefined;
  // The minutes of the planned session, as the evening before reads them, else those of the chosen version.
  const fullMinutes = scheduledDate ? resolveVariantDuration(template, 'full', scheduledDate, program) : durationForVariant(template, 'full');
  const variantMinutes = scheduledDate ? resolveVariantDuration(template, variant, scheduledDate, program) : durationForVariant(template, variant);
  const fuel = fuelOn(settings) ? fuelForTraining(template, variant === 'full' ? plannedSession?.plannedMinutes ?? fullMinutes : variantMinutes) : undefined;
  const [confirmLong, setConfirmLong] = useState(false);
  const [saving, setSaving] = useState(false);
  // The outcome of saving while there is no log yet: slow, failed, or it was already there.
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
  // This screen is a sheet itself, so the route panel opens in place.
  const showRoute = settings.routeProposal !== false && placeHasRoute(template, guidanceMode === 'ascend_guided' ? modalityKey : undefined);

  // A late outcome may arrive after this screen is gone; then it closes nothing.
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  async function handleSave(confirmed = false) {
    // The ref and not only the state: two taps in one frame do not see the state yet.
    if (preview || saving || savingRef.current || blocked) return;
    const input = form.buildInput();
    if (!confirmed && durationNeedsCheck(input.durationMinutes)) {
      setConfirmLong(true);
      return;
    }
    setConfirmLong(false);
    setSaveNote(null);
    setSaving(true);
    // The draft only goes away when the log is stored. After the time limit the save still runs, so the button stays
    // off and a second tap can never make a second log.
    // The snapshot is the draft as stored now: a late yes only clears it when it has not changed since.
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
  const loweredAscentM = climbLimit({ asks: ascentAsks, templateId: template.id, place: flatWay, sessionId: plannedSessionId, date: scheduledDate ?? today, today });
  const brief = buildSessionBrief(template, scheduledDate ?? today, program, {
    modalityKey: guidanceMode === 'ascend_guided' ? modalityKey : undefined,
    templates,
    ...(loweredAscentM !== undefined ? { loweredAscentM } : {}),
  });
  const guide = useTrainingGuide(template.id);
  const trainingDate = scheduledDate ?? today;
  // Hidden when the key numbers already name a pace.
  const paceRaw = paceLine(template.id, pacesFromLogs(sessionLogs, judgmentOptions(settings, templates)).paces);
  const myPace = paceRaw && !brief.facts.some((f) => /per km|\/km/.test(`${f.value} ${f.label}`)) ? paceRaw : undefined;
  const racePaceRaw = useRacePaceSentence(trainingDate);
  const racePace = paceRaw ? racePaceRaw : undefined;
  // Without a chosen place outside counts, the same rule as in the Briefing.
  const chosenPlace = guidanceMode === 'ascend_guided' ? modalityKey : undefined;
  const outdoor = placeIsOutdoor(template.id, chosenPlace);
  const showSpots = showSpotsFor(template, plan?.keyTag, chosenPlace);
  const garmin = useShortTestManual(template, plannedSession) ?? plan?.garmin;
  const watchView = useWatchSheet({ template, garmin, session: plannedSession, hasZonesNote: !!guide?.watchZones, place: flatWay });
  const restChosen = selectedModality?.environment === 'rest';
  // Not with "Afvinken": the duration field is not on screen there, so the button would be off without a way out.
  const blocked = (reachedForm && !quickComplete && blocksSave(values, template)) || form.painWhereMissing;
  const weekday = weekdayShortNL(scheduledDate ?? today);
  const dateLabel = `${weekday.charAt(0).toUpperCase()}${weekday.slice(1).toLowerCase()} ${formatDateNL(scheduledDate ?? today)}`;
  const singleZone = conditioningSteps.length === 1 && !conditioningSteps[0].noTarget && !conditioningSteps[0].byTalking ? conditioningSteps[0].intensity : undefined;
  // The save still runs after the time limit; only then a note shows while the button is off.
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
        data-bar-layer=""
      >
      <StatusStrip />
      <div className="mx-auto max-w-md px-4 pb-32">
        <SkyBand variant="low" gear={false}>
          <div className="flex items-start gap-2">
            <button type="button" onClick={requestClose} aria-label="Terug" className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center" style={{ color: 'var(--color-ink-dim)' }}>
              <Icon name="terug" size={24} />
            </button>
            <div className="min-w-0 flex-1 pt-1">
              <Eyebrow>{brief.headline}</Eyebrow>
              <div className="flex items-start justify-between gap-2">
                <h1 className="min-w-0 break-words font-display text-3xl leading-tight" style={{ color: 'var(--color-ink)' }}>{breakable(template.name)}</h1>
                {guide && <div className="mt-2 shrink-0" data-sheet-from=""><InfoButton label="Waarom deze training" onClick={() => setShowInfo(true)} /></div>}
              </div>
              {brief.purpose && <MoreText text={brief.purpose} className="mt-1" color="var(--color-ink)" />}
              <p className="mt-1 text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{[dateLabel, brief.weekLabel].filter(Boolean).join(' · ')}</p>
              {preview && <p className="mt-1 text-xs" style={{ color: 'var(--color-ink-dim)' }}>Zo staat hij klaar. Afvinken kan op de dag zelf.</p>}
            </div>
          </div>
        </SkyBand>

        <Card className="mt-1 flex flex-col gap-5">
          {/* The zone bar and its sentence already say the zone and the talk test. */}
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
          {/* Always here, also when Vandaag names them, because they decide what you wear. Without weather
              (offline) nothing shows. */}
          {outdoor && (
            <div className="-mt-2 flex flex-col gap-1.5 empty:hidden">
              <WeatherLine template={template} date={trainingDate} />
              {!flatWay && <HillsNearbyLine template={template} date={trainingDate} />}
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

        {/* A training without steps shows the lines of its template. */}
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
              <StretchRow icon="rekken" title="Eerst opwarmen" line={`${template.warmup.length} ${plural(template.warmup.length, 'oefening', 'oefeningen')}`} stretches={template.warmup} />
            )}
            {template.cooldown && template.cooldown.length > 0 && (
              <StretchRow icon="rekken" title="Daarna rekken" line={`${template.cooldown.length} ${plural(template.cooldown.length, 'oefening', 'oefeningen')}`} stretches={template.cooldown} />
            )}
            {showRoute && <RouteProposalLine template={template} date={scheduledDate ?? today} row place={guidanceMode === 'ascend_guided' ? (modalityKey ?? null) : null} />}
            {plannedSession && !preview && <WatchStatusRow session={plannedSession} template={template} onLeave={closeSheet} className="py-2" plain />}
          </div>
        ) : plannedSession && !preview ? (
          <WatchStatusRow session={plannedSession} template={template} onLeave={closeSheet} className="mt-4" />
        ) : null}

        {/* First the training screen closes (the draft stays), then the page opens. */}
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
          <div className="mx-auto flex max-w-md gap-3 px-4 pt-3" style={{ paddingBottom: 'max(var(--edge-bottom), 12px)' }}>
            {watchView.hasWatchSheet ? (
              <div className="flex flex-none" data-sheet-from=""><SecondaryButton onClick={() => setShowWatch(true)} className="min-w-[88px] flex-none px-4">Horloge</SecondaryButton></div>
            ) : guide ? (
              <SecondaryButton onClick={() => setShowInfo(true)} className="min-w-[88px] flex-none px-4">Waarom deze training</SecondaryButton>
            ) : null}
            <PrimaryButton onClick={requestClose}>Sluiten</PrimaryButton>
          </div>
        ) : confirmLong ? (
          <div className="mx-auto max-w-md px-4 pt-3" style={{ paddingBottom: 'max(var(--edge-bottom), 12px)' }} role="alert">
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
        <div className="mx-auto flex max-w-md gap-3 px-4 pt-3" style={{ paddingBottom: 'max(var(--edge-bottom), 12px)' }}>
          {slow ? (
            // The way out that the note names. The draft stays.
            <SecondaryButton onClick={requestClose} className="min-w-[112px] flex-none px-4">Sluiten</SecondaryButton>
          ) : watchView.hasWatchSheet ? (
            <div className="flex flex-none" data-sheet-from=""><SecondaryButton onClick={() => setShowWatch(true)} className="min-w-[88px] flex-none px-4">Horloge</SecondaryButton></div>
          ) : guide ? (
            // The main button keeps one line; this one takes the rest and may wrap at 360 px.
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
          // First the training screen closes. The draft stays, so no clearDraft here.
          onLeave={closeSheet}
        />
      )}

      {restTimerFor && (
        <CountdownTimer initialSeconds={REST_TIMER_SECONDS} label={`Rust, ${restTimerFor}`} onClose={() => setRestTimerFor(null)} />
      )}
    </Portal>
  );
}
