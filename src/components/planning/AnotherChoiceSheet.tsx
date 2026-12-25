// Everything that is possible beside the advice, in the fixed order of `anotherRows`. A row that does not apply is
// not there. A tap applies at once and the sheet stays open, so the briefing behind it follows along.

import { useState } from 'react';
import type { SessionTemplate } from '../../models/training';
import type { RouteStyle } from '../../models/route';
import { placeIsOutdoor, type PlaceChoice } from '../../engine/route/trainingPlace';
import { startTrio } from '../../engine/route/places';
import { proposalFacts, proposalNotes } from '../../engine/route/planner/proposalText';
import { LoopMark, RunTimeMark } from '../route/LoopMark';
import { loopTitle } from '../../engine/route/routeSheet';
import { ROUTE_STYLE_NAME } from '../../engine/route/sessionRoute';
import { ADVICE_TEXT, anotherRows, spotRowText, splitLoopNotes } from '../../engine/route/placeAdviceUi';
import { useSheetClose } from '../../utils/useSheetClose';
import { Portal } from '../core/Portal';
import { SheetHeader } from '../core/SheetHeader';
import { TextButton } from '../core/TextButton';
import { Eyebrow, SheetGrip } from '../core/ui';
import { Icon } from '../core/icons';
import { useMotionMode } from '../core/motion';
import { NewPlaceSheet } from '../route/NewPlaceSheet';
import { OtherLoop } from '../route/OtherLoop';
import { RouteAdjust } from '../route/RouteAdjust';
import { RouteLoopChoice, RouteOutdoorPlus } from '../route/RouteClimbRows';
import type { RouteSearchModel } from '../route/search/routeSearchModel';

const dim = { color: 'var(--color-ink-dim)' };
const ink = { color: 'var(--color-ink)' };

// No mint here: the briefing behind this sheet holds the main button.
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
  // Without the places that are locked.
  places: PlaceChoice[];
  chosenPlace: string | undefined;
  advisedPlace: string | undefined;
  onPickPlace: (key: string) => void;
  // The place from the advice, as a starting point.
  spot?: { name: string; minutes: number; travel: 'drive' | 'walk'; lat: number; lon: number };
  // You chose a place yourself: "Terug naar het advies" is there and clears that choice.
  deviates: boolean;
  onBack: () => void;
  // Outdoors with a loop, the only time a starting point makes sense.
  startShown: boolean;
  // Only with a connection; without one, the GPX download is the main button itself.
  gpx?: { busy: boolean; line?: string; onDownload: () => void };
  // Opens the sheet with the full route, where the map can pick a point.
  onFull: () => void;
  onClose: () => void;
}

export function AnotherChoiceSheet({ template, model, places, chosenPlace, advisedPlace, onPickPlace, spot, deviates, onBack, startShown, gpx, onFull, onClose }: AnotherChoiceProps) {
  const { closing, requestClose, sheetRef } = useSheetClose(() => {
    // Closing halfway through picking a point may not leave "Andere lus" half open.
    model.other.cancelVia();
    onClose();
  });
  const motion = useMotionMode();
  const [placeOpen, setPlaceOpen] = useState(false);
  const [selected, setSelected] = useState<number | undefined>();
  const { plans, order, okStyles, picked, pickedOutcome, target } = model;
  const indoor = !placeIsOutdoor(template.id, chosenPlace);
  const rows = anotherRows({
    indoor,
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
  const lines = indoor ? '' : [...model.foundLines, model.mapLine].filter(Boolean).join(' ');
  const searching = !indoor && model.stage === 'searching';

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
            <span className="block text-sm tabular-nums leading-snug" style={dim}>{proposalFacts(o.proposal, target)}<LoopMark proposal={o.proposal} target={target} /><RunTimeMark proposal={o.proposal} target={target} /></span>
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
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-[max(var(--edge-bottom),32px)] pt-3" data-another-rows={rows.join(' ')}>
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
