// Pictures and bare numbers. A tap on a training opens the training itself: the Briefing for one on foot, otherwise its
// sheet. No accent: the mission of today stays the first thing you see and keeps the one mint.

import { useState, type ReactNode } from 'react';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { EVENING_TEXT, type EveningPart, type EveningPlace, type EveningRoute, type EveningTrainingView, type EveningWeather } from '../../engine/today/eveningBefore';
import { kgLabel } from '../../utils/kg';
import { formatNumberNL } from '../../utils/number';
import { coreText } from '../../text/core';
import { eveningText } from '../../text/evening';
import { weatherText } from '../../text/weather';
import { SportDisc } from '../history/SportDisc';
import { RouteShape } from '../route/RouteShape';
import { WearIcon } from '../weather/WearIcon';
import { SKY_ICON } from '../weather/skyIcon';
import { Icon, type IconName } from '../core/icons';
import { Card, Eyebrow } from '../core/ui';
import { briefingEntry } from '../../engine/today/briefing/briefing';
import { useAppData } from '../../state/AppDataContext';
import { useBriefingReturn } from '../../utils/briefingReturn';
import { TrainingBriefing } from './briefing/TrainingBriefing';
import { useEveningBefore } from './useEveningBefore';

const DIM = { color: 'var(--color-ink-dim)' };
const INK = { color: 'var(--color-ink)' };
const WARN = { color: 'var(--color-warning)' };

export function EveningBeforeCard({ onOpenTraining }: { onOpenTraining: (session: PlannedSession) => void }) {
  const view = useEveningBefore();
  const { program, plannedSessions, templateById } = useAppData();
  // The training itself and not its row: the card can lose the row or go away while the Briefing is open, by a choice
  // in that Briefing (a treadmill), midnight or a synchronisation.
  const [open, setOpen] = useState<{ session: PlannedSession; template: SessionTemplate } | null>(null);
  useBriefingReturn('evening', (m) => {
    const session = plannedSessions.find((s) => s.id === m.sessionId);
    const template = session && templateById.get(session.templateId);
    if (session && template) setOpen({ session, template });
  });
  return (
    <>
      {view && <EveningCard view={view} onOpen={({ session, template }) => (briefingEntry(template) ? setOpen({ session, template }) : onOpenTraining(session))} />}
      {open && (
        <TrainingBriefing template={open.template} session={open.session} date={open.session.scheduledDate} program={program} onClose={() => setOpen(null)} origin="evening" />
      )}
    </>
  );
}

function EveningCard({ view, onOpen }: { view: EveningTrainingView; onOpen: (part: EveningPart) => void }) {
  const parts = view.parts;
  return (
    <Card className="flex flex-col gap-3" aria-label={EVENING_TEXT.eyebrow} data-evening-before="">
      <Eyebrow>{EVENING_TEXT.eyebrow}</Eyebrow>
      {parts ? (
        <>
          {view.weather && <WeatherStrip weather={view.weather} />}
          <ul className="-mb-2 flex flex-col">
            {parts.map((p, i) => (
              <li key={p.session.id} className="border-t" style={{ borderColor: 'var(--color-card-border)' }}>
                {view.tooMuch && i === 0 && <div className="pt-3"><Fact icon="letOp" warn>{eveningText.tooMuch}</Fact></div>}
                <PartRow part={p} onOpen={() => onOpen(p)} />
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <p className="text-[15px] font-medium leading-snug" style={INK}>{view.title}</p>
          <ul className="flex flex-col gap-1">
            {view.lines.map((line) => <li key={line} className="text-sm leading-snug" style={DIM}>{line}</li>)}
          </ul>
        </>
      )}
    </Card>
  );
}

function PartRow({ part, onOpen }: { part: EveningPart; onOpen: () => void }) {
  // A usual hour that falls too early says nothing; "later" only when the day plan gives no hours.
  const gap = part.gapHours === undefined ? undefined : eveningText.hoursLater(part.gapHours);
  const when = part.later ? [gap ?? eveningText.later] : [part.start, gap];
  const waiting = part.watch === 'pending' || part.watch === 'stale' || part.watch === 'failed' ? part.watch : undefined;
  return (
    <button type="button" onClick={onOpen} className="flex w-full flex-col gap-2.5 py-3 text-left active:opacity-70">
      <span className="flex w-full items-center gap-3">
        <SportDisc template={part.template} />
        <span className="min-w-0 flex-1">
          <span className="block text-base font-medium leading-snug" style={INK}>{part.template.name}</span>
          <span className="flex flex-wrap items-center gap-x-2 text-sm tabular-nums" style={DIM}>
            <span>{[...when, coreText.minutes(part.minutes)].filter(Boolean).join(' · ')}</span>
            {part.watch === 'sent' && (
              <span className="inline-flex items-center gap-0.5" role="img" aria-label={eveningText.watch.sent}>
                <Icon name="horloge" size={18} />
                <span style={{ color: 'var(--color-success)' }}><Icon name="vinkje" size={14} strokeWidth={2.6} /></span>
              </span>
            )}
            {waiting && (
              <span className="inline-flex items-center gap-1" style={part.watch === 'failed' ? WARN : undefined}>
                <Icon name="horloge" size={18} />
                <span>{eveningText.watch[waiting]}</span>
              </span>
            )}
          </span>
        </span>
        {part.route && <RoutePicture route={part.route} />}
        <span style={DIM}><Icon name="verder" size={16} className="shrink-0" /></span>
      </span>
      {part.weather && <WeatherStrip weather={part.weather} />}
      {part.place && <PlaceFact place={part.place} />}
      <LayReady part={part} />
    </button>
  );
}

// What to lay ready: the clothes first, then the rest.
function LayReady({ part }: { part: EveningPart }) {
  const { wear, coverSkin, lamp, packKg, drink, fuel } = part;
  if (wear.length === 0 && !coverSkin && !lamp && !packKg && !drink && !fuel) return null;
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-1.5">
      {wear.map((item) => <Fact key={item} picture={<WearIcon item={item} />}>{weatherText.wear[item]}</Fact>)}
      {coverSkin && <Fact icon="letOp" warn>{eveningText.coverSkin}</Fact>}
      {lamp && <Fact icon="lampje">{!lamp.time ? eveningText.darkAllDay : lamp.word === 'tot' ? eveningText.darkUntil(lamp.time) : eveningText.darkFrom(lamp.time)}</Fact>}
      {packKg && <Fact icon="rugzak">{kgLabel(packKg, 1)}</Fact>}
      {drink && <Fact icon="bidon">{drink.liters === undefined ? eveningText.drink : eveningText.litres(formatNumberNL(drink.liters, 1))}</Fact>}
      {fuel && <Fact icon="eten">{fuel}</Fact>}
    </span>
  );
}

function Fact({ icon, picture, warn = false, children }: { icon?: IconName; picture?: ReactNode; warn?: boolean; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm tabular-nums" style={warn ? WARN : INK}>
      <span className="shrink-0" style={warn ? WARN : DIM}>{picture ?? (icon && <Icon name={icon} size={20} />)}</span>
      <span>{children}</span>
    </span>
  );
}

// With a true minus sign, as in the strip with the weather of the day.
const degrees = (c: number) => `${c < 0 ? '\u2212' : ''}${Math.abs(c)}°`;

function PlaceFact({ place }: { place: EveningPlace }) {
  return <Fact icon="locatie" warn={place.failed}>{place.failed ? eveningText.homeWeather(place.name) : place.name}</Fact>;
}

function WeatherStrip({ weather }: { weather: EveningWeather }) {
  const clear = weather.sky === 'zon' || weather.sky === 'halfbewolkt';
  const sky: IconName | undefined = weather.sky && (weather.night && clear ? 'weerMaan' : SKY_ICON[weather.sky]);
  return (
    <span className="flex flex-col gap-1">
      {weather.place && <PlaceFact place={weather.place} />}
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <Fact icon={sky}>
          <span className="font-medium">{degrees(weather.tempC)}</span>
          {weather.feelsC !== undefined && <span style={DIM}> {eveningText.feels(degrees(weather.feelsC))}</span>}
        </Fact>
        {weather.wind && <Fact icon="weerWind" warn={weather.wind.warn}>{weather.wind.text}</Fact>}
        <Fact icon="weerDruppel" warn={weather.rain.warn}>{weather.rain.text}</Fact>
        {weather.heat && <Fact icon="letOp" warn>{weather.heat}</Fact>}
      </span>
    </span>
  );
}

// The line of the route you chose; without one an open dotted loop, so that no made-up shape looks like your route.
function RoutePicture({ route }: { route: EveningRoute }) {
  const km = formatNumberNL(route.km, 1);
  const climb = route.ascentM === undefined ? '' : `, ${eveningText.climb(formatNumberNL(route.ascentM, 0))}`;
  return (
    <span className="flex shrink-0 flex-col items-center gap-0.5" role="img" aria-label={`${route.points ? eveningText.routeShape(km) : eveningText.routeOpen(km)}${climb}`}>
      {route.points ? <RouteShape points={route.points} width={56} height={36} tone="var(--color-ink)" /> : (
        <svg width="56" height="36" viewBox="0 0 56 36" aria-hidden className="rounded-lg" style={{ background: 'var(--color-raised)', ...DIM }}>
          <path d="M14 26c-5-4-3-13 5-15 6-2 9 2 15 0s11 1 11 7-7 5-11 9-14 4-20-1Z" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeDasharray="0.1 4" />
          <circle cx="14" cy="26" r="2.5" fill="currentColor" />
        </svg>
      )}
      <span className="text-xs tabular-nums" style={DIM}>{km} km</span>
      {route.ascentM !== undefined && (
        <span className="inline-flex items-center text-xs tabular-nums" style={DIM}><Icon name="omhoog" size={12} />{formatNumberNL(route.ascentM, 0)} m</span>
      )}
    </span>
  );
}
