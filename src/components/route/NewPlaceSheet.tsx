// The sheet "Andere plek": one search field, with your saved places below while it is empty. A
// tap moves the start of this training there and saves nothing; closing stops the search. The
// field gets focus only without saved places, or the keyboard would cover them.

import { routeWayText } from '../../text/routeWay';
import { useEffect, useRef, useState } from 'react';
import { useSheetClose } from '../../utils/useSheetClose';
import { Portal } from '../core/Portal';
import { SheetHeader } from '../core/SheetHeader';
import { Card, SheetGrip } from '../core/ui';
import { createPlaceSearch, type PlaceSearchSession } from '../../integrations/placeSearchSession';
import { PLACE_PRIVACY_LINE, placeSearchLine, placeWhere, type FoundPlace, type PlaceSearchView } from '../../engine/route/placeSearch';
import { startChipKey, type StartChip } from '../../engine/route/places';
import { Icon } from '../core/icons';
import { NearbyPlaces, type NearbyAsk } from './NearbyPlaces';

const dim = { color: 'var(--color-ink-dim)' };
const fieldStyle = { background: 'var(--color-charcoal)', borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' };

export function NewPlaceSheet({ onPick, onClose, saved = [], chosen, onPickSaved, nearby, heading }: {
  // A search hit; without this function there is no search field.
  onPick?: (found: FoundPlace) => void;
  onClose: () => void;
  // Your saved places with "Thuis" on top, and which one applies now.
  saved?: StartChip[];
  chosen?: string;
  onPickSaved?: (chip: StartChip) => void;
  // Places nearby under your places; only when the training asks for a place.
  nearby?: NearbyAsk;
  // For another question than where a training starts.
  heading?: { eyebrow: string; title: string };
}) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  const [text, setText] = useState('');
  const [view, setView] = useState<PlaceSearchView>({ kind: 'idle' });
  const session = useRef<PlaceSearchSession | undefined>(undefined);
  const field = useRef<HTMLInputElement>(null);
  const hasSaved = saved.length > 0 && !!onPickSaved;
  const typing = text.trim().length > 0;
  // Only the moment of opening counts: a place saved later does not take the focus away.
  const focusAtOpen = useRef(!hasSaved);

  useEffect(() => {
    const s = createPlaceSearch(setView);
    session.current = s;
    // Typing right away when there is nothing to choose, without scrolling.
    if (focusAtOpen.current) field.current?.focus({ preventScroll: true });
    return () => s.close();
  }, []);

  // Closing during a search: no more calls go out, not even during the animation.
  useEffect(() => {
    if (closing) session.current?.close();
  }, [closing]);

  const line = placeSearchLine(view);
  // Only hits for the word now in the field, never a list for another word.
  const results = view.kind === 'results' && view.query === text.trim() ? view.results : [];

  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div ref={sheetRef} className={`relative flex h-[80dvh] w-full max-w-md flex-col ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="flex min-h-0 flex-1 flex-col gap-3 rounded-b-none border-b-0 pb-8">
            <div className="-mt-2"><SheetHeader eyebrow={heading?.eyebrow ?? routeWayText.panel.startAt} title={heading?.title ?? routeWayText.panel.otherPlace} onClose={requestClose} /></div>
            {onPick && <form
              onSubmit={(e) => {
                e.preventDefault();
                session.current?.submit();
              }}
            >
              <input
                ref={field}
                type="text"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                aria-label={routeWayText.place.name}
                placeholder={routeWayText.place.name}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  session.current?.type(e.target.value);
                }}
                className="min-h-[44px] w-full rounded-lg border bg-transparent px-2.5 py-2 text-base"
                style={fieldStyle}
              />
            </form>}
            {onPick && <p className="text-xs leading-snug" style={dim}>{PLACE_PRIVACY_LINE}</p>}
            {onPick && (typing || !hasSaved) && <p role="status" className="min-h-[20px] text-sm leading-snug" style={{ color: view.kind === 'busy' ? 'var(--color-ink-dim)' : 'var(--color-ink)' }}>{line}</p>}
            {hasSaved && !typing && (
              <ul data-no-sheet-drag="" aria-label={routeWayText.place.yours} className={`-mx-1 flex min-h-0 ${nearby ? '' : 'flex-1 '}flex-col gap-2 overflow-y-auto overscroll-contain px-1 pb-2`}>
                {saved.map((c) => {
                  const on = startChipKey(c) === chosen;
                  return (
                    <li key={startChipKey(c)}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => {
                          session.current?.close();
                          onPickSaved?.(c);
                          requestClose();
                        }}
                        className="flex min-h-[44px] w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-all active:scale-[0.98]"
                        style={{ borderColor: on ? 'var(--color-ink)' : 'var(--color-card-border)', background: on ? 'var(--color-raised)' : 'var(--color-charcoal)' }}
                      >
                        <span className="min-w-0 flex-1 truncate text-sm" style={{ color: 'var(--color-ink)' }}>{c.label}</span>
                        {on && <span className="shrink-0" style={{ color: 'var(--color-ink)' }} aria-hidden><Icon name="vinkje" size={18} /></span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {nearby && onPick && !typing && (
              <NearbyPlaces
                ask={nearby}
                onPick={(found) => {
                  session.current?.close();
                  onPick(found);
                  requestClose();
                }}
              />
            )}
            {results.length > 0 && (
              <ul data-no-sheet-drag="" className="-mx-1 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-1 pb-2">
                {results.map((r) => (
                  <li key={`${r.name}-${r.lat}-${r.lon}`}>
                    <button
                      type="button"
                      onClick={() => {
                        session.current?.close();
                        onPick?.(r);
                        requestClose();
                      }}
                      className="flex min-h-[44px] w-full flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-all active:scale-[0.98]"
                      style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)' }}
                    >
                      <span className="text-sm" style={{ color: 'var(--color-ink)' }}>{r.name}</span>
                      {placeWhere(r) && <span className="text-xs" style={dim}>{placeWhere(r)}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </Portal>
  );
}
