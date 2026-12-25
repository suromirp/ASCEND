// The Android app updates its web part itself, with the plugin Live Update of Capawesome (MIT) and without their cloud:
// no appId, so the plugin talks only to the address ASCEND gives it. It asks GitHub Pages for app-versie.json and the
// zip, and nothing of the user goes along. engine/core/liveUpdate.ts decides. In the browser this does nothing: the PWA
// updates through its service worker (utils/swUpdate.ts).

import { Capacitor } from '@capacitor/core';
import { isTrustedUpdateUrl, nativeLevelFromVersionName, parseAppVersion, readyOutcome, updateDecision, type UpdateDecision } from '../engine/core/liveUpdate';
import { clearJustUpdated, markJustUpdated } from '../utils/updateFlag';
import { withTimeout } from '../utils/withTimeout';

export interface LiveUpdatePort {
  readonly available: boolean;
  // Where to get the newest APK; empty when unknown.
  readonly releasesUrl: string;
  // Reports that this version started well; without it the app falls back on the version in the APK.
  ready(): Promise<{ rolledBack: boolean }>;
  // Looks silently for a newer web version and fetches it for the next start.
  check(enabled: boolean): Promise<UpdateDecision['kind'] | 'failed'>;
  // Loads the fetched version now instead of at the next start. The page reloads; the same fallback holds.
  switchNow(): Promise<void>;
}

const FETCH_MS = 8000;
const DOWNLOAD_MS = 120_000;
// The version this run of the app already switched to. Should the old one still load after that, it does not try again
// and again but waits for the next start.
const TRIED_KEY = 'ascend.liveUpdateTried';

const browserPort: LiveUpdatePort = {
  available: false,
  releasesUrl: '',
  async ready() {
    return { rolledBack: false };
  },
  async check() {
    return 'none';
  },
  async switchNow() {},
};

type LiveUpdateModule = typeof import('@capawesome/capacitor-live-update');

function androidPort(updateUrl: string, releasesUrl: string, builtAt: string): LiveUpdatePort {
  // A plugin is a Proxy with a method `then`, so it hangs in a promise. Keep the module instead.
  let mod: Promise<LiveUpdateModule> | undefined;
  const load = () => (mod ??= import('@capawesome/capacitor-live-update'));
  // What stands ready for the next start.
  let staged: { bundleId: string; builtAt: string } | undefined;
  const base = updateUrl.endsWith('/') ? updateUrl : `${updateUrl}/`;
  return {
    available: true,
    releasesUrl,
    async ready() {
      try {
        const p = (await load()).LiveUpdate;
        return readyOutcome(await withTimeout(p.ready(), FETCH_MS));
      } catch {
        return { rolledBack: false };
      }
    },
    async check(enabled) {
      if (!enabled) return 'none';
      try {
        const p = (await load()).LiveUpdate;
        // Only this one file, with nothing of the user, and never from a cache.
        const response = await withTimeout(fetch(`${base}app-versie.json`, { cache: 'no-store', credentials: 'omit' }), FETCH_MS);
        if (!response.ok) return 'failed';
        const manifest = parseAppVersion(await withTimeout(response.json(), FETCH_MS));
        if (!manifest) return 'failed';
        const [version, blocked, downloaded] = await withTimeout(Promise.all([p.getVersionName(), p.getBlockedBundles(), p.getDownloadedBundles()]), FETCH_MS);
        const decision = updateDecision({
          manifest,
          currentBuiltAt: builtAt,
          nativeLevel: nativeLevelFromVersionName(version.versionName),
          enabled,
          blocked: blocked.bundleIds,
          downloaded: downloaded.bundleIds,
          baseUrl: base,
          now: Date.now(),
        });
        if (decision.kind === 'download') {
          await withTimeout(p.downloadBundle({ bundleId: decision.bundleId, url: decision.url, checksum: decision.checksum, artifactType: 'zip' }), DOWNLOAD_MS);
        }
        if (decision.kind === 'download' || decision.kind === 'ready') {
          await withTimeout(p.setNextBundle({ bundleId: decision.bundleId }), FETCH_MS);
          staged = { bundleId: decision.bundleId, builtAt: manifest.builtAt };
        }
        return decision.kind;
      } catch {
        return 'failed';
      }
    },
    async switchNow() {
      if (!staged) return;
      try {
        if (sessionStorage.getItem(TRIED_KEY) === staged.bundleId) return;
        sessionStorage.setItem(TRIED_KEY, staged.bundleId);
      } catch {
        // Without the mark it could go round in circles, so it waits for the next start.
        return;
      }
      try {
        const p = (await load()).LiveUpdate;
        markJustUpdated(staged.builtAt);
        await p.reload();
      } catch {
        clearJustUpdated();
      }
    },
  };
}

let current: LiveUpdatePort | undefined;

export function liveUpdatePort(): LiveUpdatePort {
  if (current) return current;
  const updateUrl = typeof __UPDATE_URL__ === 'string' ? __UPDATE_URL__ : '';
  const releasesUrl = typeof __RELEASES_URL__ === 'string' ? __RELEASES_URL__ : '';
  const builtAt = typeof __BUILD_TIME__ === 'string' ? __BUILD_TIME__ : '';
  // Only https on GitHub Pages; another address means no updates.
  current = Capacitor.getPlatform() === 'android' && isTrustedUpdateUrl(updateUrl) && builtAt ? androidPort(updateUrl, releasesUrl, builtAt) : browserPort;
  return current;
}

/** For tests: a made-up port, or undefined for the real one. */
export function setLiveUpdatePort(port: LiveUpdatePort | undefined): void {
  current = port;
}
