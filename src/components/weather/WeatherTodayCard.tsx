// The page Weer en kleding for one outdoor training: the next one, one picked from the week, or the one the Briefing
// sent with its place. Verdict, facts and graph on one card, then the clothes, the wind on the route and the week.
// Hour, verdict, clothing and wind come from the engine; a picked hour lives on this screen only and changes nothing
// in the planning.

import { useRef, useState, type ReactNode } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { useSessionRoutes } from '../../state/useSessionRoutes';
import { resolveEffectiveFullDuration } from '../../engine/planning/substitutions';
import { isForecastStale, updatedLabel, type SessionWeather } from '../../engine/weather/weather';
import { clothingForWeather, clothingKind } from '../../engine/weather/clothing';
import { adjustFor } from '../../engine/weather/clothingFeedback';
import { dayCourse, skyOver, startHours, verdictLabel, weatherAtHour, weatherFacts, weekOutdoor, weekRowWord, type WeatherFact, type WeekOutdoorRow } from '../../engine/weather/weatherCourse';
import { daySkyWord } from '../../engine/weather/dayWeather';
import { WIND_SKETCH, routeWindView } from '../../engine/weather/routeWindParts';
import { windForStart } from '../../engine/route/routeWind';
import { showBestMoment, showClothingAdvice, showUvAltitude } from '../../engine/settings/overviewSettings';
import { outdoorSunSentence } from '../../engine/route/outdoorSun';
import { placeIsOutdoor, resolvePlace } from '../../engine/route/trainingPlace';
import { useTrainingPlaces } from '../route/useTrainingPlaces';
import { BEST_MOMENT_RULES, bestMomentForTraining, hourNL } from '../../engine/today/bestMoment';
import { routeOfSession } from '../../engine/route/sessionRoute';
import { reducedMotion } from '../../utils/motion';
import { deriveSessionStatus } from '../../engine/history/sessionStatus';
import { templateSport } from '../../engine/history/sports';
import { addDays, daysBetween, formatDayMonthNL, todayISO, weekdayLongNL, weekdayShortNL } from '../../utils/dates';
import { pad } from '../../utils/pad';
import { SettingsLinkRow } from '../settings/SettingsLink';
import { Card, Eyebrow, InfoButton } from '../core/ui';
import { TextButton } from '../core/TextButton';
import { Icon, type IconName } from '../core/icons';
import { usePlaceWeather } from './usePlaceWeather';
import { weatherCardMinutes, weatherPageView, type WeatherPageLink } from '../../engine/weather/weatherPageLink';
import { capitalize } from '../../utils/capitalize';
import { SKY_ICON } from './skyIcon';
import { ReflectiveIcon, WearIcon } from './WearIcon';
import { CourseLegend, DayCourseChart } from './DayCourseChart';
import { WindOnRoute } from './WindOnRoute';
import { weatherText } from '../../text/weather';
import { weatherPageText } from '../../text/weatherPage';

const INK = { color: 'var(--color-ink)' };
const DIM = { color: 'var(--color-ink-dim)' };
const DOT = { prima: 'var(--color-ink)', let_op: 'var(--color-warning)', slecht: 'var(--color-danger-text)' } as const;
const HAIRLINE = { borderColor: 'var(--color-card-border)' };

function dayLabel(date: string, today: string): string {
  if (date === today) return weatherText.card.today;
  if (date === addDays(today, 1)) return weatherText.card.tomorrow;
  return capitalize(weekdayLongNL(date));
}

// `refreshed` counts up after a manual refresh, so the card reads the new forecast of the place. `onRules` opens the
// rules behind the verdict.
export function WeatherTodayCard({ link: given, refreshed = 0, onRules }: { link?: WeatherPageLink; refreshed?: number; onRules: () => void }) {
  const { plannedSessions, sessionLogs, templateById, weather, settings, program } = useAppData();
  // If the training from the Briefing no longer exists the card shows the next one with the
  // weather of home.
  const linked = given ? templateById.get(given.templateId) : undefined;
  const link = linked ? given : undefined;
  const view = weatherPageView(link, usePlaceWeather(link?.place, refreshed), weather.forecast);
  const storedPlaces = useTrainingPlaces();
  const sessionRoutes = useSessionRoutes();
  // The training picked from the week, and the hour picked in the graph for one training on one day.
  const [chosenId, setChosenId] = useState<string>();
  const [picked, setPicked] = useState<{ key: string; hour: number }>();
  const top = useRef<HTMLDivElement>(null);
  if (!settings.homeLocation && !link?.place) return null;

  const now = new Date();
  const today = todayISO();
  const forecast = view.forecast;
  const rows = link ? [] : weekOutdoor({
    forecast,
    planned: plannedSessions,
    logs: sessionLogs,
    templateById,
    today,
    durationFor: (t, date, session) => weatherCardMinutes(undefined, session.plannedMinutes, resolveEffectiveFullDuration(t, date, program)),
    now,
  });
  const row = rows.find((r) => r.session.id === chosenId) ?? rows[0];
  const next = link && linked ? { template: linked, date: link.date } : row;

  if (!next) {
    return (
      <Card className="flex flex-col gap-1">
        <Eyebrow>{weatherText.card.title}</Eyebrow>
        <p className="text-sm leading-snug" style={DIM}>
          {weatherText.card.noTraining}
        </p>
      </Card>
    );
  }

  const { template, date } = next;
  // From the Briefing only the kind and the day travel: the open training of that kind on that day is the one.
  const session = 'session' in next
    ? next.session
    : plannedSessions.find((s) => s.scheduledDate === date && s.templateId === template.id && deriveSessionStatus(s, sessionLogs).status !== 'completed');
  // The same duration as the weather row in the Briefing: an adjusted duration wins.
  const durationMinutes = weatherCardMinutes(link, 'session' in next ? next.session.plannedMinutes : undefined, resolveEffectiveFullDuration(template, date, program));
  const key = `${session?.id ?? template.id}|${date}`;
  const pickedHour = picked?.key === key ? picked.hour : undefined;
  const found = weatherAtHour({ forecast, template, logs: sessionLogs, date, durationMinutes, pickedHour, now });
  const w = found?.weather;
  const clothingOn = showClothingAdvice(settings.overviews);
  const adjustC = adjustFor(settings.clothingAdjust, templateSport(template));
  const advice = w && clothingOn ? clothingForWeather(w, template, durationMinutes, adjustC) : undefined;
  const best = w && showBestMoment(settings.overviews)
    ? bestMomentForTraining({ forecast, template, logs: sessionLogs, date, durationMinutes, now })
    : undefined;
  // From the Briefing only an outdoor place gets here; otherwise the saved choice of where you
  // train counts. The height only counts when this is the weather of the place itself.
  const outdoor = link ? true : placeIsOutdoor(template.id, resolvePlace(template, session ? storedPlaces?.[session.id] : undefined));
  const sun = w
    ? outdoorSunSentence({
      on: showUvAltitude(settings.overviews),
      outdoor,
      uvIndex: w.uvIndex,
      elevationM: link?.place && !view.place ? undefined : forecast?.elevationM,
      sunscreenSaid: !!advice?.sunscreenShown,
      minutes: durationMinutes,
      full: true,
    })
    : undefined;
  const stale = !!forecast && (navigator.onLine === false || isForecastStale(forecast.fetchedAt, now));
  const course = dayCourse(forecast, date);
  // Further ahead than an hour can be pointed at, the page says so and offers no other hour.
  const far = daysBetween(today, date) > BEST_MOMENT_RULES.horizonDays;
  const pickable = course && !far ? startHours(course, durationMinutes, now) : [];
  const facts = w ? weatherFacts(w, forecast) : undefined;
  const sky = w ? skyOver(forecast, w) : undefined;
  // The moon only when the start itself is in the dark, not for a long day that ends after sunset.
  const startsDark = !!w && !!course && ((course.sunriseAt !== undefined && w.startHour < course.sunriseAt) || (course.sunsetAt !== undefined && w.startHour >= course.sunsetAt));
  const clearNight = sky === 'zon' && startsDark;
  const bestShown = best && w && best.startHour !== w.startHour ? best : undefined;
  // A hill loop that is run several times has no kilometres of its own, so it gets no wind block.
  const route = session ? routeOfSession(session, sessionRoutes, plannedSessions) : undefined;
  const windView = w && route && !route.repeats
    ? routeWindView(route.points, windForStart(forecast, date, w.startHour, now, route.points[0]), WIND_SKETCH.width, WIND_SKETCH.height)
    : undefined;
  const pick = (hour: number) => setPicked({ key, hour });
  // The card that answers a tap in the week list is far above it.
  const choose = (id: string) => {
    setChosenId(id);
    top.current?.scrollIntoView?.({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
  };

  return (
    <>
      <div ref={top} className="scroll-mt-4">
      <Card className="flex flex-col gap-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <Eyebrow>{dayLabel(date, today)}</Eyebrow>
            <p className="font-display text-[22px] leading-tight" style={INK}>{template.name}</p>
          </div>
          {w && (
            <p className="shrink-0 pt-0.5 text-right text-[17px] font-semibold leading-tight tabular-nums" style={INK}>
              {weatherPageText.course.hour(pad(w.startHour))}
              {far && <span className="block text-xs font-normal" style={DIM}>{weatherPageText.week.rough}</span>}
            </p>
          )}
        </div>

        {view.note && <p role="status" className="text-sm leading-snug" style={view.place ? INK : DIM}>{view.note}</p>}

        {view.loading ? null : w ? (
          <>
            <div className="flex items-center gap-3">
              {sky && <span style={DIM}><Icon name={clearNight ? 'weerMaan' : SKY_ICON[sky]} size={40} /></span>}
              <p className="text-[40px] font-semibold leading-none tracking-tight tabular-nums" style={INK}>{Math.round(w.tempC)}°</p>
              <p className="text-[15px] leading-snug" style={DIM}>
                {weatherPageText.feels(Math.round(w.feelsC))}
                {sky && <span className="block">{clearNight ? weatherPageText.clearNight : daySkyWord(sky)}</span>}
              </p>
            </div>

            <div className="flex items-center justify-between gap-2">
              <p className="flex min-w-0 items-center gap-2.5 text-[15px] font-semibold leading-snug" style={INK}>
                <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: DOT[w.verdict] }} />
                {verdictLabel(w, template)}
              </p>
              <InfoButton onClick={onRules} label={weatherPageText.rulesOpen} />
            </div>

            {facts && (
              <div className="grid grid-cols-3 gap-2">
                <FactTile icon="weerDruppel" label={facts.rain.snow ? weatherPageText.facts.snow : weatherPageText.facts.rain} fact={facts.rain} />
                <FactTile icon="weerWind" label={weatherPageText.facts.wind} fact={facts.wind} />
                {facts.light && <FactTile icon={facts.light.dark ? 'weerMaan' : 'weerZon'} label={weatherPageText.facts.lightLabel} fact={facts.light} />}
              </div>
            )}

            {sun && <p className="text-sm leading-snug" style={DIM}>{sun}</p>}

            {course && (
              <div className="flex flex-col gap-2 border-t pt-3.5" style={HAIRLINE}>
                <div className="flex min-h-[44px] items-center justify-between gap-3">
                  <p className="text-[15px] font-semibold" style={INK}>{weatherPageText.course.title}</p>
                  {pickedHour !== undefined && found && pickedHour !== found.usualHour && (
                    <TextButton tone="dim" onClick={() => setPicked(undefined)}>{weatherPageText.course.backTo(weatherPageText.course.hour(pad(found.usualHour)))}</TextButton>
                  )}
                </div>
                <DayCourseChart
                  course={course}
                  start={w.startHour}
                  minutes={durationMinutes}
                  best={bestShown ? { from: bestShown.startMinutes / 60, to: bestShown.endMinutes / 60 } : undefined}
                  hours={pickable}
                  onPick={pick}
                />
                <CourseLegend best={!!bestShown} />
                {bestShown && (
                  <button type="button" onClick={() => pick(bestShown.startHour)} className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-all active:scale-[0.98]" style={{ borderColor: 'var(--color-control-border)' }}>
                    <span className="min-w-0 flex-1 text-sm leading-snug">
                      <span className="block text-xs" style={DIM}>{weatherPageText.best.label}</span>
                      <span className="block font-semibold tabular-nums" style={INK}>{weatherPageText.best.span(hourNL(bestShown.startMinutes), hourNL(bestShown.endMinutes))}</span>
                      <span className="block" style={DIM}>{bestShown.reason}</span>
                    </span>
                    <span style={DIM}><Icon name="verder" size={18} /></span>
                  </button>
                )}
              </div>
            )}
            {stale && forecast && <p className="text-xs" style={DIM}>{capitalize(updatedLabel(forecast.fetchedAt))}</p>}
          </>
        ) : (
          <p className="text-sm leading-snug" style={DIM}>
            {forecast ? weatherText.card.noForecast : weatherText.card.notFetched}
          </p>
        )}
      </Card>
      </div>

      {w && advice && <ClothingCard wear={advice.wear} coverSkin={!!advice.coverSkin} lines={advice.wear.length === 0 ? advice.lines : [...(advice.extras ?? []), ...(advice.packLine ? [advice.packLine] : [])]} dark={darkItems(w, template)} />}
      {w && !clothingOn && (
        <Card>
          <SettingsLinkRow page="laat-zien" row="kledingadvies" label={weatherText.card.clothingOff} />
        </Card>
      )}

      {windView && <WindOnRoute view={windView} />}

      {rows.length > 1 && <WeekCard rows={rows} activeId={row?.session.id} onChoose={choose} />}
    </>
  );
}

function FactTile({ icon, label, fact }: { icon: IconName; label: string; fact: WeatherFact }) {
  return (
    <div className="min-w-0 rounded-xl border px-2.5 pb-2.5 pt-2" style={{ background: 'var(--color-surface)', borderColor: fact.warn ? 'color-mix(in srgb, var(--color-warning) 55%, transparent)' : 'var(--color-card-border)' }}>
      <p className="flex items-center gap-1.5 text-xs" style={{ color: fact.warn ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>
        <Icon name={icon} size={16} className="shrink-0" />
        {label}
      </p>
      <p className="mt-1.5 text-[17px] font-semibold leading-tight tabular-nums" style={INK}>{fact.value}</p>
      {fact.note && <p className="mt-0.5 text-xs leading-snug tabular-nums" style={DIM}>{fact.note}</p>}
    </div>
  );
}

type DarkItem = 'headlamp' | 'bikeLights' | 'reflective';

// In the dark you carry a light and something that shows; on a bike the light is on the bike.
function darkItems(w: SessionWeather, template: Parameters<typeof clothingKind>[0]): DarkItem[] {
  if (!w.daylight?.lampNeeded) return [];
  return [clothingKind(template) === 'bike' ? 'bikeLights' : 'headlamp', 'reflective'];
}

function Worn({ picture, children }: { picture: ReactNode; children: ReactNode }) {
  return (
    <li className="flex min-w-0 items-center gap-2.5 text-[15px] leading-tight" style={INK}>
      <span className="shrink-0" style={DIM}>{picture}</span>
      <span className="min-w-0 break-words">{children}</span>
    </li>
  );
}

function ClothingCard({ wear, coverSkin, lines, dark }: { wear: Parameters<typeof WearIcon>[0]['item'][]; coverSkin: boolean; lines: string[]; dark: DarkItem[] }) {
  const T = weatherPageText.clothing;
  if (wear.length === 0 && lines.length === 0 && dark.length === 0) return null;
  return (
    <Card className="flex flex-col gap-3" aria-label={weatherText.card.clothing}>
      <p className="text-[15px] font-semibold" style={INK}>{T.title}</p>
      {(wear.length > 0 || coverSkin) && (
        <ul className="grid grid-cols-2 gap-x-2.5 gap-y-3">
          {wear.map((item) => <Worn key={item} picture={<WearIcon item={item} size={24} />}>{weatherText.wear[item]}</Worn>)}
          {coverSkin && <Worn picture={<span style={{ color: 'var(--color-warning)' }}><Icon name="letOp" size={24} /></span>}>{T.coverSkin}</Worn>}
        </ul>
      )}
      {lines.map((line) => <p key={line} className="text-sm leading-snug" style={DIM}>{line}</p>)}
      {dark.length > 0 && (
        <div className="flex flex-col gap-3 border-t pt-3" style={HAIRLINE}>
          <p className="text-[15px] font-semibold" style={INK}>{T.inDark}</p>
          <ul className="grid grid-cols-2 gap-x-2.5 gap-y-3">
            {dark.map((item) => <Worn key={item} picture={item === 'reflective' ? <ReflectiveIcon size={24} /> : <Icon name="lampje" size={24} />}>{T[item]}</Worn>)}
          </ul>
        </div>
      )}
    </Card>
  );
}

function WeekCard({ rows, activeId, onChoose }: { rows: WeekOutdoorRow[]; activeId?: string; onChoose: (id: string) => void }) {
  const T = weatherPageText.week;
  return (
    <Card className="flex flex-col pb-1.5">
      <p className="text-[15px] font-semibold" style={INK}>{T.title}</p>
      <ul className="mt-1 flex flex-col">
        {rows.map((r, i) => {
          const word = weekRowWord(r);
          return (
            <li key={r.session.id} className={i > 0 ? 'border-t' : ''} style={HAIRLINE}>
              <button type="button" onClick={() => onChoose(r.session.id)} aria-current={r.session.id === activeId ? 'true' : undefined} className="grid min-h-[56px] w-full grid-cols-[4px_44px_1fr_auto] items-center gap-2.5 text-left">
                <span aria-hidden className="h-8 w-[3px] rounded-full" style={{ background: r.session.id === activeId ? 'var(--color-ink)' : 'transparent' }} />
                <span className="text-[13px] leading-tight" style={DIM}>
                  <span className="block text-sm font-semibold" style={INK}>{capitalize(weekdayShortNL(r.date))}</span>
                  {formatDayMonthNL(r.date)}
                </span>
                <span className="min-w-0 text-[15px] leading-tight" style={INK}>
                  <span className="block break-words">{r.template.name}</span>
                  {word && (
                    <span className="mt-0.5 flex items-center gap-1.5 text-[13px]" style={DIM}>
                      {r.weather && <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: DOT[r.weather.verdict] }} />}
                      {word}
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 items-center gap-1.5 text-[15px] font-semibold tabular-nums" style={INK}>
                  {r.sky && <span style={DIM}><Icon name={SKY_ICON[r.sky]} size={20} /></span>}
                  {r.weather ? `${Math.round(r.weather.tempC)}°` : r.minC !== undefined && r.maxC !== undefined ? T.range(r.minC, r.maxC) : ''}
                  <span style={DIM}><Icon name="verder" size={18} /></span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
