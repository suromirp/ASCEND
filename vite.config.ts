import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { AERIAL_CACHE, AERIAL_HOSTS } from './src/integrations/aerialImagery.ts';

// Which build this is — shown in Settings so a user can see whether they
// run the newest version. GitHub Actions provides GITHUB_SHA; locally the
// git HEAD is used; without git it simply says 'dev'.
function buildVersion(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD').toString().trim();
  } catch {
    return 'dev';
  }
}

// Het native niveau van de Android-app: één getal in android/native-level.txt, op te hogen bij
// een nieuwe plugin of toestemming (docs/beslissingen/2026-11-01-android-app.md).
function nativeLevel(): number {
  try {
    return Number(readFileSync(new URL('./android/native-level.txt', import.meta.url), 'utf8').trim()) || 0;
  } catch {
    return 0;
  }
}

// Set this to match your GitHub repository name so assets resolve correctly
// on GitHub Pages, e.g. https://username.github.io/ascend/ -> '/ascend/'.
// Using a custom domain or username.github.io root? Set this to '/'.
const BASE_PATH = process.env.ASCEND_BASE_PATH || '/ascend/';

// De Android-app (capacitor.config.ts) bundelt dezelfde build met basis "/" en zonder
// service worker: de app heeft zijn bestanden al bij zich, en een service worker in de
// webview zou een nieuwe APK achter een oude cache kunnen verstoppen
// (docs/beslissingen/2026-11-01-android-app.md). `npm run android:sync` zet dit aan.
const ANDROID = process.env.ASCEND_TARGET === 'android';

export default defineConfig({
  base: BASE_PATH,
  define: {
    __APP_VERSION__: JSON.stringify(buildVersion()),
    // De deploy-workflow geeft één tijd mee aan de site en aan de zip voor de app, zodat
    // app-versie.json en de bundel hetzelfde zeggen (scripts/app-versie.mjs).
    __BUILD_TIME__: JSON.stringify(process.env.ASCEND_BUILD_TIME || new Date().toISOString()),
    // Voor de Android-app: het native niveau van deze build (android/native-level.txt), waar
    // app-versie.json staat en waar de nieuwste APK te halen is. Leeg: niet bijwerken.
    __NATIVE_LEVEL__: JSON.stringify(nativeLevel()),
    __UPDATE_URL__: JSON.stringify(process.env.ASCEND_UPDATE_URL || ''),
    __RELEASES_URL__: JSON.stringify(process.env.ASCEND_RELEASES_URL || ''),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      disable: ANDROID,
      // 'prompt': a new build waits; utils/swUpdate.ts activates it itself at
      // a quiet moment (cold start, or back after ~30 min away, never with a
      // sheet or form open), and BIJWERKEN (components/UpdatePrompt.tsx) is
      // the safety net — no silent second reload + splash.
      registerType: 'prompt',
      manifest: {
        id: BASE_PATH,
        name: 'ASCEND: train, bouw op, ga op pad',
        short_name: 'ASCEND',
        lang: 'nl',
        description: 'Je persoonlijke trainingsapp: kracht, conditie en bergcapaciteit die samen opbouwen naar je doel.',
        start_url: BASE_PATH,
        scope: BASE_PATH,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0b1733',
        theme_color: '#0b1733',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // Lang drukken op het app-icoon (Android). De adressen zijn
        // HashRouter-adressen; "afvinken" opent Vandaag met het invullen van
        // de training van vandaag (src/engine/shortcutAction.ts).
        shortcuts: [
          { name: 'Vandaag', url: BASE_PATH, icons: [{ src: 'shortcut-vandaag.png', sizes: '96x96', type: 'image/png' }] },
          { name: 'Week', url: `${BASE_PATH}#/week`, icons: [{ src: 'shortcut-week.png', sizes: '96x96', type: 'image/png' }] },
          { name: 'Logboek', url: `${BASE_PATH}#/history`, icons: [{ src: 'shortcut-logboek.png', sizes: '96x96', type: 'image/png' }] },
          { name: 'Training afvinken', url: `${BASE_PATH}#/?actie=afvinken`, icons: [{ src: 'shortcut-afvinken.png', sizes: '96x96', type: 'image/png' }] },
        ],
        // "Delen, ASCEND" for a MacroFactor export on Android (Chrome, Edge,
        // Samsung Internet). Android POSTs the file to `action`; the service
        // worker script public/share-target-sw.js catches that, keeps the
        // file in a cache, and redirects to the "MacroFactor inlezen" screen.
        // Both the action and the field name must equal that script.
        share_target: {
          action: `${BASE_PATH}delen/macrofactor`,
          method: 'POST',
          enctype: 'multipart/form-data',
          params: {
            files: [
              {
                name: 'bestand',
                accept: [
                  'text/csv',
                  'text/comma-separated-values',
                  'application/csv',
                  'application/vnd.ms-excel',
                  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                  '.csv',
                  '.xlsx',
                ],
              },
            ],
          },
        },
      },
      workbox: {
        // mp3: een opname van de rustbel in public/sounds/ werkt ook offline (utils/restBell.ts).
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,mp3}'],
        // The generated service worker keeps everything it does (precache,
        // offline fallback); two small scripts are added to it: one answers
        // the share POST, the other shows the morning notice on a periodic
        // sync (public/morning-notice-sw.js), with the weather of the day from
        // public/day-weather.js, which has to come first. They are not precached: the
        // browser stores imported scripts with the service worker itself.
        importScripts: ['share-target-sw.js', 'day-weather.js', 'morning-notice-sw.js'],
        // De tekeningen bij oefeningen (public/exercise-art, ruim 5 MB) staan bewust niet in de precache:
        // ze worden geladen als je een oefening opent en op de achtergrond vooraf voor je eigen
        // trainingen, en bewaard in een eigen cache (docs/beslissingen/2026-10-28-plaatjes-bij-oefeningen.md).
        // De kaart bij Route voorstellen (MapLibre, ruim 1,6 MB met worker en stijl) evenmin: hij laadt pas als
        // het paneel opengaat en is zonder netwerk zinloos, want dan is er ook geen lus. Kaarttegels komen
        // nooit in de service worker en worden nooit vooraf opgehaald (docs/beslissingen/2026-11-11-route-kaart.md),
        // behalve de luchtfoto: die tegels komen hieronder in een begrensde runtime-cache (2026-11-11-luchtfoto.md).
        globIgnores: ['share-target-sw.js', 'day-weather.js', 'morning-notice-sw.js', 'exercise-art/**', 'privacypolicy.html', 'assets/maplibre-gl-*'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/exercise-art/') && url.pathname.endsWith('.json'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'exercise-art',
              expiration: { maxEntries: 120, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          // Luchtfoto op de kaart: alleen tegels die je zelf zag, per host een eigen begrensde cache
          // (aantal en dagen), nooit vooraf en nooit in de precache. Een cache per host, zodat een drukke
          // bron de andere niet wegdrukt (docs/beslissingen/2026-11-11-luchtfoto.md).
          ...AERIAL_HOSTS.map((host) => ({
            // Een RegExp en geen functie: workbox schrijft het patroon als tekst in de service worker, en een
            // functie zou `host` daar kwijt zijn.
            urlPattern: new RegExp(`^https://${host.replace(/\./g, '\\.')}/`),
            handler: 'CacheFirst' as const,
            options: {
              cacheName: `luchtfoto-${host}`,
              expiration: { maxEntries: AERIAL_CACHE.maxEntries, maxAgeSeconds: AERIAL_CACHE.maxAgeDays * 24 * 60 * 60, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          })),
        ],
      },
    }),
  ],
});
