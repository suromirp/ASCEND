// Weer: your place, when the forecast was updated, how ASCEND judges weather for a training and where the data
// comes from. The place is AppSettings.homeLocation, shared with Trainingsplekken and kept on this phone, set by
// "Gebruik mijn locatie" (rounded to about a kilometre) or a name search. Only the searched name and rounded
// coordinates go to Open-Meteo.
// Every action has its own busy flag and time limit and ends in a short message.

import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Icon } from '../components/core/icons';
import { SheetFrame } from '../components/core/SheetFrame';
import { TextButton } from '../components/core/TextButton';
import { useSheetClose } from '../utils/useSheetClose';
import { Card, Eyebrow, InfoButton, SecondaryButton, PageHeader } from '../components/core/ui';
import { useAppData } from '../state/AppDataContext';
import { WeatherTodayCard } from '../components/weather/WeatherTodayCard';
import { clearWeather } from '../storage/weather/weather';
import { OPEN_METEO_SITE, openMeteoErrorMessage, searchPlaces, type PlaceResult } from '../integrations/openMeteo';
import { DEFAULT_WEEKDAY_HOUR, DEFAULT_WEEKEND_HOUR, MIN_LOGS, updatedLabel, weatherRuleRows, type WeatherRuleRow } from '../engine/weather/weather';
import { locationEnabled, weatherFollowsLocation, weatherLocateText } from '../engine/settings/locationSetting';
import { isMyLocation, myLocation, placeLabel } from '../engine/weather/weatherLocation';
import { locateErrorMessage, locateMe } from '../utils/geolocation';
import { TimeoutError, withTimeout } from '../utils/withTimeout';
import { readWeatherPageLink, weatherRefreshOutcome } from '../engine/weather/weatherPageLink';
import { loadPlaceWeather } from '../storage/weather/placeWeather';
import { todayISO } from '../utils/dates';
import { weatherPageText } from '../text/weatherPage';

const fieldStyle = { background: 'var(--color-charcoal)', borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' };
const hairline = { borderColor: 'var(--color-card-border)' };

// The limit per action before it gives up (the requests have their own limit; this is the net around everything).
const LOCATE_LIMIT_MS = 20_000;
const SEARCH_LIMIT_MS = 20_000;
const REFRESH_LIMIT_MS = 25_000;
const SAVE_LIMIT_MS = 8_000;

type Action = 'locate' | 'search' | 'refresh' | 'clear';
interface Notice { area: 'place' | 'search'; tone: 'ok' | 'error'; text: string }

export function WeatherPage() {
  const { settings, updateSettings, weather, templateById } = useAppData();
  const place = settings.homeLocation;
  // The training and place from the Briefing if you came via the "Weer" row; without a place, or when invalid, home.
  const read = readWeatherPageLink(useLocation().state, todayISO());
  // A training that no longer exists gives no place, like the card at the top.
  const briefingLink = read && templateById.has(read.templateId) ? read : undefined;
  // Counts up after "Nu verversen" so the top card reads the freshly fetched weather of the place.
  const [refreshed, setRefreshed] = useState(0);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceResult[] | null>(null);
  const [busy, setBusy] = useState<Record<Action, boolean>>({ locate: false, search: false, refresh: false, clear: false });
  const [notice, setNotice] = useState<Notice | null>(null);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [sheet, setSheet] = useState<'place' | 'rules' | null>(null);
  const anyBusy = busy.locate || busy.search || busy.refresh || busy.clear;

  // One action: its own busy flag and limit, always reset in finally.
  async function run(action: Action, area: Notice['area'], limitMs: number, work: () => Promise<Omit<Notice, 'area'> | null>) {
    if (busy[action]) return;
    setBusy((b) => ({ ...b, [action]: true }));
    setNotice(null);
    try {
      const outcome = await withTimeout(work(), limitMs);
      setNotice(outcome ? { area, ...outcome } : null);
    } catch (err) {
      const text = err instanceof TimeoutError ? weatherPageText.tooLong : weatherPageText.failed;
      setNotice({ area, tone: 'error', text });
    } finally {
      setBusy((b) => ({ ...b, [action]: false }));
    }
  }

  const locate = () =>
    run('locate', 'place', LOCATE_LIMIT_MS, async () => {
      let found;
      try {
        found = await locateMe();
      } catch (err) {
        return { tone: 'error', text: locateErrorMessage(err) };
      }
      const wasOn = locationEnabled(settings);
      await withTimeout(updateSettings({ locationOn: true, homeLocation: myLocation(found.lat, found.lon) }), SAVE_LIMIT_MS);
      setResults(null);
      return { tone: 'ok', text: weatherLocateText(wasOn) };
    });

  const search = () =>
    run('search', 'search', SEARCH_LIMIT_MS, async () => {
      try {
        const found = await searchPlaces(query);
        setResults(found);
        return found.length === 0 ? { tone: 'error', text: weatherPageText.nothingFound } : null;
      } catch (err) {
        setResults(null);
        return { tone: 'error', text: openMeteoErrorMessage(err) };
      }
    });

  const refresh = () =>
    run('refresh', 'place', REFRESH_LIMIT_MS, async () => {
      // Coming from the Briefing with a place, the button refreshes that place too: it is the weather at the top.
      const [home, there] = await Promise.all([
        weather.refresh(),
        briefingLink?.place ? loadPlaceWeather(briefingLink.place, { force: true }) : Promise.resolve(undefined),
      ]);
      if (there?.status === 'ok') setRefreshed((n) => n + 1);
      return weatherRefreshOutcome(briefingLink?.place?.name, there?.status === 'ok', home.status === 'error' ? home.message : undefined);
    });

  const clearPlace = () =>
    run('clear', 'place', SAVE_LIMIT_MS, async () => {
      await updateSettings({ homeLocation: undefined });
      await clearWeather();
      return { tone: 'ok', text: weatherPageText.cleared };
    });

  async function choose(result: PlaceResult) {
    setResults(null);
    setQuery('');
    await run('search', 'place', SAVE_LIMIT_MS, async () => {
      await updateSettings({ homeLocation: { name: result.name, lat: result.lat, lon: result.lon } });
      return { tone: 'ok', text: weatherPageText.chosen(result.name) };
    });
  }

  const fetchedAt = weather.forecast?.fetchedAt;
  const following = !!place && isMyLocation(place) && weatherFollowsLocation(settings);
  const noticeFor = (area: Notice['area']) =>
    notice && notice.area === area ? (
      <p role="status" className="text-xs leading-snug" style={{ color: notice.tone === 'error' ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>{notice.text}</p>
    ) : null;

  return (
    <div className="animate-page-in flex flex-col gap-4 px-4 pb-10 pt-6">
      <PageHeader eyebrow={weatherPageText.eyebrow} title={weatherPageText.title} />

      <WeatherTodayCard link={briefingLink} refreshed={refreshed} onRules={() => setSheet('rules')} />

      {!place && !briefingLink?.place && (
        <Card className="flex flex-col gap-3">
          <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{weatherPageText.noPlace}</p>
          <SecondaryButton onClick={() => void locate()} disabled={busy.locate}>{busy.locate ? weatherPageText.locating : weatherPageText.locate}</SecondaryButton>
        </Card>
      )}

      <Card className="py-1">
        <button type="button" onClick={() => setSheet('place')} className="flex min-h-[52px] w-full items-center gap-3 text-left">
          <span style={{ color: 'var(--color-ink-dim)' }}><Icon name="locatie" size={22} /></span>
          <span className="min-w-0 flex-1 text-[15px] leading-tight" style={{ color: 'var(--color-ink)' }}>
            <span className="block break-words">{place ? placeLabel(place.name) : weatherPageText.findPlace}</span>
            {place && fetchedAt && <span className="block text-[13px]" style={{ color: 'var(--color-ink-dim)' }}>{updatedLabel(fetchedAt)}</span>}
          </span>
          <span style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={18} /></span>
        </button>
        {/* What a tap in the sheet led to stays readable after the sheet is closed. */}
        {sheet !== 'place' && (noticeFor('place') || weather.lastError) && (
          <div className="pb-2">{noticeFor('place') ?? <p role="status" className="text-xs leading-snug" style={{ color: 'var(--color-warning)' }}>{weather.lastError}</p>}</div>
        )}
      </Card>

      {/* Without a place, a Briefing place or a search result nothing from Open-Meteo is on screen, so there is no source to name. */}
      {(place || briefingLink?.place || !!results?.length) && (
        <a href={OPEN_METEO_SITE} target="_blank" rel="noopener noreferrer" className="flex min-h-[44px] items-center justify-center text-xs" style={{ color: 'var(--color-ink-dim)' }}>
          {weatherPageText.sourceShort}
        </a>
      )}

      {sheet === 'rules' && <RulesSheet onClose={() => setSheet(null)} />}
      {sheet === 'place' && (
        <PlaceSheet onClose={() => setSheet(null)}>
          {place ? (
            <div className="flex flex-col gap-1">
              <p className="flex items-center gap-2 font-display text-xl" style={{ color: 'var(--color-ink)' }}>
                {isMyLocation(place) && <Icon name="locatie" size={20} className="shrink-0" />}
                <span className="min-w-0 break-words">{placeLabel(place.name)}</span>
              </p>
              <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
                {fetchedAt ? weatherPageText.weatherUpdated(updatedLabel(fetchedAt)) : weatherPageText.notFetched}
                {following ? ` ${weatherPageText.following}` : ''}
                {weather.lastError ? ` ${weather.lastError}` : ''}
              </p>
            </div>
          ) : (
            <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
              {weatherPageText.noPlace}
            </p>
          )}

          <div className="flex gap-3">
            <SecondaryButton onClick={() => void locate()} disabled={busy.locate}>
              {busy.locate ? weatherPageText.locating : place && isMyLocation(place) ? weatherPageText.locateAgain : weatherPageText.locate}
            </SecondaryButton>
            {place && <SecondaryButton onClick={() => void refresh()} disabled={busy.refresh || busy.clear}>{busy.refresh ? weatherPageText.refreshing : weatherPageText.refresh}</SecondaryButton>}
          </div>
          {noticeFor('place')}

          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (query.trim().length >= 2) void search();
            }}
          >
            <input
              id="weather-place"
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              aria-label={weatherPageText.placeName}
              placeholder={place ? weatherPageText.otherPlace : weatherPageText.placeHint}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-h-[44px] min-w-0 flex-1 rounded-lg border bg-transparent px-2.5 py-2 text-sm"
              style={fieldStyle}
            />
            <button
              type="submit"
              aria-label={busy.search ? weatherPageText.searching : weatherPageText.search}
              disabled={busy.search || query.trim().length < 2}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-all active:scale-[0.97] active:opacity-70 disabled:opacity-40"
              style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}
            >
              <Icon name="zoeken" size={20} />
            </button>
          </form>
          {busy.search && <p role="status" className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{weatherPageText.searching}</p>}
          {noticeFor('search')}
          {results && results.length > 0 && (
            <div className="flex flex-col gap-2">
              {results.map((r) => (
                <button
                  key={`${r.name}-${r.lat}-${r.lon}`}
                  onClick={() => void choose(r)}
                  disabled={anyBusy}
                  className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-all active:scale-[0.98] disabled:opacity-40"
                  style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)' }}
                >
                  <span className="text-sm" style={{ color: 'var(--color-ink)' }}>{r.name}</span>
                  <span className="min-w-0 text-right text-xs" style={{ color: 'var(--color-ink-dim)' }}>{[r.region, r.country].filter(Boolean).join(', ')}</span>
                </button>
              ))}
            </div>
          )}

          <div className="flex items-start gap-2">
            <p className="min-w-0 flex-1 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
              {weatherPageText.privacy}
            </p>
            <InfoButton onClick={() => setPrivacyOpen((o) => !o)} label={privacyOpen ? weatherPageText.privacyClose : weatherPageText.privacyOpen} />
          </div>
          {privacyOpen && (
            <p className="text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>
              {weatherPageText.privacyMore}
            </p>
          )}
          {place && (
            <TextButton tone="dim" onClick={() => void clearPlace()} disabled={busy.clear || busy.refresh} className="self-start">
              {busy.clear ? weatherPageText.clearing : weatherPageText.clear}
            </TextButton>
          )}
        </PlaceSheet>
      )}
    </div>
  );
}

function PlaceSheet({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  return (
    <SheetFrame closing={closing} sheetRef={sheetRef} onClose={requestClose} label={weatherPageText.yourPlace} head={<Eyebrow>{weatherPageText.yourPlace}</Eyebrow>} foot={<SheetClose onClose={requestClose} />}>
      <div className="flex flex-col gap-3 pt-1">{children}</div>
    </SheetFrame>
  );
}

function SheetClose({ onClose }: { onClose: () => void }) {
  return <button type="button" onClick={onClose} className="min-h-[44px] w-full text-center text-sm" style={{ color: 'var(--color-ink-dim)' }}>{weatherPageText.close}</button>;
}

// How the weather is judged: three blocks, the thresholds as short rows. The numbers come from the engine
// (weatherRuleRows).
function RulesSheet({ onClose }: { onClose: () => void }) {
  const { watch, bad } = weatherRuleRows();
  const T = weatherPageText.judgement;
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  return (
    <SheetFrame closing={closing} sheetRef={sheetRef} onClose={requestClose} label={weatherPageText.rulesTitle} head={<Eyebrow>{weatherPageText.rulesTitle}</Eyebrow>} foot={<SheetClose onClose={requestClose} />}>
      <div className="flex flex-col gap-4 pt-2">
        <Block tone="ink" title={T.fine} note={T.fineNote} />
        <Block tone="warning" title={T.watch} rows={watch} />
        <Block tone="danger" title={T.bad} rows={bad} />
        <div className="flex flex-col gap-2 border-t pt-3" style={hairline}>
          <Rows
            rows={[
              { label: T.when, text: T.whenText(MIN_LOGS, DEFAULT_WEEKDAY_HOUR, DEFAULT_WEEKEND_HOUR) },
              { label: T.lamp, text: T.lampText },
              { label: T.swap, text: T.swapText },
            ]}
          />
        </div>
      </div>
    </SheetFrame>
  );
}

function Block({ tone, title, rows, note }: { tone: 'ink' | 'warning' | 'danger'; title: string; rows?: WeatherRuleRow[]; note?: string }) {
  return (
    <section className="flex flex-col gap-2 border-t pt-3 first-of-type:border-t-0 first-of-type:pt-0" style={hairline} aria-label={title}>
      <p className="flex items-center gap-2 text-sm font-medium" style={{ color: 'var(--color-ink)' }}>
        <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: `var(--color-${tone})` }} />
        {title}
      </p>
      {note && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{note}</p>}
      {rows && <Rows rows={rows} />}
    </section>
  );
}

function Rows({ rows }: { rows: WeatherRuleRow[] }) {
  return (
    <dl className="flex flex-col gap-1.5">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[6.75rem_1fr] gap-x-3 text-sm leading-snug">
          <dt style={{ color: 'var(--color-ink)' }}>{r.label}</dt>
          <dd className="font-sans tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{r.text}</dd>
        </div>
      ))}
    </dl>
  );
}

