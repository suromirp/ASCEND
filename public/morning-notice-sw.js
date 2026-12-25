// The morning notice in the service worker, loaded with importScripts; it leaves workbox's precache and routes alone.
// On a 'periodicsync' (installed app only, when Chrome chooses) it reads IndexedDB and shows the notice if due,
// with weather from day-weather.js (Open-Meteo gets only the rounded place; after 8 s the stored forecast).
// Keep in step with engine/body/morningNotice.ts and the database names in storage/core/database.ts.

const DB_NAME = 'ascend-db';
const META_STORE = 'meta';
const SETTINGS_KEY = 'settings';
const LAST_KEY = 'morningNoticeLast';
const SYNC_TAG = 'ascend-ochtend';
const NOTICE_TAG = 'ascend-ochtend';
const TITLE = 'Goedemorgen. Hoe voel je je?';
const BODY = 'Tik om je ochtend in te vullen.';
const LINK = '#/?actie=ochtend';
// With the weather in it, a tap opens Vandaag itself.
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

// IndexedDB, without a library.

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME);
    // If the database does not exist yet there is nothing to ask: do not create it.
    request.onupgradeneeded = () => {
      request.transaction.abort();
    };
    request.onsuccess = () => {
      const db = request.result;
      // If the app opens a newer version while this script reads, let go at once so the app never waits on this connection.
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

// The weather of the day.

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

// The weather sentence, or nothing: freshly fetched, else the app's stored weather (same place, not older than
// RULES.NOTICE_MAX_AGE_HOURS). With all weather parts of Vandaag off nothing goes to the service from here either.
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
      // No weather is better than no notice.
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
    // No notice is better than an error in the service worker.
  } finally {
    if (db) db.close();
  }
}

self.addEventListener('periodicsync', (event) => {
  if (event.tag === SYNC_TAG) event.waitUntil(checkMorning(new Date()));
});

// Tap on the notice: the app opens on Vandaag; without weather in it, with the morning sheet open
// (?actie=ochtend).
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

// For the test: the same decision without the browser.
self.ascendMorningNotice = { shouldNotifyMorning, checkMorning, noticeWeather };
