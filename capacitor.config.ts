import type { CapacitorConfig } from '@capacitor/cli';

// ASCEND as an Android app (2026-11-01-android-app.md): the same Vite build as the PWA, with base "/" and no
// service worker. The webview loads the bundled files from https://localhost; that origin decides where the app's
// data lives, so never change it, or the app starts empty.
const config: CapacitorConfig = {
  appId: 'app.ascend.training',
  appName: 'ASCEND',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    hostname: 'localhost',
  },
  android: {
    allowMixedContent: false,
  },
  plugins: {
    // The small status bar icon. Colours from the theme: --color-bg behind the splash screen, --color-sky-top behind
    // the status bar until the app sets it (integrations/deviceShell.ts). The splash goes when the app is there, else
    // after three seconds.
    SplashScreen: {
      backgroundColor: '#0b1733',
      launchShowDuration: 3000,
      launchAutoHide: true,
      showSpinner: false,
    },
    StatusBar: {
      overlaysWebView: false,
      backgroundColor: '#dcebf8',
      style: 'LIGHT',
    },
    // Edge-to-edge (Android 15 and later): the app runs under status and gesture bar. SystemBars passes the bottom
    // inset as env(safe-area-inset-bottom) and --safe-area-inset-bottom, which src/index.css turns into --edge-bottom.
    // The 'cover' hint (as in the viewport meta) stops the first frame showing with and then without padding.
    SystemBars: {
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_ascend',
    },
    // Live update without a cloud: no appId, so the plugin never talks to the maker's service; ASCEND fetches a zip
    // from GitHub Pages itself (integrations/liveUpdate.ts). A new bundle that does not report ready within 20 s is
    // rolled back and never loaded again.
    LiveUpdate: {
      autoUpdateStrategy: 'none',
      readyTimeout: 20000,
      autoBlockRolledBackBundles: true,
      autoDeleteBundles: true,
    },
  },
};

export default config;
