import type { AllowedPair } from '../../engine/week/allowedPair';
import type { PlaceReason } from '../../engine/route/placeReason';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TextButton } from '../core/TextButton';
import type { PlannedSession, SessionLog, SessionTemplate, SessionVariant, SubjectiveFeel } from '../../models/training';
import type { Program } from '../../models/program';
import { loggedMinutes } from '../../engine/history/sessionStatus';
import { availableVariants, resolveEffectiveFullDuration, resolveVariantDuration, weeklyProgressionNote } from '../../engine/planning/substitutions';
import { guideDayLabel } from '../../data/trainingGuide';
import { useTrainingGuide } from '../../state/useTrainingGuide';
import { TrainingGuideSheet } from './TrainingGuideSheet';
import { KindGroups } from './KindGroups';
import { ExerciseLogger } from '../forge/exercises/ExerciseLogger';
import { TrainingBriefing } from './briefing/TrainingBriefing';
import { HowDidItGoSheet } from '../history/HowDidItGoSheet';
import { BRIEFING_TEXT } from '../../engine/today/briefing/briefingText';
import { briefingEntry, doTodayOpens, entryAction, missionButton } from '../../engine/today/briefing/briefing';
import { briefingRowLine } from '../../engine/today/briefing/briefingRows';
import { useBriefingView } from './useBriefingView';
import { useWatchLink } from '../integrations/useWatchLink';
import { useTrainingPlaces } from '../route/useTrainingPlaces';
import { WatchSheet } from '../integrations/WatchSheet';
import { useWatchSheet } from '../integrations/useWatchSheet';
import { useShortTestManual } from '../running/useShortTestManual';
import { WATCH_SHEET_TEXT } from '../../engine/integrations/watchSheet';
import { buildWorkoutPlan } from '../../engine/forge/session/workoutPlan';
import { useSheetClose } from '../../utils/useSheetClose';
import { saveOnCard, type ShownSaveNote } from '../../state/logSave';
import { PrimaryButton, SecondaryButton, InfoButton } from '../core/ui';
import { Icon } from '../core/icons';
import { SheetHeader } from '../core/SheetHeader';
import { useAppData } from '../../state/AppDataContext';
import { weekText } from '../../text/week';
import { isPlainWalk, isSportEnabled, sessionKindLabel, templateSport } from '../../engine/history/sports';
import { getModalities, isCyclingModality } from '../../data/modalities';
import { addDays, weekdayLongNL, weekdayShortNL, formatDateNL, todayISO } from '../../utils/dates';
import { MoveSuggestions } from '../week/MoveSuggestions';
import { useStaysBehind } from '../week/useStaysBehind';
import { doneText } from '../../text/doneScreen';
import { SheetFrame } from '../core/SheetFrame';
import { StrengthDoneElsewhere, type StrengthDoneExtra } from '../forge/session/StrengthDoneElsewhere';
import { ComesBackRows } from './ComesBackRows';
import { WarmupRow } from '../forge/session/WarmupRow';
import { WatchStatusRow } from '../integrations/WatchStatusRow';
import { ChoiceStrip } from '../core/ChoiceStrip';
import { SheetRow, SheetRows } from '../core/SheetRows';
import { isLegHeavyTemplate } from '../../engine/planning/scheduler';
import { REST_DAY_COPY } from '../../data/restDayCopy';
import type { MoveSuggestion } from '../../engine/week/moveSuggestions';
import type { SwapOption } from '../../engine/week/weekSwap';
import type { KindChoiceGroup } from '../../engine/week/kindChoice';
import { macroFactorLine, pendingMacroFactorWorkout, quietLapsed, quietSheetActions, sessionSheetActions, strengthDoneDuration, type DoneKind, type MacroFactorSource, type SheetAction } from '../../engine/history/sessionActions';
import { backOnPlanCheck, quietWhileIll } from '../../engine/history/skipReason';
import { useSkipReason } from '../history/useSkipReason';
import { workoutToDraft } from '../../engine/integrations/macrofactorLink';
import { allProfiles } from '../../engine/forge/exercises/machineWeights';
import { getMacroFactorState, getMapping } from '../../storage/integrations/macrofactor';

const SETS_FROM_MACROFACTOR = 'Je sets komen vanzelf uit MacroFactor';
const VARIANT_LABEL: Record<SessionVariant, string> = { full: 'Volledig', short: 'Kort', minimum: 'Minimum', custom: 'Eigen' };

function dayLabel(iso: string, today: string): string {
  if (iso === today) return 'Vandaag';
  if (iso === addDays(today, 1)) return `Morgen, ${weekdayLongNL(iso)}`;
  if (iso === addDays(today, -1)) return `Gisteren, ${weekdayLongNL(iso)}`;
  return `${weekdayShortNL(iso)} ${formatDateNL(iso)}`;
}

export function SessionActionSheet({
  session,
  template,
  allowedPair,
  program,
  quickComplete = false,
  completedLog,
  onStart,
  onLog,
  onMove,
  onSkip,
  onUndo,
  onClose,
  suggestions = [],
  onPickSuggestion,
  onDoneAsPlanned,
  onBackOnPlan,
  onOpenLog,
  startStep,
  openBriefing = false,
  catchUp = false,
  caughtUpOn,
  placeReason,
  swapOptions = [],
  onSwap,
  kindOptions,
  onKind,
  kindAsk,
  onKindBack,
  mergeRow,
  topUpRow,
}: {
  session: PlannedSession;
  template: SessionTemplate;
  // The second of an allowed pair (an easy run and leg strength on one day): the fact and the reason.
  allowedPair?: AllowedPair;
  program: Program | null;
  quickComplete?: boolean;
  completedLog?: SessionLog;
  // The training screen; for strength kept in MacroFactor it saves the log at once.
  onStart: (variant: SessionVariant, feel?: SubjectiveFeel, durationMinutes?: number, extra?: StrengthDoneExtra) => void;
  // "Gedaan" for anything but strength: the training screen opened at its form. When absent, `onStart` is used.
  onLog?: (variant: SessionVariant) => void;
  onMove: (date: string) => void;
  onSkip: () => void;
  onUndo?: () => void;
  onClose: () => void;
  suggestions?: MoveSuggestion[];
  onPickSuggestion?: (suggestion: MoveSuggestion) => void;
  // One tap with the plan's own minutes, for a light recovery day.
  onDoneAsPlanned?: () => void;
  // "Toch doen": a skipped training back on its own day, only from today on.
  onBackOnPlan?: () => void;
  onOpenLog?: () => void;
  // A tap on the drag handle in Week opens the sheet at "Verplaatsen" at once.
  startStep?: 'move';
  // Back from a page that was opened from the Briefing: the sheet opens with the Briefing on top.
  openBriefing?: boolean;
  // A missed training that moves to later: the same choice of day, but only today or later.
  catchUp?: boolean;
  // The old row of a catch-up ("ingehaald op za 31"): only that fact and no actions, so that it is not planned or
  // logged twice.
  caughtUpOn?: string;
  // Why the training is on this day.
  placeReason?: PlaceReason;
  // The other trainings of this week that this one can swap days with.
  swapOptions?: SwapOption[];
  onSwap?: (otherId: string) => void;
  // "Andere soort", in two groups. `plannedName` is what the plan had, for the row that goes back to it. Without
  // choices there is no row.
  kindOptions?: { groups: KindChoiceGroup[]; plannedName?: string };
  onKind?: (templateId: string) => void;
  // What clashes with the new kind; empty goes ahead at once.
  kindAsk?: (templateId: string) => string[];
  onKindBack?: () => void;
  // A missed strength training that can be merged with another one of this week. The row only opens the proposal and
  // changes nothing itself.
  mergeRow?: { sub: string; onPick: () => void };
  // A missed strength training whose sets can still be added later this week. The row only opens the proposal and
  // changes nothing itself.
  topUpRow?: { sub: string; onPick: () => void };
}) {
  const [confirmingUndo, setConfirmingUndo] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  // "Hoe je het doet" for a day still to come: the training screen of that day, read only.
  const [showPreview, setShowPreview] = useState(false);
  // For a training outside on foot the Briefing takes the place of "Hoe je het doet".
  const [showBriefing, setShowBriefing] = useState(openBriefing);
  // "Zelf invullen" from the Briefing: the form opens on top of it.
  const [showManual, setShowManual] = useState(false);
  const [step, setStep] = useState<'main' | 'done' | 'move' | 'swap' | 'kind'>(startStep ?? 'main');
  // Another kind that clashes: the choice and the plain sentences, with "Liever niet" as the main button.
  const [kindAsking, setKindAsking] = useState<{ templateId: string; name: string; asks: string[] } | null>(null);
  const [whyOpen, setWhyOpen] = useState(false);
  // The "Gedaan" step for a training of a later day that is done today.
  const [doneToday, setDoneToday] = useState(false);
  const variants = availableVariants(template);
  const [variant, setVariant] = useState<SessionVariant>('full');
  // With the fixed length of the row, also when it is skipped.
  const fullDuration = resolveEffectiveFullDuration(template, session.scheduledDate, program, session.plannedMinutes);
  const minutes = variant === 'full' ? fullDuration : resolveVariantDuration(template, variant, session.scheduledDate, program);
  const note = weeklyProgressionNote(template, session.scheduledDate, program);
  // Only where a ride is a real alternative (the training lists a bike modality). Hill intervals and long hikes leave
  // it out on purpose: their point is time and climbing on foot.
  const { settings, sessionLogs, logSession, reportStorageError, refresh } = useAppData();
  const reasonOf = useSkipReason();
  const restMode = settings.restDayMode ?? 'rest';
  const bikeOption = isSportEnabled('cycling', settings.enabledSports) && templateSport(template) !== 'cycling'
    && (getModalities(template.id) ?? []).some((m) => isCyclingModality(m.key));
  const guide = useTrainingGuide(template.id);
  // From the moment the sheet starts to close nobody reads its sentence any more.
  const leavingRef = useRef(false);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const { closing, requestClose, sheetRef } = useSheetClose(onClose, 200, undefined, () => { leavingRef.current = true; });
  // Only a training still to come, and only when the sheet has something for it.
  const [showWatch, setShowWatch] = useState(false);
  const shortManual = useShortTestManual(template, session);
  const garmin = shortManual ?? buildWorkoutPlan(template, session.scheduledDate, program)?.garmin;
  const watchView = useWatchSheet({ template, garmin, session, hasZonesNote: !!guide?.watchZones });
  const navigate = useNavigate();
  const today = todayISO();
  const skipped = session.status === 'skipped';
  const staysBehind = useStaysBehind(session);
  // One line under the heading, never behind a tap. The old row of a catch-up already says where the training is now.
  const reason = caughtUpOn || completedLog ? undefined : reasonOf(session, template);
  // "Toch doen" while ill: with fever or a stomach bug not at all; with a cold, or while building up, something hard
  // asks first. There is no mint main button as long as the illness lasts.
  const backCheck = skipped ? backOnPlanCheck({ session, template, today, illness: settings.illnessEpisodes, leave: settings.leavePeriods }) : { kind: 'ok' as const };
  const [askingBack, setAskingBack] = useState(false);
  const canComeBack = skipped && !!onBackOnPlan && session.scheduledDate >= today && backCheck.kind !== 'refuse';
  const quiet = (skipped && quietWhileIll({ reason, check: backCheck, today, illness: settings.illnessEpisodes }))
    || quietLapsed({ reasonWord: reason?.word, scheduledDate: session.scheduledDate, today, logged: !!completedLog });
  const kind: DoneKind = quickComplete ? 'quick' : template.type === 'strength' ? 'inApp' : 'log';

  // A MacroFactor workout of this training on its day that is not saved yet replaces "Gedaan" with saving it.
  // Otherwise its minutes are what the "Gedaan" step proposes.
  const [macroFactor, setMacroFactor] = useState<MacroFactorSource>();
  const [saving, setSaving] = useState(false);
  // The outcome of saving when there is no log (yet); only a failure is amber.
  const [saveNote, setSaveNote] = useState<ShownSaveNote>();
  const lateOutstanding = useRef(new Set<string>());
  useEffect(() => {
    if (!quickComplete || completedLog) return;
    let live = true;
    void Promise.all([getMacroFactorState(), getMapping()])
      .then(([state, mapping]) => { if (live) setMacroFactor({ workouts: state.workouts, mapping, dismissed: state.dismissed }); })
      .catch(() => { /* without the file: the plan's minutes */ });
    return () => { live = false; };
  }, [quickComplete, completedLog]);
  const waiting = quickComplete && !completedLog ? pendingMacroFactorWorkout(session.scheduledDate, template.id, macroFactor, sessionLogs) : undefined;
  // The same rule as on Vandaag: when the watch ticks off, the Briefing is the main button on the day itself and
  // "Gedaan" becomes the row "Zelf invullen".
  const places = useTrainingPlaces();
  const briefingView = useBriefingView({ template, session, date: session.scheduledDate, program, storedPlace: places?.[session.id] });
  const { watchLink, watchSource } = useWatchLink();
  const watchTicks = missionButton({ template, session, logs: sessionLogs, watchLink, watchSource }) === 'briefing';
  const planned = sessionSheetActions({ date: session.scheduledDate, today, skipped, canComeBack, kind, workoutWaiting: !!waiting, canSwap: !!onSwap && swapOptions.length > 0, canKind: !!onKind && !!kindOptions && (kindOptions.groups.length > 0 || !!kindOptions.plannedName), briefing: briefingEntry(template), watchTicks });
  // For a training on foot "Hoe je het doet" does not exist, not even on a past day: that row opens the Briefing. The
  // choices and their order stay those of `sessionSheetActions`.
  const entered = { main: entryAction(planned.main, template), rows: planned.rows.map((a) => entryAction(a, template)) };
  const actions: { main?: SheetAction; rows: SheetAction[] } = quiet ? quietSheetActions(entered) : entered;
  const duration = strengthDoneDuration({ scheduledDate: doneToday ? today : session.scheduledDate }, template, fullDuration, macroFactor, sessionLogs);

  const info = guide ? <InfoButton onClick={() => setShowGuide(true)} label="Waarom deze training" /> : undefined;
  const guideSheet = showGuide && guide
    ? <TrainingGuideSheet title={template.name} guide={guide} template={template} dateIso={session.scheduledDate} plannedSessionId={session.id} dayLabel={guideDayLabel(template, session.scheduledDate)} onClose={() => setShowGuide(false)} />
    : null;
  const eyebrow = dayLabel(session.scheduledDate, today);

  const result = briefingView?.heart.result;
  if (completedLog) {
    return (
      <SheetFrame closing={closing} sheetRef={sheetRef} onClose={requestClose} label={template.name} head={<SheetHeader
          eyebrow={eyebrow}
          title={template.name}
          info={info}
          onClose={requestClose}
          facts={(
            <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--color-success-text)' }}>
              <Icon name="gedaan" size={16} />{macroFactorLine(completedLog) ?? (loggedMinutes(completedLog) !== undefined ? `Gedaan · ${loggedMinutes(completedLog)} min` : 'Gedaan')}
            </span>
          )}
        />}>
        {guideSheet}
        {(onOpenLog || result) && (
          <div className="mt-4">
            <SheetRows>
              {/* Only when the log has time per heart rate zone. */}
              {result && <SheetRow title={BRIEFING_TEXT.resultRow} sub={result.line} onClick={() => setShowBriefing(true)} />}
              {onOpenLog && <SheetRow title="Training bekijken" sub={doneText.openSub} onClick={onOpenLog} />}
            </SheetRows>
          </div>
        )}
        {showBriefing && result && (
          <TrainingBriefing template={template} session={session} date={session.scheduledDate} program={program} onClose={() => setShowBriefing(false)} onLeave={requestClose} origin="sheet" />
        )}
        <div className="mt-6">
          {!confirmingUndo ? (
            <SecondaryButton onClick={() => setConfirmingUndo(true)} className="w-full">Ongedaan maken</SecondaryButton>
          ) : (
            <div className="flex gap-3">
              <SecondaryButton onClick={() => setConfirmingUndo(false)}>Annuleren</SecondaryButton>
              <PrimaryButton onClick={onUndo} fullWidth={false}>Bevestigen</PrimaryButton>
            </div>
          )}
        </div>
      </SheetFrame>
    );
  }

  const placeRow = placeReason && (
    <div className="mt-1">
      <TextButton tone="dim" icon="omlaag" flipped={whyOpen} aria-expanded={whyOpen} onClick={() => setWhyOpen((v) => !v)}>Waarom staat dit hier?</TextButton>
      {whyOpen && (
        <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>
          {placeReason.text}
          {placeReason.extra && <span className="mt-1 block" style={{ color: 'var(--color-ink-dim)' }}>{placeReason.extra}</span>}
        </p>
      )}
    </div>
  );

  // A rest day has nothing to start, move or skip.
  if (template.type === 'recovery') {
    const walk = isPlainWalk(template);
    const restTitle = walk ? template.name : REST_DAY_COPY[restMode].title;
    const canFill = walk || restMode === 'active';
    return (
      <SheetFrame closing={closing} sheetRef={sheetRef} onClose={requestClose} label={restTitle} head={<SheetHeader eyebrow={eyebrow} title={restTitle} onClose={requestClose} />}>
        <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{walk ? weekText.walk(fullDuration) : REST_DAY_COPY[restMode].detail}</p>
        {walk && placeRow}
        <div className="mt-6 flex flex-col gap-4">
          {canFill && onDoneAsPlanned && <PrimaryButton onClick={onDoneAsPlanned}>Gedaan</PrimaryButton>}
          <SheetRows>
            <SheetRow title={canFill ? 'Invullen wat je deed' : 'Toch een wandeling vastleggen'} onClick={() => onStart('full')} />
          </SheetRows>
        </div>
      </SheetFrame>
    );
  }

  if (step === 'done') {
    return (
      <SheetFrame closing={closing} sheetRef={sheetRef} onClose={requestClose} label={`${template.name}, gedaan`} scrollKey="done" head={<SheetHeader eyebrow={doneToday ? 'Vandaag gedaan' : 'Gedaan'} title={template.name} onBack={() => { setStep('main'); setDoneToday(false); }} onClose={requestClose} />}>
        <div className="mt-6">
          <StrengthDoneElsewhere
            key={duration.source}
            fullDuration={duration.minutes}
            durationSource={duration.source}
            legs={isLegHeavyTemplate(template)}
            submitLabel="Opslaan"
            onDone={(feel, mins, extra) => onStart('full', feel, mins, extra)}
          />
        </div>
      </SheetFrame>
    );
  }

  if (step === 'move') {
    return (
      <SheetFrame closing={closing} sheetRef={sheetRef} onClose={requestClose} label={`${template.name} verplaatsen`} scrollKey="move" head={<SheetHeader eyebrow="Verplaatsen" title={template.name} facts={`${catchUp ? 'Stond' : 'Staat'} op ${weekdayLongNL(session.scheduledDate)} ${formatDateNL(session.scheduledDate)}`} onBack={() => setStep('main')} onClose={requestClose} />}>
        <div className="mt-6">
          <MoveSuggestions
            sessionDate={session.scheduledDate}
            originalDate={session.movedFromDate}
            suggestions={suggestions}
            onPick={(sug) => onPickSuggestion?.(sug)}
            onPickDate={onMove}
            onSameDay={canComeBack && backCheck.kind === 'ok' ? onBackOnPlan : undefined}
            catchUp={catchUp}
            staysBehind={staysBehind}
          />
        </div>
      </SheetFrame>
    );
  }

  if (step === 'swap') {
    return (
      <SheetFrame closing={closing} sheetRef={sheetRef} onClose={requestClose} label={`${template.name} ruilen`} scrollKey="swap" head={<SheetHeader eyebrow="Ruilen" title={template.name} facts={`Staat op ${weekdayLongNL(session.scheduledDate)} ${formatDateNL(session.scheduledDate)}`} onBack={() => setStep('main')} onClose={requestClose} />}>
        <p className="mt-4 text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>Kies een training van deze week. Die twee ruilen van dag.</p>
        <div className="mt-4">
          <SheetRows label="Ruilen met">
            {swapOptions.map((o) => (
              <SheetRow
                key={o.session.id}
                title={o.template.name}
                sub={`${dayLabel(o.session.scheduledDate, today)}${o.hint ? ` · ${o.hint}` : ''}`}
                onClick={() => onSwap?.(o.session.id)}
              />
            ))}
          </SheetRows>
        </div>
      </SheetFrame>
    );
  }

  if (step === 'kind' && kindOptions) {
    const pick = (templateId: string, name: string) => {
      const asks = kindAsk?.(templateId) ?? [];
      if (asks.length > 0) return setKindAsking({ templateId, name, asks });
      onKind?.(templateId);
    };
    return (
      <SheetFrame closing={closing} sheetRef={sheetRef} onClose={requestClose} label={`${template.name}, andere soort`} scrollKey="kind" head={<SheetHeader eyebrow="Andere soort" title={template.name} facts={`Staat op ${weekdayLongNL(session.scheduledDate)} ${formatDateNL(session.scheduledDate)}`} onBack={() => { setKindAsking(null); setStep('main'); }} onClose={requestClose} />}>
        {kindAsking ? (
          <>
            <p className="mt-4 text-[15px] leading-relaxed" style={{ color: 'var(--color-ink)' }}>{kindAsking.name} op deze dag botst.</p>
            {kindAsking.asks.map((line) => (
              <p key={line} className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{line}</p>
            ))}
            <div className="mt-5 flex flex-col gap-3">
              <PrimaryButton onClick={() => setKindAsking(null)}>Liever niet</PrimaryButton>
              <SecondaryButton onClick={() => onKind?.(kindAsking.templateId)}>Toch doen</SecondaryButton>
            </div>
          </>
        ) : (
          <>
            <p className="mt-4 text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>Zelfde dag, een andere training. Die blijft staan tot je hem terugzet.</p>
            {kindOptions.plannedName && onKindBack && (
              <div className="mt-4">
                <SheetRows>
                  <SheetRow title="Terug naar het plan" sub={kindOptions.plannedName} onClick={onKindBack} />
                </SheetRows>
              </div>
            )}
            <KindGroups groups={kindOptions.groups} onPick={pick} />
          </>
        )}
      </SheetFrame>
    );
  }

  const run = (action: SheetAction) => () => {
    switch (action) {
      case 'done':
        if (kind === 'quick') setStep('done');
        else (onLog ?? onStart)(variant);
        return;
      case 'start': return onStart(variant);
      case 'move': return setStep('move');
      case 'swap': return setStep('swap');
      case 'kind': return setStep('kind');
      case 'preview': return setShowPreview(true);
      case 'briefing': return setShowBriefing(true);
      case 'skip': return onSkip();
      case 'backOnPlan':
        if (backCheck.kind === 'ask' && !askingBack) return setAskingBack(true);
        return onBackOnPlan?.();
      case 'doToday':
        if (kind === 'quick') { setDoneToday(true); setStep('done'); }
        // A training on foot goes straight to the form.
        else if (doTodayOpens(template) === 'log') (onLog ?? onStart)('full');
        else onStart('full');
        return;
      case 'saveWorkout':
        if (!waiting || saving) return;
        setSaving(true);
        if (!lateOutstanding.current.has(waiting.externalId)) setSaveNote(undefined);
        // The sheet closes only when the log is really there; otherwise it stays open with a sentence and can be
        // tapped again.
        void saveOnCard(logSession, workoutToDraft(waiting, template, session, allProfiles(settings.strengthModel)), waiting.externalId, {
          outstanding: lateOutstanding.current,
          mounted: () => mountedRef.current,
          showing: () => !leavingRef.current,
          report: reportStorageError,
          apply: (next) => {
            if (next.refresh) void refresh().catch(() => undefined);
            setSaveNote(next.note);
            if (next.closeSheet && !next.note) requestClose();
          },
        }).then(() => { if (mountedRef.current) setSaving(false); });
        return;
    }
  };
  const label: Record<SheetAction, string> = {
    done: skipped ? 'Toch gedaan' : actions.main === 'briefing' ? 'Zelf invullen' : 'Gedaan',
    // Strength starts in the app. A run or hike is done with the watch, so here it only opens the explanation.
    start: template.type === 'strength' ? 'Training starten' : 'Hoe je het doet',
    preview: 'Hoe je het doet',
    briefing: 'Briefing',
    move: 'Verplaatsen',
    swap: 'Ruilen',
    kind: 'Andere soort',
    skip: 'Overslaan',
    backOnPlan: 'Toch doen',
    doToday: 'Vandaag al doen',
    saveWorkout: saving ? 'Bezig…' : 'Opslaan',
  };
  const due = session.scheduledDate <= today;
  // The Briefing already has the watch, so then there is no row for it.
  const withBriefing = actions.main === 'briefing' || actions.rows.includes('briefing');
  const showWatchRow = watchView.hasWatchSheet && !skipped && session.scheduledDate >= today && !withBriefing;
  // Right after "Hoe je het doet", or at the top when that row is not there.
  const afterRow = actions.rows.findIndex((a) => a === 'start' || a === 'preview' || a === 'briefing');
  const watchRow = showWatchRow ? <SheetRow key="horloge" title={WATCH_SHEET_TEXT.row} sub={watchView.rowSub} sheetFrom onClick={() => setShowWatch(true)} /> : null;
  const facts = [reason?.word ?? (skipped ? 'Overgeslagen' : null), sessionKindLabel(template), `${minutes} min`, note].filter(Boolean).join(' · ');
  // One strip for the short and minimum versions, which the main button and "Training starten" both follow.
  const showVariants = due && !skipped && kind !== 'quick' && variants.length > 1;

  return (
    <SheetFrame closing={closing} sheetRef={sheetRef} onClose={requestClose} label={template.name} scrollKey="main" head={<SheetHeader eyebrow={eyebrow} title={template.name} info={info} facts={facts} onClose={requestClose} />}>
      {reason && <p className="mt-2 text-[15px] leading-relaxed" style={{ color: 'var(--color-ink)' }} data-skip-reason={reason.kind}>{reason.line}</p>}
      {guideSheet}
      {showWatch && watchView.hasWatchSheet && (
        <WatchSheet
          view={watchView}
          template={template}
          session={session}
          garmin={garmin}
          dayLabel={guideDayLabel(template, session.scheduledDate)}
          onClose={() => setShowWatch(false)}
          onLeave={requestClose}
        />
      )}
      {showBriefing && (
        <TrainingBriefing
          template={template}
          session={session}
          date={session.scheduledDate}
          program={program}
          onClose={() => setShowBriefing(false)}
          // "Zelf invullen" lies on top of the Briefing; after saving both close.
          onManual={() => setShowManual(true)}
          onLeave={requestClose}
          origin="sheet"
        />
      )}
      {showBriefing && showManual && (
        <HowDidItGoSheet template={template} plannedSessionId={session.id} scheduledDate={session.scheduledDate} program={program} onClose={() => setShowManual(false)} onSaved={() => { setShowBriefing(false); requestClose(); }} />
      )}
      {showPreview && (
        <ExerciseLogger
          preview
          template={template}
          plannedSessionId={session.id}
          scheduledDate={session.scheduledDate}
          program={program}
          onClose={() => setShowPreview(false)}
        />
      )}
      {allowedPair && !skipped && (
        <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>
          {allowedPair.sheetText}
          <span className="mt-1 block text-xs">{allowedPair.source}</span>
        </p>
      )}
      {bikeOption && !skipped && (
        <p className="mt-1 text-[13px]" style={{ color: 'var(--color-ink-dim)' }}>Kan ook op de fiets, buiten of binnen.</p>
      )}
      {placeRow}
      {!skipped && <ComesBackRows session={session} />}
      <div className="mt-6 flex flex-col gap-4">
        {!skipped && <WatchStatusRow session={session} template={template} offer={false} onLeave={requestClose} />}
        {session.scheduledDate === today && !skipped && <WarmupRow template={template} />}
        {showVariants && (
          <ChoiceStrip
            label="Versie"
            options={variants.map((v) => ({ value: v, label: VARIANT_LABEL[v] }))}
            value={variant}
            onChange={(v) => setVariant(v ?? 'full')}
          />
        )}
        {waiting && actions.main === 'saveWorkout' && (
          <p className="flex items-center gap-2 font-sans text-[15px] tabular-nums" style={{ color: 'var(--color-ink)' }}>
            <span style={{ color: 'var(--color-success-text)' }}><Icon name="kracht" size={20} /></span>{macroFactorLine(waiting)}
          </p>
        )}
        {caughtUpOn ? (
          <p className="text-[15px] leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>
            Deze training is {caughtUpOn}. Daar staat hij nu in je week.
          </p>
        ) : askingBack && backCheck.kind === 'ask' ? (
          // The question comes first, as with dragging: leaving it here is the default.
          <div className="flex flex-col gap-3">
            <p className="text-[15px] leading-relaxed" style={{ color: 'var(--color-ink)' }}>{backCheck.line}</p>
            <PrimaryButton onClick={() => setAskingBack(false)}>Liever niet</PrimaryButton>
            <SecondaryButton onClick={run('backOnPlan')}>Toch doen</SecondaryButton>
          </div>
        ) : (<>
        {actions.main && (
        <div>
          <PrimaryButton onClick={run(actions.main)} disabled={saving}>{label[actions.main]}</PrimaryButton>
          {saveNote && actions.main === 'saveWorkout' && (
            <p role="status" className="mt-2 text-[13px] leading-snug" style={{ color: saveNote.warn ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>{saveNote.text}</p>
          )}
          {watchTicks && actions.main === 'briefing' && (
            <p className="mt-2 text-center text-[13px]" style={{ color: 'var(--color-ink-dim)' }}>{BRIEFING_TEXT.missionTicks}</p>
          )}
          {kind === 'quick' && actions.main === 'done' && (
            <p className="mt-2 text-center text-[13px]" style={{ color: 'var(--color-ink-dim)' }}>{SETS_FROM_MACROFACTOR}</p>
          )}
        </div>
        )}
        {(actions.rows.length > 0 || watchRow || mergeRow || topUpRow) && (
          <SheetRows label="Andere keuzes">
            {afterRow < 0 && watchRow}
            {actions.rows.flatMap((a, i) => {
              const row = <SheetRow key={a} title={label[a]} sub={a === 'briefing' && briefingView ? briefingRowLine(briefingView) : a === 'kind' && kindOptions?.plannedName ? `Was ${kindOptions.plannedName.toLowerCase()}` : undefined} onClick={run(a)} />;
              return i === afterRow && watchRow ? [row, watchRow] : [row];
            })}
            {mergeRow && <SheetRow key="samenvoegen" title="Samenvoegen" sub={mergeRow.sub} sheetFrom onClick={() => { mergeRow.onPick(); requestClose(); }} />}
            {topUpRow && <SheetRow key="bijvullen" title="Bijvullen" sub={topUpRow.sub} sheetFrom onClick={() => { topUpRow.onPick(); requestClose(); }} />}
          </SheetRows>
        )}
        </>)}
        {template.type === 'strength' && (
          <div className="flex justify-center">
            <TextButton tone="dim" icon="verder" onClick={() => { requestClose(); window.setTimeout(() => navigate('/forge'), 280); }}>Forge</TextButton>
          </div>
        )}
      </div>
    </SheetFrame>
  );
}
