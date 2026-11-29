// ASCEND: de kaart bij Route voorstellen. Alle voorgestelde lussen (de gekozen doorgetrokken in mint,
// de andere licht gestreept op een donkere rand), het startpunt als ring en je plek als ijsblauwe stip.
// Tik op een lus kiest hem; tik op de kaart zet een ring neer en Start hier zoekt opnieuw vanaf dat punt,
// alleen voor deze zoektocht (Thuis verschuift niet). Bewaar als plek, met Maak dit Thuis, is de enige weg
// om dat punt te bewaren. Je stip komt van de plek die de zoektocht al vond, zonder tweede vraag. Rechtsboven wissel je tussen Kaart en Luchtfoto (de keuze wordt onthouden in de
// stand Luchtfoto van de instelling Ondergrond van de kaart); laadt de luchtfoto niet, dan staat de kaart er met één regel. De uitleg daarover staat achter de i van het blad. Rendert alleen: de regie staat in routeMapView.ts, de stijlen en vormen in
// engine/routeMap.ts, het getikte punt in storage/routeStart.ts#startFromMap.
// In de Briefing is de kaart stil (onOpen): alleen de lus en de start, geen knoppen, de naamsvermelding
// kort in de hoek en buiten de lus; een tik opent Groter (besluit 2026-11-12-route-blok.md).
// Docs: docs/beslissingen/2026-11-11-route-kaart.md, docs/beslissingen/2026-11-11-route-start.md.

import { useEffect, useMemo, useRef, useState } from 'react';
import type { RoutePoint, RouteStyle } from '../models/route';
import { bailPoint } from '../engine/routeInfo';
import { groundLine, MAKE_HOME_MOVE, MAKE_HOME_NEW, mapStatusLine, photoOffered, quietAttribution, readMapColors, type MapBase, type MapPhoto, type MapRoute } from '../engine/routeMap';
import { ROUTE_MAP_HEIGHT, mapFallbackLine } from '../engine/routeSheet';
import { hasWebGL2, loadMapLibre } from '../integrations/mapLibre';
import { AERIAL_SOURCES } from '../integrations/aerialImagery';
import { OSM_COPYRIGHT } from '../integrations/overpass';
import { createRouteMapView, QUIET_FIT_PADDING, whereAmI, type MapViewState, type RouteMapView } from './routeMapView';
import { VIA_PICK_LINE } from '../engine/routeOtherLoop';
import { useMotionMode } from './motion';
import { TextButton } from './TextButton';
import { Icon } from './icons';

type StartAnswer = { ok: true; point: RoutePoint } | { ok: false; line: string };

// Een ronde knop op de kaart (uitzondering op de primitives, zie het besluit): 44 bij 44, woord als label.
function MapButton({ icon, label, onClick, disabled }: { icon: 'locatie' | 'inbeeld' | 'groter'; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-11 w-11 items-center justify-center rounded-full border disabled:opacity-60"
      style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}
    >
      <Icon name={icon} size={20} />
    </button>
  );
}

// Kaart of Luchtfoto, op de kaart zelf (zelfde uitzondering als de ronde knoppen): twee woorden in één
// strook; elke knop is zelf 44 px hoog (de rand komt erbij). De gekozen kant is lichter en vet, zonder mint: dat blijft van de lus.
function PhotoSwitch({ value, onPick }: { value: MapPhoto; onPick: (v: MapPhoto) => void }) {
  const options: { v: MapPhoto; label: string }[] = [{ v: 'map', label: 'Kaart' }, { v: 'photo', label: 'Luchtfoto' }];
  return (
    <div role="group" aria-label="Kaart of luchtfoto" className="flex overflow-hidden rounded-full border" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
      {options.map((o) => {
        const on = o.v === value;
        return (
          <button
            key={o.v}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(o.v)}
            className={`h-11 min-w-[44px] px-3 text-sm ${on ? 'font-semibold' : ''}`}
            style={on ? { background: 'var(--color-raised)', color: 'var(--color-ink)' } : { color: 'var(--color-ink-dim)' }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// Bij Bewaar als plek: wat er gebeurt, in één zin (engine/routeMap.ts).
export { MAKE_HOME_MOVE, MAKE_HOME_NEW };

export function RouteMap({ routes, chosen, start, center: centerIn, base, onChoose, onStart, onNoMap, height, photo = 'map', onPhoto, me: found, tapped, hasHome = false, onMakeHome, keepName, onKeep, onOpen, piece, onBigger, full = false, still = false, viaPick, pinPick }: {
  routes: MapRoute[];
  chosen: RouteStyle | undefined;
  // Waar de lus begint (of waar het paneel zoekt, zolang er nog geen lus is). Zonder start: de kaart zonder lus.
  start?: RoutePoint;
  // Alleen het midden van de kaart als er geen start is (je plek lukte niet); nooit een ring of startpunt.
  center?: RoutePoint;
  base: MapBase;
  onChoose: (style: RouteStyle) => void;
  // Start hier (een getikt punt), alleen voor deze zoektocht; heeft zelf een grens in tijd.
  onStart: (from: { tap: RoutePoint }) => Promise<StartAnswer>;
  // Je precieze plek van deze zoektocht (Waar je nu bent), als stip; zonder tweede vraag.
  me?: RoutePoint;
  // Het punt waar de lus nu begint na Start hier: ook daar kan Bewaar als plek.
  tapped?: RoutePoint;
  hasHome?: boolean;
  // Maak dit Thuis; zonder deze functie geen Bewaar als plek.
  onMakeHome?: (point: RoutePoint) => Promise<boolean>;
  // Een gezochte plek (Andere plek) die nog niet bewaard is: Bewaar als plek bewaart hem met zijn naam.
  keepName?: string;
  onKeep?: () => Promise<boolean>;
  // De kaart kan niet tekenen of laden: dan staan de lussen alleen als tekst en zeggen de rijen niet hoe ze op de kaart staan.
  onNoMap?: () => void;
  // De lagere stand in de Briefing (engine/routeSheet.ts#BRIEFING_MAP_HEIGHT); anders die van het blad.
  height?: string;
  // Kaart of Luchtfoto, uit de instelling; onPhoto bewaart een tik op de schakelaar.
  photo?: MapPhoto;
  onPhoto?: (v: MapPhoto) => void;
  // De stille kaart van de Briefing (besluit 2026-11-12-route-blok.md): geen knoppen, geen tik op de kaart,
  // de bronvermelding kort en buiten de lus; een tik waar ook op de kaart opent Groter.
  onOpen?: () => void;
  // Het stuk dat in de lijst Per stuk gekozen is: een rand om dat deel van de lus.
  piece?: RoutePoint[];
  // Hele kaart: de kaart op volle hoogte (RouteMapFull); alleen in het blad, niet als hij al groot is.
  // Niet "Groter": zo heet de knop in de Briefing die dit blad opent (Pathfinder).
  onBigger?: () => void;
  // De vergrote kaart: het vak vult de hoogte en volgt het draaien van de telefoon (ResizeObserver).
  full?: boolean;
  // De kaart zonder lus in de pagina: een veeg scrolt de pagina, een tik kiest een punt; slepen en knijpen
  // alleen in Hele kaart (Lookout, I-61).
  still?: boolean;
  // Kiesstand van Andere lus, Via een punt: een tik zet een speld, Lus erlangs zoekt de lus, Annuleren herstelt.
  // Zolang dit staat doet een tik geen Start hier.
  viaPick?: { onApply: (point: RoutePoint) => void; onCancel: () => void };
  // Alleen een pin (Nieuwe plek op Je plekken): de ring staat waar `pin` zegt en een tik geeft het punt door.
  // Geen Start hier, geen Bewaar als plek; de kaart springt niet bij elke tik.
  pinPick?: { pin?: RoutePoint; onPin: (point: RoutePoint) => void };
}) {
  const quiet = onOpen !== undefined;
  // Het midden op zijn getallen: een nieuw object met dezelfde plek zet de kaart niet opnieuw.
  const centerLat = centerIn?.lat;
  const centerLon = centerIn?.lon;
  const center = useMemo(() => (centerLat !== undefined && centerLon !== undefined ? { lat: centerLat, lon: centerLon } : undefined), [centerLat, centerLon]);
  const motion = useMotionMode();
  const box = useRef<HTMLDivElement>(null);
  const view = useRef<RouteMapView | undefined>(undefined);
  const [state, setState] = useState<MapViewState>({ kind: 'loading' });
  const [ownPick, setPick] = useState<RoutePoint | undefined>();
  const pick = pinPick ? pinPick.pin : ownPick;
  const onPinRef = useRef(pinPick?.onPin);
  useEffect(() => {
    onPinRef.current = pinPick?.onPin;
  });
  // Naar mijn plek (een tik) mag een grove plek zijn; anders de plek die de zoektocht vond.
  const [asked, setAsked] = useState<RoutePoint | undefined>();
  const me = asked ?? found;
  // Waar je onderweg kunt afhaken: alleen op de gekozen lus (of de enige), een kleine ring, geen tikdoel.
  const bailRoute = routes.find((r) => r.style === chosen) ?? (routes.length === 1 ? routes[0] : undefined);
  const bail = useMemo(() => (bailRoute ? bailPoint({ points: bailRoute.points })?.point : undefined), [bailRoute]);
  const [busy, setBusy] = useState<'me' | 'tap' | 'home' | 'keep' | undefined>();
  // Bewaar als plek is open: de zin en Maak dit Thuis.
  const [saving, setSaving] = useState(false);
  const [line, setLine] = useState('');
  const [fullCredit, setFullCredit] = useState(false);
  const alive = useRef(true);
  // Wat de kaart nodig heeft, ook binnen de callbacks van de kaart zelf.
  const latest = useRef({ routes, chosen, dots: { start, me, pick, bail }, piece, center, motion, onChoose, photo });
  useEffect(() => {
    latest.current = { routes, chosen, dots: { start, me, pick, bail }, piece, center, motion, onChoose, photo };
  });
  // De keuze geldt meteen op het scherm; het bewaren (onPhoto) volgt, en lukt dat niet, dan wisselt hij toch.
  const [picked, setPicked] = useState<MapPhoto>(photo);
  const [fromSetting, setFromSetting] = useState<MapPhoto>(photo);
  if (fromSetting !== photo) {
    setFromSetting(photo);
    setPicked(photo);
  }
  const showPhoto = photoOffered(base) && picked === 'photo';
  const photoShown = useRef(showPhoto);
  const quietAtStart = useRef(quiet);
  const stillAtStart = useRef(still);

  useEffect(() => {
    alive.current = true;
    const el = box.current;
    if (!el) return;
    const v = createRouteMapView(el, base, latest.current, {
      onState: (s) => setState(s),
      onRouteTap: (style) => {
        setPick(undefined);
        latest.current.onChoose(style);
      },
      onMapTap: (point) => {
        if (onPinRef.current) return onPinRef.current(point);
        setPick(point);
        setLine('');
        setSaving(false);
      },
    }, {
      load: loadMapLibre,
      colors: () => readMapColors((token) => getComputedStyle(document.documentElement).getPropertyValue(token)),
      online: () => typeof navigator === 'undefined' || navigator.onLine !== false,
      webgl: hasWebGL2,
      motion: () => latest.current.motion,
      ...(quietAtStart.current ? { padding: QUIET_FIT_PADDING } : {}),
      ...(stillAtStart.current ? { still: true } : {}),
    }, photoShown.current);
    view.current = v;
    return () => {
      alive.current = false;
      view.current = undefined;
      v.destroy();
    };
  }, [base]);

  useEffect(() => {
    view.current?.update({ routes, chosen, dots: { start, me, pick, bail }, piece, center });
  }, [routes, chosen, start, me, pick, bail, piece, center]);

  // De vergrote kaart: draait de telefoon (of verandert het vak anders van maat), dan rekent de kaart
  // opnieuw en staat de lus weer in beeld, ook terug naar staand.
  useEffect(() => {
    const el = box.current;
    if (!full || !el || typeof ResizeObserver === 'undefined') return;
    let first = true;
    const watch = new ResizeObserver(() => {
      // De eerste melding is de maat bij het openen: die heeft de kaart al.
      if (first) {
        first = false;
        return;
      }
      view.current?.resize();
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [full]);

  // Een tik op de schakelaar (of de instelling): dezelfde kaart, een andere ondergrond.
  useEffect(() => {
    if (photoShown.current === showPhoto) return;
    photoShown.current = showPhoto;
    view.current?.setPhoto(showPhoto);
  }, [showPhoto]);

  // Nieuwe lussen of een nieuw startpunt: alles in beeld, één keer.
  const fitKey = `${routes.map((r) => `${r.style}:${r.points.length}`).join(',')}|${start?.lat}|${start?.lon}|${start ? '' : `${center?.lat}|${center?.lon}`}`;
  const ready = state.kind === 'ready';
  useEffect(() => {
    if (ready) view.current?.fitAll();
  }, [fitKey, ready]);

  async function goToMe() {
    setBusy('me');
    setLine('');
    const found = await whereAmI();
    if (!alive.current) return;
    setBusy(undefined);
    if (!found.ok) {
      setLine(found.line);
      return;
    }
    setAsked(found.point);
    view.current?.goTo(found.point);
  }

  // Start hier: alleen voor deze zoektocht; er wordt niets bewaard.
  async function startAt(from: { tap: RoutePoint }) {
    setBusy('tap');
    setLine('');
    setSaving(false);
    const answer = await onStart(from);
    if (!alive.current) return;
    setBusy(undefined);
    if (!answer.ok) {
      setLine(answer.line);
      return;
    }
    setPick(undefined);
  }

  // Maak dit Thuis: bewust, na Bewaar als plek.
  const keepable = pick ?? tapped;
  async function makeHome(point: RoutePoint) {
    if (!onMakeHome) return;
    setBusy('home');
    const ok = await onMakeHome(point);
    if (!alive.current) return;
    setBusy(undefined);
    setSaving(false);
    setLine(ok ? 'Thuis staat nu op dit punt.' : 'Thuis kon niet bewaard worden. Probeer het nog eens.');
  }

  // Bewaar als plek bij een gezochte plek: in één tik, met zijn naam; daarna is hij een chip bij Start bij.
  const keepFound = !pick && !tapped && keepName !== undefined && onKeep !== undefined;
  // Een andere gezochte plek: de regel van de vorige bewaring hoort daar niet meer bij.
  const [keptFor, setKeptFor] = useState(keepName);
  if (keptFor !== keepName && keepName !== undefined) {
    setKeptFor(keepName);
    setLine('');
  }
  async function keepPlace() {
    if (!onKeep || keepName === undefined) return;
    const name = keepName;
    setBusy('keep');
    const ok = await onKeep();
    if (!alive.current) return;
    setBusy(undefined);
    setLine(ok ? `${name} staat nu bij je plekken.` : 'De plek kon niet bewaard worden. Probeer het nog eens.');
  }

  const noMap = state.kind === 'unsupported' || state.kind === 'failed';
  const onNoMapRef = useRef(onNoMap);
  useEffect(() => {
    onNoMapRef.current = onNoMap;
  });
  useEffect(() => {
    if (noMap) onNoMapRef.current?.();
  }, [noMap]);

  const dim = { color: 'var(--color-ink-dim)' };
  if (state.kind === 'unsupported' || state.kind === 'failed') {
    return <p role="status" className="text-sm leading-snug" style={dim}>{mapFallbackLine(state.kind, routes.length > 0)}</p>;
  }

  const photoFailed = state.kind === 'ready' && state.photoFailed === true;
  const online = typeof navigator === 'undefined' || navigator.onLine !== false;
  const status = mapStatusLine({ busy, saving, hasHome, line, photoLine: groundLine({ stage: state.kind === 'ready' ? state.stage : undefined, base, photoFailed, online }) });
  // Wat je ziet: viel de luchtfoto weg, dan staat de schakelaar op Kaart; de instelling blijft Luchtfoto,
  // en een tik op Luchtfoto probeert het opnieuw.
  const switchValue: MapPhoto = showPhoto && !photoFailed ? 'photo' : 'map';
  const pickPhoto = (v: MapPhoto) => {
    if (v === picked) {
      // Luchtfoto na een fout: opnieuw proberen, zonder de oude regel en met de schakelaar op Luchtfoto.
      if (v === 'photo') {
        setState((s) => (s.kind === 'ready' ? { kind: s.kind, stage: s.stage, attribution: s.attribution, ...(s.aerial ? { aerial: s.aerial } : {}) } : s));
        view.current?.setPhoto(true);
      }
      return;
    }
    // Ook Kaart terwijl de schakelaar na een fout al op Kaart stond: dan wordt Kaart de bewaarde keuze.
    setPicked(v);
    onPhoto?.(v);
  };

  return (
    <div className={`flex flex-col gap-1${full ? ' h-full min-h-0' : ''}`}>
      {/* Slepen en knijpen horen bij de kaart: niet bij het blad en niet bij de pagina. Een vaste hoogte
          (engine/routeSheet.ts), zodat de gekozen lus en de hoofdknop eronder op 360 px nog in beeld staan. */}
      <div data-no-sheet-drag="" className={`relative w-full overflow-hidden rounded-xl border${full ? ' min-h-0 flex-1' : ''}`} style={{ ...(full ? {} : { height: ROUTE_MAP_HEIGHT, ...(height ? { height } : {}) }), borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)', touchAction: quiet || still ? 'pan-y' : 'none', overscrollBehavior: quiet || still ? 'auto' : 'contain' }}>
        {/* MapLibre zet zelf position: relative op dit vak; daarom de volle maat, niet absolute. */}
        <div ref={box} style={{ width: '100%', height: '100%' }} />
        {state.kind === 'loading' && <p role="status" className="absolute bottom-1 left-2 text-xs" style={dim}>De kaart wordt geladen.</p>}
        {/* De kaart zonder lus in de pagina: een laag over de kaart. Een veeg gaat naar de pagina (MapLibre ziet
            hem niet), een tik zet de ring; met het toetsenbord het midden van de kaart (Lookout, I-61). */}
        {still && !quiet && (
          <button
            type="button"
            aria-label="Kies hier waar je begint"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const keyboard = e.detail === 0;
              view.current?.tapAt(keyboard ? r.width / 2 : e.clientX - r.left, keyboard ? r.height / 2 : e.clientY - r.top);
            }}
            className="absolute inset-0 h-full w-full rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-ink)] focus-visible:-outline-offset-2"
            style={{ touchAction: 'pan-y' }}
          />
        )}
        {/* De stille kaart: één knop over de hele kaart naar Groter; de pagina scrolt er gewoon overheen. */}
        {quiet && <button type="button" aria-label="Groter: de kaart met je lus" data-sheet-from="" onClick={onOpen} className="absolute inset-0 h-full w-full rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-ink)] focus-visible:-outline-offset-2" />}
        {!quiet && photoOffered(base) && onPhoto && (
          <div className="absolute right-[60px] top-2">
            <PhotoSwitch value={switchValue} onPick={pickPhoto} />
          </div>
        )}
        {!quiet && (
          <div className="absolute right-2 top-2 flex flex-col gap-2">
            <MapButton icon="locatie" label="Naar mijn plek" disabled={busy !== undefined} onClick={() => void goToMe()} />
            <MapButton icon="inbeeld" label="Alles in beeld" onClick={() => view.current?.fitAll()} />
            {onBigger && !full && <MapButton icon="groter" label="Hele kaart" onClick={onBigger} />}
          </div>
        )}
        {state.kind === 'ready' && state.attribution && (state.aerial && !fullCredit ? (
          // De luchtfoto: eerst de korte vorm (de volle van EOX is drie regels en bedekt de lus); een tik toont
          // de volle naamsvermelding met de link. Zo werkt de vermelding van MapLibre zelf ook.
          <button type="button" aria-label={`Naamsvermelding: ${state.attribution}`} onClick={() => (quiet ? onOpen?.() : setFullCredit(true))} className="absolute bottom-0 right-0 inline-flex min-h-[44px] min-w-[44px] items-end justify-end">
            <span className="rounded-tl-md bg-bg/80 px-1.5 text-xs leading-5" style={dim}>© {AERIAL_SOURCES[state.aerial].short}</span>
          </button>
        ) : (
          <a href={state.aerial ? AERIAL_SOURCES[state.aerial].href : OSM_COPYRIGHT} target="_blank" rel="noopener noreferrer" className="absolute bottom-0 right-0 inline-flex min-h-[44px] min-w-[44px] max-w-[85%] items-end justify-end">
            <span className="rounded-tl-md bg-bg/80 px-1.5 text-right text-xs leading-5 underline-offset-2 hover:underline" style={dim}>{quiet ? quietAttribution(state.attribution) : state.attribution}</span>
          </a>
        ))}
      </div>
      {/* De uitleg over de ring en Start hier staat achter de i van het blad (MAP_HINT). Je plek als start is de chip Waar je nu bent. */}
      {!quiet && keepFound && (
        <div className="flex flex-wrap gap-x-5">
          <TextButton tone="dim" disabled={busy !== undefined} onClick={() => void keepPlace()}>Bewaar als plek</TextButton>
        </div>
      )}
      {!quiet && viaPick && (
        <div className="flex flex-col gap-1">
          <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{VIA_PICK_LINE}</p>
          <div className="flex flex-wrap gap-x-5">
            {pick && <TextButton tone="dim" onClick={() => viaPick.onApply(pick)}>Lus erlangs</TextButton>}
            <TextButton tone="dim" onClick={viaPick.onCancel}>Annuleren</TextButton>
          </div>
        </div>
      )}
      {!quiet && !viaPick && !pinPick && (pick || (keepable && onMakeHome)) && (
        <div className="flex flex-wrap gap-x-5">
          {pick && !saving && <TextButton tone="dim" disabled={busy !== undefined} onClick={() => void startAt({ tap: pick })}>Start hier</TextButton>}
          {keepable && onMakeHome && !saving && <TextButton tone="dim" disabled={busy !== undefined} onClick={() => { setLine(''); setSaving(true); }}>Bewaar als plek</TextButton>}
          {keepable && saving && <TextButton tone="dim" disabled={busy !== undefined} onClick={() => void makeHome(keepable)}>Maak dit Thuis</TextButton>}
          {saving && <TextButton tone="dim" disabled={busy !== undefined} onClick={() => setSaving(false)}>Annuleren</TextButton>}
        </div>
      )}
      {status && <p role="status" className="text-xs leading-snug" style={dim}>{status}</p>}
    </div>
  );
}
