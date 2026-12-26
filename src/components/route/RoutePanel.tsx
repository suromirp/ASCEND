// Two loops for a running training, "Simpel" and "Avontuurlijk", each with distance, climb and a
// GPX file. The panel calculates and plans nothing. The first time it asks whether ASCEND may
// search, with what leaves the phone. The map appears with the loops, so it can fit them all.

import { PHOTO_SOURCES_LINE } from '../../integrations/aerialImagery';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { SessionTemplate } from '../../models/training';
import type { RouteProposal, RouteStyle, RouteTarget, LineHeightKind } from '../../models/route';
import { targetText } from '../../engine/route/routeTarget';
import { walkPlanText } from '../../engine/route/walkPlan';
import { ascentMargin, CALIBRATION_PAIRS, type HeightPair } from '../../engine/route/heightCalibration';
import { LoopMark } from './LoopMark';
import { MIN_ASCENT_TARGET_M, type PlanOutcome } from '../../engine/route/planner/planInput';
import { climbStretch } from '../../engine/route/planner/lineClimbs';
import { failureLine } from '../../engine/route/planner/outcomeNotes';
import { proposalFacts, proposalNotes } from '../../engine/route/planner/proposalText';
import { gpxCourseName, routeGpx } from '../../engine/route/gpx';
import { type RouteSendOutcome } from '../../engine/route/routeSend';
import { useWatchBrand } from '../integrations/useWatchBrand';
import { watchText } from '../../text/watch';
import { runRouteText } from '../../text/runRoute';
import { RouteSearching } from './RouteSearching';
import { saveRouteGpx, type RouteFileResult } from '../../storage/route/routeFile';
import { sendRouteGpx } from '../../storage/route/routeSend';
import type { FileSender } from '../../integrations/fileSender';
import { OSM_COPYRIGHT } from '../../integrations/overpass';
import { MAPTERHORN_ATTRIBUTION } from '../../integrations/elevationTiles';
import { TextButton } from '../core/TextButton';
import { RouteMap } from './RouteMap';
import type { MapRoute } from '../../engine/route/routeMap';
import { NO_PLACE_LINE, OFFLINE_LINE, ROUTE_MAP_HEIGHT, TIMEOUT_LINE, loopFallback, loopLines, loopTitle, pickTransition, routeOutcomeLine, routeSheetParts, type RouteSheetPart } from '../../engine/route/routeSheet';
import { ROUTE_STYLE_NAME } from '../../engine/route/sessionRoute';
import { ADVICE_TEXT, splitLoopNotes } from '../../engine/route/placeAdviceUi';
import { useMotionMode } from '../core/motion';
import { Icon } from '../core/icons';
import { Chip, Eyebrow, PrimaryButton } from '../core/ui';
import { useRouteSearch } from './search/useRouteSearch';
import type { RouteSearchModel } from './search/routeSearchModel';
import { NewPlaceSheet } from './NewPlaceSheet';
import { startTrio } from '../../engine/route/places';
import { RouteAdjust } from './RouteAdjust';
import { OtherLoop } from './OtherLoop';
import { RunLoopButton } from './guide/RunLoopButton';
import { RouteMapFull } from './RouteMapFull';
import { RouteInfo } from './RouteInfo';
import { RouteAscentAsk, RouteLoopChoice, RouteMapMissing, RouteOutdoorPlus } from './RouteClimbRows';

// Out and back without repeats is the same road both ways, not a slope.
const styleLine = (style: RouteStyle, target: Pick<RouteTarget, 'hillRepeats'>): string =>
  style === 'adventure' ? 'Eén lus langs verschillende hellingen en paden.' : target.hillRepeats === false ? 'Dezelfde weg heen en terug.' : 'Dezelfde helling op en af.';

// The main button for the chosen loop, with only the outcome of a tap below it. `climbMarked`:
// the slope is highlighted on the map (no piece chosen in "Per stuk").
export function ChosenLoop({ style, proposal, date, target, sender, climbMarked = true }: { style: RouteStyle; proposal: RouteProposal; date: string; target: RouteTarget; sender: FileSender | null; climbMarked?: boolean }) {
  // The last outcome of one of the two buttons; 'busy' while one runs.
  const brand = useWatchBrand();
  const [done, setDone] = useState<{ send: RouteSendOutcome } | { file: RouteFileResult } | 'busy' | undefined>();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const gpx = routeGpx(proposal.points, gpxCourseName(style, proposal.distanceM));

  async function download() {
    setDone('busy');
    const file = await saveRouteGpx(gpx, style, date);
    if (mounted.current) setDone({ file });
  }

  async function send() {
    setDone('busy');
    const result = await sendRouteGpx(gpx, style, date, sender);
    if (mounted.current) setDone({ send: result });
  }

  // One line under the buttons: empty until you tap, then the outcome.
  const line = routeOutcomeLine(!!sender, done === 'busy' ? undefined : done, brand);
  const { info } = loopLines(proposal, target, proposalNotes(proposal, target, climbMarked));

  return (
    <div className="flex flex-col gap-1">
      <div className="empty:hidden pb-2"><RunLoopButton telling points={proposal.points} /></div>
      <div>
        {sender
          ? <PrimaryButton disabled={done === 'busy'} onClick={() => void send()}>{watchText.route.label}</PrimaryButton>
          : <PrimaryButton disabled={done === 'busy'} onClick={() => void download()}>GPX downloaden</PrimaryButton>}
      </div>
      {sender && <div><TextButton tone="dim" disabled={done === 'busy'} onClick={() => void download()}>GPX downloaden</TextButton></div>}
      {/* Empty and without height before a tap; after it room for three lines. */}
      <p role="status" className={`${line ? 'min-h-[50px] ' : ''}text-xs leading-snug`} style={{ color: line?.warn ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>{line?.text ?? ''}</p>
      {info.map((note) => (
        <p key={note} className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{note}</p>
      ))}
    </div>
  );
}

// No network or a slow route planner: the line and "Opnieuw zoeken" in place of the map. `line`
// comes from useRouteSearch. With `model`, a time limit also offers "Andere plek" as a quick way
// to another start.
export function RouteFailure({ kind, onRetry, height, line, model }: { kind: 'offline' | 'timeout'; onRetry: () => void; height?: string; line?: string; model?: RouteSearchModel }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex w-full flex-col items-start justify-center gap-1 rounded-xl border px-5" style={{ height: ROUTE_MAP_HEIGHT, ...(height ? { height } : {}), borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)' }}>
      <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{line || (kind === 'offline' ? OFFLINE_LINE : TIMEOUT_LINE)}</p>
      <div className="flex flex-wrap gap-x-5">
        <TextButton tone="dim" onClick={onRetry}>Opnieuw zoeken</TextButton>
        {kind === 'timeout' && model && <TextButton tone="dim" onClick={() => setOpen(true)}>Andere plek</TextButton>}
      </div>
      {open && model && (
        <NewPlaceSheet saved={model.savedStarts} chosen={model.startChip} onPickSaved={(c) => model.pickStart(c)} onPick={model.choosePlace} nearby={model.nearby} onClose={() => setOpen(false)} />
      )}
    </div>
  );
}

// Your position failed: the reason, "Opnieuw", and a map without loops where a tap sets the ring
// and "Start hier" searches from there. The map centre is no start point. Never fall back to
// "Thuis" silently. The map is still: a swipe scrolls the page.
export function AskStart({ model, height, onFull }: { model: RouteSearchModel; height?: string; onFull?: () => void }) {
  if (!model.ask) return null;
  const line = <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{model.ask.line}</p>;
  // A plain text button in ink: this is the choice here, not the mint button below.
  const again = <TextButton tone="dim" style={{ color: 'var(--color-ink)' }} onClick={model.retryHere}>Opnieuw</TextButton>;
  const center = model.askCenter;
  if (!center) {
    return (
      <div className="flex w-full flex-col items-start justify-center gap-1 rounded-xl border px-5" style={{ height: ROUTE_MAP_HEIGHT, ...(height ? { height } : {}), borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)' }}>
        {line}
        {again}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      {line}
      <div>{again}</div>
      <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{center.line}</p>
      <RouteMap routes={NO_ROUTES} chosen={undefined} center={center.kind === 'overview' ? undefined : center.point} base={model.base} onChoose={ignoreChoice} onStart={model.startOnMap} onNoMap={model.markNoMap} photo={model.photo} onPhoto={model.setPhoto} me={model.mePoint} tapped={model.tapPoint} hasHome={model.hasHome} onMakeHome={model.makeHome} still {...(onFull ? { onBigger: onFull } : {})} {...(height ? { height } : {})} />
    </div>
  );
}
const NO_ROUTES: MapRoute[] = [];
const ignoreChoice = () => undefined;

// Amber is for safety and a missed goal; a piece out and back and a walk that is too long are
// dimmed.
const amberAndQuiet = (p: RouteProposal, target: RouteTarget) => splitLoopNotes(p, target, proposalNotes(p, target));

// A loop as a row to choose: the chosen one has an ink border, the mint accent is the loop on
// the map. A warning sits in amber in its own line; a loop that could not be made is plain text.
export function LoopRow({ style, outcome, picked, onMap, target, motion, onChoose, pairs }: { style: RouteStyle; outcome: PlanOutcome; picked: boolean; onMap: boolean; target: RouteTarget; motion: 'full' | 'calm' | 'off'; onChoose: () => void; pairs?: HeightPair[] }) {
  const dim = { color: 'var(--color-ink-dim)' };
  if (!outcome.ok) {
    return (
      <div className="flex min-h-[56px] flex-col justify-center rounded-xl border px-3 py-2" style={{ borderColor: 'var(--color-card-border)' }}>
        <Eyebrow tone="var(--color-ink-dim)">{ROUTE_STYLE_NAME[style]}</Eyebrow>
        <p className="text-sm leading-snug" style={dim}>{styleLine(style, target)}</p>
        <p className="text-sm leading-snug" style={dim}>{failureLine(style, outcome, target.ascentM < MIN_ASCENT_TARGET_M, target)}</p>
      </div>
    );
  }
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={onChoose}
      className="flex min-h-[56px] w-full items-center gap-3 rounded-xl border px-3 py-2 text-left"
      style={{ borderColor: picked ? 'var(--color-ink)' : 'var(--color-card-border)', background: picked ? 'var(--color-raised)' : 'transparent', transition: pickTransition(motion) }}
    >
      <span className="min-w-0 flex-1">
        <span className="block"><Eyebrow as="span" tone="var(--color-ink-dim)">{onMap ? `${ROUTE_STYLE_NAME[style]} · ${picked ? runRouteText.chosenLine : runRouteText.otherLine}` : ROUTE_STYLE_NAME[style]}</Eyebrow></span>
        <span className="block text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{loopTitle(outcome.proposal, target, proposalNotes(outcome.proposal, target))}</span>
        <span className="block text-sm tabular-nums leading-snug" style={dim}>{proposalFacts(outcome.proposal, target)}<LoopMark proposal={outcome.proposal} target={target} />{pairs && <AscentMarginMark ascentM={outcome.proposal.ascentM} kind={outcome.proposal.height?.kind} pairs={pairs} />}</span>
        {amberAndQuiet(outcome.proposal, target).amber.map((note) => (
          <span key={note} className="block text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{note}</span>
        ))}
        {amberAndQuiet(outcome.proposal, target).quiet.map((note) => (
          <span key={note} className="block text-sm leading-snug" style={dim}>{note}</span>
        ))}
      </span>
      {picked && <span className="shrink-0" style={{ color: 'var(--color-ink)' }} aria-hidden><Icon name="vinkje" size={18} /></span>}
    </button>
  );
}

// No clean loop for "Rondje": possibly the sentence that there is none and the button "Heen en
// weer".
export function LoopFallback({ proposal, target, simpleOk, onSimple }: { proposal: RouteProposal; target: RouteTarget; simpleOk: boolean; onSimple: () => void }) {
  const offer = loopFallback(proposal, target, simpleOk);
  if (!offer) return null;
  return (
    <div className="flex flex-col">
      {offer.line && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{offer.line}</p>}
      <div className="flex flex-wrap items-center gap-x-4">
        <TextButton tone="dim" icon="verder" onClick={onSimple}>{ROUTE_STYLE_NAME.simple}</TextButton>
      </div>
    </div>
  );
}

// The margin behind a loop's climb ("± 25 m"), and with fewer than five calibrated runs five
// small dots showing how far learning is.
function AscentMarginMark({ ascentM, kind, pairs }: { ascentM: number; kind: LineHeightKind | undefined; pairs: HeightPair[] }) {
  const margin = ascentMargin(ascentM, kind, pairs);
  if (!margin) return null;
  const learning = kind !== undefined && margin.pairs < CALIBRATION_PAIRS;
  return (
    <>
      {` ± ${margin.marginM} m`}
      {learning && (
        <span className="ml-2 inline-flex items-center gap-[3px] align-middle" role="img" aria-label={`${margin.pairs} van ${CALIBRATION_PAIRS} lopen geijkt`}>
          {Array.from({ length: CALIBRATION_PAIRS }, (_, i) => (
            <span key={i} className="inline-block h-[8px] w-[8px] rounded-full border" style={{ borderColor: i < margin.pairs ? 'var(--color-ink)' : 'var(--color-control-border)', background: i < margin.pairs ? 'var(--color-ink)' : 'transparent' }} />
          ))}
        </span>
      )}
    </>
  );
}

// The first question whether ASCEND may search, with what leaves the phone.
export function RouteFirstQuestion({ model, onDecline }: { model: RouteSearchModel; onDecline: () => void }) {
  const dim = { color: 'var(--color-ink-dim)' };
  return (
    <div className="flex flex-col">
      <p className="text-sm leading-snug" style={dim}>Een lus zoeken voor deze {model.trainingTarget.plannedWalk ? 'wandeling' : 'training'}? Kies waar de lus begint. Er gaat geen naam of adres mee.</p>
      <TextButton onClick={() => void model.choose('here')}>Waar je nu bent</TextButton>
      <p className="text-xs leading-snug" style={dim}>
        Bij elke zoektocht wordt je plek één keer gevraagd. Die gaat precies naar de routeplanner (BRouter, anders Valhalla van FOSSGIS); heuvels, paden, water en bos zoekt OpenStreetMap om je plek op ongeveer 100 m, en de hoogte van heuvels komt van Open-Meteo, om hetzelfde punt. De hoogte langs de lus komt uit hoogtetegels van Mapterhorn (een vak van ongeveer 3 km); in Nederland worden twee punten van de lus nagemeten bij PDOK. Na een loop met spoor haalt ASCEND ook de tegels van dat gebied, zonder je spoor. Je plek wordt niet als startpunt bewaard. De kaart haalt kaarttegels rond je plek op bij OpenFreeMap, anders bij OpenStreetMap. {PHOTO_SOURCES_LINE}
      </p>
      <TextButton tone="dim" onClick={() => void model.choose('exact')}>Thuis</TextButton>
      <p className="text-xs leading-snug" style={dim}>
        Een punt dat je bewaart, zoals je deur: tik het op de kaart en kies Bewaar als plek. Het gaat precies naar de routeplanner, naar OpenStreetMap en naar Open-Meteo, net als hierboven, en wordt op dit toestel bewaard; het gaat mee in je back-up. Tot er een Thuis is, begint de lus waar je nu bent.
      </p>
      <TextButton tone="dim" onClick={() => void model.choose('approx')}>Ongeveer</TextButton>
      <p className="text-xs leading-snug" style={dim}>
        Je plek, afgerond op ongeveer een kilometer, gaat naar de routeplanner, naar OpenStreetMap en naar Open-Meteo. De lus begint dan tot ongeveer 700 m van je deur.
      </p>
      <div className="flex flex-wrap gap-x-5">
        <TextButton tone="dim" onClick={onDecline}>Liever niet</TextButton>
      </div>
    </div>
  );
}

// Fixed chips "Waar je nu bent", "Thuis" and "Andere plek", always in the same place so no
// button jumps under your finger. A choice applies to this training and cancels a running search
// (new key). The sheet hangs here so it closes cleanly when a choice changes the state.
export function StartChips({ model }: { model: RouteSearchModel }) {
  const [open, setOpen] = useState(false);
  const trio = startTrio(model.startChips, model.startChip);
  const here = model.startChips.find((c) => c.kind === 'here');
  return (
    <div className="flex flex-col gap-1">
      <Eyebrow tone="var(--color-ink-dim)">Start bij</Eyebrow>
      <div role="group" aria-label="Start bij" className="flex min-w-0 flex-wrap gap-2">
        {here && <span className="shrink-0 whitespace-nowrap"><Chip tone="quiet" selected={trio.hereChosen} onClick={() => model.pickStart(here)}>Waar je nu bent</Chip></span>}
        {trio.home && <span className="shrink-0 whitespace-nowrap"><Chip tone="quiet" selected={trio.home.chosen} onClick={() => model.pickStart(trio.home!.chip)}>Thuis</Chip></span>}
        <span className="shrink-0 whitespace-nowrap">
          <Chip tone="quiet" selected={trio.other.chosen} label={trio.other.name ? `Andere plek: ${trio.other.name}` : undefined} onClick={() => setOpen(true)}>
            Andere plek
            {/* A small arrow: this chip opens a sheet. */}
            <span aria-hidden className="shrink-0"><Icon name="verder" size={14} /></span>
          </Chip>
        </span>
      </div>
      {open && (
        <NewPlaceSheet
          saved={model.savedStarts}
          chosen={model.startChip}
          onPickSaved={(c) => model.pickStart(c)}
          onPick={model.choosePlace}
          nearby={model.nearby}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

// `closing`: the sheet is closing. The search stops at once, so no call goes out after the tap
// on close.
export function RoutePanel({ template, date, onDecline, closing = false, place }: { template: SessionTemplate; date: string; onDecline: () => void; closing?: boolean; place?: string }) {
  const model = useRouteSearch({ template, date, closing, ...(place ? { modalityKey: place } : {}) });
  return <RoutePanelView model={model} date={date} onDecline={onDecline} />;
}

// What the Route sheet draws for a useRouteSearch model, also the sheet behind "Groter" in the
// Briefing, so no second search. `startAbove`: the start chips are already above the panel.
// `advice`: advice first, with the loop rows and adjustments moved to "Anders kiezen".
export interface RouteAdviceUi {
  // The advice line as the Briefing shows it, or nothing.
  line?: ReactNode;
  // When the advice line already says the goal is missed, the amber line is not repeated.
  covered: boolean;
  onAnother: () => void;
}

export function RoutePanelView({ model, date, onDecline, startAbove = false, advice }: { model: RouteSearchModel; date: string; onDecline: () => void; startAbove?: boolean; advice?: RouteAdviceUi }) {
  const motion = useMotionMode();
  const dim = { color: 'var(--color-ink-dim)' };
  const { stage, lat, lon, target, plans, order, okStyles, picked, pickedOutcome, sender, noMap } = model;
  // The map at full height, with the same model.
  const [bigger, setBigger] = useState(false);
  // The piece chosen in "Per stuk" belongs to this loop; another loop or adjustment clears it.
  const pieceSig = pickedOutcome?.ok ? `${picked}|${model.pieces.length}|${pickedOutcome.proposal.points.length}|${pickedOutcome.proposal.points[0]?.lat}|${pickedOutcome.proposal.points[0]?.lon}` : '';
  const [pieceAt, setPieceAt] = useState<{ sig: string; index: number } | undefined>();
  const selected = pieceAt?.sig === pieceSig ? pieceAt.index : undefined;
  // Without a chosen piece, repeats highlight the slope itself.
  const piecePoints = selected === undefined ? (pickedOutcome?.ok ? climbStretch(pickedOutcome.proposal) : undefined) : model.pieces[selected]?.points;

  if (stage === 'no-place' || lat === undefined || lon === undefined) {
    return <p className="text-sm leading-snug" style={dim}>{NO_PLACE_LINE}</p>;
  }
  if (stage === 'reading') return <p role="status" className="min-h-[20px] text-sm" style={dim} />;
  if (stage === 'first-question') return <RouteFirstQuestion model={model} onDecline={onDecline} />;

  const retry = <TextButton tone="dim" onClick={model.retry}>Opnieuw zoeken</TextButton>;
  // Advice first: this sheet's parts without the rows that sit in "Anders kiezen".
  const parts = advice && stage === 'plans' && plans
    ? routeSheetParts(stage, { anyOk: okStyles.length > 0, anyFailed: order.some((s) => !plans[s].ok), mapMissing: !!model.mapRetry, ascent: !!model.ascent, adviceFirst: true })
    : model.parts;

  // The parts in the order of routeSheetParts: map, chosen loop with main button, then the loops
  // as rows.
  const part = (p: RouteSheetPart) => {
    switch (p) {
      case 'advice': {
        const amber = pickedOutcome?.ok ? splitLoopNotes(pickedOutcome.proposal, target, proposalNotes(pickedOutcome.proposal, target), { covered: advice?.covered ?? false, reserved: model.mapRetry ? 1 : 0 }).amber : [];
        return advice?.line || amber.length > 0 ? (
          <div key={p} className="flex flex-col gap-1">
            {advice?.line}
            {amber.map((note) => <p key={note} className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{note}</p>)}
          </div>
        ) : null;
      }
      case 'another':
        return advice ? <div key={p}><TextButton tone="dim" icon="verder" onClick={advice.onAnother} data-sheet-from="">{ADVICE_TEXT.another}</TextButton></div> : null;
      case 'searching':
        return <RouteSearching key={`${p}-${model.searchKey}`} steps={model.steps} current={model.currentStep} limitLine={model.limitLine} limitMs={model.limitMs} />;
      case 'ask':
        return <AskStart key={p} model={model} onFull={() => setBigger(true)} />;
      case 'failure':
        return <RouteFailure key={p} kind={stage === 'offline' ? 'offline' : 'timeout'} onRetry={model.retry} line={model.failLine} model={model} />;
      case 'map':
        return model.mapStartPoint ? (
          <div key={p} className="flex flex-col gap-1">
            <RouteMap routes={model.mapRoutes} chosen={picked} start={model.mapStartPoint} base={model.base} onChoose={model.setChosen} onStart={model.startOnMap} onNoMap={model.markNoMap} photo={model.photo} onPhoto={model.setPhoto} me={model.mePoint} tapped={model.tapPoint} hasHome={model.hasHome} onMakeHome={model.makeHome} keepName={model.keepName} onKeep={model.keepPlace} piece={bigger ? undefined : piecePoints} onBigger={() => setBigger(true)} />
            {pickedOutcome?.ok && <RouteInfo proposal={pickedOutcome.proposal} target={target} date={date} />}
          </div>
        ) : null;
      case 'chosen':
        return picked && pickedOutcome?.ok ? (
          <div key={`chosen-${picked}`} className="flex flex-col gap-1">
            <ChosenLoop style={picked} proposal={pickedOutcome.proposal} date={date} target={target} sender={sender} climbMarked={selected === undefined} />
            {!advice && picked === 'adventure' && <LoopFallback proposal={pickedOutcome.proposal} target={target} simpleOk={plans?.simple.ok === true} onSimple={() => model.setChosen('simple')} />}
            {!advice && <OtherLoop model={model} />}
          </div>
        ) : null;
      case 'adjust':
        return picked && pickedOutcome?.ok ? <RouteAdjust key={p} model={model} selected={selected} onSelect={(i) => setPieceAt(i === undefined ? undefined : { sig: pieceSig, index: i })} motion={motion} /> : null;
      case 'loops':
        return plans ? (
          <div key={p} className="flex flex-col gap-2">
            {order.map((s) => <LoopRow key={s} style={s} outcome={plans[s]} picked={s === picked} onMap={!noMap && okStyles.length > 1} target={target} motion={motion} onChoose={() => model.setChosen(s)} pairs={model.heightPairs} />)}
          </div>
        ) : null;
      case 'found':
        return model.foundLines.length > 0 || model.mapLine ? <p key={p} role="status" className="text-sm leading-snug" style={dim}>{[...model.foundLines, model.mapLine].filter(Boolean).join(' ')}</p> : null;
      case 'mapMissing':
        return model.mapRetry ? <RouteMapMissing key={p} line={model.mapRetry.line} busy={model.mapRetry.busy} onRetry={model.mapRetry.run} /> : null;
      case 'priority':
        return model.loopChoice ? <RouteLoopChoice key={p} rows={model.loopChoice.rows} onPick={model.loopChoice.pick} motion={motion} /> : null;
      case 'ascent':
        return model.ascent ? <RouteAscentAsk key={p} ascent={model.ascent} /> : null;
      case 'plus':
        return model.plus ? <RouteOutdoorPlus key={p} plus={model.plus} /> : null;
      case 'retry':
        return <div key={p}>{retry}</div>;
      case 'sources':
        return (
          <div key={p}>
            <p className="text-xs leading-snug" style={dim}>
              Kaartgegevens van OpenStreetMap{model.sources.length > 0 ? `. Route van ${model.sources.join(' en ')}.` : '.'}{model.heightFromTiles ? ' Hoogte van Mapterhorn.' : ''} Kijk zelf of een pad begaanbaar is.
            </p>
            <a href={OSM_COPYRIGHT} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center text-xs underline underline-offset-2" style={dim}>Licentie van OpenStreetMap</a>
            {model.heightFromTiles && (
              <a href={MAPTERHORN_ATTRIBUTION} target="_blank" rel="noopener noreferrer" className="ml-4 inline-flex min-h-[44px] items-center text-xs underline underline-offset-2" style={dim}>© Mapterhorn</a>
            )}
          </div>
        );
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Where the loop starts shows in every state, also while searching, on failure and without
          a map: the chips, and the line only on a fallback or deviation. */}
      {!startAbove && (!advice || stage === 'ask') && <StartChips model={model} />}
      <p className="text-sm leading-snug" style={dim}>{model.trainingTarget.plannedWalk ? walkPlanText(model.trainingTarget) : `Je training: ${targetText(model.trainingTarget)}.`}{model.startLine ? ` ${model.startLine}` : ''}</p>
      {parts.map(part)}
      {/* The large map sits outside the parts, so a new search does not close it. */}
      {(bigger || model.other.choosing) && <RouteMapFull model={model} piece={piecePoints} onClose={() => { setBigger(false); model.other.cancelVia(); }} />}
    </div>
  );
}
