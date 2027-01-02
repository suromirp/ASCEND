// The sheet in which you look for a place: one field for an address or a town, and below it what you can choose without
// typing. With `spot` a hit opens the map, where you tap where you really begin and can keep the spot; without it a hit
// is the answer. Nothing changes until you choose, and closing stops the search.

import { routeWayText } from '../../text/routeWay';
import { startSpotText } from '../../text/startSpot';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSheetClose } from '../../utils/useSheetClose';
import { Portal } from '../core/Portal';
import { SheetHeader } from '../core/SheetHeader';
import { InfoButton, SecondaryButton, SheetGrip } from '../core/ui';
import { SheetRow, SheetRows } from '../core/SheetRows';
import { PLACE_PRIVACY_LINE, PLACE_UNKNOWN_LINE, type FoundPlace } from '../../engine/route/placeSearch';
import { startChipKey, type StartChip } from '../../engine/route/places';
import type { Place } from '../../models/place';
import type { RoutePoint } from '../../models/route';
import { NearbyPlaces, type NearbyAsk } from './NearbyPlaces';
import { ownPlaceIcon } from './ownPlaceIcon';
import { PlaceHits, PlaceSearchField } from './spot/PlaceSearchField';
import { SpotScreen } from './spot/SpotScreen';
import { usePlaceSearch } from './spot/usePlaceSearch';

const dim = { color: 'var(--color-ink-dim)' };

export function NewPlaceSheet({ onPick, onClose, saved = [], chosen, onPickSaved, loose, nearby, heading, rows, spot, onKept }: {
  // A hit, or the spot you tapped. Absent where a place is only kept (`onKept`).
  onPick?: (found: FoundPlace, how?: { kept?: Place }) => void;
  onClose: () => void;
  // Your saved places with "Thuis" on top, and which one applies now.
  saved?: StartChip[];
  chosen?: string;
  onPickSaved?: (chip: StartChip) => void;
  // The start now, when that is a place you searched and did not keep.
  loose?: string;
  // Places nearby under your places; only when the training asks for a place.
  nearby?: NearbyAsk;
  // For another question than where a training starts.
  heading?: { eyebrow: string; title: string };
  // Rows of its own in place of `saved`; the function closes the sheet.
  rows?: (close: () => void) => ReactNode;
  // A hit opens the map first. `places`: yours, and `center` is where that map opens without an address.
  spot?: { places: readonly Place[]; center?: RoutePoint };
  onKept?: (place: Place) => void;
}) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  const search = usePlaceSearch(closing);
  const { typing, results, view } = search;
  const field = useRef<HTMLInputElement>(null);
  const [info, setInfo] = useState(false);
  const [onMap, setOnMap] = useState<{ address?: FoundPlace }>();
  const hasSaved = saved.length > 0 && !!onPickSaved;
  // Only the moment of opening counts: a place saved later does not take the focus away.
  const focusAtOpen = useRef(!hasSaved && !rows);
  // Room for the keyboard once you type, and it stays: the sheet never shrinks under your finger.
  const [tall, setTall] = useState(!rows && !hasSaved);

  useEffect(() => {
    // Typing right away when there is nothing to choose, without scrolling.
    if (focusAtOpen.current) field.current?.focus({ preventScroll: true });
  }, []);

  function take(found: FoundPlace, how?: { kept?: Place }) {
    onPick?.(found, how);
    requestClose();
  }
  const addressOf = (c: StartChip) => {
    const sub = spot?.places.find((p) => p.id === c.placeId)?.address;
    return sub ? { sub } : {};
  };
  const pick = (found: FoundPlace) => (spot ? setOnMap({ address: found }) : take(found));
  const line = view.kind === 'none' && !spot ? PLACE_UNKNOWN_LINE : search.line;

  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div
          ref={sheetRef}
          className={`relative flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-2xl border border-b-0 ${tall ? 'h-[88dvh]' : ''} ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`}
          style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}
          onClick={(e) => e.stopPropagation()}
        >
          <SheetGrip />
          <div className="flex shrink-0 flex-col gap-3 px-4 pb-3 pt-3">
            <SheetHeader
              eyebrow={heading?.eyebrow ?? routeWayText.panel.startAt}
              title={heading?.title ?? routeWayText.panel.otherPlace}
              beside={<span className="mr-4 flex"><InfoButton label={startSpotText.info} expanded={info} onClick={() => setInfo((v) => !v)} /></span>}
              onClose={requestClose}
            />
            {info && <p role="status" className="text-sm leading-snug" style={dim}>{PLACE_PRIVACY_LINE}</p>}
            <PlaceSearchField search={search} field={field} onFocus={() => setTall(true)} />
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 pb-8">
            {typing ? (
              <>
                {line && <p role="status" className="text-sm leading-snug" style={{ color: view.kind === 'busy' ? 'var(--color-ink-dim)' : 'var(--color-ink)' }}>{line}</p>}
                {results.length > 0 && <PlaceHits results={results} onPick={pick} />}
                {(view.kind === 'none' || view.kind === 'error' || view.kind === 'timeout') && spot && <div className="flex"><SecondaryButton tone="ink" onClick={() => setOnMap({})}>{startSpotText.pointOut}</SecondaryButton></div>}
              </>
            ) : (
              <>
                {rows?.(requestClose)}
                {(hasSaved || loose) && (
                  <SheetRows label={routeWayText.place.yours}>
                    {saved.map((c) => <SheetRow key={startChipKey(c)} icon={c.kind === 'home' ? 'huis' : ownPlaceIcon(c.label)} title={c.label} {...addressOf(c)} checked={startChipKey(c) === chosen} onClick={() => { onPickSaved?.(c); requestClose(); }} />)}
                    {loose && <SheetRow icon={ownPlaceIcon(loose)} title={loose} checked onClick={requestClose} />}
                  </SheetRows>
                )}
                {nearby && onPick && <NearbyPlaces ask={nearby} onPick={(found) => take(found)} />}
              </>
            )}
          </div>
        </div>
      </div>
      {onMap && spot && (
        <SpotScreen
          {...(onMap.address ? { address: onMap.address } : {})}
          {...(spot.center ? { center: spot.center } : {})}
          places={spot.places}
          {...(onPick ? { onStart: take } : {})}
          onKept={(place) => { onKept?.(place); if (!onPick) requestClose(); }}
          onClose={() => setOnMap(undefined)}
        />
      )}
    </Portal>
  );
}
