// ASCEND: het blad Anders kiezen (I-174, docs/visie/Ontwerp advies eerst.md, deel B). Alles wat naast het
// advies kan staat hier, in een vaste volgorde van groot naar klein (engine/placeAdviceUi.ts#anotherRows):
// waar je traint, waar de lus begint, Rondje of Heen en weer, Hoogtemeters halen of Afstand houden, Buiten
// plus, Andere lus, Bijsturen en Per stuk, GPX downloaden, Terug naar het advies, en onderaan gedempt wat er
// op de kaart lag. Een rij die niet past staat er niet. Een tik past meteen toe en het blad blijft open; de
// Briefing erachter volgt. Rendert alleen; de zoektocht en de keuzes lopen in useRouteSearch en de Briefing.

import { useState } from 'react';
import type { SessionTemplate } from '../models/training';
import type { RouteStyle } from '../models/route';
import type { PlaceChoice } from '../engine/trainingPlace';
import { startTrio } from '../engine/places';
import { proposalFacts, proposalNotes } from '../engine/routePlanner';
import { LoopMark } from './LoopMark';
import { loopTitle } from '../engine/routeSheet';
import { ROUTE_STYLE_NAME } from '../engine/sessionRoute';
import { ADVICE_TEXT, anotherRows, spotRowText, splitLoopNotes } from '../engine/placeAdviceUi';
import { useSheetClose } from '../utils/useSheetClose';
import { Portal } from './Portal';
import { SheetHeader } from './SheetHeader';
import { TextButton } from './TextButton';
import { Eyebrow, SheetGrip } from './ui';
import { Icon } from './icons';
import { useMotionMode } from './motion';
import { NewPlaceSheet } from './NewPlaceSheet';
import { OtherLoop } from './OtherLoop';
import { RouteAdjust } from './RouteAdjust';
import { RouteLoopChoice, RouteOutdoorPlus } from './RouteClimbRows';
import type { RouteSearchModel } from './useRouteSearch';

const dim = { color: 'var(--color-ink-dim)' };
const ink = { color: 'var(--color-ink)' };

// Eén rij om te kiezen: de naam, een regel eronder, een vinkje bij de gekozen. Geen mint: de gekozen is stil.
function ChoiceRow({ label, line, tag, chosen, onClick, opens = false }: { label: string; line?: string; tag?: string; chosen: boolean; onClick: () => void; opens?: boolean }) {
  return (
    <li className="border-t first:border-t-0" style={{ borderColor: 'var(--color-card-border)' }}>
      <button type="button" onClick={onClick} aria-pressed={chosen} data-sheet-from={opens ? '' : undefined} className="flex min-h-[44px] w-full items-center gap-3 py-2.5 text-left">
        <span className="min-w-0 flex-1">
          <span className="block text-sm leading-snug" style={{ ...ink, fontWeight: chosen ? 600 : undefined }}>{label}{tag ? <span style={{ color: 'var(--color-ink-dim)', fontWeight: 400 }}> · {tag}</span> : null}</span>
          {line && <span className="block text-sm leading-snug" style={dim}>{line}</span>}
        </span>
        {chosen && <span className="shrink-0" style={ink} aria-hidden><Icon name="vinkje" size={18} /></span>}
        {opens && !chosen && <span className="shrink-0" style={dim} aria-hidden><Icon name="verder" size={16} /></span>}
      </button>
    </li>
  );
}

export interface AnotherChoiceProps {
  template: SessionTemplate;
  model: RouteSearchModel;
  // De manieren die er te kiezen zijn (zonder de vergrendelde), de gekozen en de geadviseerde.
  places: PlaceChoice[];
  chosenPlace: string | undefined;
  advisedPlace: string | undefined;
  onPickPlace: (key: string) => void;
  // De plek uit het advies (rijden of een heuvel dichterbij) als startplek.
  spot?: { name: string; minutes: number; travel: 'drive' | 'walk'; lat: number; lon: number };
  // Je koos zelf een manier: dan staat er Terug naar het advies, dat die keuze wist.
  deviates: boolean;
  onBack: () => void;
  // Buiten met een lus: Start bij heeft zin.
  startShown: boolean;
  // GPX downloaden als tekstknop (alleen met een koppeling, anders is het de hoofdknop).
  gpx?: { busy: boolean; line?: string; onDownload: () => void };
  // Via een punt: de kaart in kiesstand, dus het blad Route open.
  onFull: () => void;
  onClose: () => void;
}

export function AnotherChoiceSheet({ template, model, places, chosenPlace, advisedPlace, onPickPlace, spot, deviates, onBack, startShown, gpx, onFull, onClose }: AnotherChoiceProps) {
  const { closing, requestClose, sheetRef } = useSheetClose(() => {
    // Sluit het blad midden in het kiezen van een punt, dan blijft Andere lus niet half open staan.
    model.other.cancelVia();
    onClose();
  });
  const motion = useMotionMode();
  const [placeOpen, setPlaceOpen] = useState(false);
  const [selected, setSelected] = useState<number | undefined>();
  const { plans, order, okStyles, picked, pickedOutcome, target } = model;
  const rows = anotherRows({
    manyPlaces: places.length > 1,
    start: startShown,
    loopForm: okStyles.length > 1,
    priority: (model.loopChoice?.rows.length ?? 0) > 0,
    plus: !!model.plus,
    otherLoop: model.other.available,
    adjust: !!(picked && pickedOutcome?.ok),
    gpx: !!gpx,
    deviates,
  });
  const has = (r: (typeof rows)[number]) => rows.includes(r);
  const trio = startTrio(model.startChips, model.startChip);
  const here = model.startChips.find((c) => c.kind === 'here');
  const spotChosen = !!spot && model.placeStart?.name === spot.name;
  const lines = [...model.foundLines, model.mapLine].filter(Boolean).join(' ');
  const searching = model.stage === 'searching';

  const loopRow = (s: RouteStyle) => {
    const o = plans?.[s];
    if (!o?.ok) return null;
    const notes = proposalNotes(o.proposal, target);
    const { quiet } = splitLoopNotes(o.proposal, target, notes);
    return (
      <li key={s} className="border-t first:border-t-0" style={{ borderColor: 'var(--color-card-border)' }}>
        <button type="button" onClick={() => model.setChosen(s)} aria-pressed={s === picked} className="flex min-h-[44px] w-full items-center gap-3 py-2.5 text-left">
          <span className="min-w-0 flex-1">
            <span className="block text-sm leading-snug" style={{ ...ink, fontWeight: s === picked ? 600 : undefined }}>{ROUTE_STYLE_NAME[s]}</span>
            <span className="block text-sm leading-snug" style={ink}>{loopTitle(o.proposal, target, notes)}</span>
            <span className="block text-sm tabular-nums leading-snug" style={dim}>{proposalFacts(o.proposal, target)}<LoopMark proposal={o.proposal} target={target} /></span>
            {quiet.map((q) => <span key={q} className="block text-sm leading-snug" style={dim}>{q}</span>)}
          </span>
          {s === picked && <span className="shrink-0" style={ink} aria-hidden><Icon name="vinkje" size={18} /></span>}
        </button>
      </li>
    );
  };

  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div
          ref={sheetRef}
          className={`relative flex max-h-[90vh] w-full max-w-md flex-col rounded-t-2xl border border-b-0 ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`}
          style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}
          onClick={(e) => e.stopPropagation()}
        >
          <SheetGrip />
          <div className="shrink-0 px-4 pt-3"><SheetHeader eyebrow={template.name} title={ADVICE_TEXT.another} onClose={requestClose} /></div>
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-[max(var(--rand-onder),32px)] pt-3" data-another-rows={rows.join(' ')}>
            {has('place') && (
              <section aria-label={ADVICE_TEXT.whereTrain} data-row="place" className="flex flex-col">
                <Eyebrow tone="var(--color-ink-dim)">{ADVICE_TEXT.whereTrain}</Eyebrow>
                <ul>
                  {places.map((p) => <ChoiceRow key={p.key} label={p.label} line={p.roleLabel} tag={p.key === advisedPlace ? ADVICE_TEXT.tag : undefined} chosen={p.key === chosenPlace} onClick={() => onPickPlace(p.key)} />)}
                </ul>
              </section>
            )}

            {has('start') && (
              <section aria-label={ADVICE_TEXT.startAt} data-row="start" className="flex flex-col">
                <Eyebrow tone="var(--color-ink-dim)">{ADVICE_TEXT.startAt}</Eyebrow>
                <ul>
                  {here && <ChoiceRow label={ADVICE_TEXT.here} chosen={trio.hereChosen && !spotChosen} onClick={() => model.pickStart(here)} />}
                  {trio.home && <ChoiceRow label={ADVICE_TEXT.home} chosen={trio.home.chosen} onClick={() => model.pickStart(trio.home!.chip)} />}
                  {spot && model.choosePlace && <ChoiceRow label={spotRowText(spot)} chosen={spotChosen} onClick={() => model.choosePlace?.({ name: spot.name, lat: spot.lat, lon: spot.lon })} />}
                  <ChoiceRow label={trio.other.name && !spotChosen ? `${ADVICE_TEXT.otherPlace}: ${trio.other.name}` : ADVICE_TEXT.otherPlace} chosen={trio.other.chosen && !spotChosen} opens onClick={() => setPlaceOpen(true)} />
                </ul>
                {model.startLine && <p role="status" className="text-sm leading-snug" style={dim}>{model.startLine}</p>}
              </section>
            )}

            {searching && <p role="status" className="text-sm leading-snug" style={dim}>Een lus zoeken vanaf je plek.</p>}

            {has('loopForm') && (
              <section aria-label={`${ROUTE_STYLE_NAME.adventure} of ${ROUTE_STYLE_NAME.simple}`} data-row="loopForm" className="flex flex-col">
                <Eyebrow tone="var(--color-ink-dim)">{`${ROUTE_STYLE_NAME.adventure} of ${ROUTE_STYLE_NAME.simple}`}</Eyebrow>
                <ul>{order.map(loopRow)}</ul>
              </section>
            )}

            {has('priority') && model.loopChoice && <div data-row="priority"><RouteLoopChoice rows={model.loopChoice.rows} onPick={model.loopChoice.pick} motion={motion} /></div>}

            {has('plus') && model.plus && <div data-row="plus"><RouteOutdoorPlus plus={model.plus} /></div>}

            {has('otherLoop') && <div data-row="otherLoop"><OtherLoop model={model} onFull={() => { onFull(); }} /></div>}

            {has('adjust') && <div data-row="adjust"><RouteAdjust model={model} selected={selected} onSelect={setSelected} motion={motion} /></div>}

            {has('gpx') && gpx && (
              <div className="flex flex-col items-start" data-row="gpx">
                <TextButton tone="dim" disabled={gpx.busy} onClick={gpx.onDownload}>GPX downloaden</TextButton>
                {gpx.line && <p role="status" className="text-xs leading-snug" style={dim}>{gpx.line}</p>}
              </div>
            )}

            {has('back') && <div className="flex flex-col items-start" data-row="back"><TextButton tone="dim" onClick={onBack}>{ADVICE_TEXT.back}</TextButton></div>}

            {lines && <p className="text-sm leading-snug" style={dim} data-row="found">{lines}</p>}
          </div>
        </div>
      </div>
      {placeOpen && (
        <NewPlaceSheet saved={model.savedStarts} chosen={model.startChip} onPickSaved={(c) => model.pickStart(c)} onPick={model.choosePlace} nearby={model.nearby} onClose={() => setPlaceOpen(false)} />
      )}
    </Portal>
  );
}
