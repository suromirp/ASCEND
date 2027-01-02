// What lies behind the panel of the Briefing: the map with the route, or the quiet pattern as long as there is nothing
// to draw, or what to set on the machine indoors. On top of it the weather, where you start and the way to the stop
// rules. A tap on the map opens the screen where you choose a route.

import { useMemo, type ReactNode } from 'react';
import type { SessionRoute } from '../../../models/sessionRoute';
import type { BriefingRow } from '../../../engine/today/briefing/briefingModel';
import type { BriefingOutside } from '../../../engine/today/briefing/briefingOutside';
import { beltSpeed, type PanelFigures } from '../../../engine/today/briefing/briefingFigures';
import type { WorkoutPlan } from '../../../engine/forge/session/workoutPlan';
import type { StartWay } from '../../../engine/route/startWays';
import { climbStretch } from '../../../engine/route/planner/lineClimbs';
import { briefingText as text } from '../../../text/briefing';
import { eveningText } from '../../../text/evening';
import { routeStartText } from '../../../text/routeStart';
import { indoorWord } from '../../../text/indoor';
import { formatNumberNL } from '../../../utils/number';
import { Icon, type IconName } from '../../core/icons';
import { IntervalProfile } from '../../history/duration/DurationParts';
import type { MapShare } from '../../route/mapShare';
import { RouteMap } from '../../route/RouteMap';
import { RouteSearching } from '../../route/RouteSearching';
import type { RouteSearchModel } from '../../route/search/routeSearchModel';
import { WaySwitch } from '../../route/start/StartWhere';
import { SKY_ICON } from '../../weather/skyIcon';

const dim = { color: 'var(--color-ink-dim)' };
const ink = { color: 'var(--color-ink)' };
const CHIP = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-sm';
const chipLook = { background: 'var(--color-surface)', borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' };
const amberLook = { ...chipLook, borderColor: 'var(--color-warning)' };

// The route stays clear of the chips above and below it, and of the round corners of the panel.
const EDGE = { padding: { top: 60, bottom: 112, left: 28, right: 28 }, bottom: 76 };
const NO_ROUTES: RouteSearchModel['mapRoutes'] = [];
const NO_START = async () => ({ ok: false as const, line: '' });

const degrees = (c: number) => `${c < 0 ? '\u2212' : ''}${Math.abs(c)}°`;

interface Fact { key: string; icon: IconName; label: string; warn?: boolean }

function weatherFacts(outside: BriefingOutside): Fact[] {
  const { weather: w, dark, uv, home } = outside;
  if (!w) return [];
  const clear = w.sky === 'zon' || w.sky === 'halfbewolkt';
  const place: Fact[] = w.place ? [{ key: 'place', icon: 'locatie', label: w.place.failed ? eveningText.homeWeather(w.place.name) : w.place.name, ...(w.place.failed ? { warn: true } : {}) }]
    : home ? [{ key: 'place', icon: 'huis', label: text.homeWeather }] : [];
  return [
    { key: 'temp', icon: w.sky ? (w.night && clear ? 'weerMaan' : SKY_ICON[w.sky]) : 'weerBewolkt', label: [degrees(w.tempC), w.feelsC === undefined ? '' : eveningText.feels(degrees(w.feelsC))].filter(Boolean).join(' ') },
    ...(dark ? [{ key: 'dark', icon: 'lampje' as const, label: dark.until ? text.darkUntil(dark.time) : text.darkFrom(dark.time) }] : []),
    ...place,
    ...(w.wind ? [{ key: 'wind', icon: 'weerWind' as const, label: w.wind.text, warn: w.wind.warn }] : []),
    { key: 'rain', icon: 'weerDruppel', label: w.rain.text, warn: w.rain.warn },
    ...(w.heat ? [{ key: 'heat', icon: 'letOp' as const, label: w.heat, warn: true }] : []),
    ...(uv ? [{ key: 'uv', icon: 'weerZon' as const, label: uv }] : []),
  ];
}

/** The weather of the training as chips; together they are one button to the weather page. */
export function WeatherChips({ row, outside, onOpen }: { row: BriefingRow; outside: BriefingOutside | undefined; onOpen: () => void }) {
  const known = outside ? weatherFacts(outside) : [];
  // What asks attention comes first, so it is never the chip that falls off the edge.
  const facts: Fact[] = known.length > 0 ? [...known.filter((f) => f.warn), ...known.filter((f) => !f.warn)] : [{ key: 'none', icon: 'weerBewolkt', label: row.line }];
  return (
    <button type="button" data-briefing-row="weather" onClick={onOpen} aria-label={text.weather(facts.map((f) => f.label).join(', '))} className="pointer-events-auto block w-full overflow-x-auto px-4 text-left [scrollbar-width:none]">
      <span className="flex min-h-[44px] w-max items-center gap-2 tabular-nums">
        {facts.map((f) => <span key={f.key} className={`${CHIP} min-h-[32px]`} style={f.warn ? amberLook : chipLook}><span className="shrink-0" style={f.warn ? { color: 'var(--color-warning)' } : dim}><Icon name={f.icon} size={16} /></span>{f.label}</span>)}
      </span>
    </button>
  );
}

/** Above the panel: where you start or how you go back to a route, and the way to the stop rules. `wrap`: with
 * large letters under each other, so no word falls off; on the map the way to stop takes two lines before the start gives in. */
export function Chips({ start, icon = 'locatie', wrap = false, onStart, onStop }: { start?: string; icon?: IconName; wrap?: boolean; onStart: () => void; onStop?: () => void }) {
  return (
    <div className={`flex items-center justify-between gap-2 px-4 ${wrap ? 'flex-wrap' : ''}`}>
      {start ? (
        <button type="button" data-sheet-from="" onClick={onStart} className={`${CHIP} pointer-events-auto min-h-[44px] min-w-0`} style={chipLook}>
          <span className="shrink-0" style={dim}><Icon name={icon} size={16} /></span><span className="truncate">{start}</span><span className="shrink-0" style={dim}><Icon name="verder" size={14} /></span>
        </button>
      ) : <span />}
      {onStop && (
        <button type="button" data-sheet-from="" onClick={onStop} className={`${CHIP} pointer-events-auto min-h-[44px] ${wrap ? 'shrink-0' : 'min-w-min shrink-[9999] text-left leading-[1.15]'}`} style={chipLook}>
          <span className={wrap ? '' : 'whitespace-normal'}>{text.stopRules}</span><span className="shrink-0" style={dim}><Icon name="verder" size={14} /></span>
        </button>
      )}
    </div>
  );
}

/** Which map there is to draw: the kept route, the loops, the search around its start, or none yet. */
function mapOf(model: RouteSearchModel, kept: SessionRoute | undefined, searchOn: boolean, showLoop: boolean) {
  if (kept) return { routes: undefined, start: kept.points[0], center: undefined, loops: false };
  // Until you asked for a loop nothing leaves the phone, so there is no map either.
  if (!searchOn || model.stage === 'no-place' || model.stage === 'reading' || model.stage === 'first-question' || model.stage === 'offline') return undefined;
  if (model.stage === 'plans' && showLoop && model.okStyles.length > 0 && model.mapStartPoint) return { routes: undefined, start: model.mapStartPoint, center: undefined, loops: true };
  // Without your position only the rounded middle the engine gives: never your exact home to a map service unasked.
  const asked = model.stage === 'ask' && model.askCenter && model.askCenter.kind !== 'overview' ? model.askCenter.point : undefined;
  const unknown = model.locating || model.stage === 'ask';
  const start = unknown ? undefined : model.mapStartPoint;
  return asked || start ? { routes: NO_ROUTES, start, center: asked, loops: false } : undefined;
}

export function MapGround({ model, kept, searchOn, showLoop, share, onOpen, weather, start, onStart, onStop }: {
  model: RouteSearchModel;
  kept: SessionRoute | undefined;
  searchOn: boolean;
  showLoop: boolean;
  share: MapShare;
  onOpen: () => void;
  weather?: ReactNode;
  // Where the route starts, on the chip that asks how you go today.
  start?: string;
  onStart: () => void;
  onStop?: () => void;
}) {
  const map = mapOf(model, kept, searchOn, showLoop);
  const proposal = map?.loops && model.pickedOutcome?.ok ? model.pickedOutcome.proposal : undefined;
  const piece = useMemo(() => (proposal ? climbStretch(proposal) : undefined), [proposal]);
  // One loop on this map, as large as it fits; the others are on the route screen.
  const { mapRoutes, picked } = model;
  const shown = useMemo(() => (kept ? [{ style: kept.style, points: kept.points, ...(kept.hill ? { hill: kept.hill } : {}) }] : mapRoutes.filter((r) => r.style === picked).map(({ style, points, repeat, hill }) => ({ style, points, ...(repeat ? { repeat } : {}), ...(hill ? { hill } : {}) }))), [kept, mapRoutes, picked]);
  return (
    <div className="absolute inset-0" style={{ background: 'var(--color-charcoal)' }} data-briefing-map={map ? (map.loops || kept ? 'route' : 'around') : 'none'} {...(kept ? { 'data-saved-route': '' } : {})}>
      {map ? (
        <RouteMap
          routes={map.routes ?? shown}
          chosen={kept ? kept.style : map.loops ? model.picked : undefined}
          {...(map.start ? { start: map.start } : { center: map.center })}
          base={model.base}
          photo={model.photo}
          {...(model.sketch && !kept && !map.loops ? { sketch: model.sketch } : {})}
          onChoose={kept ? () => undefined : model.setChosen}
          onStart={kept ? NO_START : model.startOnMap}
          onNoMap={kept ? undefined : model.markNoMap}
          piece={piece}
          onOpen={onOpen}
          share={share}
          edge={EDGE}
          {...(map.loops || kept ? {} : { openLabel: text.openMap })}
        />
      ) : <div aria-hidden className="topo-texture absolute inset-0" />}
      <div className="pointer-events-none absolute inset-x-0 top-2 flex flex-col gap-2">
        {weather}
        {/* On the map and not in the panel, so nothing in the panel moves when the search ends. */}
        {searchOn && !kept && model.stage === 'searching' && <div className="mx-auto w-full max-w-md px-4"><RouteSearching line key={model.searchKey} steps={model.steps} current={model.currentStep} limitLine={model.limitLine} limitMs={model.limitMs} /></div>}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-7"><Chips {...(start ? { start } : {})} onStart={onStart} onStop={onStop} /></div>
    </div>
  );
}

/** Outdoors without a route of ASCEND: only the weather and the way to the stop rules. */
export function PlainGround({ weather, onStop }: { weather?: ReactNode; onStop?: () => void }) {
  return (
    <div className="topo-texture flex flex-col gap-1 pb-3 pt-1" style={{ background: 'var(--color-charcoal)' }}>
      {weather}
      <Chips onStart={() => undefined} onStop={onStop} />
    </div>
  );
}

function SetTile({ value, unit }: { value: string; unit: string }) {
  return (
    <div className="min-w-0 rounded-2xl border px-3 py-3" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
      <p className="whitespace-nowrap text-2xl font-semibold leading-none tabular-nums" style={ink}>{value}</p>
      <p className="mt-1.5 text-xs leading-snug" style={dim}>{unit}</p>
    </div>
  );
}

/** Indoors: the ways, what to set on the machine and the blocks, on the place of the map. */
export function IndoorGround({ ways, onWay, figures, place, plan, onStop }: { ways: StartWay[]; onWay: (key: string) => void; figures: PanelFigures; place: string | undefined; plan: WorkoutPlan | undefined; onStop?: () => void }) {
  // Only a treadmill has a speed; the pace is that of the training outside.
  const speed = place?.includes('treadmill') ? beltSpeed(figures.pace?.value) : undefined;
  const belt = place ? routeStartText.belt[place] : undefined;
  const minutes = figures.main && /^(\d+) min$/.exec(figures.main.value)?.[1];
  return (
    <div className="flex flex-col gap-3 pb-3 pt-2" style={{ background: 'var(--color-charcoal)' }} data-indoor="">
      <div className="mx-auto flex w-full max-w-md flex-col gap-3 px-4">
        <WaySwitch ways={ways} onWay={onWay} />
        <div className="grid auto-cols-fr grid-flow-col gap-2" role="group" aria-label={text.indoors}>
          {speed && <SetTile value={speed[0] === speed[1] ? formatNumberNL(speed[0], 1) : text.range(formatNumberNL(speed[0], 1), formatNumberNL(speed[1], 1))} unit={text.speed} />}
          {minutes ? <SetTile value={minutes} unit={text.minutes} /> : figures.main && <SetTile value={indoorWord(figures.main.value)} unit={indoorWord(figures.main.label)} />}
        </div>
        {plan && plan.timeline.length > 1 && <IntervalProfile plan={plan} />}
        {belt && <p className="text-sm leading-snug" style={ink}>{belt}</p>}
      </div>
      <Chips onStart={() => undefined} onStop={onStop} />
    </div>
  );
}
