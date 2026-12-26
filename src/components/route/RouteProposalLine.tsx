// The entry "Route voorstellen" for an outdoor training on foot: on Today, behind the info
// button and on the training screen. One tap opens the Route sheet. Switched off by the setting
// in "Weer en kleding".

import { useState } from 'react';
import type { SessionTemplate } from '../../models/training';
import { useAppData } from '../../state/AppDataContext';
import { plannedOn, placeHasRoute, routeShownFor } from '../../engine/route/trainingPlace';
import { useTrainingPlaces } from './useTrainingPlaces';
import { useSheetClose } from '../../utils/useSheetClose';
import { Portal } from '../core/Portal';
import { SheetHeader } from '../core/SheetHeader';
import { Card, InfoButton, SheetGrip } from '../core/ui';
import { TextButton } from '../core/TextButton';
import { Icon } from '../core/icons';
import { RoutePanel } from './RoutePanel';
import { useWatchBrand } from '../integrations/useWatchBrand';
import { watchText } from '../../text/watch';
import { WATCH_STEPS_TITLE, watchSteps } from '../../engine/route/routeSend';
import { routeSender } from '../../storage/route/routeSend';
import { ADJUST_HINT, MAP_HINT, PICK_HINT } from '../../engine/route/routeSheet';

// Behind the info button: how the map works and how a loop gets onto your watch.
export function RouteInfoSheet({ onClose }: { onClose: () => void }) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  const dim = { color: 'var(--color-ink-dim)' };
  // The same way as the main button: sharing, or opening the file.
  const [sender] = useState(routeSender);
  const brand = useWatchBrand();
  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div ref={sheetRef} className={`relative max-h-[90vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="flex flex-col gap-3 rounded-b-none border-b-0 pb-[max(var(--edge-bottom),32px)]">
            <div className="-mt-2"><SheetHeader eyebrow="Route voorstellen" title="Zo werkt de kaart" onClose={requestClose} /></div>
            <p className="text-sm leading-relaxed" style={dim}>{PICK_HINT}</p>
            <p className="text-sm leading-relaxed" style={dim}>{MAP_HINT}</p>
            <p className="text-sm leading-relaxed" style={dim}>{ADJUST_HINT}</p>
            <p className="text-sm font-medium leading-snug" style={{ color: 'var(--color-ink)' }}>{brand === 'garmin' ? WATCH_STEPS_TITLE : watchText.route.title}</p>
            <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm leading-snug" style={dim}>
              {brand === 'garmin' ? watchSteps(sender !== null).map((step) => <li key={step}>{step}</li>) : <li>{watchText.route.step}</li>}
            </ol>
          </Card>
        </div>
      </div>
    </Portal>
  );
}

function RouteSheet({ template, date, place, onClose }: { template: SessionTemplate; date: string; place?: string; onClose: () => void }) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  const [info, setInfo] = useState(false);
  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        {/* A fixed height, so the sheet does not jump once the loops arrive. */}
        <div ref={sheetRef} className={`relative h-[90vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          {/* The bottom device edge (--edge-bottom), so nothing falls behind the tab bar. */}
          <Card className="flex min-h-full flex-col gap-3 rounded-b-none border-b-0 pb-[max(var(--edge-bottom),32px)]">
            <div className="-mt-2"><SheetHeader eyebrow={template.name} title="Route voorstellen" info={<InfoButton label="Zo werkt de kaart" onClick={() => setInfo(true)} />} onClose={requestClose} /></div>
            <RoutePanel template={template} date={date} place={place} onDecline={requestClose} closing={closing} />
          </Card>
        </div>
      </div>
      {info && <RouteInfoSheet onClose={() => setInfo(false)} />}
    </Portal>
  );
}

// Only outdoors and on foot, using the saved place of the planned training, so Today, the info
// sheet and the training screen agree. The training screen passes its own choice as `place`
// (null: none). Nothing shows until the choices are read, so never a route first for the
// treadmill.
// `onOpen`: the screen around it has its own way to the route (Vandaag opens the route start screen).
export function RouteProposalLine({ template, date, className = '', row = false, place, onOpen }: { template: SessionTemplate; date: string; className?: string; row?: boolean; place?: string | null; onOpen?: (way: string | undefined) => void }) {
  const { settings, plannedSessions } = useAppData();
  const places = useTrainingPlaces();
  const [open, setOpen] = useState(false);
  if (settings.routeProposal === false) return null;
  let way: string | undefined;
  if (place !== undefined) {
    way = place ?? undefined;
    if (!placeHasRoute(template, way)) return null;
  } else {
    if (!places) return null;
    const planned = plannedOn(plannedSessions, template.id, date);
    way = planned ? places[planned.id] : undefined;
    if (!routeShownFor(template, way)) return null;
  }
  const sheet = open && <RouteSheet template={template} date={date} place={way} onClose={() => setOpen(false)} />;
  if (row) {
    // A list row like the warm-up and cool-down rows; it opens the sheet.
    return (
      <div className={className}>
        <button type="button" data-sheet-from onClick={() => setOpen(true)} className="flex min-h-[56px] w-full items-center gap-3 py-2 text-left">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full" style={{ background: 'var(--color-charcoal)', color: 'var(--color-ink-dim)' }}>
            <Icon name="lopen" size={18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base leading-snug" style={{ color: 'var(--color-ink)' }}>Route voorstellen</span>
            <span className="block text-xs" style={{ color: 'var(--color-ink-dim)' }}>Twee lussen op de kaart</span>
          </span>
          <span className="shrink-0" style={{ color: 'var(--color-ink-dim)' }}>
            <Icon name="verder" size={18} />
          </span>
        </button>
        {sheet}
      </div>
    );
  }
  return (
    <div className={className}>
      <TextButton tone="dim" icon="verder" data-sheet-from onClick={onOpen ? () => onOpen(way) : () => setOpen(true)}>
        Route voorstellen
      </TextButton>
      {sheet}
    </div>
  );
}
