// What you keep on this phone for a run or hike without internet: the map around a place and the routes of the
// Netherlands. The same sheet from the settings and from the map, where it already knows the place.

import { useState, type ReactNode } from 'react';
import { areaAt, type KeptArea } from '../../engine/route/keptMap';
import { chooseOnline, dropMap, dropRoutes, onMobileData, startMap, startRoutes, stopMap, stopRoutes, useOffline, type MapsState, type RoutesState } from '../../state/offline';
import { offlineText as text } from '../../text/offline';
import { settingsText } from '../../text/settings';
import { formatDayMonthNL, localDateOf } from '../../utils/dates';
import { placeLabel } from '../../engine/route/placeSearch';
import { NewPlaceSheet } from '../route/NewPlaceSheet';
import { usePlaceStore } from '../route/usePlaceStore';
import { Sheet } from '../settings/Sheet';
import { Meter, PrimaryButton, SecondaryButton, Segmented } from '../core/ui';
import { TextButton } from '../core/TextButton';
import { MapPicture, RoutePicture } from './OfflinePictures';

type Spot = Pick<KeptArea, 'name' | 'lat' | 'lon'>;

// Measured: 12 to 22 MB, with letters and signs on top.
const MAP_MB = 20;
const megabytes = (bytes: number) => Math.round(bytes / 1_000_000);
const dim = { color: 'var(--color-ink-dim)' };
const ink = { color: 'var(--color-ink)' };
const amber = { color: 'var(--color-warning)' };

export function OfflineSheet({ place, onClose }: { place?: Spot; onClose: () => void }) {
  const { routes, maps } = useOffline();
  return (
    <Sheet eyebrow={settingsText.groups.app} title={text.title} line={text.line} above={place !== undefined} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <MapPart maps={maps} place={place} />
        <RoutesPart routes={routes} />
      </div>
    </Sheet>
  );
}

function Part({ picture, title, what, size, children }: { picture: ReactNode; title: string; what: string; size: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3 rounded-2xl border p-4" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
      <div className="flex items-center gap-3">
        {picture}
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-medium leading-5" style={ink}>{title}</p>
          <p className="text-[13px] leading-[18px]" style={dim}>{what}</p>
          {size && <p className="text-[13px] leading-[18px] tabular-nums" style={dim}>{size}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

function Coming({ line, value, count, onStop }: { line: string; value: number; count: string; onStop: () => void }) {
  return (
    <div className="flex flex-col gap-2">
      <Meter value={value} label={text.progress} tone="status" />
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-[13px] leading-[18px]" style={dim}><span className="tabular-nums" style={ink}>{count}</span><br />{line}</p>
        <TextButton tone="ink" onClick={onStop}>{text.stop}</TextButton>
      </div>
    </div>
  );
}

function NoWifi({ mb, onAnyway, onNo }: { mb?: number; onAnyway: () => void; onNo: () => void }) {
  return (
    <div role="alert" className="flex flex-col gap-2">
      <p className="text-sm leading-snug" style={amber}>{text.noWifi(mb)}</p>
      <div className="flex gap-2">
        <SecondaryButton tone="ink" onClick={onNo}>{text.notNow}</SecondaryButton>
        <SecondaryButton tone="ink" onClick={onAnyway}>{text.anyway}</SecondaryButton>
      </div>
    </div>
  );
}

// Cancel comes where the first tap was, so a double tap removes nothing.
function Remove({ label, onRemove, beside }: { label: string; onRemove: () => Promise<void>; /** Stands left of it, and makes room for the question. */ beside?: ReactNode }) {
  const [asked, setAsked] = useState<'sure' | 'busy'>();
  const right = beside !== undefined;
  if (!asked) return <span className="flex items-center gap-4">{beside}<TextButton tone="dim" aria-label={label} onClick={() => setAsked('sure')}>{text.remove}</TextButton></span>;
  return (
    <span className={`flex items-center gap-5 ${right ? 'flex-row-reverse' : ''}`}>
      <TextButton tone="dim" disabled={asked === 'busy'} onClick={() => setAsked(undefined)}>{text.cancel}</TextButton>
      <TextButton tone="danger" disabled={asked === 'busy'} aria-label={`${label}. ${text.removeSure}`} onClick={() => { setAsked('busy'); void onRemove().finally(() => setAsked(undefined)); }}>{text.remove}</TextButton>
    </span>
  );
}

function MapPart({ maps, place }: { maps: MapsState; place?: Spot }) {
  const store = usePlaceStore();
  const [choosing, setChoosing] = useState(false);
  // Waits for a yes to use mobile data.
  const [waiting, setWaiting] = useState<{ spot: Spot; anew: boolean }>();
  const { areas, busy, trouble } = maps;
  const get = (spot: Spot, anew = false) => {
    if (onMobileData()) setWaiting({ spot, anew });
    else startMap(spot, anew);
  };
  const saved = store?.places ?? [];
  const here = place && areaAt(areas, place);
  // What you began is the next step.
  const half = place ? undefined : areas.find((a) => !a.whole);
  return (
    <Part picture={<MapPicture />} title={text.map.title} what={text.map.what} size={text.about(MAP_MB)}>
      {areas.length > 0 && (
        <ul className="flex flex-col">
          {areas.map((a) => (
            <li key={a.id} className="border-t py-2 first:border-t-0 first:pt-0" style={{ borderColor: 'var(--color-card-border)' }}>
              <p className="flex items-baseline justify-between gap-3 text-sm" style={ink}><span className="min-w-0 truncate first-letter:uppercase">{a.name}</span>{a.whole && <span style={{ color: 'var(--color-status)' }}>{text.map.ready}</span>}</p>
              <div className="flex flex-wrap items-center justify-between gap-x-3">
                <p className="text-[13px] leading-[18px] tabular-nums" style={a.whole || busy?.id === a.id ? dim : amber}>{a.whole ? `${text.mb(megabytes(a.bytes))}, ${formatDayMonthNL(localDateOf(a.at))}` : busy?.id === a.id ? '' : text.map.half}</p>
                {!busy && <Remove label={`${text.remove}: ${a.name}`} onRemove={() => dropMap(a.id)} beside={a === half ? null : <TextButton tone="ink" onClick={() => get(a, a.whole)}>{a.whole ? text.renew : text.goOn}</TextButton>} />}
              </div>
            </li>
          ))}
        </ul>
      )}
      {here && here.name !== place.name && !busy && <p className="text-sm leading-snug" style={ink}>{text.map.here}</p>}
      {trouble && !busy && <p role="alert" className="text-sm leading-snug" style={amber}>{text.map[trouble]}</p>}
      {busy ? <Coming line={text.map.busy(busy.name)} value={busy.share} count={text.mb(megabytes(busy.bytes))} onStop={stopMap} />
        : waiting ? <NoWifi mb={MAP_MB} onNo={() => setWaiting(undefined)} onAnyway={() => { setWaiting(undefined); startMap(waiting.spot, waiting.anew); }} />
          : (
            <div className="flex flex-col gap-2">
              {place && !here && <PrimaryButton onClick={() => get(place)}>{text.map.keepHere(place.name)}</PrimaryButton>}
              {half && <PrimaryButton onClick={() => get(half)}>{text.goOn}</PrimaryButton>}
              {!place && (half ? <SecondaryButton tone="ink" onClick={() => setChoosing(true)}>{text.map.choose}</SecondaryButton> : <PrimaryButton onClick={() => setChoosing(true)}>{text.map.choose}</PrimaryButton>)}
            </div>
          )}
      {choosing && (
        <NewPlaceSheet
          heading={{ eyebrow: text.title, title: text.map.choose }}
          saved={saved.map((p) => ({ kind: 'place' as const, label: p.name, placeId: p.id }))}
          onPickSaved={(chip) => {
            const p = saved.find((s) => s.id === chip.placeId);
            if (p) get({ name: p.name, lat: p.lat, lon: p.lon });
          }}
          onPick={(found) => get({ name: placeLabel(found, []), lat: found.lat, lon: found.lon })}
          onClose={() => setChoosing(false)}
        />
      )}
    </Part>
  );
}

function RoutesPart({ routes }: { routes: RoutesState }) {
  const [asking, setAsking] = useState(false);
  const { phase, ready, offer, have, busy, trouble, online } = routes;
  const total = megabytes((offer ?? ready)?.bytes ?? 0);
  const get = () => {
    if (onMobileData()) setAsking(true);
    else startRoutes(false);
  };
  const size = total > 0 ? text.mb(total) : '';
  if (phase === 'missing') {
    return (
      <Part picture={<RoutePicture />} title={text.routes.title} what={text.routes.what} size={size}>
        <p className="text-sm leading-snug" style={ink}>{text.routes.needsApp}</p>
        {__RELEASES_URL__ && <a href={__RELEASES_URL__} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center text-sm font-medium underline underline-offset-2" style={ink}>{text.routes.getApp}</a>}
      </Part>
    );
  }
  const half = have > 0 && !!offer;
  return (
    <Part picture={<RoutePicture />} title={text.routes.title} what={text.routes.what} size={size}>
      {ready && (
        <div className="flex flex-col gap-3">
          <p className="text-[13px] leading-[18px]" style={dim}><span className="text-sm" style={{ color: 'var(--color-status)' }}>{text.routes.ready}</span><br />{text.routes.from(formatDayMonthNL(ready.made))}</p>
          <div className="quiet-form flex flex-col gap-1">
            <p className="text-[13px] leading-[18px]" style={dim}>{text.routes.search}</p>
            <Segmented tall label={text.routes.search} value={online ? 'online' : 'phone'} onChange={(v) => chooseOnline(v === 'online')} options={[{ value: 'phone', label: text.routes.onPhone }, { value: 'online', label: text.routes.online }]} />
          </div>
        </div>
      )}
      {!busy && !trouble && ready && offer && <p className="text-sm leading-snug" style={ink}>{text.routes.fresh(formatDayMonthNL(offer.made))}</p>}
      {trouble && !busy && <p role="alert" className="text-sm leading-snug" style={amber}>{text.routes.trouble[trouble]}</p>}
      {busy ? <Coming line={text.routes.busy} value={total > 0 ? megabytes(have) / total : 0} count={text.of(megabytes(have), total)} onStop={stopRoutes} />
        : asking ? <NoWifi mb={total > 0 ? Math.max(1, total - megabytes(have)) : undefined} onNo={() => setAsking(false)} onAnyway={() => { setAsking(false); startRoutes(true); }} />
          : (
            <div className="flex flex-col gap-1">
              {half && <p className="text-[13px] leading-[18px] tabular-nums" style={dim}>{text.of(megabytes(have), total)}</p>}
              {(!ready || offer) && <SecondaryButton tone="ink" disabled={phase === 'looking'} onClick={get}>{half ? text.goOn : ready ? text.renew : text.fetch}</SecondaryButton>}
              {(ready || half) && <div><Remove label={`${text.remove}: ${text.routes.title}`} onRemove={dropRoutes} /></div>}
            </div>
          )}
    </Part>
  );
}
