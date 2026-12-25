// Trainingsplekken: your own places (storage/route/ownSpots.ts) and those for the whole country (data/openPlaces), by
// distance from home, with how to get there: on foot, by bike (counts as training) or car/train.

import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { placesText } from '../text/places';
import { formatNumberNL } from '../utils/number';
import { useAppData } from '../state/AppDataContext';
import { FLAT_COUNTRY_TIPS, type TrainingSpot } from '../data/trainingSpots';
import { filterForTraining, spotSession, spotTrainings, spotsForTraining, TRAINING_FILTERS, travelAdvice, type HomeLocation, type TrainingFilter } from '../engine/route/trainingSpots';
import { OwnSpotsCard } from '../components/route/OwnSpotsCard';
import { useGuideSpots, useOpenHomes } from '../components/route/useGuideSpots';
import { AHN_SOURCE, findHomes, OSM_SOURCE } from '../engine/route/openPlaces';
import { placeLabel } from '../engine/weather/weatherLocation';
import { Card, Eyebrow, PageHeader } from '../components/core/ui';
import { Icon } from '../components/core/icons';
import { TextButton, TextLink } from '../components/core/TextButton';

// The nearest ones; further away is a tap on "Meer plekken".
const PAGE_SIZE = 20;
const NONE: readonly TrainingSpot[] = [];

export function TrainingSpotsPage() {
  const { settings, updateSettings, templates } = useAppData();
  const [params] = useSearchParams();
  const [filter, setFilter] = useState<TrainingFilter | undefined>(() => filterForTraining(params.get('training') ?? undefined));
  const templateName = (id: string) => templates.find((t) => t.id === id)?.name;
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const home = settings.homeLocation;
  const { homes, failed: homesFailed } = useOpenHomes();
  // Undefined: not typing, so the field shows the home.
  const [query, setQuery] = useState<string>();
  const field = useRef<HTMLInputElement>(null);
  const [shown, setShown] = useState(PAGE_SIZE);
  const guide = useGuideSpots();
  const [onlyOwn, setOnlyOwn] = useState(false);
  // Without a home there is no distance to sort the country by.
  const mine = onlyOwn || !home ? guide.own : undefined;
  const all = mine ?? (home ? guide.spots : NONE);
  const spots = useMemo(() => spotsForTraining([...all], home, filter), [all, home, filter]);
  // Without a home and places of your own the card above asks for a town; a failed load has its own line there.
  const hasList = !!guide.own?.length || (!!home && (guide.status === 'loading' || guide.spots.length > 0));
  const emptyLine = home && guide.status === 'loading' ? placesText.loading : mine?.length || (home && guide.status === 'ready') ? placesText.noneFits : undefined;
  const found = useMemo(() => (homes && query ? findHomes(homes, query) : []), [homes, query]);
  const nothingFound = !!homes && (query?.trim().length ?? 0) >= 2 && found.length === 0;

  function show(next: { filter?: TrainingFilter; own?: boolean }) {
    field.current?.blur();
    setFilter(next.filter);
    setOnlyOwn(next.own === true);
    setShown(PAGE_SIZE);
  }

  function setHome(next: HomeLocation) {
    // Closes the phone keyboard; the field shows the new home.
    field.current?.blur();
    setQuery(undefined);
    setLocError(null);
    setShown(PAGE_SIZE);
    void updateSettings({ homeLocation: next });
  }

  function useMyLocation() {
    if (!('geolocation' in navigator)) {
      setLocError(placesText.noLocation);
      return;
    }
    setLocating(true);
    setLocError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        // Rounded to about 1 km: enough for distances; nothing more is kept.
        setHome({ name: 'Mijn locatie', lat: Math.round(pos.coords.latitude * 100) / 100, lon: Math.round(pos.coords.longitude * 100) / 100 });
      },
      () => {
        setLocating(false);
        setLocError(placesText.noLocation);
      },
      { timeout: 10000, maximumAge: 600000 },
    );
  }

  return (
    <div className="animate-page-in flex flex-col gap-4 px-4 pb-10 pt-6">
      <PageHeader eyebrow={placesText.eyebrow} title={placesText.title} line={placesText.line} />

      <Card className="flex flex-col gap-2">
        <Eyebrow>{placesText.from}</Eyebrow>
        <div className="flex items-center gap-2">
          <input
            ref={field}
            type="search"
            value={query ?? (home ? placeLabel(home.name) : '')}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={(e) => e.target.select()}
            onBlur={() => setQuery(undefined)}
            onKeyDown={(e) => { if (e.key === 'Enter' && found[0]) setHome(found[0]); }}
            placeholder={placesText.homeHint}
            className="min-h-[44px] min-w-0 flex-1 rounded-xl border px-3 py-2 text-sm"
            style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)', color: 'var(--color-ink)' }}
            aria-label={placesText.home}
          />
          <button
            onClick={useMyLocation}
            disabled={locating}
            className="min-h-[44px] shrink-0 rounded-xl border px-3 py-2 text-xs disabled:opacity-40"
            style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}
          >
            {locating ? placesText.locating : placesText.myPlace}
          </button>
        </div>
        {found.length > 0 && (
          <div className="flex flex-col gap-2">
            {found.map((h) => (
              // The field keeps the focus until the tap is done, or leaving it would take the row away first.
              <button
                key={h.name}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setHome(h)}
                className="min-h-[44px] rounded-xl border px-3 py-2.5 text-left text-sm"
                style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)', color: 'var(--color-ink)' }}
              >
                {h.name}
              </button>
            ))}
          </div>
        )}
        {nothingFound && <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>{placesText.noHome}</p>}
        {(homesFailed || guide.status === 'failed') && <p role="status" className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>{placesText.notLoaded}</p>}
        {!home && !homesFailed && query === undefined && <p className="text-sm" style={{ color: 'var(--color-ink)' }}>{placesText.chooseHome}</p>}
        <p className="text-xs leading-snug" style={{ color: locError ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>
          {locError ?? placesText.privacy}
        </p>
      </Card>

      {hasList && <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
        {[
          { label: placesText.all, active: !filter && !onlyOwn, pick: {} },
          ...(guide.own?.length ? [{ label: placesText.own.title, active: onlyOwn, pick: { own: true } }] : []),
          ...TRAINING_FILTERS.map((f) => ({ label: f.label, active: filter?.label === f.label, pick: { filter: f } })),
        ].map(({ label, active, pick }) => (
          <button
            key={label}
            aria-pressed={active}
            // As with the results: the list folds away only after the tap has landed.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => show(pick)}
            className="min-h-[44px] min-w-[44px] shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs"
            style={{ borderColor: active ? 'var(--color-action)' : 'var(--color-card-border)', color: active ? 'var(--color-action)' : 'var(--color-ink-dim)' }}
          >
            {label}
          </button>
        ))}
      </div>}

      {spots.length === 0 && emptyLine && <p role="status" className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>{emptyLine}</p>}
      {spots.length > 0 && <div className="flex flex-col gap-3">
        {spots.slice(0, shown).map((s) => <SpotCard key={s.id} spot={s} home={home} filter={filter} templateName={templateName} />)}
        {spots.length > shown && <TextButton onClick={() => setShown((n) => n + PAGE_SIZE)} className="self-start">{placesText.more}</TextButton>}
      </div>}

      <Card className="flex flex-col gap-2">
        <Eyebrow>{placesText.noHill}</Eyebrow>
        {FLAT_COUNTRY_TIPS.map((t) => (
          <p key={t} className="flex gap-2 text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>
            <span style={{ color: 'var(--color-ink-dim)' }}>·</span>
            <span>{t}</span>
          </p>
        ))}
      </Card>

      <OwnSpotsCard count={guide.own?.length} unreadable={guide.ownUnreadable} failed={guide.status === 'failed'} />

      <div className="flex flex-wrap gap-x-4">
        {[OSM_SOURCE, AHN_SOURCE].map((x) => <TextLink key={x.url} href={x.url}>{x.label}</TextLink>)}
      </div>
    </div>
  );
}

// A small elevation glyph: one climb against a 120 m scale.
function ClimbGlyph({ climbM }: { climbM?: number }) {
  const h = climbM ? Math.max(0.18, Math.min(1, climbM / 120)) : 0.25;
  const top = 34 - 30 * h;
  return (
    <svg viewBox="0 0 64 36" width="64" height="36" aria-hidden>
      <path d={`M0 34 L22 ${top + 4} L30 ${top} L40 ${top + 6} L64 34 Z`} fill="var(--color-action-muted)" opacity="0.55" />
      <path d={`M0 34 L22 ${top + 4} L30 ${top} L40 ${top + 6} L64 34`} fill="none" stroke="var(--color-action)" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

function SpotCard({ spot, home, filter, templateName }: { spot: TrainingSpot; home?: HomeLocation; filter?: TrainingFilter; templateName: (id: string) => string | undefined }) {
  const focus = filter ? spotSession(spot, filter.templateIds) : undefined;
  const trainings = spotTrainings(spot).map(templateName).filter((n): n is string => !!n);
  const [open, setOpen] = useState(false);
  const travel = home ? travelAdvice(home, spot) : undefined;
  const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${spot.lat},${spot.lon}`;
  return (
    <Card className="flex flex-col gap-2" texture={spot.uses.includes('bergaf')}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Eyebrow>{spot.name.endsWith(spot.place) ? spot.kind : `${spot.kind} · ${spot.place}`}</Eyebrow>
          <p className="mt-0.5 font-display text-lg leading-tight" style={{ color: 'var(--color-ink)' }}>{spot.name}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end">
          {(spot.climbM || spot.topM) && <ClimbGlyph climbM={spot.climbM} />}
          <span className="text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
            {spot.climbM ? placesText.perClimb(spot.climbM) : spot.topM ? placesText.top(spot.topM) : ''}
          </span>
        </div>
      </div>

      <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{spot.example}</p>

      {focus && (
        <p className="rounded-xl border px-3 py-2 text-sm leading-relaxed" style={{ borderColor: focus.limited ? 'var(--color-card-border)' : 'var(--color-action-muted)', color: 'var(--color-ink)' }}>
          <Eyebrow as="span" tone="var(--color-ink-dim)">
            {placesText.here(templateName(focus.templateId) ?? '')}{focus.limited ? ` · ${placesText.limited}` : ''}
          </Eyebrow>
          {focus.how}
        </p>
      )}

      {/* The example of an open place already says it. */}
      {spot.climbs && spot.tip && (
        <div className="flex flex-col gap-0.5">
          {spot.climbs.map((c) => (
            <p key={c.name} className="text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
              <span style={{ color: 'var(--color-ink)' }}>{c.name}</span> · {formatNumberNL(c.lengthM, 0)} m · +{c.gainM} m · {formatNumberNL(c.gradePct, 1)}% · {c.surface}
            </p>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {spot.uses.map((u) => (
          <span key={u} className="rounded-full px-2.5 py-0.5 text-xs" style={{ background: 'var(--color-charcoal)', color: u === 'bergaf' ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}>{placesText.use[u]}</span>
        ))}
      </div>

      {travel && (
        <p className="text-xs leading-snug" style={{ color: 'var(--color-status)' }}>{travel.text}</p>
      )}

      <TextButton onClick={() => setOpen((v) => !v)} className="self-start" aria-expanded={open} icon="omlaag" flipped={open}>
        {open ? placesText.less : spot.sessions ? placesText.openAll : spot.tip ? placesText.openTip : placesText.openAccess}
      </TextButton>
      {open && (
        <div className="flex flex-col gap-1.5 border-t pt-2 text-xs leading-relaxed" style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-ink-dim)' }}>
          {spot.sessions && spot.sessions.filter((x) => x !== focus).map((x) => (
            <p key={x.templateId}><span style={{ color: 'var(--color-ink)' }}>{templateName(x.templateId) ?? x.templateId}{x.limited ? ` (${placesText.limited})` : ''}:</span> {x.how}</p>
          ))}
          {!spot.sessions && trainings.length > 0 && <p><span style={{ color: 'var(--color-ink)' }}>{placesText.suits}:</span> {trainings.join(', ').toLowerCase()}</p>}
          {spot.tip && <p><span style={{ color: 'var(--color-ink)' }}>{placesText.tip}:</span> {spot.tip}</p>}
          {spot.terrain && <p><span style={{ color: 'var(--color-ink)' }}>{placesText.terrain}:</span> {spot.terrain}</p>}
          <p><span style={{ color: 'var(--color-ink)' }}>{placesText.access}:</span> {spot.access}</p>
          {spot.parking && <p><span style={{ color: 'var(--color-ink)' }}>{placesText.parking}:</span> {spot.parking}</p>}
          {spot.lighting && <p><span style={{ color: 'var(--color-ink)' }}>{placesText.light}:</span> {spot.lighting}</p>}
          {spot.station && <p><span style={{ color: 'var(--color-ink)' }}>{placesText.station}:</span> {placesText.stationAt(spot.station.name, formatNumberNL(spot.station.km, 1))}</p>}
          {spot.caveat && <p style={{ color: 'var(--color-warning)' }}>{placesText.caveat}: {spot.caveat}</p>}
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
            {spot.sources.map((src) => (
              <a key={src.url} href={src.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center underline underline-offset-2" style={{ color: 'var(--color-action)' }}>{src.label}<Icon name="buiten" size={14} className="ml-1 inline align-[-2px]" /></a>
            ))}
          </div>
        </div>
      )}

      <TextLink href={mapsUrl} className="self-start">{placesText.route}</TextLink>
    </Card>
  );
}
