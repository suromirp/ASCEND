import { useRef, useState, type ReactNode } from 'react';
import { useSessionRoutes } from '../../state/useSessionRoutes';
import { routeOfSession, sessionRouteLine } from '../../engine/route/sessionRoute';
import { routeShownFor } from '../../engine/route/trainingPlace';
import { peekTrainingPlaces } from '../../storage/route/trainingPlace';
import { useForgeWords } from '../forge/session/useForgeWords';
import { forgeLabels } from '../../engine/forge/session/forgeWords';
import { useNavigate } from 'react-router-dom';
import type { PlannedSession, SessionTemplate, SessionVariant, SubjectiveFeel } from '../../models/training';
import { availableVariants } from '../../engine/planning/substitutions';
import { guideDayLabel } from '../../data/trainingGuide';
import { useTrainingGuide } from '../../state/useTrainingGuide';
import { breakable } from '../../utils/breakable';
import { todayISO } from '../../utils/dates';
import { TrainingGuideSheet } from './TrainingGuideSheet';
import { WatchSheet } from '../integrations/WatchSheet';
import { useWatchSheet } from '../integrations/useWatchSheet';
import { useShortTestManual } from '../running/useShortTestManual';
import { WATCH_SHEET_TEXT } from '../../engine/integrations/watchSheet';
import { buildWorkoutPlan } from '../../engine/forge/session/workoutPlan';
import { useAppData } from '../../state/AppDataContext';
import { MoveSuggestions } from '../week/MoveSuggestions';
import { useStaysBehind } from '../week/useStaysBehind';
import type { MoveSuggestion } from '../../engine/week/moveSuggestions';
import { PrimaryButton, SecondaryButton, Eyebrow, ZoneBar } from '../core/ui';
import { useSessionPill } from '../forge/session/useForgeSession';
import { missionCardView, missionChipsShown } from '../../engine/today/missionCard';
import { flatChoice } from '../../data/modalities';
import { flatVersionText } from '../../text/flatVersion';
import { useTrainingPlaces } from '../route/useTrainingPlaces';
import { sessionKindLabel } from '../../engine/history/sports';
import { StrengthDoneElsewhere, type StrengthDoneExtra } from '../forge/session/StrengthDoneElsewhere';
import { isLegHeavyTemplate } from '../../engine/planning/scheduler';
import { WarmupRow } from '../forge/session/WarmupRow';
import { NotFitSheet } from './NotFitSheet';
import { useIllnessProposal } from '../body/useIllnessProposal';
import type { LighterWeekPlan } from '../../engine/week/lighterWeek';
import { LighterWeekSheet } from '../week/LighterWeek';
import { useLighterWeek } from '../week/useLighterWeek';
import { notFitText } from '../../text/notFit';
import { TodaySheet } from './yourDay/TodaySheet';
import { CheckGlyph } from './yourDay/glyphs';
import { ZONE_SENTENCE, type Zone } from './yourDay/zone';
import { SportDisc } from '../history/SportDisc';
import { Icon, type IconName } from '../core/icons';
import type { MissionChip } from '../../engine/today/missionFacts';
import { WeatherLine } from '../weather/WeatherLine';
import { HillsNearbyLine } from '../route/HillsNearbyLine';
import { RouteProposalLine } from '../route/RouteProposalLine';
import { ClothingAdvice } from '../weather/ClothingAdvice';
import { WatchStatusRow } from '../integrations/WatchStatusRow';
import { BootReminderLine } from '../route/journey/BootReminderLine';
import { SweatBeforeRow } from '../body/SweatBeforeRow';
import { shortText } from '../../text/shortVersion';
import { shorterChoices, TEST_NOT_SHORTER } from '../../engine/today/shorterToday';
import { isTestOrRace } from '../../engine/planning/templateRoles';
import { BRIEFING_TEXT } from '../../engine/today/briefing/briefingText';
import { briefingEntry, missionButton } from '../../engine/today/briefing/briefing';
import { useWatchLink } from '../integrations/useWatchLink';
import { TrainingBriefing } from './briefing/TrainingBriefing';
import { useBriefingReturn } from '../../utils/briefingReturn';
import { WhyMinutes } from './why/WhyMinutes';
import { HowDidItGoSheet } from '../history/HowDidItGoSheet';

// "40 minuten": the number is shown large and its unit small beside it.
function splitChip(text: string, tempo: boolean): { value: string; unit: string } | undefined {
  const m = /^([±]?\d[\d.,:]*)\s*(.*)$/.exec(text);
  if (!m) return undefined;
  // "5× 1 min hard bergop" is a sentence, not a number with a unit.
  if (!tempo && /[\d×x]/.test(m[2])) return undefined;
  return { value: m[1], unit: m[2] };
}

// The only card on the screen with contour lines (`.topo-mission`).
/** One of the two equal buttons under the main button: outlined, so the mint stays with the button above. */
function MissionAction({ icon, onClick, children }: { icon: IconName; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-2 text-[15px] font-medium active:opacity-70"
      style={{ borderColor: 'var(--color-card-border)', background: 'color-mix(in srgb, var(--color-surface) 70%, transparent)', color: 'var(--color-ink)' }}
    >
      <span style={{ color: 'var(--color-ink-dim)' }}><Icon name={icon} size={18} /></span>
      {children}
    </button>
  );
}

export function TodayMissionCard({
  template,
  fullDuration,
  weekNote,
  chips,
  paceNote,
  zone,
  quickComplete = false,
  onStart,
  onLog,
  onShowPlan,
  onMove,
  onSkip,
  suggestions,
  onPickSuggestion,
  originalDate,
  ill = false,
  weatherSlot,
  session,
  onShorter,
  onShortVersion,
}: {
  template: SessionTemplate;
  fullDuration: number;
  weekNote?: string;
  chips: MissionChip[];
  paceNote?: string;
  // The zone of the training, when it has one.
  zone?: Zone;
  quickComplete?: boolean;
  onStart: (variant: SessionVariant, feel?: SubjectiveFeel, durationMinutes?: number, extra?: StrengthDoneExtra) => void;
  // "Gedaan": the training screen opened at its form.
  onLog: (variant: SessionVariant) => void;
  // Strength kept in MacroFactor: the plan of Forge to read along in the gym, without fields to fill in.
  onShowPlan?: () => void;
  onMove: (date: string) => void;
  onSkip: () => void;
  suggestions: MoveSuggestion[];
  onPickSuggestion: (suggestion: MoveSuggestion) => void;
  originalDate?: string;
  // While you are ill "Niet fit" stays away: the card about being ill is the place for it.
  ill?: boolean;
  weatherSlot?: ReactNode;
  // The planned training itself, for the line about the watch.
  session?: PlannedSession;
  // The chosen minutes go to a proposal with "Akkoord". When absent, the setting is off and the menu has no line for
  // it.
  onShorter?: (minutes: number) => void;
  // Strength you keep in Forge: that screen makes the shorter version itself, exercise by exercise.
  onShortVersion?: () => void;
}) {
  const navigate = useNavigate();
  const [showMove, setShowMove] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showShorter, setShowShorter] = useState(false);
  const [showNotFit, setShowNotFit] = useState(false);
  // The plan of the moment of tapping: after Akkoord there is none any more.
  const [floor, setFloor] = useState<LighterWeekPlan | null>(null);
  const illness = useIllnessProposal();
  const afterShorter = useRef<(() => void) | null>(null);
  // What was chosen in the menu happens only after the sheet has closed: never two layers at once.
  const afterMenu = useRef<(() => void) | null>(null);
  const variants = availableVariants(template);
  const shortVariant = variants.find((v) => v === 'short');
  const guide = useTrainingGuide(template.id);
  const { program, sessionLogs, plannedSessions } = useAppData();
  const lighter = useLighterWeek();
  // Only when no later day fits for this training: with a later day "Niet fit" shows the move itself.
  const weekPlan = lighter.plan?.leave && lighter.plan.session.id === session?.id ? lighter.plan : undefined;
  const staysBehind = useStaysBehind(session);
  const forgeWords = useForgeWords();
  const [showWatch, setShowWatch] = useState(false);
  // As long as the link is being read the button is "Gedaan", the safe side. With the Briefing as button, filling in
  // by hand is in the menu.
  const { watchLink, watchSource } = useWatchLink();
  const briefingButton = !quickComplete && missionButton({ template, session, logs: sessionLogs, watchLink, watchSource }) === 'briefing';
  // The Briefing can be reached for every training on foot, also without a link: through the name and through "Meer
  // keuzes".
  const briefingReach = !quickComplete && briefingEntry(template);
  // Strength that is tracked in the app starts with "Training starten"; everything else is a "Gedaan" that goes to
  // the form.
  const inAppStrength = template.type === 'strength';
  // With a training already running the pill is the way in, so there is no second "Training starten" here.
  const runningSession = useSessionPill();
  const view = missionCardView({ briefingReach, briefingButton, quickComplete, inAppStrength, trainingRunning: !!runningSession });
  const [showBriefing, setShowBriefing] = useState(false);
  // Only when the Briefing can show the route (outside, with a Briefing).
  const sessionRoutes = useSessionRoutes();
  const savedRoute = session && (briefingButton || briefingReach) ? routeOfSession(session, sessionRoutes, plannedSessions) : undefined;
  const places = useTrainingPlaces();
  const place = session ? (places ?? peekTrainingPlaces())?.[session.id] : undefined;
  const routeLine = savedRoute && session && routeShownFor(template, place) ? sessionRouteLine(savedRoute) : undefined;
  // Back from a page that was opened from this Briefing: it opens again.
  useBriefingReturn('mission', () => setShowBriefing(true), (m) => m.templateId === template.id && m.date === todayISO());
  const [showManual, setShowManual] = useState(false);
  const shortManual = useShortTestManual(template, session);
  const garmin = shortManual ?? buildWorkoutPlan(template, todayISO(), program)?.garmin;
  const watchView = useWatchSheet({ template, garmin, session, hasZonesNote: !!guide?.watchZones, place });
  const kind = sessionKindLabel(template).toLowerCase();

  const showShort = !quickComplete && !!shortVariant;
  const showPlan = quickComplete && !!onShowPlan;
  // A test or race cannot be shorter; the line stays, with an explanation and "Verplaatsen".
  const testDay = isTestOrRace(template);
  const shorterTimes = shorterChoices(fullDuration);
  const inForge = inAppStrength && !quickComplete && !testDay ? onShortVersion : undefined;
  const showShorterRow = !!onShorter && (testDay || !!inForge || shorterTimes.length > 0);
  const askShorter = inForge ?? (() => setShowShorter(true));
  const hasMenu = !!guide || watchView.hasWatchSheet || showShort || showPlan || showShorterRow || briefingButton || briefingReach;

  // The minutes are shown large already; what the duration chip says beyond them ("4 × 4 min") stays as text.
  const plainMinutes = new RegExp(`^${fullDuration} min$`);
  const shownChips = missionChipsShown(chips, view);
  // With a Briefing the pace is there and not on the card.
  const others = shownChips.filter((c) => c.kind !== 'zone' && !(c.kind === 'duur' && plainMinutes.test(c.text)));
  const numeric = others.flatMap((c) => {
    const s = splitChip(c.text, c.kind === 'tempo');
    return s && c.kind !== 'duur' && c.kind !== 'kern' ? [{ chip: c, ...s }] : [];
  });
  const words = others.filter((c) => c.kind === 'duur' || c.kind === 'kern' || !splitChip(c.text, c.kind === 'tempo'));

  return (
    <section
      className="topo-mission relative flex flex-col gap-4 overflow-hidden rounded-2xl border p-4"
      style={{ backgroundColor: 'var(--color-raised)', borderColor: 'color-mix(in srgb, var(--color-action) 42%, var(--color-card-border))' }}
      aria-label="Je missie van vandaag"
    >
      <div className="flex items-center gap-3">
        <SportDisc template={template} size={44} />
        <div className="min-w-0 flex-1">
          <Eyebrow>Vandaag · {kind}{flatChoice(template.id, place) ? ` · ${flatVersionText.style}` : ''}</Eyebrow>
          {weekNote && <p className="mt-0.5 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{weekNote}</p>}
        </div>
        {hasMenu && (
          <button
            type="button"
            onClick={() => setShowMenu(true)}
            aria-label="Meer keuzes"
            aria-haspopup="dialog"
            className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
            style={{ color: 'var(--color-ink-dim)' }}
          >
            <Icon name="meer" size={22} />
          </button>
        )}
      </div>

      <div>
        {briefingReach ? (
          <button type="button" onClick={() => setShowBriefing(true)} aria-label={`${BRIEFING_TEXT.title}: ${template.name}`} className="-my-1 flex min-h-[44px] w-full items-center gap-1.5 py-1 text-left active:opacity-70" data-mission-name-opens="">
            <h2 className="min-w-0 break-words font-display text-[28px] leading-tight" style={{ color: 'var(--color-ink)' }}>{breakable(template.name)}</h2>
            {/* The visible sign that the name opens the Briefing. */}
            <span className="shrink-0 pt-1" style={{ color: 'var(--color-ink-dim)' }} aria-hidden><Icon name="verder" size={22} /></span>
          </button>
        ) : (
          <h2 className="break-words font-display text-[28px] leading-tight" style={{ color: 'var(--color-ink)' }}>{breakable(template.name)}</h2>
        )}

        <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-3" aria-label="Kerngetallen">
          <WhyMinutes template={template} sessionId={session?.id} minutes={fullDuration} />
          {numeric.map(({ chip, value, unit }) => (
            <div key={chip.text} className="flex flex-col gap-1">
              <span className="whitespace-nowrap font-sans text-[28px] font-semibold leading-none tracking-[-0.02em] tabular-nums" style={{ color: 'var(--color-ink)' }}>
                {value}
                {unit && <span className="ml-1 text-sm font-medium tracking-normal" style={{ color: 'var(--color-ink-dim)' }}>{unit}</span>}
              </span>
              {chip.kind === 'tempo' && <span className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>per km</span>}
            </div>
          ))}
        </div>
        {words.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Meer over de training">
            {words.map((c) => (
              <li key={c.text} className="inline-flex min-h-[28px] items-center rounded-full px-3 text-sm tabular-nums" style={{ boxShadow: 'inset 0 0 0 1px var(--color-card-border)', color: 'var(--color-ink)' }}>
                {c.text}
              </li>
            ))}
          </ul>
        )}
        {view.pace && paceNote && <p className="mt-2 text-xs" style={{ color: 'var(--color-ink-dim)' }}>{paceNote}</p>}
        <BootReminderLine template={template} className="mt-2" />
        <SweatBeforeRow template={template} className="mt-1" />
      </div>

      {view.zone && zone && (
        <div className="flex flex-col gap-3">
          <ZoneBar active={zone} label={`Zone ${zone}`} />
          {/* Never a mint word inside a sentence. */}
          <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>
            <span className="font-semibold">Zone {zone}.</span> {ZONE_SENTENCE[zone]}
          </p>
        </div>
      )}

      <div className="empty:hidden">
          {weatherSlot ?? <WeatherLine template={template} date={todayISO()} minutes={fullDuration} className="" onOpen={() => navigate('/weer')} onlyWarning={view.weather === 'warning'} />}
          {view.beforehand && (
            <>
              <HillsNearbyLine template={template} date={todayISO()} className="mt-1" />
              {/* With a chosen route its line is below, so no route is proposed beside it. */}
              {!routeLine && <>{!briefingButton && <RouteProposalLine template={template} date={todayISO()} />}</>}
              <ClothingAdvice template={template} date={todayISO()} minutes={fullDuration} className="mt-1.5" compact />
            </>
          )}
          {routeLine && (
            // The route that was chosen for this training; a tap opens the Briefing, where it is ready.
            <button type="button" data-sheet-from="" data-route-line="" onClick={() => setShowBriefing(true)} className="mt-1 flex min-h-[44px] w-full items-center justify-between gap-2 text-left text-sm tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
              <span className="min-w-0 truncate">{routeLine}</span>
              <Icon name="verder" size={16} />
            </button>
          )}
          {session && <WatchStatusRow session={session} template={template} offer={false} onlyFailed={view.watch === 'failed'} className="mt-3" />}
        </div>


      {showWatch && watchView.hasWatchSheet && (
        <WatchSheet
          view={watchView}
          template={template}
          session={session}
          garmin={garmin}
          dayLabel={guideDayLabel(template, todayISO())}
          onClose={() => setShowWatch(false)}
          // The menu is already closed, so there is no layer below this sheet.
          onLeave={() => undefined}
        />
      )}
      {showBriefing && (
        <TrainingBriefing
          template={template}
          session={session}
          date={todayISO()}
          program={program}
          onClose={() => setShowBriefing(false)}
          // "Zelf invullen" lies on top of the Briefing; after saving both close.
          onManual={() => setShowManual(true)}
          origin="mission"
        />
      )}
      {showBriefing && showManual && (
        <HowDidItGoSheet template={template} plannedSessionId={session?.id} scheduledDate={session?.scheduledDate ?? todayISO()} program={program} onClose={() => setShowManual(false)} onSaved={() => setShowBriefing(false)} />
      )}
      {showGuide && guide && <TrainingGuideSheet title={template.name} guide={guide} template={template} dateIso={todayISO()} {...(session ? { plannedSessionId: session.id } : {})} dayLabel={guideDayLabel(template, todayISO())} onClose={() => setShowGuide(false)} />}

      {view.button === 'elsewhere' ? (
        <StrengthDoneElsewhere fullDuration={fullDuration} legs={isLegHeavyTemplate(template)} onDone={(feel, minutes, extra) => onStart('full', feel, minutes, extra)} />
      ) : view.button === 'start' ? (
        view.startShown ? <PrimaryButton onClick={() => onStart('full')}>Training starten</PrimaryButton> : null
      ) : view.button === 'briefing' ? (
        <div>
          <PrimaryButton onClick={() => setShowBriefing(true)}>{BRIEFING_TEXT.title}</PrimaryButton>
          <p className="mt-2 text-center text-[13px]" style={{ color: 'var(--color-ink-dim)' }}>{BRIEFING_TEXT.missionTicks}</p>
        </div>
      ) : (
        <PrimaryButton onClick={() => onLog('full')}>
          <span className="inline-flex items-center justify-center gap-2"><CheckGlyph size={18} />Gedaan</span>
        </PrimaryButton>
      )}

      {/* One mint per screen, the button above. These two are outlined and equal. */}
      <div className="grid gap-2" style={{ gridTemplateColumns: ill ? '1fr' : '1fr 1fr' }}>
        <MissionAction icon="verplaatst" onClick={() => setShowMove(true)}>{notFitText.move}</MissionAction>
        {!ill && <MissionAction icon="lichaam" onClick={() => setShowNotFit(true)}>{notFitText.button}</MissionAction>}
      </div>

      {/* Below the button, so that the button is above the fold. */}
      <WarmupRow template={template} quiet />

      {showMenu && (
        <TodaySheet
          eyebrow="Vandaag"
          title={template.name}
          onClose={() => {
            setShowMenu(false);
            const next = afterMenu.current;
            afterMenu.current = null;
            next?.();
          }}
        >
          {(close) => {
            const pick = (action: () => void) => () => {
              afterMenu.current = action;
              close();
            };
            const row = 'flex min-h-[52px] w-full items-center justify-between gap-3 border-b text-left last:border-b-0';
            return (
              <div className="flex flex-col">
                {guide && (
                  <button type="button" className={row} style={{ borderColor: 'var(--color-card-border)' }} onClick={pick(() => setShowGuide(true))}>
                    <span className="text-[15px]" style={{ color: 'var(--color-ink)' }}>Waarom deze training</span>
                    <span style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={16} /></span>
                  </button>
                )}
                {watchView.hasWatchSheet && (
                  <button type="button" className={row} style={{ borderColor: 'var(--color-card-border)' }} onClick={pick(() => setShowWatch(true))}>
                    <span className="text-[15px]" style={{ color: 'var(--color-ink)' }}>{WATCH_SHEET_TEXT.row}</span>
                    <span style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={16} /></span>
                  </button>
                )}
                {briefingReach && !briefingButton && (
                  <button type="button" className={row} style={{ borderColor: 'var(--color-card-border)' }} onClick={pick(() => setShowBriefing(true))}>
                    <span className="text-[15px]" style={{ color: 'var(--color-ink)' }}>{BRIEFING_TEXT.title}</span>
                    <span style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={16} /></span>
                  </button>
                )}
                {briefingButton && (
                  <button type="button" className={row} style={{ borderColor: 'var(--color-card-border)' }} onClick={pick(() => onLog('full'))}>
                    <span className="text-[15px]" style={{ color: 'var(--color-ink)' }}>{BRIEFING_TEXT.manual}</span>
                    <span style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={16} /></span>
                  </button>
                )}
                {showShort && (
                  <button type="button" className={row} style={{ borderColor: 'var(--color-card-border)' }} onClick={pick(() => (inAppStrength ? onStart('short') : onLog('short')))}>
                    <span className="text-[15px]" style={{ color: 'var(--color-ink)' }}>Korte versie</span>
                    <span style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={16} /></span>
                  </button>
                )}
                {showShorterRow && (
                  <button type="button" className={row} style={{ borderColor: 'var(--color-card-border)' }} onClick={pick(askShorter)}>
                    <span className="text-[15px]" style={{ color: 'var(--color-ink)' }}>{inForge ? shortText.title : 'Minder tijd vandaag'}</span>
                    <span style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={16} /></span>
                  </button>
                )}
                {showPlan && (
                  <button type="button" className={row} style={{ borderColor: 'var(--color-card-border)' }} onClick={pick(() => onShowPlan?.())}>
                    <span className="text-[15px]" style={{ color: 'var(--color-ink)' }}>{forgeLabels(forgeWords).plan}</span>
                    <span style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={16} /></span>
                  </button>
                )}
              </div>
            );
          }}
        </TodaySheet>
      )}

      {showShorter && (
        <TodaySheet
          eyebrow="Minder tijd vandaag"
          title={template.name}
          onClose={() => {
            setShowShorter(false);
            const next = afterShorter.current;
            afterShorter.current = null;
            next?.();
          }}
        >
          {(close) => testDay ? (
            <div className="flex flex-col gap-4">
              <p className="text-[15px] leading-relaxed" style={{ color: 'var(--color-ink)' }}>{TEST_NOT_SHORTER}</p>
              <SecondaryButton onClick={() => { afterShorter.current = () => setShowMove(true); close(); }}>Verplaatsen</SecondaryButton>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <p className="text-[15px] leading-relaxed" style={{ color: 'var(--color-ink)' }}>
                Hoeveel tijd heb je? Eerst een voorstel, pas na Akkoord wordt je training van vandaag korter.
              </p>
              <div className="flex gap-2" role="group" aria-label="Hoeveel tijd heb je?">
                {shorterTimes.map((m) => (
                  <SecondaryButton key={m} onClick={() => { afterShorter.current = () => onShorter?.(m); close(); }}>
                    <span className="tabular-nums">{m} min</span>
                  </SecondaryButton>
                ))}
              </div>
            </div>
          )}
        </TodaySheet>
      )}

      {showNotFit && (
        <NotFitSheet
          title={template.name}
          suggestions={suggestions}
          onAccept={onPickSuggestion}
          onOtherDay={() => setShowMove(true)}
          onShorter={showShorterRow && !testDay ? askShorter : undefined}
          ownDay={testDay}
          onWeek={weekPlan ? () => setFloor(weekPlan) : undefined}
          start={(lighter.reason === 'tired' || lighter.reason === 'slept') && !testDay ? 'tired' : undefined}
          onIll={(kind) => { void illness.request({ action: 'report', kind }); }}
          onClose={() => setShowNotFit(false)}
        />
      )}
      {floor && <LighterWeekSheet plan={floor} reason={lighter.reason} onOwn={() => setShowMove(true)} onClose={() => setFloor(null)} />}
      {illness.sheet}

      {showMove && (
        <TodaySheet eyebrow="Verplaatsen" title={template.name} onClose={() => setShowMove(false)}>
          {(close) => (
            <MoveSuggestions
              sessionDate={todayISO()}
              originalDate={originalDate}
              suggestions={suggestions}
              onPick={(sug) => { close(); onPickSuggestion(sug); }}
              onPickDate={(date) => { close(); onMove(date); }}
              onSkip={() => { close(); onSkip(); }}
              staysBehind={staysBehind}
            />
          )}
        </TodaySheet>
      )}
    </section>
  );
}
