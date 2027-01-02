import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { AERIAL_CACHE, AERIAL_HOSTS } from './src/integrations/aerialImagery.ts';

// Which build this is, shown in Settings so a user sees whether they run the newest. GitHub Actions provides
// GITHUB_SHA; locally git HEAD; without git 'dev'.
function buildVersion(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD').toString().trim();
  } catch {
    return 'dev';
  }
}

// The native level of the Android app: one number in android/native-level.txt, raised with a new plugin or
// permission (2026-11-01-android-app.md).
function nativeLevel(): number {
  try {
    return Number(readFileSync(new URL('./android/native-level.txt', import.meta.url), 'utf8').trim()) || 0;
  } catch {
    return 0;
  }
}

// Must match the GitHub repository name so assets resolve on GitHub Pages; '/' for a custom domain or a root site.
const BASE_PATH = process.env.ASCEND_BASE_PATH || '/ascend/';

// The Android app bundles the same build with base "/" and without a service worker: it has its files already, and a
// worker in the webview could hide a new APK behind an old cache. `npm run android:sync` sets this.
const ANDROID = process.env.ASCEND_TARGET === 'android';

// main.tsx loads the app with import() once it knows the language. Naming that chunk and what it needs in the page
// lets the browser fetch everything at once, as when it was the entry itself. The styles keep their order: those of
// shared chunks before index.css, those of the app after it.
function preloadStart(): Plugin {
  return {
    name: 'preload-start',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        const chunks = Object.values(bundle ?? {}).flatMap((c) => (c.type === 'chunk' ? [c] : []));
        const start = chunks.find((c) => c.facadeModuleId?.endsWith('/src/start.tsx'));
        if (!start) return html;
        const needed = new Set([start]);
        for (const chunk of needed) for (const c of chunks) if (chunk.imports.includes(c.fileName) && !c.isEntry) needed.add(c);
        const styles = (of: typeof chunks) => of.flatMap((c) => [...(c.viteMetadata?.importedCss ?? [])]).map((file) => `<link rel="stylesheet" crossorigin href="${BASE_PATH}${file}">\n    `).join('');
        const scripts = [...needed].map((c) => `<link rel="modulepreload" crossorigin href="${BASE_PATH}${c.fileName}">\n    `).join('');
        const shared = styles([...needed].filter((c) => c !== start));
        return html.replace(/<link rel="stylesheet"[^>]*>/, (own) => `${scripts}${shared}${own}\n    ${styles([start])}`);
      },
    },
  };
}

export default defineConfig({
  base: BASE_PATH,
  build: {
    // The page itself names what the start chunk needs (preloadStart), so the entry does not repeat that list.
    modulePreload: { resolveDependencies: (file, deps) => (/\/start-[^/]+\.js$/.test(file) ? [] : deps) },
    // React apart: it only changes with a new version, so an update of the app does not download it again. It also keeps
    // the start chunk under the 2 MiB above which the service worker refuses a file and the build fails.
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'react', test: /node_modules\/(react|react-dom|scheduler)\// }] } } },
  },
  define: {
    __APP_VERSION__: JSON.stringify(buildVersion()),
    // The deploy workflow gives one time to the site and the app zip, so app-versie.json and the bundle agree
    // (scripts/app-version.mjs).
    __BUILD_TIME__: JSON.stringify(process.env.ASCEND_BUILD_TIME || new Date().toISOString()),
    // For the Android app: the native level of this build, where app-versie.json is and where to get the latest APK.
    // Empty: do not update.
    __NATIVE_LEVEL__: JSON.stringify(nativeLevel()),
    __UPDATE_URL__: JSON.stringify(process.env.ASCEND_UPDATE_URL || ''),
    __RELEASES_URL__: JSON.stringify(process.env.ASCEND_RELEASES_URL || ''),
  },
  plugins: [
    react(),
    tailwindcss(),
    preloadStart(),
    VitePWA({
      disable: ANDROID,
      // 'prompt': a new build waits; utils/swUpdate.ts activates it at a quiet moment (cold start or back after about 30
      // minutes, never with a sheet or form open), with "BIJWERKEN" as the safety net. No silent second reload.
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
        // Long press on the app icon (Android). HashRouter addresses; "afvinken" opens Vandaag with today's training form.
        shortcuts: [
          { name: 'Vandaag', url: BASE_PATH, icons: [{ src: 'shortcut-vandaag.png', sizes: '96x96', type: 'image/png' }] },
          { name: 'Week', url: `${BASE_PATH}#/week`, icons: [{ src: 'shortcut-week.png', sizes: '96x96', type: 'image/png' }] },
          { name: 'Logboek', url: `${BASE_PATH}#/history`, icons: [{ src: 'shortcut-logboek.png', sizes: '96x96', type: 'image/png' }] },
          { name: 'Training afvinken', url: `${BASE_PATH}#/?actie=afvinken`, icons: [{ src: 'shortcut-afvinken.png', sizes: '96x96', type: 'image/png' }] },
        ],
        // "Delen, ASCEND" for a MacroFactor export on Android: Android POSTs the file to `action`; public/share-target-sw.js
        // catches it, caches it and redirects. The action and field name must match that script.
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
        // mp3: a rest bell recording in public/sounds/ works offline too (utils/restBell.ts).
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,mp3}'],
        // Scripts added to the generated service worker: the share POST and the morning notice on periodic sync, with the
        // weather from day-weather.js, which must come first. Not precached: the browser stores imported scripts with the
        // worker.
        importScripts: ['share-target-sw.js', 'day-weather.js', 'morning-notice-sw.js'],
        // Exercise drawings (over 5 MB) are not precached: loaded when opened and in the background for your own trainings,
        // in their own cache. The route map (MapLibre, over 1.6 MB with worker and style) neither: it loads when the panel
        // opens and is useless offline. Map tiles never enter the service worker or are fetched ahead, except aerial tiles,
        // which go in a bounded runtime cache below.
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
          // Aerial imagery on the map: only tiles you have seen, a bounded cache per host (number and days), never ahead and
          // never precached. Per host, so a busy source cannot push out another.
          ...AERIAL_HOSTS.map((host) => ({
            // A RegExp, not a function: workbox writes the pattern as text into the service worker, where a function would lose
            // `host`.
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
