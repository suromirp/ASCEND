// ASCEND: het blad Nieuwe plek op Je plekken (ontwerp docs/visie/Ontwerp Plekken rest.md, Stuk 3; besluit
// docs/beslissingen/2026-11-29-nieuwe-plek-vooraf.md). Zoek een plaats, tik op de kaart waar je begint,
// geef hem een naam en bewaar. De kaart opent op de treffer, of op Thuis; er wordt geen locatie gevraagd.
// Bewaren gaat via de bestaande opslag (storage/places.ts#savePlace) met een grens in tijd. De regel (pin,
// naam, al een plek dichtbij) is puur: engine/placesPage.ts#newPlaceCheck. Niets hier verandert de planning.

import { useEffect, useRef, useState } from 'react';
import { useSheetClose } from '../utils/useSheetClose';
import { Portal } from './Portal';
import { SheetHeader } from './SheetHeader';
import { Card, PrimaryButton, SheetGrip } from './ui';
import { RouteMap } from './RouteMap';
import { createPlaceSearch, type PlaceSearchSession } from '../integrations/placeSearchSession';
import { placeLabel, placeSearchLine, placeWhere, type FoundPlace, type PlaceSearchView } from '../engine/placeSearch';
import { NEW_PLACE_FAILED, NEW_PLACE_PIN_LINE, newPlaceCheck, newPlaceFromPin } from '../engine/placesPage';
import { resolveMapBase, resolveMapPhoto } from '../engine/routeMap';
import { savePlace } from '../storage/places';
import { useAppData } from '../state/AppDataContext';
import { makeId } from '../utils/id';
import { todayISO } from '../utils/dates';
import { withTimeout } from '../utils/withTimeout';
import { PLACE_NAME_MAX, type Place } from '../models/place';
import type { RoutePoint } from '../models/route';

const SAVE_LIMIT_MS = 4000;
const dim = { color: 'var(--color-ink-dim)' };
const fieldStyle = { background: 'var(--color-charcoal)', borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' };
const noStart = () => Promise.resolve({ ok: false as const, line: '' });
const noChoose = () => undefined;

export function PlacePickSheet({ places, onSaved, onClose }: {
  // Je bewaarde plekken: Thuis is het midden zonder treffer, en een pin dichtbij een plek bewaart niets dubbel.
  places: readonly Place[];
  onSaved: (place: Place) => void;
  onClose: () => void;
}) {
  const { settings, updateSettings } = useAppData();
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  const [text, setText] = useState('');
  const [view, setView] = useState<PlaceSearchView>({ kind: 'idle' });
  const [found, setFound] = useState<FoundPlace | undefined>();
  const [pin, setPin] = useState<RoutePoint | undefined>();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const session = useRef<PlaceSearchSession | undefined>(undefined);
  const field = useRef<HTMLInputElement>(null);
  const alive = useRef(true);
  const id = useRef(makeId('place'));
  const focusAtOpen = useRef(!places.some((p) => p.home));

  useEffect(() => {
    alive.current = true;
    const s = createPlaceSearch(setView);
    session.current = s;
    // Met Thuis staat de kaart er al: dan geen toetsenbord eroverheen. Zonder Thuis is het veld het enige.
    if (focusAtOpen.current) field.current?.focus({ preventScroll: true });
    return () => {
      alive.current = false;
      s.close();
    };
  }, []);

  useEffect(() => {
    if (closing) session.current?.close();
  }, [closing]);

  const home = places.find((p) => p.home);
  const center = found ? { lat: found.lat, lon: found.lon } : home ? { lat: home.lat, lon: home.lon } : undefined;
  const query = text.trim();
  // De treffers van het woord in het veld; na een keuze staat de kaart er, tot je iets anders typt.
  const picking = !found || query !== found.name;
  const results = picking && view.kind === 'results' && view.query === query ? view.results : [];
  const line = picking ? placeSearchLine(view) : '';
  const check = newPlaceCheck(pin, name, places);

  function pick(r: FoundPlace) {
    session.current?.close();
    session.current = createPlaceSearch(setView);
    setFound(r);
    setText(r.name);
    setPin({ lat: r.lat, lon: r.lon });
    setName(placeLabel(r, places));
    setFailed(false);
    field.current?.blur();
  }

  async function save() {
    if (check.kind !== 'ready' || !pin || busy) return;
    const place = newPlaceFromPin(pin, check.name, found, todayISO(), id.current);
    setBusy(true);
    setFailed(false);
    // Valt de grens af en lukt het daarna toch, dan bewaart een tweede tik dezelfde plek: het id blijft gelijk.
    const ok = await withTimeout(savePlace(place), SAVE_LIMIT_MS).catch(() => false);
    // Ook als het blad intussen dicht is: de pagina toont de uitkomst en leest de lijst opnieuw.
    if (ok) onSaved(place);
    if (!alive.current) return;
    setBusy(false);
    if (!ok) return setFailed(true);
    requestClose();
  }

  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div ref={sheetRef} className={`relative flex max-h-[92dvh] w-full max-w-md flex-col ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain rounded-b-none border-b-0 pb-8">
            <div className="-mt-2"><SheetHeader eyebrow="Je plekken" title="Nieuwe plek" onClose={requestClose} /></div>
            <form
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
                aria-label="Plaatsnaam"
                placeholder="Plaatsnaam"
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  session.current?.type(e.target.value);
                }}
                className="min-h-[44px] w-full rounded-lg border bg-transparent px-2.5 py-2 text-base"
                style={fieldStyle}
              />
            </form>
            {line && <p role="status" className="text-sm leading-snug" style={{ color: view.kind === 'busy' ? 'var(--color-ink-dim)' : 'var(--color-ink)' }}>{line}</p>}
            {results.length > 0 && (
              <ul data-no-sheet-drag="" aria-label="Treffers" className="flex flex-col gap-2">
                {results.map((r) => (
                  <li key={`${r.name}-${r.lat}-${r.lon}`}>
                    <button
                      type="button"
                      onClick={() => pick(r)}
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
            {results.length === 0 && center && (
              <>
                <RouteMap
                  key={found ? `${found.lat},${found.lon}` : 'home'}
                  routes={[]}
                  chosen={undefined}
                  center={center}
                  base={resolveMapBase(settings.routeMapBase)}
                  photo={resolveMapPhoto(settings.routeMapPhoto)}
                  onPhoto={(v) => void updateSettings({ routeMapPhoto: v }).catch(() => undefined)}
                  onChoose={noChoose}
                  onStart={noStart}
                  pinPick={{
                    ...(pin ? { pin } : {}),
                    onPin: (p) => {
                      setPin(p);
                      setFailed(false);
                    },
                  }}
                />
                <p className="text-sm leading-snug" style={dim}>{NEW_PLACE_PIN_LINE}</p>
                <input
                  type="text"
                  aria-label="Naam"
                  placeholder="Naam"
                  maxLength={PLACE_NAME_MAX}
                  autoComplete="off"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border bg-transparent px-2.5 py-2 text-base"
                  style={fieldStyle}
                />
                {check.kind === 'near'
                  ? <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{check.line}</p>
                  : <PrimaryButton disabled={check.kind !== 'ready' || busy} onClick={() => void save()}>Bewaar plek</PrimaryButton>}
                {failed && <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{NEW_PLACE_FAILED}</p>}
              </>
            )}
          </Card>
        </div>
      </div>
    </Portal>
  );
}
