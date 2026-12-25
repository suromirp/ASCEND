// The screen where you choose a route before you start: the map with a panel below it that folds in and out. It
// draws the same search as the Briefing (useRouteSearch), so a route chosen here is the route everywhere. It plans and
// stores nothing. While there is no route to choose (the first question, no position, no network) it shows the
// route panel as it was.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { SessionTemplate } from '../../../models/training';
import type { RoutePoint, RouteProposal, RouteStyle, RouteTarget } from '../../../models/route';
import { useSheetClose } from '../../../utils/useSheetClose';
import { useFreeRotation } from '../../forge/session/useFreeRotation';
import { Portal } from '../../core/Portal';
import { Icon, type IconName } from '../../core/icons';
import { Chip, Eyebrow, PrimaryButton, SecondaryButton, Segmented } from '../../core/ui';
import { TextButton } from '../../core/TextButton';
import { RouteMap } from '../RouteMap';
import { RouteSearching } from '../RouteSearching';
import { RoutePanelView, type RouteAdviceUi } from '../RoutePanel';
import { RouteMapFull } from '../RouteMapFull';
import type { RouteSearchModel } from '../search/routeSearchModel';
import { TRAY_START, trayFacts, type TraySize } from '../../../engine/route/startTray';
import { elevationProfile } from '../../../engine/route/routeInfo';
import { proposalNotes } from '../../../engine/route/planner/proposalText';
import { splitLoopNotes } from '../../../engine/route/placeAdviceUi';
import { ROUTE_STYLE_NAME } from '../../../engine/route/sessionRoute';
import { LOOP_KINDS } from '../../../engine/route/routeOtherLoop';
import { pickTransition, routeOutcomeLine } from '../../../engine/route/routeSheet';
import { gpxCourseName, routeGpx } from '../../../engine/route/gpx';
import type { RouteSendOutcome } from '../../../engine/route/routeSend';
import { saveRouteGpx, type RouteFileResult } from '../../../storage/route/routeFile';
import { sendRouteGpx } from '../../../storage/route/routeSend';
import { routeCues } from '../../../integrations/routeCues';
import { openGuidedRun } from '../../../state/guidedRun';
import { useWatchBrand } from '../../integrations/useWatchBrand';
import { formatNumberNL } from '../../../utils/number';
import { guideText } from '../../../text/guide';
import { watchText } from '../../../text/watch';
import { routeStartText as text } from '../../../text/routeStart';
import { StartTray } from './StartTray';
import { useGuideSpots } from '../useGuideSpots';
import { useAppData } from '../../../state/AppDataContext';
import { startOrigin, startPlaceCards, wayThere, type StartPlaceCard } from '../../../engine/route/startPlaces';
import { resolveDriveLimit } from '../../../engine/route/routeClimbPlan';
import { resolveRouteStart } from '../../../engine/route/routeStart';
import { useMotionMode } from '../../core/motion';

const dim = { color: 'var(--color-ink-dim)' };
const amber = { color: 'var(--color-warning)' };

// A number with its unit small behind it, the way the panel shows time, distance and climb.
function Fact({ value, unit, big = false, warn = false }: { value: string; unit: string; big?: boolean; warn?: boolean }) {
  return (
    <span className="whitespace-nowrap tabular-nums" style={warn ? amber : { color: 'var(--color-ink)' }}>
      <span className={big ? 'text-2xl font-semibold' : 'text-xl font-semibold'}>{value}</span>
      <span className="ml-1 text-sm" style={warn ? amber : dim}>{unit}</span>
    </span>
  );
}

// Time, distance and climb on one line. `short`: the strip, where they share the line with the main button, so the
// climb stays in the block. A check beside the minutes says the route fits the training; no second number for it.
function Facts({ proposal, target, short = false }: { proposal: RouteProposal; target: RouteTarget; short?: boolean }) {
  const facts = trayFacts(proposal, target);
  return (
    <span className="flex min-w-0 items-baseline gap-x-3">
      {facts.minutes !== undefined && (
        <span className="flex items-baseline gap-1 whitespace-nowrap">
          <Fact big={!short} value={String(facts.minutes)} unit={text.minutes} />
          {facts.fits !== undefined && <span className="self-center" style={{ color: 'var(--color-ink)' }}><Icon name="vinkje" size={16} label={text.fitsLabel(facts.fits)} /></span>}
        </span>
      )}
      <Fact big={!short && facts.minutes === undefined} value={formatNumberNL(facts.km, 1)} unit={text.km} />
      {!short && facts.climb && (
        <span role="img" aria-label={`${formatNumberNL(facts.climb.m, 0)} ${text.climb}`} className="flex items-baseline gap-1 whitespace-nowrap" style={facts.climb.short ? amber : dim}>
          <span className="self-center"><Icon name="omhoog" size={16} /></span>
          <Fact value={formatNumberNL(facts.climb.m, 0)} unit="m" warn={facts.climb.short} />
        </span>
      )}
    </span>
  );
}

// The small height line of the route: ink with amber where it is steep, never mint, which is the route on the map.
function MiniProfile({ proposal }: { proposal: RouteProposal }) {
  const profile = elevationProfile(proposal);
  if (profile?.kind !== 'profile') return null;
  return (
    <svg viewBox={`0 0 ${profile.width} ${profile.height}`} preserveAspectRatio="none" role="img" aria-label={`${text.profile}. ${profile.line}`} className="block h-8 w-20 shrink-0">
      {profile.segments.map((s, i) => (
        <line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={s.steep ? 'var(--color-warning)' : 'var(--color-ink-dim)'} strokeWidth={2} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}

// The chosen route in one block: which kind (a tap switches), its height line, the numbers, and only the warnings as text.
function RouteBlock({ model, style, proposal, covered, all }: { model: RouteSearchModel; style: RouteStyle; proposal: RouteProposal; covered: boolean; all: boolean }) {
  const { target, okStyles, order } = model;
  const warnings = splitLoopNotes(proposal, target, proposalNotes(proposal, target), { covered, reserved: model.mapRetry ? 1 : 0 }).amber;
  const styles = order.filter((s) => okStyles.includes(s));
  return (
    <div className="flex flex-col gap-1 rounded-xl border px-3 py-2" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-raised)' }}>
      <div className="flex min-h-[44px] items-center justify-between gap-3">
        {styles.length > 1
          ? <div className="min-w-0 flex-1"><Segmented tall label={text.kind} value={style} onChange={model.setChosen} options={styles.map((s) => ({ value: s, label: ROUTE_STYLE_NAME[s] }))} /></div>
          : <Eyebrow tone="var(--color-ink-dim)">{ROUTE_STYLE_NAME[style]}</Eyebrow>}
        <MiniProfile proposal={proposal} />
      </div>
      <Facts proposal={proposal} target={target} />
      {/* Half shows the first warning; open shows them all. */}
      {(all ? warnings : warnings.slice(0, 1)).map((note) => <p key={note} className="text-sm leading-snug" style={amber}>{note}</p>)}
    </div>
  );
}

const TRAVEL_ICON: Record<NonNullable<StartPlaceCard['travel']>['mode'], IconName> = { walk: 'lopen', drive: 'auto' };

// Where you are and a few places that give this training something: a tap moves the start of the route there. The
// star is the advice; the border is where the route on the map starts.
function PlaceRow({ cards, onPick }: { cards: StartPlaceCard[]; onPick: (card: StartPlaceCard) => void }) {
  const motion = useMotionMode();
  return (
    <div role="group" aria-label={text.places} data-no-sheet-drag="" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
      {cards.map((c) => (
        <button
          key={c.key}
          type="button"
          aria-pressed={c.chosen}
          aria-label={text.placeLabel(c.name, c.travel ? text.travel[c.travel.mode](c.travel.minutes) : undefined, c.advised)}
          onClick={() => onPick(c)}
          className="flex min-h-[64px] w-[136px] shrink-0 flex-col justify-between gap-1 rounded-xl border px-3 py-2 text-left"
          style={{ borderColor: c.chosen ? 'var(--color-ink)' : 'var(--color-card-border)', background: c.chosen ? 'var(--color-raised)' : 'transparent', transition: pickTransition(motion) }}
        >
          <span className="flex items-start justify-between gap-1">
            <span className="min-w-0 truncate text-sm font-medium" style={{ color: 'var(--color-ink)' }}>{c.name}</span>
            {c.advised && <span className="shrink-0" style={{ color: 'var(--color-ink)' }}><Icon name="ster" size={16} /></span>}
          </span>
          <span className="flex items-center gap-3 text-xs tabular-nums" style={dim}>
            {(c.origin || c.home || c.locate) && <Icon name={c.home ? 'huis' : 'locatie'} size={16} />}
            {c.travel && <span className="flex items-center gap-1 whitespace-nowrap"><Icon name={TRAVEL_ICON[c.travel.mode]} size={16} />{text.minutesShort(c.travel.minutes)}</span>}
            {c.climbM !== undefined && <span className="flex items-center gap-1 whitespace-nowrap"><Icon name="omhoog" size={14} />{`${formatNumberNL(c.climbM, 0)} m`}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}

// The places for this training. Where the row counts from is fixed when the screen opens (engine: startOrigin), so it
// stays the first card while you look at others.
function useStartPlaces(model: RouteSearchModel, templateId: string, advised: 'origin' | RoutePoint | undefined) {
  const { settings } = useAppData();
  const guide = useGuideSpots();
  // Where the phone first said you are: it stays the first card while you look around, and is never the start of the
  // route, which can be a place you chose before.
  const [here, setHere] = useState(model.mePoint);
  if (!here && model.mePoint) setHere(model.mePoint);
  const home = model.homePoint;
  const origin = startOrigin({ ...(home ? { home } : {}), ...(here ? { here } : {}), ...(settings.homeLocation ? { town: settings.homeLocation } : {}), labels: { home: text.fromHome, here: text.fromHere } });
  const homeChip = model.startChips.find((c) => c.kind === 'home') ?? model.savedStarts.find((c) => c.kind === 'home');
  const all = startPlaceCards({ spots: guide.spots, origin, templateId, start: model.placeStart?.point ?? model.tapPoint ?? model.mapStartPoint, ...(advised ? { advised } : {}), noDrive: resolveDriveLimit(settings.routeDriveMinutes) === 0, ...(home ? { home: { ...home, label: text.home } } : {}), ...(!model.mePoint && resolveRouteStart(settings.routeStart) === 'here' ? { locate: text.fromHere } : {}) });
  const pick = (card: StartPlaceCard) => {
    if (card.chosen) return;
    // Thuis goes through its own chip, so it stays Thuis and is not saved as another place.
    if (card.home && !card.origin) return homeChip && model.pickStart(homeChip);
    if (!card.origin && !card.locate) return model.choosePlace?.({ name: card.name, lat: card.point.lat, lon: card.point.lon });
    // The first card is where the row counts from: Thuis when that is all the phone knows, else where you are.
    const chip = card.origin && card.home ? homeChip : model.startChips.find((c) => c.kind === 'here');
    if (chip) model.pickStart(chip);
  };
  // Only where you are is no row: there is nothing to choose.
  return { cards: all.length > 1 ? all : [], pick, away: wayThere(all, model.mePoint) };
}

type Done = { send: RouteSendOutcome } | { file: RouteFileResult } | 'busy' | undefined;

// What the main button does with this route, and the outcome of the last tap. In the Android app you run the route
// with cues and the watch is the button beside it; elsewhere sharing the route is the main button.
function useRouteActions(model: RouteSearchModel, style: RouteStyle | undefined, proposal: RouteProposal | undefined, date: string) {
  const brand = useWatchBrand();
  const [done, setDone] = useState<Done>();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // The outcome belongs to the route it was about.
  const sig = proposal ? `${style}|${proposal.distanceM}|${proposal.points.length}` : '';
  const [doneFor, setDoneFor] = useState(sig);
  const sigNow = useRef(sig);
  if (doneFor !== sig) {
    setDoneFor(sig);
    setDone(undefined);
  }
  useEffect(() => {
    sigNow.current = sig;
  }, [sig]);
  const guided = routeCues();
  const canRun = !!proposal && guided !== null && guided !== 'missing' && proposal.points.length >= 2;
  const share = async () => {
    if (!proposal || !style) return;
    setDone('busy');
    const gpx = routeGpx(proposal.points, gpxCourseName(style, proposal.distanceM));
    const asked = sig;
    sigNow.current = sig;
    const result: Done = model.sender ? { send: await sendRouteGpx(gpx, style, date, model.sender) } : { file: await saveRouteGpx(gpx, style, date) };
    // Another route came meanwhile: this outcome is not about what is on the screen.
    if (mounted.current && sigNow.current === asked) setDone(result);
  };
  const line = routeOutcomeLine(!!model.sender, done === 'busy' ? undefined : done, brand);
  return { canRun, busy: done === 'busy', share, line, shareLabel: model.sender ? watchText.route.label : text.gpx, run: () => proposal && openGuidedRun(proposal.points) };
}

export function RouteStartScreen({ template, model, date, onClose, onDecline, advice, allOptions, advisedSpot }: { template: SessionTemplate; model: RouteSearchModel; date: string; onClose: () => void; onDecline: () => void; advice: RouteAdviceUi; allOptions: () => void; advisedSpot?: 'origin' | RoutePoint }) {
  // No sheetRef: a map is dragged, so this screen does not close on a swipe down. The back button works.
  const { closing, requestClose } = useSheetClose(() => {
    model.other.cancelVia();
    onClose();
  });
  useFreeRotation();
  const [size, setSize] = useState<TraySize>(TRAY_START);
  // The map for "Via een punt" comes one step after this screen, so the back button of the phone closes that map first.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const { stage, picked, pickedOutcome, other } = model;
  const proposal = pickedOutcome?.ok ? pickedOutcome.proposal : undefined;
  const actions = useRouteActions(model, picked, proposal, date);
  const places = useStartPlaces(model, template.id, advisedSpot);
  // In the middle size the places join only when they matter now: the advice names one, or you chose one.
  const placesNow = places.cards.length > 0 && (size === 'open' || (size === 'half' && places.cards.some((c) => !c.origin && (c.advised || c.chosen))));
  const away = places.away;
  const start = model.mapStartPoint;
  const onMap = !!start && (stage === 'plans' || stage === 'searching');
  const searching = stage === 'searching';
  const adjusted = model.adjustLine !== '';
  const said = other.busy ? text.searchingOther : model.adjustFail || other.failLine || model.adjustLine || other.note;
  const placeRow = placesNow && <PlaceRow cards={places.cards} onPick={places.pick} />;

  // A place you chose is somewhere else: getting there comes first, in the maps app of the phone.
  const main = away
    ? <a href={away.url} target="_blank" rel="noopener noreferrer" className="mx-primary flex min-h-[52px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-3 text-base font-semibold active:opacity-80" style={{ background: 'var(--color-action-fill)', color: 'var(--color-on-action)' }}><Icon name={TRAVEL_ICON[away.mode]} size={20} />{text.go[away.mode]}</a>
    : (
      <PrimaryButton fullWidth={false} disabled={!actions.canRun && (actions.busy || !proposal)} onClick={actions.canRun ? actions.run : () => void actions.share()}>
        {actions.canRun ? guideText.open : actions.shareLabel}
      </PrimaryButton>
    );
  const outcome = actions.line && <p role="status" className="pt-1 text-xs leading-snug" style={actions.line.warn ? amber : dim}>{actions.line.text}</p>;
  const iconButton = 'flex min-h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl border disabled:opacity-40';
  const iconStyle = { borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' };

  // What scrolls and what stays: the main button never leaves the screen.
  let tray: ReactNode;
  let foot: ReactNode;
  const buttons = (
    <>
      <div className="flex items-stretch gap-2">
        {other.available && (
          <button type="button" aria-label={text.other} title={text.other} disabled={other.busy} onClick={() => other.pick('otherSide')} className={iconButton} style={iconStyle}>
            <Icon name="ruilen" size={20} />
          </button>
        )}
        {main}
        {(actions.canRun || away) && (
          <button type="button" aria-label={text.share} title={text.share} disabled={actions.busy} onClick={() => void actions.share()} className={iconButton} style={iconStyle}>
            <Icon name="horloge" size={20} />
          </button>
        )}
      </div>
      {/* The way there is the main button, and the start stays beside it: the phone does not always know you arrived. */}
      {away && actions.canRun && <SecondaryButton onClick={actions.run}>{guideText.open}</SecondaryButton>}
      {outcome}
    </>
  );
  if (searching) {
    // The strip stays a strip: one line says what happens, the steps show from the middle size on.
    tray = size === 'strip'
      ? <p role="status" className="flex min-h-[52px] items-center text-sm" style={dim}>{text.searching}</p>
      : (
        <div className="flex flex-col gap-2">
          {placeRow}
          <RouteSearching key={model.searchKey} steps={model.steps} current={model.currentStep} limitLine={model.limitLine} limitMs={model.limitMs} height="180px" />
        </div>
      );
  } else if (!proposal || !picked) {
    // No route here: the way back to another place, another try, and every other choice. The strip keeps one line.
    tray = (
      <div className="flex flex-col gap-2">
        {size !== 'strip' && places.cards.length > 0 && <PlaceRow cards={places.cards} onPick={places.pick} />}
        <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{text.noRoute}</p>
        {size !== 'strip' && (
          <div className="flex flex-wrap gap-x-5">
            <TextButton tone="dim" onClick={model.retry}>{text.retry}</TextButton>
            <TextButton tone="dim" icon="verder" onClick={allOptions}>{text.more}</TextButton>
          </div>
        )}
      </div>
    );
  } else if (size === 'strip') {
    foot = (
      <>
        <div className="flex items-center justify-between gap-3">
          <Facts proposal={proposal} target={model.target} short />
          <span className="flex min-w-0 shrink">{main}</span>
        </div>
        {outcome}
      </>
    );
  } else {
    tray = (
      <div className="flex flex-col gap-2">
        {placeRow}
        <RouteBlock model={model} style={picked} proposal={proposal} covered={advice.covered} all={size === 'open'} />
        {size === 'open' && (
          <div className="flex flex-col gap-1">
            <div role="group" aria-label={text.wishes} className="flex flex-wrap gap-2">
              {other.available && LOOP_KINDS.map((k) => <span key={k} className="shrink-0 whitespace-nowrap"><Chip tone="quiet" onClick={() => other.pick(k)}>{text.wish[k]}</Chip></span>)}
              <span className="shrink-0 whitespace-nowrap"><Chip tone="quiet" onClick={() => model.stepLength('longer')}>{text.wish.longer}</Chip></span>
              <span className="shrink-0 whitespace-nowrap"><Chip tone="quiet" onClick={() => model.stepLength('shorter')}>{text.wish.shorter}</Chip></span>
              {model.canReverse && <span className="shrink-0 whitespace-nowrap"><Chip tone="quiet" onClick={model.reverse}>{text.wish.reverse}</Chip></span>}
            </div>
            <div className="flex flex-wrap gap-x-5">
              {adjusted && <TextButton tone="dim" onClick={model.resetAdjust}>{text.backToProposal}</TextButton>}
              <TextButton tone="dim" icon="verder" onClick={allOptions}>{text.more}</TextButton>
            </div>
          </div>
        )}
        {said && <p role="status" className="text-xs leading-snug" style={model.adjustFail || other.failLine ? { color: 'var(--color-ink)' } : dim}>{said}</p>}
      </div>
    );
    foot = buttons;
  }

  return (
    <Portal>
      <div
        role="dialog"
        aria-label={text.screen}
        className={`fixed inset-0 z-50 flex flex-col bg-bg ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`}
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'max(var(--edge-bottom), 8px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}
      >
        <div className="flex h-11 shrink-0 items-center px-2">
          <button type="button" onClick={requestClose} aria-label={text.back} className="flex h-11 min-w-[44px] items-center gap-1 pr-2 text-sm font-medium" style={{ color: 'var(--color-ink)' }}>
            <Icon name="terug" size={20} />
            {text.back}
          </button>
          <div className="min-w-0 flex-1 truncate pr-2 text-right"><Eyebrow tone="var(--color-ink-dim)">{template.name}</Eyebrow></div>
        </div>
        {onMap && start ? (
          <>
            {/* Room under the map for the grip of the panel, so it never lies over what the map shows below itself. */}
            <div className="min-h-0 flex-1 pb-5">
              <RouteMap
                full
                routes={searching ? NO_ROUTES : model.mapRoutes}
                chosen={searching ? undefined : picked}
                start={start}
                base={model.base}
                onChoose={model.setChosen}
                onStart={model.startOnMap}
                onNoMap={model.markNoMap}
                photo={model.photo}
                onPhoto={model.setPhoto}
                // At a place you travel to, where you are now is far off the map of the route.
                me={away ? undefined : model.mePoint}
                tapped={model.tapPoint}
                hasHome={model.hasHome}
                onMakeHome={model.makeHome}
              />
            </div>
            <StartTray size={size} onSize={setSize} footer={foot}>{tray}</StartTray>
          </>
        ) : (
          // Nothing to choose on a map yet: the questions and the reasons, as the route panel says them.
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
            <RoutePanelView model={model} date={date} onDecline={() => { onDecline(); requestClose(); }} advice={advice} />
          </div>
        )}
      </div>
      {/* "Via een punt" from the other choices: you point at it on the map of its own, and come back here. */}
      {mounted && onMap && other.choosing && <RouteMapFull model={model} onClose={other.cancelVia} />}
    </Portal>
  );
}

const NO_ROUTES: RouteSearchModel['mapRoutes'] = [];
