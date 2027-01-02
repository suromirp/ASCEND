// The map of the route proposal: the chosen loop with the others beside it and their labels, the start as a ring and your position as a dot. A
// tap on a loop chooses it, a tap elsewhere sets a ring for "Start hier"; only "Bewaar als plek"
// saves that point. The control of the map is in routeMapView.ts. In the Briefing the map is
// quiet (onOpen) and a tap opens the large one.

import { routeWayText } from '../../text/routeWay';
import { offlineText } from '../../text/offline';
import { routeStartText } from '../../text/routeStart';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RoutePoint, RouteStyle } from '../../models/route';
import { bailPoint } from '../../engine/route/routeInfo';
import { closerFirst, groundLine, MAKE_HOME_MOVE, MAKE_HOME_NEW, mapStatusLine, photoOffered, quietAttribution, readMapColors, type MapBase, type MapPhoto, type MapRoute, type MapSketch } from '../../engine/route/routeMap';
import { CONTROLS_ROOM_PX, routeLabels, shownRoutes } from '../../engine/route/routeAlternatives';
import { ROUTE_MAP_HEIGHT, mapFallbackLine } from '../../engine/route/routeSheet';
import { hasWebGL2, loadMapLibre } from '../../integrations/mapLibre';
import { keptMapAt } from '../../integrations/keptMap';
import { AERIAL_SOURCES } from '../../integrations/aerialImagery';
import { OSM_COPYRIGHT } from '../../integrations/overpass';
import { MAPTERHORN_ATTRIBUTION } from '../../integrations/elevationTiles';
import { createRouteMapView, QUIET_FIT_PADDING, whereAmI, type MapViewData, type MapViewEvents, type MapViewState, type Padding, type RouteMapView } from './routeMapView';
import type { MapShare } from './mapShare';
import { HillMarks } from './HillMarks';
import { RouteLabels } from './RouteLabels';
import { AddressPin } from './spot/AddressPin';
import { KeepPlaceForm } from './KeepPlaceForm';
import { useCover } from './start/useCover';
import { liftedSpot } from '../../engine/route/tapRows';
import { VIA_PICK_LINE } from '../../engine/route/routeOtherLoop';
import { onReturn } from '../../utils/onReturn';
import { useMotionMode } from '../core/motion';
import { TextButton } from '../core/TextButton';
import { SecondaryButton } from '../core/ui';
import { Icon } from '../core/icons';

type StartAnswer = { ok: true; point: RoutePoint } | { ok: false; line: string };

// A round button on the map, an exception to the shared primitives: 44 by 44 with the word as
// label.
function MapButton({ icon, label, onClick, disabled }: { icon: 'locatie' | 'inbeeld' | 'groter' | 'info' | 'ophalen'; label: string; onClick: () => void; disabled?: boolean }) {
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

// "Kaart" or "Luchtfoto" in one strip on the map, the same exception. No mint, which belongs to
// the loop.
function PhotoSwitch({ value, onPick }: { value: MapPhoto; onPick: (v: MapPhoto) => void }) {
  const options: { v: MapPhoto; label: string }[] = [{ v: 'map', label: routeWayText.map.map }, { v: 'photo', label: routeWayText.map.photo }];
  return (
    <div role="group" aria-label={routeWayText.map.ground} className="flex overflow-hidden rounded-full border" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
      {options.map((o) => {
        const on = o.v === value;
        return (
          <button
            key={o.v}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(o.v)}
            className={`h-11 min-w-[44px] px-3 text-sm ${on ? 'font-semibold' : ''}`}
            style={on ? { background: 'var(--color-track)', boxShadow: 'inset 0 0 0 1px var(--color-control-border)', color: 'var(--color-ink)' } : { color: 'var(--color-ink-dim)' }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// What happens on "Bewaar als plek", in one sentence.
export { MAKE_HOME_MOVE, MAKE_HOME_NEW };

// How far the grip of a panel over the map reaches above that panel.
const GRIP_OVER_PX = 20;
// The height a lone button above the panel takes.
const LONE_ROW_PX = 54;

export function RouteMap({ routes: allRoutes, chosen, start, center: centerIn, base, onChoose, onStart, onNoMap, height, photo = 'map', onPhoto, me: found, tapped, hasHome = false, onMakeHome, keepName, onKeep, onOpen, piece, pieceAvoided = false, onBigger, full = false, still = false, viaPick, pinPick, cover, share, onMe, spot, keepAs, sketch, heights = false, noPin = false, tapActions, onInfo, onOffline, edge, openLabel }: {
  routes: MapRoute[];
  chosen: RouteStyle | undefined;
  // Where the loop begins, or where the panel searches while there is no loop. Without it the
  // map shows no loop.
  start?: RoutePoint;
  // Only the centre of the map when there is no start (your position failed); never a ring or
  // start point.
  center?: RoutePoint & { zoom?: number };
  base: MapBase;
  onChoose: (style: RouteStyle) => void;
  // "Start hier" applies to this search only and has its own time limit.
  onStart: (from: { tap: RoutePoint }) => Promise<StartAnswer>;
  // Your precise position of this search, as a dot, without asking twice.
  me?: RoutePoint;
  // Where the loop begins after "Start hier": "Bewaar als plek" works there too.
  tapped?: RoutePoint;
  hasHome?: boolean;
  // "Maak dit Thuis"; without this function there is no "Bewaar als plek".
  onMakeHome?: (point: RoutePoint) => Promise<boolean>;
  // A searched place that is not saved yet: "Bewaar als plek" saves it under its name.
  keepName?: string;
  onKeep?: () => Promise<boolean>;
  // The map cannot draw or load: the loops are text only and the rows do not describe how they
  // look on the map.
  onNoMap?: () => void;
  // The lower Briefing height, otherwise that of the sheet.
  height?: string;
  // "Kaart" or "Luchtfoto", from the setting; onPhoto saves a tap on the switch.
  photo?: MapPhoto;
  onPhoto?: (v: MapPhoto) => void;
  // Heights of the loop came from the tiles of Mapterhorn: its licence stands beside the map credit.
  heights?: boolean;
  // The quiet Briefing map: no buttons, a short attribution outside the loop; any tap opens the
  // large map.
  onOpen?: () => void;
  // The piece chosen in "Per stuk": an outline around that part of the loop.
  piece?: RoutePoint[];
  pieceAvoided?: boolean;
  // What a running search knows: faint, and gone with its answer.
  sketch?: MapSketch;
  // Keeping a point as a place of your own: the tapped point, or `spot`, your position. Only a name is asked.
  keepAs?: { suggested: string; save: (point: RoutePoint, name: string, source: 'here' | 'map') => Promise<boolean> };
  spot?: RoutePoint;
  // The pin button starts the route where you are (the start screen). False: it only shows you on the map.
  onMe?: () => boolean;
  // No pin button: the screen has another way to start where you are.
  noPin?: boolean;
  // The map at full height (RouteMapFull), only in the sheet and not when already large. Not
  // called "Groter": that is the Briefing button that opens this sheet.
  onBigger?: () => void;
  // The enlarged map: the box fills the height and follows phone rotation (ResizeObserver).
  full?: boolean;
  // The map without a loop inside the page: a swipe scrolls the page and a tap picks a point;
  // dragging and pinching only in the full map.
  still?: boolean;
  // The full map with a panel over its bottom, this many pixels high: the map fills its box, everything fits in
  // the part above the panel, and the attribution and the rows under the map lie just above it.
  cover?: number;
  // More buttons for a tapped point. With them a tap on the chosen loop picks a point as well.
  tapActions?: (point: RoutePoint) => { label: string; run: () => void }[];
  // An "i" on the map for the sources and licences.
  onInfo?: () => void;
  // Keeps this place on the phone for without internet.
  onOffline?: () => void;
  // Pick mode of "Via een punt": a tap sets a pin, "Route erlangs" searches the loop. A tap does
  // no "Start hier" meanwhile.
  viaPick?: { onApply: (point: RoutePoint) => void; onCancel: () => void };
  // Only a pin (SpotScreen): the ring is where `pin` says, `address` is the pin of what you searched, and a tap reports the point. No
  // "Start hier" and no "Bewaar als plek"; the map does not jump on each tap.
  pinPick?: { pin?: RoutePoint; address?: RoutePoint; onPin: (point: RoutePoint) => void };
  // The quiet map as the ground of a whole screen: it fills its box to the edge, without a border, the route keeps
  // `padding` free for what lies on the map, and the attribution stands `bottom` pixels up. The box can change its size.
  edge?: { padding: Padding; bottom: number };
  // What a tap on the quiet map does, when there is no loop on it.
  openLabel?: string;
  // The quiet map and the screen it grows into share one map (mapShare.ts); not for a still map.
  share?: MapShare;
}) {
  const quiet = onOpen !== undefined;
  // The centre by its numbers: a new object with the same position does not set the map again.
  const centerLat = centerIn?.lat;
  const centerLon = centerIn?.lon;
  const centerZoom = centerIn?.zoom;
  const center = useMemo(() => (centerLat !== undefined && centerLon !== undefined ? { lat: centerLat, lon: centerLon, ...(centerZoom !== undefined ? { zoom: centerZoom } : {}) } : undefined), [centerLat, centerLon, centerZoom]);
  const motion = useMotionMode();
  const box = useRef<HTMLDivElement>(null);
  const view = useRef<RouteMapView | undefined>(undefined);
  const [state, setState] = useState<MapViewState>({ kind: 'loading' });
  // The map code did not arrive: once the network is back the map starts again.
  const [restart, setRestart] = useState(0);
  const codeMissing = state.kind === 'failed';
  useEffect(() => {
    if (!codeMissing) return;
    return onReturn(() => {
      setState({ kind: 'loading' });
      setRestart((n) => n + 1);
    });
  }, [codeMissing]);
  const [ownPick, setPick] = useState<RoutePoint | undefined>();
  const pick = pinPick ? pinPick.pin : ownPick;
  const onPinRef = useRef(pinPick?.onPin);
  useEffect(() => {
    onPinRef.current = pinPick?.onPin;
  });
  // "Naar mijn plek" may use a coarse position; otherwise the one the search found.
  const [asked, setAsked] = useState<RoutePoint | undefined>();
  const me = asked ?? found;
  const routes = useMemo(() => shownRoutes(allRoutes, chosen), [allRoutes, chosen]);
  const labels = useMemo(() => routeLabels(routes, chosen), [routes, chosen]);
  const onMoveRef = useRef<(() => void) | undefined>(undefined);
  const hillMove = useRef<(() => void) | undefined>(undefined);
  const hill = routes.find((r) => r.style === chosen)?.hill;
  const moved = () => {
    hillMove.current?.();
    onMoveRef.current?.();
  };
  // Where your loop starts and ends: the rings no label of another loop may cover.
  const ends = useMemo(() => {
    const last = routes.find((r) => r.style === chosen)?.points.at(-1);
    return [start, last].flatMap((p) => p ?? []);
  }, [routes, chosen, start]);
  // The bail point only on the chosen (or only) loop: a small ring, not a tap target.
  const bailRoute = routes.find((r) => r.style === chosen) ?? (routes.length === 1 ? routes[0] : undefined);
  const bail = useMemo(() => (bailRoute ? bailPoint({ points: bailRoute.points })?.point : undefined), [bailRoute]);
  const [busy, setBusy] = useState<'me' | 'tap' | 'home' | 'keep' | undefined>();
  // "Bewaar als plek" is open: the sentence and "Maak dit Thuis".
  const [saving, setSaving] = useState(false);
  const [line, setLine] = useState('');
  const [fullCredit, setFullCredit] = useState(false);
  // What lies above the panel (the attribution, the rows) is as high as it is now: no label of another loop under it.
  const { box: aboveBox, cover: above } = useCover();
  const alive = useRef(true);
  // What the map needs, also inside its own callbacks.
  const tapOnLoop = !!tapActions;
  const latest = useRef({ routes, chosen, dots: { start, me, pick, bail }, piece, pieceAvoided, sketch, center, tapOnLoop, motion, onChoose, photo });
  useEffect(() => {
    latest.current = { routes, chosen, dots: { start, me, pick, bail }, piece, pieceAvoided, sketch, center, tapOnLoop, motion, onChoose, photo };
  });
  // The choice shows at once; saving (onPhoto) follows, and if it fails the map switches anyway.
  const [picked, setPicked] = useState<MapPhoto>(photo);
  const [fromSetting, setFromSetting] = useState<MapPhoto>(photo);
  if (fromSetting !== photo) {
    setFromSetting(photo);
    setPicked(photo);
  }
  const showPhoto = photoOffered(base) && picked === 'photo';
  const photoShown = useRef(showPhoto);
  const quietAtStart = useRef(quiet);
  const quietPadding = useRef(edge?.padding ?? QUIET_FIT_PADDING);
  const stillAtStart = useRef(still);

  // Before the screen paints: a shared map must be in its new box in the first frame.
  useLayoutEffect(() => {
    alive.current = true;
    const el = box.current;
    if (!el) return;
    const events: MapViewEvents = {
      onState: (s) => setState(s),
      onRouteTap: (style) => {
        setPick(undefined);
        latest.current.onChoose(style);
      },
      onMove: moved,
      onMapTap: (point) => {
        const zoom = view.current?.look()?.zoom;
        const closer = onPinRef.current && closerFirst(zoom);
        if (closer) return view.current?.goTo(point, closer);
        if (onPinRef.current) return onPinRef.current(point);
        setPick(point);
        setLine('');
        setSaving(false);
      },
    };
    const create = (host: HTMLElement, on: MapViewEvents, data: MapViewData) => createRouteMapView(host, base, data, on, {
      load: loadMapLibre,
      colors: () => readMapColors((token) => getComputedStyle(document.documentElement).getPropertyValue(token)),
      // A kept map of this place needs no internet.
      online: () => typeof navigator === 'undefined' || navigator.onLine !== false || keptMapAt(latest.current.dots.start ?? latest.current.routes[0]?.points[0] ?? latest.current.center),
      webgl: hasWebGL2,
      motion: () => latest.current.motion,
      ...(quietAtStart.current ? { padding: quietPadding.current } : {}),
      ...(stillAtStart.current ? { still: true } : {}),
    }, photoShown.current);
    const lease = share?.join(
      { box: el, level: quietAtStart.current ? 0 : 1, base, data: latest.current, photo: photoShown.current, events, ...(quietAtStart.current ? { padding: quietPadding.current } : {}) },
      (host, on) => create(host, on, latest.current),
    );
    const v = lease?.view ?? create(el, events, latest.current);
    view.current = v;
    return () => {
      alive.current = false;
      view.current = undefined;
      if (lease) lease.leave();
      else v.destroy();
    };
  }, [base, restart, share]);

  useEffect(() => {
    view.current?.update({ routes, chosen, dots: { start, me, pick, bail }, piece, pieceAvoided, sketch, center, tapOnLoop });
  }, [routes, chosen, start, me, pick, bail, piece, pieceAvoided, sketch, center, tapOnLoop]);

  // Rotating or resizing the enlarged map recalculates it and brings the loop back into view.
  const filled = edge !== undefined;
  useEffect(() => {
    const el = box.current;
    if (!(full || filled) || !el || typeof ResizeObserver === 'undefined') return;
    let width: number | undefined;
    let height: number | undefined;
    const watch = new ResizeObserver(() => {
      const before = width;
      const high = height;
      width = el.clientWidth;
      height = el.clientHeight;
      // The first notification is the size at opening, which the map already has.
      if (before === undefined) return;
      // The same width is a row under the map that came or went, and no turn of the phone.
      view.current?.resize(before !== width || (filled && high !== height));
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [full, filled]);

  // Only "Bewaar als plek" for where you stand: a small button, and the loop stays above it.
  const lone = !!keepAs && !!spot && !pick && !tapped;
  // How high the buttons and lines over the panel are.
  const { box: rowsBox, cover: rowsHeight } = useCover();
  // A line or a button that stays counts with the panel, so it never lies over the loop.
  const notice = !pick && !saving ? rowsHeight : 0;

  // The panel over the map grew or shrank; also for a map that started again.
  useLayoutEffect(() => {
    if (cover !== undefined) view.current?.setCover(cover + (lone ? Math.max(LONE_ROW_PX, notice) : notice));
  }, [cover, lone, notice, base, restart]);

  // The buttons for a tapped spot never stand on it: a spot under them moves up into sight.
  useLayoutEffect(() => {
    const v = view.current;
    const el = box.current;
    const look = v?.look();
    if (cover === undefined || !pick || !v || !el || !look) return;
    const to = liftedSpot({ spot: v.project(pick), width: el.clientWidth, mapHeight: el.clientHeight, bottom: cover, height: rowsHeight > 0 ? above : 0 });
    if (to) v.place({ lat: pick.lat, lon: pick.lon, zoom: look.zoom }, to);
  }, [pick, cover, rowsHeight, above]);

  // The same map with another base layer.
  useEffect(() => {
    if (photoShown.current === showPhoto) return;
    photoShown.current = showPhoto;
    view.current?.setPhoto(showPhoto);
  }, [showPhoto]);

  // The buttons and the attribution change size without the map moving, so the labels look for their place again.
  useEffect(() => {
    onMoveRef.current?.();
  }, [state, fullCredit]);

  // New loops or a new start point: fit everything once.
  const fitKey = `${routes.map((r) => `${r.style}:${r.points.length}`).join(',')}|${sketch?.aim ? 'aim' : ''}|${start?.lat}|${start?.lon}|${start ? '' : `${center?.lat}|${center?.lon}`}`;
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

  // "Start hier" applies to this search only; nothing is saved.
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

  // "Maak dit Thuis" is a deliberate step after "Bewaar als plek".
  const keepable = pick ?? tapped;
  async function makeHome(point: RoutePoint) {
    if (!onMakeHome) return;
    setBusy('home');
    const ok = await onMakeHome(point);
    if (!alive.current) return;
    setBusy(undefined);
    setSaving(false);
    setLine(ok ? routeWayText.map.homeSet : routeWayText.map.homeFailed);
  }

  async function keepAsPlace(name: string) {
    const point = pick ?? tapped ?? spot;
    if (!keepAs || !point) return;
    setBusy('keep');
    const ok = await keepAs.save(point, name, pick || tapped ? 'map' : 'here');
    if (!alive.current) return;
    setBusy(undefined);
    if (ok) setSaving(false);
    setLine(ok ? routeWayText.map.kept(name) : routeWayText.map.keepFailed);
  }

  // "Bewaar als plek" on a searched place saves it in one tap under its name.
  const keepFound = !pick && !tapped && keepName !== undefined && onKeep !== undefined;
  // Another searched place: the line about the previous save no longer applies.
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
    setLine(ok ? routeWayText.map.kept(name) : routeWayText.map.keepFailed);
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
    return <p role="status" className={`text-sm leading-snug${filled ? ' px-4 pt-16' : ''}`} style={dim}>{mapFallbackLine(state.kind, routes.length > 0)}</p>;
  }

  const photoFailed = state.kind === 'ready' && state.photoFailed === true;
  const online = typeof navigator === 'undefined' || navigator.onLine !== false;
  const status = mapStatusLine({ busy, saving: saving && !keepAs, hasHome, line, photoLine: groundLine({ stage: state.kind === 'ready' ? state.stage : undefined, base, photoFailed, online }) });
  // If the aerial photo failed the switch shows "Kaart" while the setting stays; tapping
  // "Luchtfoto" tries again.
  const switchValue: MapPhoto = showPhoto && !photoFailed ? 'photo' : 'map';
  const pickPhoto = (v: MapPhoto) => {
    if (v === picked) {
      // Retrying the photo after a failure clears the old line.
      if (v === 'photo') {
        setState((s) => (s.kind === 'ready' ? { kind: s.kind, stage: s.stage, attribution: s.attribution, ...(s.aerial ? { aerial: s.aerial } : {}) } : s));
        view.current?.setPhoto(true);
      }
      return;
    }
    // Tapping "Kaart" while the switch already shows it after a failure saves "Kaart" as the
    // choice.
    setPicked(v);
    onPhoto?.(v);
  };

  const covered = cover !== undefined;
  // Bottom right of the map, or the first line of what lies above the panel.
  const creditPlace = covered || filled ? 'relative' : 'absolute bottom-0 right-0';
  const credit = state.kind === 'ready' && state.attribution && (state.aerial && !fullCredit ? (
    // The full EOX attribution is three lines and would cover the loop, so it starts short
    // and a tap shows it with the link, as MapLibre's own control does.
    <button type="button" aria-label={routeWayText.map.credit(state.attribution)} onClick={() => (quiet ? onOpen?.() : setFullCredit(true))} data-on-map className={`${creditPlace} inline-flex min-h-[44px] min-w-[44px] items-end justify-end`}>
      <span className="rounded-tl-md bg-bg/80 px-1.5 text-xs leading-5" style={dim}>© {AERIAL_SOURCES[state.aerial].short}</span>
    </button>
  ) : (
    <a href={state.aerial ? AERIAL_SOURCES[state.aerial].href : OSM_COPYRIGHT} target="_blank" rel="noopener noreferrer" data-on-map className={`${creditPlace} inline-flex min-h-[44px] min-w-[44px] max-w-[85%] items-end justify-end`}>
      <span className={`rounded-tl-md bg-bg/80 px-1.5 text-right text-xs leading-5 underline-offset-2 hover:underline${state.aerial ? '' : ' whitespace-nowrap'}`} style={dim}>{quietAttribution(state.attribution)}</span>
    </a>
  ));
  const rows = (
    <>
      {!quiet && keepFound && (
        <div className="flex gap-2 py-1">
          <SecondaryButton tone="ink" disabled={busy !== undefined} onClick={() => void keepPlace()}>{routeWayText.map.keep}</SecondaryButton>
        </div>
      )}
      {!quiet && viaPick && (
        <div className="flex flex-col gap-1">
          <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{VIA_PICK_LINE}</p>
          <div className="flex flex-wrap gap-x-5">
            {pick && <TextButton tone="dim" onClick={() => viaPick.onApply(pick)}>{routeWayText.map.via}</TextButton>}
            <TextButton tone="dim" onClick={viaPick.onCancel}>{routeWayText.map.cancel}</TextButton>
          </div>
        </div>
      )}
      {!quiet && !viaPick && !pinPick && keepAs && saving && (
        <KeepPlaceForm suggested={keepAs.suggested} busy={busy !== undefined} onSave={(name) => void keepAsPlace(name)} onCancel={() => setSaving(false)}
          extra={keepable && onMakeHome ? <TextButton tone="dim" disabled={busy !== undefined} onClick={() => void makeHome(keepable)}>{routeWayText.map.makeHome}</TextButton> : undefined} />
      )}
      {!quiet && !viaPick && !pinPick && !(keepAs && saving) && (pick || (keepable && onMakeHome) || (keepAs && spot && !keepFound)) && (
        // Two real buttons for a tapped point; once "Bewaar als plek" is open the rest is text. A label takes two lines
        // inside its button at large letters.
        <div className={saving ? 'flex flex-wrap gap-x-5' : pick && (tapActions || cover !== undefined) ? 'grid grid-cols-2 gap-2 py-1' : 'flex flex-wrap gap-2 py-1'}>
          {pick && !saving && <SecondaryButton tone="ink" className="!px-1" disabled={busy !== undefined} onClick={() => void startAt({ tap: pick })}><span className="text-center leading-tight">{routeWayText.map.startHere}</span></SecondaryButton>}
          {((keepable && (onMakeHome || keepAs)) || (keepAs && spot)) && !saving && <SecondaryButton tone="ink" className="!px-1" disabled={busy !== undefined} onClick={() => { setLine(''); setSaving(true); }}><span className="text-center leading-tight">{routeWayText.map.keep}</span></SecondaryButton>}
          {pick && !saving && tapActions?.(pick).map((a) => <SecondaryButton key={a.label} tone="ink" className="!px-1" disabled={busy !== undefined} onClick={() => { setPick(undefined); setLine(''); a.run(); }}><span className="text-center leading-tight">{a.label}</span></SecondaryButton>)}
          {keepable && saving && <TextButton tone="dim" disabled={busy !== undefined} onClick={() => void makeHome(keepable)}>{routeWayText.map.makeHome}</TextButton>}
          {saving && <TextButton tone="dim" disabled={busy !== undefined} onClick={() => setSaving(false)}>{routeWayText.map.cancel}</TextButton>}
          {pick && !saving && cover !== undefined && <div className="col-span-2 -my-1 flex justify-center"><TextButton tone="dim" disabled={busy !== undefined} onClick={() => { setPick(undefined); setLine(''); }}>{routeWayText.map.cancel}</TextButton></div>}
        </div>
      )}
      {status && <p role="status" className="text-xs leading-snug" style={dim}>{status}</p>}
    </>
  );
  // Over the map the rows get a ground of their own, so they read on any map; nothing to say is no bar. The map credit
  // stays at the bottom and keeps clear of the column of round buttons, so it never lies over the "i".
  const rowsOnMap = (
    <div ref={rowsBox} className={`pointer-events-auto ml-3 ${pick ? 'mr-[3.75rem]' : 'mr-3'} flex flex-col gap-1 rounded-xl border px-3 empty:hidden ${lone && !saving && !line ? 'self-start' : 'py-1'}`} style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>{rows}</div>
  );
  const under = covered ? (
    // The grip of the panel sticks out over the map (GRIP_OVER_PX): nothing to tap lies under it.
    <div ref={aboveBox} className="pointer-events-none absolute inset-x-0 flex flex-col" style={{ bottom: cover, paddingBottom: GRIP_OVER_PX }}>
        {rowsOnMap}
        <div className={`pointer-events-auto flex items-end gap-1 self-end${quiet ? '' : ' mr-[3.25rem]'}`}>
          {heights && (
            <a href={MAPTERHORN_ATTRIBUTION} target="_blank" rel="noopener noreferrer" data-on-map className="relative inline-flex min-h-[44px] min-w-[44px] items-end justify-end">
              <span className="whitespace-nowrap rounded-md bg-bg/80 px-1.5 text-xs leading-5" style={dim}>© Mapterhorn</span>
            </a>
          )}
          {credit}
        </div>
    </div>
  ) : filled ? (
    <div className="pointer-events-none absolute inset-x-0 flex flex-col items-end" style={{ bottom: edge.bottom }}>
      {status && <div className="mx-4 max-w-full self-start rounded-lg bg-bg/80 px-2 py-1">{rows}</div>}
      <div className="pointer-events-auto">{credit}</div>
    </div>
  ) : rows;
  const fills = covered || filled;
  return (
    <div className={fills ? 'relative h-full min-h-0' : `flex flex-col gap-1${full ? ' h-full min-h-0' : ''}`}>
      {/* Dragging and pinching belong to the map, not to the sheet or page. A fixed height keeps
          the chosen loop and main button visible on 360 px. */}
      <div data-no-sheet-drag="" className={fills ? 'absolute inset-0 overflow-hidden' : `relative w-full overflow-hidden rounded-xl border${full ? ' min-h-0 flex-1' : ''}`} style={{ ...(full || filled ? {} : { height: ROUTE_MAP_HEIGHT, ...(height ? { height } : {}) }), borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)', touchAction: quiet || still ? 'pan-y' : 'none', overscrollBehavior: quiet || still ? 'auto' : 'contain' }}>
        {/* MapLibre sets position: relative on this box, hence full size instead of absolute. */}
        <div ref={box} style={{ width: '100%', height: '100%' }} />
        {state.kind === 'loading' && <p role="status" className="absolute left-2 text-xs" style={{ ...dim, bottom: (cover ?? edge?.bottom ?? 0) + 4 }}>{routeWayText.map.loading}</p>}
        {/* A layer over the map without a loop: a swipe goes to the page, a tap sets the ring,
            and with the keyboard the centre of the map. */}
        {still && !quiet && (
          <button
            type="button"
            aria-label={routeWayText.map.pickStart}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const keyboard = e.detail === 0;
              view.current?.tapAt(keyboard ? r.width / 2 : e.clientX - r.left, keyboard ? r.height / 2 : e.clientY - r.top);
            }}
            className="absolute inset-0 h-full w-full rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-ink)] focus-visible:-outline-offset-2"
            style={{ touchAction: 'pan-y' }}
          />
        )}
        {/* The quiet map is one button to the large map; the page scrolls straight over it. */}
        {quiet && <button type="button" aria-label={openLabel ?? routeWayText.map.bigger} data-sheet-from="" onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          // A tap on another loop chooses it; with the keyboard there is no place, so the large map opens.
          const other = e.detail === 0 ? undefined : view.current?.otherAt(e.clientX - r.left, e.clientY - r.top);
          if (other) onChoose(other);
          else onOpen?.();
        }} className="absolute inset-0 h-full w-full rounded-xl active:bg-ink/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-ink)] focus-visible:-outline-offset-2" />}
        {hill && ready && <HillMarks hill={hill} view={view} onMoveRef={hillMove} />}
        {!viaPick && !pinPick && labels.length > 0 && <RouteLabels ends={ends} labels={labels} view={view} onChoose={onChoose} onMoveRef={onMoveRef} bottom={covered ? cover + above : edge?.padding.bottom ?? 0} top={quiet ? edge?.padding.top ?? 0 : CONTROLS_ROOM_PX} />}
        {pinPick?.address && ready && <AddressPin at={pinPick.address} {...(pick ? { tap: pick } : {})} view={view} onMoveRef={onMoveRef} />}
        {!quiet && photoOffered(base) && onPhoto && (
          <div data-on-map className="absolute right-[calc(3.25rem+8px)] top-2">
            <PhotoSwitch value={switchValue} onPick={pickPhoto} />
          </div>
        )}
        {!quiet && (
          <div data-on-map className="absolute right-2 top-2 flex flex-col gap-2">
            {!noPin && <MapButton icon="locatie" label={onMe ? routeStartText.fromHere : routeWayText.map.toMe} disabled={busy !== undefined} onClick={() => { if (!onMe?.()) void goToMe(); }} />}
            <MapButton icon="inbeeld" label={routeWayText.map.all} onClick={() => view.current?.fitAll()} />
            {onBigger && !full && <MapButton icon="groter" label={routeWayText.map.whole} onClick={onBigger} />}
            {onOffline && <MapButton icon="ophalen" label={offlineText.button} onClick={onOffline} />}
            {onInfo && <MapButton icon="info" label={routeStartText.sources} onClick={onInfo} />}
          </div>
        )}
        {!fills && credit}
      </div>
      {/* The explanation of the ring and "Start hier" is behind the info button of the sheet
          (MAP_HINT). */}
      {under}
    </div>
  );
}
