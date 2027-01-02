// The map after a search: a pin on the address, and a tap on the map is where you really begin. "Start hier" starts
// there; the bookmark keeps the spot with a name. It plans nothing: what you chose goes to `onStart` or `onKept`.

import { useEffect, useRef, useState } from 'react';
import type { Place } from '../../../models/place';
import { PLACE_NAME_MAX } from '../../../models/place';
import type { RoutePoint } from '../../../models/route';
import { placeAddress, type FoundPlace } from '../../../engine/route/placeSearch';
import { MAKE_HOME_MOVE, resolveMapBase, resolveMapPhoto } from '../../../engine/route/routeMap';
import { resolveRouteStart, roundExact, roundHere } from '../../../engine/route/routeStart';
import { keepChoices, spotAddress, spotToSave, startSpot, type KeepAs } from '../../../engine/route/startSpot';
import { homeFromStartPoint } from '../../../engine/route/places';
import { removePlace, savePlace } from '../../../storage/route/places';
import { saveRouteStartPoint } from '../../../storage/route/routeStart';
import { useAppData } from '../../../state/AppDataContext';
import { routeStartText } from '../../../text/routeStart';
import { routeWayText } from '../../../text/routeWay';
import { startSpotText as text } from '../../../text/startSpot';
import { todayISO } from '../../../utils/dates';
import { makeId } from '../../../utils/id';
import { useSheetClose } from '../../../utils/useSheetClose';
import { withTimeout } from '../../../utils/withTimeout';
import { Portal } from '../../core/Portal';
import { Icon, type IconName } from '../../core/icons';
import { Chip, PrimaryButton } from '../../core/ui';
import { RouteMap } from '../RouteMap';
import { useSpotStreet } from './useSpotStreet';

const SAVE_LIMIT_MS = 5000;
// How far the panel lies over the map, so its round corners have the map behind them.
const OVER_PX = 16;
// The streets around an address, close enough to point at a door.
const ADDRESS_ZOOM = 16;
const COUNTRY = { lat: 52.15, lon: 5.4, zoom: 6.2 };
const ink = { color: 'var(--color-ink)' };
const dim = { color: 'var(--color-ink-dim)' };
const KEEP_ICON: Record<KeepAs, IconName | undefined> = { work: 'werk', home: 'huis', name: undefined };
const noStart = () => Promise.resolve({ ok: false as const, line: '' });
const noChoose = () => undefined;

export function SpotScreen({ address, center, places, onStart, onKept, onClose }: {
  // The hit you chose. Absent when the search found nothing and you point at the map.
  address?: FoundPlace;
  // Where the map opens without an address.
  center?: RoutePoint;
  places: readonly Place[];
  // The start of the route, with `kept` when you saved it first. Absent where a place is only kept.
  onStart?: (found: FoundPlace, how?: { kept?: Place }) => void;
  onKept?: (place: Place) => void;
  onClose: () => void;
}) {
  const { settings, updateSettings } = useAppData();
  const [tap, setTap] = useState<RoutePoint>();
  const street = useSpotStreet(tap, resolveRouteStart(settings.routeStart) !== 'approx');
  const spot = startSpot({ ...(address ? { address } : {}), ...(tap ? { tap } : {}), ...(street ? { street } : {}), places });
  const choices = keepChoices(places);
  const [keeping, setKeeping] = useState(!onStart);
  const [as, setAs] = useState<KeepAs>(choices[0] === 'work' ? 'work' : 'name');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // From the form for a name, back goes to the spot you chose, not out of the map.
  const stepBack = () => {
    if (!keeping || !onStart) return false;
    setKeeping(false);
    setFailed(false);
    return true;
  };
  const { closing, requestClose } = useSheetClose(onClose, undefined, () => !busy && !stepBack());
  const nameField = useRef<HTMLInputElement>(null);
  const alive = useRef(true);
  // One id for this screen: a save that comes through after its time limit is the same place as the second try.
  const id = useRef(makeId('place'));
  // That save did not answer and may still come through. Writes wait for each other, so it is done once a later one is.
  const maybeKept = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const hasHome = places.some((p) => p.home);
  const canKeep = !!spot && !spot.known;
  const form = keeping && canKeep;
  const named = as !== 'name' || name.trim().length > 0;

  async function keep() {
    if (!spot || busy || !named) return;
    setBusy(true);
    setFailed(false);
    const today = todayISO();
    const point = roundExact(spot.found);
    // Thuis has one way in, which also clears the hills around the old point.
    const address = spotAddress(spot);
    const place = as === 'home'
      ? homeFromStartPoint(point, today, 'map', address)
      : spotToSave({ spot, name: as === 'work' ? text.work : name, places, today, id: id.current });
    const ok = !!place && await withTimeout(as === 'home' ? saveRouteStartPoint(point, 'map', address) : savePlace(place), SAVE_LIMIT_MS).catch(() => false);
    if (as !== 'home') maybeKept.current = !ok;
    // Thuis after all: not also the place you first wanted here.
    else if (ok && maybeKept.current) void removePlace(id.current);
    if (ok && place) onKept?.(place);
    if (!alive.current) return;
    setBusy(false);
    if (!ok || !place) return setFailed(true);
    if (onStart) onStart({ ...spot.found, name: place.name }, { kept: place });
    else requestClose();
  }

  // Without an address the map opens around a place you know, rounded: never on the door itself. Else the whole country.
  const known = center ?? places[0] ?? settings.homeLocation;
  const at = address ? { lat: address.lat, lon: address.lon, zoom: ADDRESS_ZOOM } : known ? roundHere(known) : COUNTRY;
  return (
    <Portal>
      <div
        role="dialog"
        aria-label={text.screen}
        inert={closing}
        className={`fixed inset-0 z-[60] flex flex-col bg-bg ${closing ? 'animate-fade-out' : 'animate-fade-in'}`}
        style={{ paddingTop: 'var(--edge-top)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}
      >
        <div className="mx-auto flex w-full max-w-md shrink-0 items-center gap-2 py-2 pl-1 pr-4">
          <button type="button" onClick={() => { if (!busy && !stepBack()) requestClose(); }} aria-label={routeStartText.back} className="flex h-[52px] w-11 shrink-0 items-center justify-center" style={ink}><Icon name="terug" size={22} /></button>
          {/* The field as you left it: a tap goes back to typing. */}
          <button type="button" disabled={busy} onClick={requestClose} aria-label={routeWayText.place.search} className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 rounded-xl border px-4 text-left" style={{ background: 'var(--color-charcoal)', borderColor: 'var(--color-control-border)' }}>
            <span aria-hidden className="shrink-0" style={ink}><Icon name="zoeken" size={20} /></span>
            <span className="min-w-0 truncate text-base" style={address ? ink : dim}>{address ? placeAddress(address) : routeWayText.place.search}</span>
          </button>
        </div>
        <div className="relative min-h-0 flex-1">
          <div className="absolute inset-x-0 top-0" style={{ bottom: -OVER_PX }}>
            <RouteMap
              full
              cover={OVER_PX}
              noPin
              routes={[]}
              chosen={undefined}
              center={at}
              base={resolveMapBase(settings.routeMapBase)}
              photo={resolveMapPhoto(settings.routeMapPhoto)}
              onPhoto={(v) => void updateSettings({ routeMapPhoto: v }).catch(() => undefined)}
              onChoose={noChoose}
              onStart={noStart}
              pinPick={{ ...(tap ? { pin: tap } : {}), ...(address ? { address } : {}), onPin: (p) => { setTap(p); setFailed(false); } }}
            />
          </div>
        </div>
        <div className="relative shrink-0 rounded-t-2xl border-t" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
          <div className="mx-auto flex w-full max-w-md flex-col gap-3 px-4 pt-4" style={{ paddingBottom: 'calc(var(--edge-bottom) + 12px)' }}>
            <div aria-live="polite" className="min-h-[46px]">
              <h2 className="truncate text-lg font-semibold leading-snug" style={ink}>{form ? text.keep : spot?.found.name ?? text.nothing}</h2>
              <p className="text-sm leading-snug" style={dim}>{form ? [spot.found.name, spot.sub !== text.tapElsewhere && tap && address ? spot.sub : undefined].filter(Boolean).join(', ') : spot?.sub ?? text.tapFirst}</p>
            </div>
            {form && (
              <>
                <div role="group" aria-label={text.keepAs} className="flex flex-wrap gap-2">
                  {choices.map((c) => {
                    const icon = KEEP_ICON[c];
                    return <Chip key={c} tone="quiet" selected={as === c} onClick={() => { setAs(c); setFailed(false); if (c === 'name') setTimeout(() => nameField.current?.focus(), 0); }}>{icon && <span aria-hidden><Icon name={icon} size={18} /></span>}{c === 'work' ? text.work : c === 'home' ? text.home : text.other}</Chip>;
                  })}
                </div>
                {as === 'name' && (
                  <input
                    ref={nameField}
                    type="text"
                    enterKeyHint="done"
                    autoComplete="off"
                    maxLength={PLACE_NAME_MAX}
                    aria-label={text.nameHint}
                    placeholder={text.nameHint}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                    className="min-h-[48px] w-full rounded-xl border px-4 text-base"
                    style={{ background: 'var(--color-charcoal)', borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}
                  />
                )}
                {as === 'home' && hasHome && <p className="text-sm leading-snug" style={dim}>{MAKE_HOME_MOVE}</p>}
              </>
            )}
            {(failed || busy) && <p role="status" className="text-sm leading-snug" style={{ color: failed ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>{failed ? text.failed : text.saving}</p>}
            <div className="flex items-stretch gap-2">
              <PrimaryButton disabled={form ? busy || !named : !spot || !onStart} onClick={() => { if (form) void keep(); else if (spot) onStart?.(spot.found); }}>{onStart ? (form ? text.saveAndStart : text.start) : text.save}</PrimaryButton>
              {onStart && canKeep && !form && (
                <button type="button" aria-label={text.keep} title={text.keep} onClick={() => setKeeping(true)} className="flex min-h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl border" style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}>
                  <Icon name="bewaar" size={20} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </Portal>
  );
}
