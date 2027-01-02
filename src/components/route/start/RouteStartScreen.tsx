// The screen where you choose a route before you start: the map with a panel below it that folds in and out. It
// draws the same search as the Briefing (useRouteSearch), so a route chosen here is the route everywhere. It plans and
// stores nothing. Without a route to choose (the first question, no position, no network) the card in the panel says so.

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { SessionTemplate } from '../../../models/training';
import { findModalityByKey } from '../../../data/modalities';
import type { RoutePoint, RouteProposal, RouteStyle } from '../../../models/route';
import { useSheetClose } from '../../../utils/useSheetClose';
import { useFreeRotation } from '../../forge/session/useFreeRotation';
import { Portal } from '../../core/Portal';
import { Icon } from '../../core/icons';
import { Eyebrow, PrimaryButton, SecondaryButton } from '../../core/ui';
import { TextButton } from '../../core/TextButton';
import { RouteMap } from '../RouteMap';
import { RouteSearching } from '../RouteSearching';
import { NewPlaceSheet } from '../NewPlaceSheet';
import type { MapShare } from '../mapShare';
import { climbStretch } from '../../../engine/route/planner/lineClimbs';
import { useMapGrow } from './useMapGrow';
import type { RouteSearchModel } from '../search/routeSearchModel';
import { TRAY_START, cardMessage, cardStatus, panelLines, type TraySize } from '../../../engine/route/startTray';
import { nextPlaceName, savedAt } from '../../../engine/route/placeSearch';
import { ROUTE_STYLE_NAME, SAVED_ROUTE_TEXT } from '../../../engine/route/sessionRoute';
import { routeLeft, routeOutcomeLine } from '../../../engine/route/routeSheet';
import { loopFailures, missingKindLine } from '../../../engine/route/placeAdviceUi';
import { aimWord } from '../../../engine/route/planner/loopScore';
import { MIN_ASCENT_TARGET_M } from '../../../engine/route/planner/planInput';
import { pieceAround } from '../../../engine/route/routeAdjust';
import { routeWayText } from '../../../text/routeWay';
import { gpxCourseName, routeGpx } from '../../../engine/route/gpx';
import type { RouteSendOutcome } from '../../../engine/route/routeSend';
import { saveRouteGpx, type RouteFileResult } from '../../../storage/route/routeFile';
import { sendRouteGpx } from '../../../storage/route/routeSend';
import { routeCues } from '../../../integrations/routeCues';
import { openGuidedRun } from '../../../state/guidedRun';
import { useWatchBrand } from '../../integrations/useWatchBrand';
import { guideText } from '../../../text/guide';
import { watchText } from '../../../text/watch';
import { indoorWord } from '../../../text/indoor';
import { routeStartText as text } from '../../../text/routeStart';
import { waitMapCenter } from '../../../engine/route/routeStart';
import { StartTray } from './StartTray';
import { switchWays, type StartWays } from '../../../engine/route/startWays';
import { WaySwitch, WhereRow } from './StartWhere';
import { useCover } from './useCover';
import { useAnotherThanKept } from './useAnotherThanKept';
import { besideSearch } from '../../../engine/route/routeMap';
import { useLastShown } from './useLastShown';
import { cardToGoBack, handedBack } from '../../../engine/route/lastShown';
import { Facts, RouteBlock } from './RouteBlock';
import { KeptBlock, KeptStays, type KeptUi } from './KeptRoute';
import { FailedBlock } from './FailedBlock';
import { TRAVEL_ICON, useStartPlaces } from './useStartPlaces';
import { AwayLink } from './AwayLink';
import { ClimbChoice, LoopChoiceTiles } from './ClimbChoice';
import { useClimbTiles } from './useClimbTiles';
import { RouteDetails } from './RouteDetails';
import { WishChips } from './WishChips';
import { hasOfflineKeeping } from '../../../integrations/deviceShell';
import { nameAround } from '../../../state/offline';
import { OfflineSheet } from '../../offline/OfflineSheet';
import { SourcesSheet } from './SourcesSheet';
import { Ground, PreStartCard } from './PreStart';
import { useHoldTap } from '../useHoldTap';
import { TurnsAhead } from '../guide/TurnsAhead';
import { GpxFallback } from './GpxFallback';
import { MoreBelow } from './MoreBelow';

const dim = { color: 'var(--color-ink-dim)' };
const amber = { color: 'var(--color-warning)' };

type Done = { send: RouteSendOutcome } | { file: RouteFileResult } | 'busy' | undefined;

// What the main button does with this route, and the outcome of the last tap. In the Android app you run the route
// with cues and the watch is the button beside it; elsewhere sharing the route is the main button.
function useRouteActions(model: RouteSearchModel, style: RouteStyle | undefined, proposal: Pick<RouteProposal, 'points' | 'distanceM'> | undefined, date: string, templateId: string, onTake?: () => void, sessionId?: string) {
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
    model.hold?.();
    setDone('busy');
    const gpx = routeGpx(proposal.points, gpxCourseName(style, proposal.distanceM));
    const asked = sig;
    sigNow.current = sig;
    const result: Done = model.sender ? { send: await sendRouteGpx(gpx, style, date, model.sender) } : { file: await saveRouteGpx(gpx, style, date) };
    if (routeLeft(result)) onTake?.();
    // Another route came meanwhile: this outcome is not about what is on the screen.
    if (mounted.current && sigNow.current === asked) setDone(result);
  };
  const line = routeOutcomeLine(!!model.sender, done === 'busy' ? undefined : done, brand);
  return { canRun, ahead: canRun ? proposal.points : undefined, busy: done === 'busy', share, line, shareLabel: model.sender ? watchText.route.label : text.gpx, run: () => { if (proposal) { model.hold?.(); onTake?.(); openGuidedRun(proposal.points, templateId, sessionId); } } };
}

// `ways`: the other ways to do this training, as a switch above the row of places; `programme` is what the screen
// shows in place of the map when the chosen way is indoors and `how` under the ways switch. `kept`: the route that is kept with this training; it is
// on the map and in the panel until you ask for another. `keep`: keep this route with the training. `onTake`: you run the
// route on the screen, or it went out. `onWithout`: your own way, without a route.
export interface StartWaysUi extends StartWays { onPick: (key: string) => void; programme?: ReactNode; how?: ReactNode }

export function RouteStartScreen({ sessionId, template, model, date, onClose, onDecline, onWithout, onTake, advisedSpot, ways, keep, share, kept: keptNow }: { /** The planned training, for its steps while you run. */ sessionId?: string; template: SessionTemplate; model: RouteSearchModel; date: string; onClose: () => void; onDecline: () => void; onWithout?: () => void; onTake?: () => void; advisedSpot?: 'origin' | RoutePoint; ways?: StartWaysUi; keep?: { busy: boolean; failed?: boolean; onKeep: () => void }; share?: MapShare; kept?: KeptUi }) {
  const screenRef = useRef<HTMLDivElement>(null);
  const holdTap = useHoldTap('', !!model.swapped);
  const grow = useMapGrow(share, screenRef);
  // No sheetRef: a map is dragged, so this screen does not close on a swipe down. The back button works.
  const { closing, requestClose } = useSheetClose(onClose, grow.closeMs, undefined, grow.shrink);
  useFreeRotation();
  const [size, setSize] = useState<TraySize>(TRAY_START);
  const { box: trayBox, cover } = useCover();
  // The details under the route card, opened by its height line; they stand in the open panel.
  const [details, setDetails] = useState(false);
  const detailsOpen = details && size === 'open';
  const openDetails = () => { setSize('open'); setDetails(!detailsOpen); };
  const [sources, setSources] = useState(false);
  const [offline, setOffline] = useState<{ name: string; lat: number; lon: number }>();
  const { stage, picked, pickedOutcome, other } = model;
  const proposal = pickedOutcome?.ok ? pickedOutcome.proposal : undefined;
  // While a kept route is being removed it stays on the screen, so nothing changes under your finger as it closes.
  const [removing, setRemoving] = useState<KeptUi>();
  const kept = removing ?? keptNow;
  const indoor = !!ways?.indoor;
  const showKept = !!kept && !kept.changing && !indoor;
  async function remove() {
    if (!kept) return false;
    setRemoving(kept);
    const ok = await kept.onRemove().catch(() => false);
    if (ok) requestClose();
    else setRemoving(undefined);
    return ok;
  }
  const sameKept = useAnotherThanKept(model, kept);
  // The same outline around the climb as on the map of the Briefing.
  const piece = useMemo(() => (proposal ? climbStretch(proposal) : undefined), [proposal]);
  // What was on the map stays there, quietly, while another search runs. A failed search gives it back only when it
  // still starts at the marked place and is of this training and way.
  const scope = JSON.stringify([template.id, ways?.all.find((w) => w.chosen)?.key ?? '', model.trainingTarget]);
  const shown = useLastShown(showKept ? kept.route : proposal, showKept ? kept.route.style : picked, scope, showKept ? kept.route.points[0] : model.searchAt, !showKept && !!model.heightFromTiles);
  const failed = !showKept && !indoor && (stage === 'timeout' || stage === 'offline');
  const asking = { scope, at: model.searchAt };
  const old = failed ? handedBack(shown, asking) : undefined;
  // The stretches you asked to avoid, in order, so the map can show the last one that holds.
  const [avoidedLines, setAvoidedLines] = useState<RoutePoint[][]>([]);
  const avoidCount = model.adjust?.avoid.length ?? 0;
  // The stretch of the old loop you tapped, as long as that holds.
  const avoidedStretch = avoidCount > 0 ? avoidedLines[avoidCount - 1] : undefined;
  const actions = useRouteActions(model, showKept ? kept.route.style : old?.style ?? picked, showKept ? kept.route : proposal ?? old?.route, date, template.id, onTake, sessionId);
  const places = useStartPlaces(model, template.id, advisedSpot);
  // The switch holds the ways, the row the places. The advice is one star: a way that has it takes it from the places.
  const waysNow = switchWays(ways);
  // A way that alternates says how, with the minutes of its own example.
  const alternates = findModalityByKey(ways?.all.find((w) => w.chosen)?.key)?.rhythm;
  const rhythmLine = alternates ? text.rhythm(alternates.runMin, alternates.walkMin) : undefined;
  const wayAdvised = waysNow.some((w) => w.advised && w.key !== ways?.routeKey);
  const cards = showKept || indoor ? [] : places.cards.map((c) => ({ ...c, advised: c.advised && !wayAdvised }));
  const pickCard = (card: (typeof cards)[number]) => {
    places.pick(places.cards.find((c) => c.key === card.key) ?? card);
  };
  const hereCard = cards[0]?.origin ? cards[0] : undefined;
  const startHere = hereCard && (() => {
    if (hereCard.chosen && !places.failed) return false;
    pickCard(hereCard);
    return true;
  });
  // Keeping the present spot as a place of your own: only when you stand somewhere that is not one yet.
  const spot = !keep && stage !== 'searching' && !showKept && !indoor && hereCard?.chosen && !hereCard.home && model.mePoint && !savedAt(model.mePoint, model.savedPlaces ?? []) ? model.mePoint : undefined;
  const keepPoint = model.keepPoint;
  const keepAs = keepPoint && { suggested: nextPlaceName(model.savedPlaces ?? [], text.placeName), save: keepPoint };
  // Each at its own fixed spot: the ways first, the places under them. Not in the strip.
  const waySwitch = size !== 'strip' && <WaySwitch ways={waysNow} onWay={(key) => ways?.onPick(key)} />;
  const placesNow = size !== 'strip' && cards.length > 0;
  const [searchPlace, setSearchPlace] = useState(false);
  // Only where a start is chosen: not indoors and not with a kept route.
  const canSearchPlace = !indoor && !showKept && !!model.choosePlace;
  const goBack = failed ? cardToGoBack(places.cards, shown, asking) : undefined;
  const failLine = stage === 'timeout' ? text.noRouteInTime : model.failLine;
  const stays = kept?.changing && <KeptStays line={sameKept ? text.sameAsKept : text.keptStays} onStay={kept.onStay} />;
  const onOther = canSearchPlace ? { onOther: () => setSearchPlace(true) } : {};
  const failure = failed && <FailedBlock {...onOther} stays={stays} line={failLine} onRetry={model.retry} target={model.target} date={date} {...(old ? { old: old.route } : {})} {...(goBack ? { back: { name: goBack.origin ? text.backHere : text.backTo(goBack.name), go: () => places.pick(goBack) } } : {})} />;
  // A loop given back keeps its way there.
  const away = showKept || (failed && !old) ? undefined : places.away;
  const start = showKept ? kept.route.points[0] : old?.points[0] ?? model.mapStartPoint;
  // While your position is asked, or did not come, there is no start to show: the map stands around Thuis or the town.
  // Thuis rounded (about 100 m), or the centre of the tiles asked is your door.
  const locating = !showKept && stage === 'searching' && !!model.locating;
  const asks = !showKept && !indoor && stage === 'ask';
  const town = model.lat !== undefined && model.lon !== undefined ? { lat: model.lat, lon: model.lon } : undefined;
  const around = locating || asks ? waitMapCenter({ ...(asks && model.askCenter ? { ask: model.askCenter } : {}), ...(model.homePoint ? { home: model.homePoint } : {}), ...(town ? { town } : {}) }) : undefined;
  const noStart = locating || asks;
  const at = places.cards.find((c) => c.chosen && !c.origin);
  // The town, so a kept map still says something when you see it in a list.
  const openOffline = (point: RoutePoint) => void (at ? Promise.resolve(at.name) : nameAround(point)).then((name) => setOffline({ name, lat: point.lat, lon: point.lon }));
  const onMap = asks || (!!start && (showKept || failed || stage === 'plans' || stage === 'searching'));
  const searching = stage === 'searching';
  const beside = searching && besideSearch(shown?.points[0], model.mapStartPoint);
  const ghost = useMemo(() => (beside && shown ? [{ ...shown, ghost: true as const }] : NO_ROUTES), [beside, shown]);
  const keptRoutes = useMemo(() => (showKept ? [{ style: kept.route.style, points: kept.route.points, ...(kept.route.hill ? { hill: kept.route.hill } : {}) }] : undefined), [showKept, kept]);
  const oldRoutes = useMemo(() => (old ? [{ style: old.style, points: old.points }] : undefined), [old]);
  // The choice of climbing or distance stays on screen after it solved what asked for it.
  const loopRows = model.loopChoice?.rows ?? [];
  const adjusted = model.adjustLine !== '' || loopRows.some((r) => r.picked && !r.advised);
  // What your last tap gave back; how the search was steered is the app's own business, but a stretch you avoided is
  // said. After "Andere route" only what failed is said: the line and the button under the card say the rest.
  const avoided = avoidCount > 0 && model.adjustLine ? routeWayText.adjust.avoided(avoidCount) : '';
  const failedTap = model.adjustFail || other.failLine;
  const said = other.busy ? text.searchingOther : failedTap || (kept?.changing ? '' : other.note || avoided);
  // Why there is no loop, or only one kind.
  const failure1 = model.plans && !model.more ? loopFailures(model.plans, model.order, model.target.ascentM < MIN_ASCENT_TARGET_M, model.target)[0] : undefined;
  // Start lines that only repeat what the chosen card or the ring shows.
  const usual = [routeWayText.start.exact, routeWayText.start.tap, ...(model.placeStart ? [routeWayText.start.at(model.placeStart.name)] : [])];
  const { tiles, short } = useClimbTiles(model, showKept ? undefined : proposal, places.hills);
  const why = failure1 && missingKindLine(failure1, ROUTE_STYLE_NAME, aimWord(model.target), !!tiles?.places.length);
  const climbShown = !!model.ascent || short;
  const status = cardStatus({ failed: model.order.some((s) => model.okStyles.includes(s)) && !climbShown ? why : undefined, startLine: model.startLine, usual, found: climbShown || proposal?.hill ? [] : model.foundLines, mapLine: model.mapLine });
  const message = cardMessage({ answer: !!said, climb: !!tiles, better: !!model.takeBetter, searching: !!model.more, status: !!status });
  // The card itself has the way back to the proposal: not a second time under the wishes.
  const backInCard = message === 'answer' && !!avoided && said === avoided;
  const climbNode = tiles && <ClimbChoice tiles={tiles} open={size === 'open'} onAccept={() => model.ascent?.accept()} onUndo={() => model.ascent?.undo()} onLater={() => model.ascent?.later()} onPlace={pickCard} />;
  // A tap on the map while a loop of this search is on it: past that spot, or around that stretch. One search per tap.
  const steer = !showKept && !old && stage === 'plans' && proposal && !model.more && !other.busy ? proposal : undefined;
  const tapActions = steer && ((point: RoutePoint) => {
    const piece = pieceAround(steer.points, point);
    return [
      ...(other.available ? [{ label: text.via, run: () => other.applyVia(point) }] : []),
      ...(piece ? [{ label: text.avoid, run: () => { setAvoidedLines((all) => [...all.slice(0, avoidCount), piece.points]); model.avoidStretch(piece); } }] : []),
    ];
  });
  const row = cards.length > 0 && <WhereRow cards={cards} {...(proposal?.hill && proposal.repeats ? { hillTimes: proposal.repeats } : {})} onPick={pickCard} {...(canSearchPlace ? { onSearch: () => setSearchPlace(true) } : {})} />;
  const placeRow = <>{waySwitch}{placesNow && row}</>;

  // A place you chose is somewhere else: getting there comes first, in the maps app of the phone.
  const main = away
    ? <AwayLink away={away} />
    : (
      <PrimaryButton fullWidth={false} disabled={!actions.canRun && (actions.busy || !(showKept || proposal || old))} onClick={actions.canRun ? actions.run : () => void actions.share()}>
        {actions.canRun ? guideText.open : actions.shareLabel}
      </PrimaryButton>
    );
  // While a search runs the button is inert and already says its final word, so it never changes under the thumb.
  const cuesThere = routeCues();
  const finalWord = cuesThere !== null && cuesThere !== 'missing' ? guideText.open : actions.shareLabel;
  const waiting = away
    ? <PrimaryButton fullWidth={false} disabled><span className="flex items-center justify-center gap-2 whitespace-nowrap"><Icon name={TRAVEL_ICON[away.mode]} size={20} />{text.go[away.mode]}</span></PrimaryButton>
    : <PrimaryButton fullWidth={false} disabled>{finalWord}</PrimaryButton>;
  const outcome = actions.line && <p role="status" className="pt-1 text-xs leading-snug" style={actions.line.warn ? amber : dim}>{actions.line.text}</p>;
  const shared = showKept ? kept.route : proposal ?? old?.route;
  // After sharing to a watch app the file has its button under the main button.
  const fileBelow = !!outcome && !!model.sender && !!shared;
  const iconButton = 'flex min-h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl border disabled:opacity-40';
  const iconStyle = { borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' };

  // What scrolls and what stays: the main button never leaves the screen.
  let tray: ReactNode;
  let foot: ReactNode;
  const buttons = (
    <>
      <div className="flex items-stretch gap-2">
        {main}
        {(actions.canRun || away) && (
          <button type="button" aria-label={text.share} title={text.share} disabled={actions.busy} onClick={() => void actions.share()} className={iconButton} style={iconStyle}>
            <Icon name="horloge" size={20} />
          </button>
        )}
        {keep && !showKept && !old && (
          <button type="button" aria-label={SAVED_ROUTE_TEXT.save} title={SAVED_ROUTE_TEXT.save} disabled={keep.busy} onClick={keep.onKeep} className={iconButton} style={iconStyle}>
            <Icon name="bewaar" size={20} />
          </button>
        )}
      </div>
      {/* The way there is the main button, and the start stays beside it: the phone does not always know you arrived. */}
      {away && actions.canRun && <SecondaryButton onClick={actions.run}>{guideText.open}</SecondaryButton>}
      {outcome}
      {fileBelow && <GpxFallback key={shared.distanceM} points={shared.points} style={showKept ? kept.route.style : old?.style ?? picked ?? 'simple'} distanceM={shared.distanceM} date={date} hold={model.hold} onTake={onTake} />}
      {keep?.failed && !showKept && <p role="status" className="text-xs leading-snug" style={amber}>{SAVED_ROUTE_TEXT.saveFailed}</p>}
    </>
  );
  const early = stage === 'no-place' || stage === 'reading' || stage === 'first-question';
  const elsewhere = (no: boolean) => no && (
    <>
      {model.plus && size !== 'open' && <div><TextButton tone="ink" icon="verder" onClick={openDetails}>{model.plus.title}</TextButton></div>}
      {size === 'open' && model.plus && <RouteDetails model={model} date={date} />}
    </>
  );
  if (early && !showKept) {
    tray = size === 'strip' ? undefined : (
      <div className="flex flex-col gap-2 pb-3">
        {waySwitch}
        {stage === 'no-place' && placesNow && row}
        <PreStartCard model={model} onDecline={() => { onDecline(); requestClose(); }} {...(onWithout ? { onWithout: () => { onWithout(); requestClose(); } } : {})} />
      </div>
    );
  } else if (showKept) {
    if (size === 'strip') {
      foot = (
        <>
          <div className="flex items-center justify-between gap-3">
            <Facts proposal={kept.route} target={model.trainingTarget} short calm />
            <span className="flex shrink-0 whitespace-nowrap">{main}</span>
          </div>
          {outcome}
        </>
      );
    } else {
      tray = (
        <div className="flex flex-col gap-2">
          {placeRow}
          <KeptBlock route={kept.route} target={model.trainingTarget} date={date} onOther={kept.onOther} onRemove={remove} {...(rhythmLine ? { rhythm: rhythmLine } : {})} />
        </div>
      );
      foot = buttons;
    }
  } else if (old) {
    if (size === 'strip') {
      foot = (
        <>
          <div className="flex items-center justify-between gap-3">
            <p role="status" className="min-w-0 text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{failLine}</p>
            <span className="flex shrink-0"><SecondaryButton tone="ink" onClick={model.retry}>{text.again}</SecondaryButton></span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <Facts proposal={old.route} target={model.target} short />
            <span className="flex shrink-0 whitespace-nowrap">{main}</span>
          </div>
          {outcome}
        </>
      );
    } else {
      tray = (
        <div className="flex flex-col gap-2">
          {placeRow}
          {failure}
        </div>
      );
      foot = buttons;
    }
  } else if (searching) {
    // The strip stays a strip: one line says what happens, the steps show from the middle size on.
    tray = size === 'strip'
      ? <p role="status" className="flex min-h-[52px] items-center text-sm" style={dim}>{text.searching}</p>
      : (
        <div className="flex flex-col gap-2">
          {placeRow}
          <RouteSearching compact key={model.searchKey} steps={model.steps} current={model.currentStep} limitLine={model.limitLine} limitMs={model.limitMs} height="150px" />
          {stays}
        </div>
      );
    foot = <div className="flex">{waiting}</div>;
  } else if (asks) {
    // Your position did not come: the panel says so where the route would stand, and the places stay to choose from.
    tray = size === 'strip'
      ? <div className="flex min-h-[52px] items-center justify-between gap-3"><p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{model.ask?.line}</p><span className="flex shrink-0"><SecondaryButton onClick={model.retryHere}>{text.again}</SecondaryButton></span></div>
      : <div className="flex flex-col gap-2 pb-3">{placeRow}<FailedBlock {...onOther} line={model.ask?.line ?? ''} onRetry={model.retryHere} target={model.target} />{stays}</div>;
  } else if (failed) {
    // No loop from the marked place: none to run, only another try or the way back.
    tray = size === 'strip'
      ? <div className="flex min-h-[52px] items-center justify-between gap-3"><p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{failLine}</p><span className="flex shrink-0"><SecondaryButton onClick={model.retry}>{text.again}</SecondaryButton></span></div>
      : <div className="flex flex-col gap-2 pb-3">{placeRow}{failure}</div>;
  } else if (!proposal || !picked) {
    // No route here: why, the way back to another place and another try. The strip keeps one line.
    tray = (
      <div className="flex flex-col gap-2">
        {placeRow}
        <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{why ?? text.noRoute}</p>
        {size !== 'strip' && model.mapRetry && (
          <div className="flex items-center justify-between gap-2">
            <p role="status" className="min-w-0 text-sm leading-snug" style={model.mapRetry.calm ? dim : amber}>{model.mapRetry.line}</p>
            <TextButton tone="dim" disabled={model.mapRetry.busy} onClick={model.mapRetry.run}>{text.again}</TextButton>
          </div>
        )}
        {size !== 'strip' && (
          <div className="flex flex-wrap gap-x-5">
            <TextButton tone="dim" onClick={model.retry}>{text.retry}</TextButton>
            {canSearchPlace && <TextButton tone="dim" onClick={() => setSearchPlace(true)}>{text.otherPlace}</TextButton>}
            {adjusted && <TextButton tone="dim" onClick={model.resetAdjust}>{text.backToProposal}</TextButton>}
          </div>
        )}
        {elsewhere(size !== 'strip')}
        {size !== 'strip' && stays}
      </div>
    );
  } else if (size === 'strip') {
    foot = (
      <>
        <div className="flex items-center justify-between gap-3">
          <Facts proposal={proposal} target={model.target} short />
          <span className="flex shrink-0 whitespace-nowrap">{main}</span>
        </div>
        {outcome}
      </>
    );
  } else {
    tray = (
      <div className="flex flex-col gap-2">
        {placeRow}
        <RouteBlock model={model} style={picked} proposal={proposal} date={date} said={{ line: said, strong: !!failedTap || !other.busy, ...(avoided && said === avoided ? { undo: model.resetAdjust } : {}) }} stays={stays} message={message} {...(status ? { status } : {})} climb={climbNode} climbWaits={size === 'open' && message !== 'climb'} details={detailsOpen} onDetails={openDetails} {...(model.noMap ? { onSources: () => setSources(true) } : {})} />
        {detailsOpen && <RouteDetails model={model} proposal={proposal} date={date} style={picked} fileBelow={fileBelow} onTake={onTake} {...(tiles?.places[0] ? { offered: tiles.places[0] } : {})} />}
        {size === 'open' && (
          <div className="flex flex-col gap-2">
            {rhythmLine && <p className="text-sm leading-snug" style={dim}>{rhythmLine}</p>}
            {/* The choice is about "Heen en weer", so a tap shows that loop. */}
            <LoopChoiceTiles rows={loopRows} onPick={(priority) => { model.loopChoice?.pick(priority); if (picked !== 'simple') model.setChosen('simple'); }} />
            <WishChips model={model} />
            {panelLines({ why, startLine: model.startLine, usual, inCard: message === 'status' ? status : undefined }).map((line) => <p key={line} className="text-sm leading-snug" style={dim}>{line}</p>)}
            {/* A loop past your own point: the way back takes the place of the hint, so the chips stay two rows. */}
            {model.other.viaActive ? <div><TextButton tone="dim" disabled={model.other.busy} onClick={model.other.clearVia}>{text.noVia}</TextButton></div> : tapActions && <p className="text-xs leading-snug" style={dim}>{text.tapHint}</p>}
            {adjusted && !backInCard && <div><TextButton tone="dim" onClick={model.resetAdjust}>{text.backToProposal}</TextButton></div>}
          </div>
        )}
      </div>
    );
    foot = buttons;
  }

  return (
    <Portal>
      {actions.ahead && <TurnsAhead points={actions.ahead} search={model} />}
      <div
        ref={screenRef}
        role="dialog"
        aria-label={text.screen}
        inert={closing}
        onClickCapture={holdTap}
        className={`fixed inset-0 z-50 flex flex-col bg-bg ${grow.fade(closing)}`}
        // With the panel at the bottom it runs to the edge itself (StartTray.tsx), so the main button stands where the
        // bar of the Briefing has it.
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}
      >
        <div className="flex h-11 shrink-0 items-center px-2">
          <button type="button" onClick={requestClose} aria-label={text.back} className="flex h-11 min-w-[44px] items-center gap-1 pr-2 text-sm font-medium" style={{ color: 'var(--color-ink)' }}>
            <Icon name="terug" size={20} />
            {text.back}
          </button>
          <div className="min-w-0 flex-1 truncate pr-2 text-right"><Eyebrow tone="var(--color-ink-dim)">{indoorWord(template.name)}</Eyebrow></div>
        </div>
        {indoor ? (
          // Indoors there is no map: what you do there, and the same row to choose another way or a place outside.
          <>
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-8 pt-1">{ways?.programme}</div>
            <StartTray size={size} onSize={setSize} footer={<div className="flex"><SecondaryButton tall tone="ink" onClick={requestClose}>{text.done}</SecondaryButton></div>}>{size !== 'strip' && <div className="flex min-h-full flex-col gap-2">{waySwitch}{ways?.how}</div>}</StartTray>
          </>
        ) : (
          // The map fills the screen and the panel lies over it: fold the panel in and the whole map is there.
          <div className="relative min-h-0 flex-1">
            <div className="absolute inset-0">
              {!onMap ? <Ground /> : <RouteMap
                full
                cover={cover}
                routes={keptRoutes ?? oldRoutes ?? (searching ? ghost : asks ? NO_ROUTES : model.mapRoutes)}
                chosen={showKept ? kept.route.style : old?.style ?? (searching || asks ? undefined : picked)}
                {...(noStart ? { center: around } : { start })}
                base={model.base}
                {...(!showKept && model.sketch ? { sketch: model.sketch } : {})}
                onChoose={showKept || searching || old ? NO_CHOICE : model.setChosen}
                onStart={showKept ? noStartHere : model.startOnMap}
                onNoMap={model.markNoMap}
                photo={model.photo}
                onPhoto={model.setPhoto}
                // At a place you travel to, where you are now is far off the map of the route.
                me={away ? undefined : model.mePoint}
                piece={showKept || old ? undefined : avoidedStretch ?? (searching ? undefined : piece)}
                pieceAvoided={!!avoidedStretch}
                share={share}
                tapped={showKept ? undefined : model.tapPoint}
                hasHome={model.hasHome}
                {...(startHere ? { onMe: startHere } : {})}
                // The pin button does what the card "Vanaf hier" does, so only without that card.
                noPin={placesNow && !!hereCard}
                {...(keepAs && !showKept ? { keepAs, ...(spot ? { spot } : {}) } : {})}
                onMakeHome={showKept ? undefined : model.makeHome}
                heights={!showKept && (old ? old.heights : model.heightFromTiles)}
                {...(showKept || places.listed ? {} : { keepName: model.keepName, onKeep: model.keepPlace })}
                {...(tapActions ? { tapActions } : {})}
                onInfo={() => setSources(true)}
                {...(start && hasOfflineKeeping() ? { onOffline: () => openOffline(start) } : {})}
              />}
            </div>
            <div ref={trayBox} className="absolute inset-x-0 bottom-0" data-grow-tray=""><StartTray over size={size} onSize={setSize} footer={foot}>{size !== 'strip' && tray ? <>{tray}<MoreBelow /></> : tray}</StartTray></div>
          </div>
        )}
      </div>
      {offline && <OfflineSheet place={offline} onClose={() => setOffline(undefined)} />}
      {searchPlace && <NewPlaceSheet saved={model.savedStarts} chosen={model.startChip} onPickSaved={(c) => model.pickStart(c)} {...(model.startChip === 'other' && model.placeStart ? { loose: model.placeStart.name } : {})} onPick={model.choosePlace} nearby={model.nearby} spot={{ places: model.savedPlaces ?? [], ...(model.homePoint ? { center: model.homePoint } : {}) }} onClose={() => setSearchPlace(false)} />}
      {/* While it closes nothing acts: not the screen (inert) and not the page below, or a double tap would hit the
          main button or "Terug" of the Briefing. A tap meant for that page in this short moment is lost, which is the
          lesser evil. A layer of its own, because the clip of the screen also clips where it catches taps. */}
      {closing && <div aria-hidden="true" data-closing="" className="fixed inset-0 z-50" />}
      {sources && <SourcesSheet model={model} onClose={() => setSources(false)} />}
    </Portal>
  );
}

const NO_ROUTES: RouteSearchModel['mapRoutes'] = [];
const NO_CHOICE = () => undefined;
// On a kept route a tap on the map starts nothing: it says where the choice is.
const noStartHere = async () => ({ ok: false as const, line: text.noStartHere });
