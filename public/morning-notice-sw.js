// ASCEND: de ochtendmelding in de service worker.
//
// Dit bestand wordt door de gegenereerde service worker binnengehaald met
// importScripts (vite.config.ts, workbox.importScripts), net als
// share-target-sw.js. Het raakt de precache en de routes van workbox niet aan.
//
// Wat er gebeurt: Chrome maakt de service worker af en toe wakker voor een
// 'periodicsync' (alleen voor een geïnstalleerde app, en Chrome bepaalt zelf
// hoe vaak en wanneer). Dan lezen we uit IndexedDB de instellingen en of er
// vandaag al een melding was, en tonen we de melding als dat nog moet.
//
// Het weer van de dag (docs/beslissingen/2026-12-01-dagweer.md): staat het aan en is er
// een plaats, dan haalt dit script op het moment van de melding vers weer voor die ene
// dag bij Open-Meteo (alleen de plek, afgerond op twee decimalen). Lukt dat niet binnen
// acht seconden, dan het weer dat de app bewaarde, met het tijdstip waarop dat is
// opgehaald. Zonder weer blijft de melding zoals hij was. Het rekenwerk en de woorden
// komen uit public/day-weather.js (self.ascendDayWeather), dat de app ook gebruikt.
//
// De beslissing hieronder is dezelfde als src/engine/morningNotice.ts
// (shouldNotifyMorning); src/engine/morningNotice.test.ts draait dit script met
// dezelfde gevallen. De namen van de database, de opslag en de sleutels moeten
// gelijk blijven aan src/storage/database.ts.

const DB_NAME = 'ascend-db';
const META_STORE = 'meta';
const SETTINGS_KEY = 'settings';
const LAST_KEY = 'morningNoticeLast';
const SYNC_TAG = 'ascend-ochtend';
const NOTICE_TAG = 'ascend-ochtend';
const TITLE = 'Goedemorgen. Hoe voel je je?';
const BODY = 'Tik om je ochtend in te vullen.';
const LINK = '#/?actie=ochtend';
// Met het weer erin opent een tik Vandaag zelf: het overzicht van wat je gaat doen.
const DAY_LINK = '#/';
const WEATHER_KEY = 'weatherForecast';
const FETCH_TIMEOUT_MS = 8000;
const DEFAULT_TIME = '07:30';
const UNTIL_MINUTES = 11 * 60;

function timeToMinutes(time) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return m ? Number(m[1]) * 60 + Number(m[2]) : undefined;
}

function resolveNotice(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const minutes = typeof r.time === 'string' ? timeToMinutes(r.time) : undefined;
  const valid = minutes !== undefined && minutes < UNTIL_MINUTES;
  return { enabled: r.enabled === true, time: valid ? r.time : DEFAULT_TIME, weather: r.weather !== false };
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function localDate(now) {
  return now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
}

function shouldNotifyMorning(p) {
  const settings = p.settings || {};
  const notice = resolveNotice(settings.morningNotice);
  if (!notice.enabled) return false;
  if (settings.overviews && settings.overviews.morningCheckIn === false) return false;
  const today = localDate(p.now);
  if ((settings.morningCheckIns || []).some((c) => c && c.date === today)) return false;
  if (p.lastNotified === today) return false;
  const minutes = p.now.getHours() * 60 + p.now.getMinutes();
  return minutes >= timeToMinutes(notice.time) && minutes < UNTIL_MINUTES;
}

// ---- IndexedDB, zonder bibliotheek ----------------------------------------------

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME);
    // Bestaat de database nog niet, dan is er niets te vragen: niet aanmaken.
    request.onupgradeneeded = () => {
      request.transaction.abort();
    };
    request.onsuccess = () => {
      const db = request.result;
      // Opent de app een nieuwere versie terwijl dit script leest: meteen loslaten,
      // zodat de app nooit op deze verbinding hoeft te wachten.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('blocked'));
  });
}

function readKey(db, key) {
  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains(META_STORE)) return resolve(undefined);
    const request = db.transaction(META_STORE, 'readonly').objectStore(META_STORE).get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function writeKey(db, key, value) {
  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains(META_STORE)) return resolve();
    const tx = db.transaction(META_STORE, 'readwrite');
    tx.objectStore(META_STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// ---- het weer van de dag ----------------------------------------------------------

function round2(v) {
  return Math.round(v * 100) / 100;
}

function homePlace(settings) {
  const p = settings && settings.homeLocation;
  return p && typeof p.lat === 'number' && typeof p.lon === 'number' && isFinite(p.lat) && isFinite(p.lon) ? p : undefined;
}

async function fetchDayHours(place) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await self.fetch(self.ascendDayWeather.dayForecastUrl(place), { headers: { Accept: 'application/json' }, signal: controller.signal });
    if (!response.ok) return [];
    return self.ascendDayWeather.hoursFromOpenMeteo(await response.json());
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

// De weerzin voor de melding, of niets: vers opgehaald, anders het bewaarde weer van de app
// (alleen als dat van dezelfde plaats is en niet ouder dan RULES.NOTICE_MAX_AGE_HOURS, dezelfde
// grens als Android). Staan alle weeronderdelen van Vandaag uit (usesWeather, gelijk aan
// needsWeather in de app), dan gaat er ook vanuit hier niets naar de weerdienst.
async function noticeWeather(db, settings, now) {
  const dw = self.ascendDayWeather;
  const place = homePlace(settings);
  if (!dw || !place || !resolveNotice(settings.morningNotice).weather || !dw.usesWeather(settings.overviews)) return undefined;
  const today = localDate(now);
  const fresh = dw.summarizeDay(await fetchDayHours(place), today, now);
  if (fresh) return dw.noticeText(fresh, now.toISOString());
  const stored = await readKey(db, WEATHER_KEY);
  const f = stored && stored.forecast;
  if (!f || !f.place || round2(f.place.lat) !== round2(place.lat) || round2(f.place.lon) !== round2(place.lon)) return undefined;
  const fetched = typeof f.fetchedAt === 'string' ? Date.parse(f.fetchedAt) : NaN;
  if (!isFinite(fetched) || now.getTime() - fetched > dw.RULES.NOTICE_MAX_AGE_HOURS * 3600000) return undefined;
  const kept = dw.summarizeDay(f.hours, today, now);
  return kept ? dw.noticeText(kept, f.fetchedAt) : undefined;
}

async function checkMorning(now) {
  let db;
  try {
    db = await openDb();
    const settings = await readKey(db, SETTINGS_KEY);
    const lastNotified = await readKey(db, LAST_KEY);
    if (!shouldNotifyMorning({ settings, lastNotified, now })) return;
    let weather;
    try {
      weather = await noticeWeather(db, settings, now);
    } catch {
      // Geen weer is beter dan geen melding.
    }
    await self.registration.showNotification(TITLE, {
      body: weather || BODY,
      tag: NOTICE_TAG,
      lang: 'nl',
      icon: new URL('pwa-192.png', self.registration.scope).href,
      badge: new URL('pwa-192.png', self.registration.scope).href,
      data: { url: new URL(weather ? DAY_LINK : LINK, self.registration.scope).href },
    });
    await writeKey(db, LAST_KEY, localDate(now));
  } catch {
    // Geen melding is beter dan een fout in de service worker.
  } finally {
    if (db) db.close();
  }
}

self.addEventListener('periodicsync', (event) => {
  if (event.tag === SYNC_TAG) event.waitUntil(checkMorning(new Date()));
});

// Tik op de melding: de app opent op Vandaag; zonder weer in de melding met het blad van de
// ochtend open (Vandaag leest ?actie=ochtend, src/engine/shortcutAction.ts).
self.addEventListener('notificationclick', (event) => {
  if (event.notification.tag !== NOTICE_TAG) return;
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || new URL(LINK, self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => w.url.indexOf(self.registration.scope) === 0);
      if (!open) return self.clients.openWindow(url);
      return open.focus().then((focused) => (focused && 'navigate' in focused ? focused.navigate(url) : undefined));
    }),
  );
});

// Voor de test: dezelfde beslissing, zonder de browser.
self.ascendMorningNotice = { shouldNotifyMorning, checkMorning, noticeWeather };
