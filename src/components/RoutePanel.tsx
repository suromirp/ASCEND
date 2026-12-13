// ASCEND: twee lussen voor een looptraining (engine/routePlanner.ts): Simpel en Avontuurlijk, elk
// met afstand, hoogtemeters en een GPX-bestand. De eerste keer vraagt het paneel of ASCEND mag
// zoeken, met wat er de deur uit gaat. Zoeken heeft een grens in tijd; zonder netwerk staat er één
// rustige regel. Na het zoeken zegt één regel wat er op de kaart lag (engine/routePlanner.ts#searchLines).
// Het paneel rekent zelf niets en plant niets: een route is alleen om te lopen. Zolang er gezocht
// wordt, staat RouteSearching op de plek van de kaart, met dezelfde vaste hoogte; de kaart komt pas met
// de lussen, zodat hij ze bij het openen meteen allemaal in beeld heeft (besluit 2026-11-11-route-kaart-2.md).
// De volgende delen (engine/routeSheet.ts#routeSheetParts): de kaart bovenaan, de gekozen lus met de
// hoofdknop eronder, dan elke lus als rij om te kiezen. Nergens een uitklap; de lange uitleg staat
// achter de i van het blad (RouteProposalLine.tsx#RouteInfoSheet). Spoor 2 van de Briefing.

import { PHOTO_SOURCES_LINE } from '../integrations/aerialImagery';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { SessionTemplate } from '../models/training';
import type { RouteProposal, RouteStyle, RouteTarget } from '../models/route';
import { targetText } from '../engine/routeTarget';
import { walkPlanText } from '../engine/walkPlan';
import { ascentMargin, CALIBRATION_PAIRS, type HeightPair } from '../engine/heightCalibration';
import type { LineHeightKind } from '../models/route';
import { LoopMark } from './LoopMark';
import { MIN_ASCENT_TARGET_M, climbStretch, failureLine, proposalFacts, proposalNotes, type PlanOutcome } from '../engine/routePlanner';
import { gpxCourseName, routeGpx } from '../engine/gpx';
import { SEND_LABEL, type RouteSendOutcome } from '../engine/routeSend';
import { RouteSearching } from './RouteSearching';
import { saveRouteGpx, type RouteFileResult } from '../storage/routeFile';
import { sendRouteGpx } from '../storage/routeSend';
import type { FileSender } from '../integrations/fileSender';
import { OSM_COPYRIGHT } from '../integrations/overpass';
import { MAPTERHORN_ATTRIBUTION } from '../integrations/elevationTiles';
import { TextButton } from './TextButton';
import { RouteMap } from './RouteMap';
import type { MapRoute } from '../engine/routeMap';
import { NO_PLACE_LINE, OFFLINE_LINE, ROUTE_MAP_HEIGHT, TIMEOUT_LINE, loopFallback, loopLines, loopTitle, pickTransition, routeOutcomeLine, routeSheetParts, type RouteSheetPart } from '../engine/routeSheet';
import { ROUTE_STYLE_NAME } from '../engine/sessionRoute';
import { ADVICE_TEXT, splitLoopNotes } from '../engine/placeAdviceUi';
import { useMotionMode } from './motion';
import { Icon } from './icons';
import { Chip, Eyebrow, PrimaryButton } from './ui';
import { useRouteSearch, type RouteSearchModel } from './useRouteSearch';
import { NewPlaceSheet } from './NewPlaceSheet';
import { startTrio } from '../engine/places';
import { RouteAdjust } from './RouteAdjust';
import { OtherLoop } from './OtherLoop';
import { RouteMapFull } from './RouteMapFull';
import { RouteInfo } from './RouteInfo';
import { RouteAscentAsk, RouteLoopChoice, RouteMapMissing, RouteOutdoorPlus } from './RouteClimbRows';

// Heen en weer zonder herhalingen (een duurloop) is dezelfde weg heen en terug, geen helling.
const styleLine = (style: RouteStyle, target: Pick<RouteTarget, 'hillRepeats'>): string =>
  style === 'adventure' ? 'Eén lus langs verschillende hellingen en paden.' : target.hillRepeats === false ? 'Dezelfde weg heen en terug.' : 'Dezelfde helling op en af.';

// De hoofdknop voor de gekozen lus, direct onder de rijen. Titel en feiten staan alleen in de rij
// (Pathfinder: dezelfde zin nooit twee keer). Onder de knop alleen de uitkomst van een tik; wat je in
// Garmin Connect doet staat achter de i. Elke lus heeft zijn eigen uitkomst (`key` op de soort).
// `climbMarked`: de helling staat op de kaart gemarkeerd (geen stuk gekozen in Per stuk).
export function ChosenLoop({ style, proposal, date, target, sender, climbMarked = true }: { style: RouteStyle; proposal: RouteProposal; date: string; target: RouteTarget; sender: FileSender | null; climbMarked?: boolean }) {
  // De laatste uitkomst van een van de twee knoppen; 'busy' zolang er een loopt (beide hebben een grens in tijd).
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

  // Eén regel onder de knoppen: leeg tot je tikt, dan de uitkomst.
  const line = routeOutcomeLine(!!sender, done === 'busy' ? undefined : done);
  const { info } = loopLines(proposal, target, proposalNotes(proposal, target, climbMarked));

  return (
    <div className="flex flex-col gap-1">
      <div>
        {sender
          ? <PrimaryButton disabled={done === 'busy'} onClick={() => void send()}>{SEND_LABEL}</PrimaryButton>
          : <PrimaryButton disabled={done === 'busy'} onClick={() => void download()}>GPX downloaden</PrimaryButton>}
      </div>
      {sender && <div><TextButton tone="dim" disabled={done === 'busy'} onClick={() => void download()}>GPX downloaden</TextButton></div>}
      {/* Voor een tik leeg en zonder hoogte, zodat de rest direct onder de knop staat; na een tik plaats voor drie regels. */}
      <p role="status" className={`${line ? 'min-h-[50px] ' : ''}text-xs leading-snug`} style={{ color: line?.warn ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>{line?.text ?? ''}</p>
      {info.map((note) => (
        <p key={note} className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{note}</p>
      ))}
    </div>
  );
}

// Geen netwerk of een routeplanner die te laat was: op de plek van de kaart, met dezelfde hoogte, de
// regel en Opnieuw zoeken.
// `line`: de regel van de regie (geen verbinding, of welke stap niet op tijd was); zonder de vaste regel.
// `model`: bij een tijdgrens staat naast Opnieuw zoeken ook Andere plek, de snelle weg naar een andere start
// (hetzelfde blad als bij Start bij, I-53); de uitkomst is een nieuwe zoektocht, met haar eigen tijdgrens.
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

// Je plek lukte niet: de reden en Opnieuw (één nieuwe vraag om je plek), en daaronder toch de kaart, zonder
// lussen: een tik zet de ring en Start hier zoekt vanaf dat punt (eigenaar 15 november). Het midden van de
// kaart is geen startpunt: geen ring en geen zoektocht tot je tikt. Thuis en Andere plek zijn de chips
// erboven; ze staan hier niet nog eens. Nooit stil terug op Thuis (besluit 2026-11-14-geen-stille-thuis.md,
// 2026-11-15-waar-je-nu-bent-scherp.md).
// De kaart is stil: een veeg scrolt de pagina, een tik zet de ring; slepen en knijpen in Hele kaart (`onFull`).
export function AskStart({ model, height, onFull }: { model: RouteSearchModel; height?: string; onFull?: () => void }) {
  if (!model.ask) return null;
  const line = <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{model.ask.line}</p>;
  // Een gewone tekstknop in inkt, geen mint (dat is de knop onderaan) en niet gedempt: dit is de keuze hier.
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

// Amber is voor veiligheid en een niet gehaald doel; een stuk heen en terug en een te lange wandeling zijn gedempt.
const amberAndQuiet = (p: RouteProposal, target: RouteTarget) => splitLoopNotes(p, target, proposalNotes(p, target));

// Een lus als rij om te kiezen: geen uitklap. De gekozen rij heeft een rand in inkt; het mint accent
// is de lus op de kaart. Een melding (te kort, te weinig hoogtemeters) staat in amber in een eigen regel
// in de rij. Een lus die er niet kwam is een rij tekst die je niet kunt kiezen.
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
        <span className="block"><Eyebrow as="span" tone="var(--color-ink-dim)">{onMap ? `${ROUTE_STYLE_NAME[style]} · ${picked ? 'doorgetrokken' : 'gestreept'}` : ROUTE_STYLE_NAME[style]}</Eyebrow></span>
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

// Geen schone lus bij Rondje: eventueel "Hier ligt geen rondje van 10 km." en de knop Heen en weer.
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

// De marge achter de stijging van een lus (Hoogte ijken, engine/heightCalibration.ts): "± 25 m", en zolang er
// minder dan vijf geijkte lopen zijn vijf kleine punten die tonen hoe ver het leren is. Geen zin, geen amber.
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

// De eerste keer: de vraag of ASCEND mag zoeken, met wat er de deur uit gaat. Ongewijzigd; ook in de
// Briefing op de plek van de kaart.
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
        Je plek, afgerond op ongeveer een kilometer, gaat naar de routeplanner en naar OpenStreetMap. De lus begint dan tot ongeveer 700 m van je deur.
      </p>
      <div className="flex flex-wrap gap-x-5">
        <TextButton tone="dim" onClick={onDecline}>Liever niet</TextButton>
      </div>
    </div>
  );
}

// Start bij: vaste chips boven de kaart en de zoekstand, in elke stand: Waar je nu bent, Thuis (als die er
// is) en Andere plek, altijd met dezelfde naam op dezelfde plek, zodat er nooit een knop onder je vinger
// verspringt (eigenaar 14 november, besluit 2026-11-14-geen-stille-thuis.md). Andere plek opent het blad
// met zoeken en je bewaarde plekken; een gekozen plek staat met haar naam in een regel onder de chips.
// Het blad hangt hier, niet in de vraag (AskStart): zo sluit het netjes als de keuze de stand verandert.
// Een keuze geldt voor deze training en breekt een zoektocht die loopt af (nieuwe sleutel).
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
            {/* Een kleine pijl: deze chip opent een blad (Pathfinder). */}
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

// `closing`: het blad gaat dicht (de animatie loopt nog). Dan stopt het zoeken meteen, niet pas als het
// paneel weg is: na de tik op sluiten gaat er geen aanroep meer de deur uit.
export function RoutePanel({ template, date, onDecline, closing = false }: { template: SessionTemplate; date: string; onDecline: () => void; closing?: boolean }) {
  const model = useRouteSearch({ template, date, closing });
  return <RoutePanelView model={model} date={date} onDecline={onDecline} />;
}

// Wat het blad Route tekent bij een regie (useRouteSearch). Ook het blad achter Groter in de Briefing,
// met de regie van de Briefing: dezelfde lus, geen tweede zoektocht.
// `startAbove`: de chips Start bij staan al boven het paneel (Wandeling plannen, WalkPlanSheet.tsx); niet nog eens.
// `advice`: advies eerst (het blad achter Groter in de Briefing). Dan staan de adviesregel, de kaart, de
// hoofdknop, Anders kiezen en de bronnen er; de rijen met lussen, Hoogtemeters of Afstand, Buiten plus,
// Bijsturen en Andere lus staan in Anders kiezen (components/AnotherChoiceSheet.tsx).
export interface RouteAdviceUi {
  // De adviesregel zoals de Briefing hem toont, of niets.
  line?: ReactNode;
  // Zegt de adviesregel al dat het doel niet gehaald is, dan staat die amberregel er niet nog eens.
  covered: boolean;
  onAnother: () => void;
}

export function RoutePanelView({ model, date, onDecline, startAbove = false, advice }: { model: RouteSearchModel; date: string; onDecline: () => void; startAbove?: boolean; advice?: RouteAdviceUi }) {
  const motion = useMotionMode();
  const dim = { color: 'var(--color-ink-dim)' };
  const { stage, lat, lon, target, plans, order, okStyles, picked, pickedOutcome, sender, noMap } = model;
  // Hele kaart: de kaart op volle hoogte, met dezelfde regie.
  const [bigger, setBigger] = useState(false);
  // Het stuk dat in Per stuk gekozen is; hoort bij deze lus (een andere lus of bijsturing wist de keuze).
  const pieceSig = pickedOutcome?.ok ? `${picked}|${model.pieces.length}|${pickedOutcome.proposal.points.length}|${pickedOutcome.proposal.points[0]?.lat}|${pickedOutcome.proposal.points[0]?.lon}` : '';
  const [pieceAt, setPieceAt] = useState<{ sig: string; index: number } | undefined>();
  const selected = pieceAt?.sig === pieceSig ? pieceAt.index : undefined;
  // Zonder gekozen stuk: bij herhalingen de helling zelf, gemarkeerd (de regel staat bij de lus).
  const piecePoints = selected === undefined ? (pickedOutcome?.ok ? climbStretch(pickedOutcome.proposal) : undefined) : model.pieces[selected]?.points;

  if (stage === 'no-place' || lat === undefined || lon === undefined) {
    return <p className="text-sm leading-snug" style={dim}>{NO_PLACE_LINE}</p>;
  }
  if (stage === 'reading') return <p role="status" className="min-h-[20px] text-sm" style={dim} />;
  if (stage === 'first-question') return <RouteFirstQuestion model={model} onDecline={onDecline} />;

  const retry = <TextButton tone="dim" onClick={model.retry}>Opnieuw zoeken</TextButton>;
  // Advies eerst: de delen van dit blad, zonder de rijen die in Anders kiezen staan.
  const parts = advice && stage === 'plans' && plans
    ? routeSheetParts(stage, { anyOk: okStyles.length > 0, anyFailed: order.some((s) => !plans[s].ok), mapMissing: !!model.mapRetry, ascent: !!model.ascent, adviceFirst: true })
    : model.parts;

  // De delen in de volgorde van engine/routeSheet.ts#routeSheetParts: de kaart bovenaan, dan de
  // gekozen lus met de hoofdknop, dan de lussen als rijen. Geen uitklap.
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
            {pickedOutcome?.ok && <RouteInfo proposal={pickedOutcome.proposal} target={target} paceSecKm={model.paceSecKm} date={date} />}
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
      {/* Waar de lus begint staat er in elke stand, ook bij zoeken, een fout of zonder kaart (Warden): de
          chips, en de regel alleen bij een terugval of afwijking. */}
      {!startAbove && (!advice || stage === 'ask') && <StartChips model={model} />}
      <p className="text-sm leading-snug" style={dim}>{model.trainingTarget.plannedWalk ? walkPlanText(model.trainingTarget) : `Je training: ${targetText(model.trainingTarget)}.`}{model.startLine ? ` ${model.startLine}` : ''}</p>
      {parts.map(part)}
      {/* Groter staat buiten de delen: een nieuwe zoektocht (Langer, een andere chip) sluit hem niet. */}
      {(bigger || model.other.choosing) && <RouteMapFull model={model} piece={piecePoints} onClose={() => { setBigger(false); model.other.cancelVia(); }} />}
    </div>
  );
}
