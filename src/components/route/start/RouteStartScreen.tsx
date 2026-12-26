// The screen where you choose a route before you start: the map with a panel below it that folds in and out. It
// draws the same search as the Briefing (useRouteSearch), so a route chosen here is the route everywhere. It plans and
// stores nothing. While there is no route to choose (the first question, no position, no network) it shows the
// route panel as it was.

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { SessionTemplate } from '../../../models/training';
import type { RoutePoint, RouteProposal, RouteStyle, RouteTarget } from '../../../models/route';
import { useSheetClose } from '../../../utils/useSheetClose';
import { useFreeRotation } from '../../forge/session/useFreeRotation';
import { Portal } from '../../core/Portal';
import { Icon } from '../../core/icons';
import { Chip, Eyebrow, PrimaryButton, SecondaryButton, Segmented } from '../../core/ui';
import { TextButton } from '../../core/TextButton';
import { RouteMap } from '../RouteMap';
import { RouteSearching } from '../RouteSearching';
import { RoutePanelView, type RouteAdviceUi } from '../RoutePanel';
import { RouteMapFull } from '../RouteMapFull';
import type { MapShare } from '../mapShare';
import { climbStretch } from '../../../engine/route/planner/lineClimbs';
import { useMapGrow } from './useMapGrow';
import type { RouteSearchModel } from '../search/routeSearchModel';
import { TRAY_START, trayFacts, type TraySize } from '../../../engine/route/startTray';
import { elevationProfile } from '../../../engine/route/routeInfo';
import { proposalNotes } from '../../../engine/route/planner/proposalText';
import { splitLoopNotes } from '../../../engine/route/placeAdviceUi';
import { ROUTE_STYLE_NAME, SAVED_ROUTE_TEXT } from '../../../engine/route/sessionRoute';
import { LOOP_KINDS } from '../../../engine/route/routeOtherLoop';
import { routeOutcomeLine } from '../../../engine/route/routeSheet';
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
import { whereTiles, type StartWays } from '../../../engine/route/startWays';
import { WhereRow } from './StartWhere';
import { useCover } from './useCover';
import { TRAVEL_ICON, useStartPlaces } from './useStartPlaces';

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
    <span className="flex min-w-0 flex-wrap items-baseline gap-x-3">
      {facts.minutes !== undefined && (
        <span className="flex items-baseline gap-1 whitespace-nowrap" {...(facts.off !== undefined ? { role: 'img', 'aria-label': text.offLabel(facts.minutes, facts.off) } : {})}>
          <Fact big={!short} value={String(facts.minutes)} unit={facts.off !== undefined ? `/ ${facts.off} ${text.minutes}` : text.minutes} warn={facts.off !== undefined} />
          {facts.fits !== undefined && <span className="self-center" style={{ color: 'var(--color-ink)' }}><Icon name="vinkje" size={16} label={text.fitsLabel(facts.fits)} /></span>}
        </span>
      )}
      <Fact big={!short && facts.minutes === undefined} value={formatNumberNL(facts.km, 1)} unit={text.km} />
      {!short && facts.climb && (
        <span role="img" aria-label={facts.climb.asked !== undefined ? text.climbShort(formatNumberNL(facts.climb.m, 0), formatNumberNL(facts.climb.asked, 0)) : `${formatNumberNL(facts.climb.m, 0)} ${text.climb}`} className="flex items-baseline gap-1 whitespace-nowrap" style={facts.climb.short ? amber : dim}>
          <span className="self-center"><Icon name="omhoog" size={16} /></span>
          <Fact value={formatNumberNL(facts.climb.m, 0)} unit={facts.climb.asked !== undefined ? `/ ${formatNumberNL(facts.climb.asked, 0)} m` : 'm'} warn={facts.climb.short} />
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
function RouteBlock({ model, style, proposal }: { model: RouteSearchModel; style: RouteStyle; proposal: RouteProposal }) {
  const { target, okStyles, order } = model;
  // What the route misses is in the numbers themselves (30 / 35 min, 70 / 110 m): only then its sentence goes. A
  // warning about the road itself, and a miss without a number, stay as a sentence.
  const facts = trayFacts(proposal, target);
  const warnings = splitLoopNotes(proposal, target, proposalNotes(proposal, target), { covered: facts.off !== undefined || !!facts.climb?.short }).amber;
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
      {warnings.slice(0, 1).map((note) => <p key={note} className="text-sm leading-snug" style={amber}>{note}</p>)}
    </div>
  );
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

// `ways`: the other ways to do this training, as tiles in the same row as the places; `programme` is what the screen
// shows in place of the map when the chosen way is indoors. `idle`: nothing is searched (a kept route is shown), so the
// screen only chooses the way. `keep`: keep this route with the training.
export interface StartWaysUi extends StartWays { onPick: (key: string) => void; programme?: ReactNode; idle?: boolean }

export function RouteStartScreen({ template, model, date, onClose, onDecline, advice, allOptions, advisedSpot, ways, keep, share, again = false }: { template: SessionTemplate; model: RouteSearchModel; date: string; onClose: () => void; onDecline: () => void; advice: RouteAdviceUi; allOptions: () => void; advisedSpot?: 'origin' | RoutePoint; ways?: StartWaysUi; keep?: { busy: boolean; failed?: boolean; onKeep: () => void }; share?: MapShare; again?: boolean }) {
  const screenRef = useRef<HTMLDivElement>(null);
  const grow = useMapGrow(share, screenRef, again);
  // No sheetRef: a map is dragged, so this screen does not close on a swipe down. The back button works.
  const { closing, requestClose } = useSheetClose(() => {
    model.other.cancelVia();
    onClose();
  }, grow.closeMs, undefined, grow.shrink);
  useFreeRotation();
  const [size, setSize] = useState<TraySize>(TRAY_START);
  const { box: trayBox, cover } = useCover();
  // The map for "Via een punt" comes one step after this screen, so the back button of the phone closes that map first.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const { stage, picked, pickedOutcome, other } = model;
  const proposal = pickedOutcome?.ok ? pickedOutcome.proposal : undefined;
  // The same outline around the climb as on the map of the Briefing.
  const piece = useMemo(() => (proposal ? climbStretch(proposal) : undefined), [proposal]);
  const actions = useRouteActions(model, picked, proposal, date);
  const places = useStartPlaces(model, template.id, advisedSpot);
  const indoor = !!ways?.indoor;
  const idle = !!ways?.idle && !indoor;
  // Indoors no place card is chosen, and a tap on one goes back outside first. The advice is one star: a way that
  // has it takes it from the places. Without a search there are no places to start at.
  const { tiles, show } = whereTiles(ways, idle ? 0 : places.cards.length);
  const wayAdvised = tiles.some((t) => t.advised);
  const cards = idle ? [] : places.cards.map((c) => ({ ...c, chosen: c.chosen && !indoor, advised: c.advised && !wayAdvised }));
  const pickCard = (card: (typeof cards)[number]) => {
    if (indoor && ways?.routeKey) ways.onPick(ways.routeKey);
    places.pick(places.cards.find((c) => c.key === card.key) ?? card);
  };
  // Where you do it is the first choice, so the row is there from the middle size on.
  const placesNow = show && size !== 'strip';
  const away = places.away;
  const start = model.mapStartPoint;
  const onMap = !!start && (stage === 'plans' || stage === 'searching');
  const searching = stage === 'searching';
  const adjusted = model.adjustLine !== '';
  const said = other.busy ? text.searchingOther : model.adjustFail || other.failLine || model.adjustLine || other.note;
  const row = <WhereRow cards={cards} onPick={pickCard} ways={tiles} onWay={(key) => ways?.onPick(key)} />;
  const placeRow = placesNow && row;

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
        {keep && (
          <button type="button" aria-label={SAVED_ROUTE_TEXT.save} title={SAVED_ROUTE_TEXT.save} disabled={keep.busy} onClick={keep.onKeep} className={iconButton} style={iconStyle}>
            <Icon name="bewaar" size={20} />
          </button>
        )}
      </div>
      {/* The way there is the main button, and the start stays beside it: the phone does not always know you arrived. */}
      {away && actions.canRun && <SecondaryButton onClick={actions.run}>{guideText.open}</SecondaryButton>}
      {outcome}
      {keep?.failed && <p role="status" className="text-xs leading-snug" style={amber}>{SAVED_ROUTE_TEXT.saveFailed}</p>}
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
        {placeRow}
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
        <RouteBlock model={model} style={picked} proposal={proposal} />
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
        ref={screenRef}
        role="dialog"
        aria-label={text.screen}
        inert={closing}
        className={`fixed inset-0 z-50 flex flex-col bg-bg ${grow.fade(closing)}`}
        // With the panel at the bottom it runs to the edge itself (StartTray.tsx), so the main button stands where the
        // bar of the Briefing has it.
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: indoor || idle || (onMap && start) ? 0 : 'max(var(--edge-bottom), 8px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}
      >
        <div className="flex h-11 shrink-0 items-center px-2">
          <button type="button" onClick={requestClose} aria-label={text.back} className="flex h-11 min-w-[44px] items-center gap-1 pr-2 text-sm font-medium" style={{ color: 'var(--color-ink)' }}>
            <Icon name="terug" size={20} />
            {text.back}
          </button>
          <div className="min-w-0 flex-1 truncate pr-2 text-right"><Eyebrow tone="var(--color-ink-dim)">{template.name}</Eyebrow></div>
        </div>
        {indoor || idle ? (
          // Indoors there is no map: what you do there, and the same row to choose another way or a place outside.
          <>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-5">{indoor ? ways?.programme : <p className="pt-2 text-sm leading-snug" style={dim}>{text.keptStays}</p>}</div>
            <StartTray size={size} onSize={setSize} footer={<PrimaryButton onClick={requestClose}>{text.done}</PrimaryButton>}>{size !== 'strip' && show && row}</StartTray>
          </>
        ) : onMap && start ? (
          // The map fills the screen and the panel lies over it: fold the panel in and the whole map is there.
          <div className="relative min-h-0 flex-1">
            <div className="absolute inset-0">
              <RouteMap
                full
                cover={cover}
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
                piece={searching ? undefined : piece}
                share={share}
                tapped={model.tapPoint}
                hasHome={model.hasHome}
                onMakeHome={model.makeHome}
              />
            </div>
            <div ref={trayBox} className="absolute inset-x-0 bottom-0" data-grow-tray=""><StartTray over size={size} onSize={setSize} footer={foot}>{tray}</StartTray></div>
          </div>
        ) : (
          // Nothing to choose on a map yet: the questions and the reasons, as the route panel says them.
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-4">
            {show && row}
            <RoutePanelView model={model} date={date} onDecline={() => { onDecline(); requestClose(); }} advice={advice} />
          </div>
        )}
      </div>
      {/* While it closes nothing acts: not the screen (inert) and not the page below, or a double tap would hit the
          main button or "Terug" of the Briefing. A tap meant for that page in this short moment is lost, which is the
          lesser evil. A layer of its own, because the clip of the screen also clips where it catches taps. */}
      {closing && <div aria-hidden="true" data-closing="" className="fixed inset-0 z-50" />}
      {/* "Via een punt" from the other choices: you point at it on the map of its own, and come back here. */}
      {mounted && !indoor && !idle && onMap && other.choosing && <RouteMapFull model={model} onClose={other.cancelVia} />}
    </Portal>
  );
}

const NO_ROUTES: RouteSearchModel['mapRoutes'] = [];
