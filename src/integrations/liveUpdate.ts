// The Android app updates its web part itself, with the plugin Live Update of Capawesome (MIT) and without their cloud:
// no appId, so the plugin talks only to the address ASCEND gives it. It asks GitHub Pages for app-versie.json and the
// zip, and nothing of the user goes along. engine/core/liveUpdate.ts decides. In the browser this does nothing: the PWA
// updates through its service worker (utils/swUpdate.ts).

import { Capacitor } from '@capacitor/core';
import { isTrustedUpdateUrl, nativeLevelFromVersionName, parseAppVersion, readyOutcome, updateDecision, type UpdateDecision } from '../engine/core/liveUpdate';
import { clearJustUpdated, markJustUpdated } from '../utils/updateFlag';
import { TimeoutError, withTimeout } from '../utils/withTimeout';

/** What a search by hand ends with. */
export type UpdateSearch =
  // Fetched; it starts at the next start or with switchNow. `builtAt` is its build time.
  | { kind: 'ready'; builtAt: string }
  // `rejected`: there is a newer version, but it went wrong at a start on this phone.
  | { kind: 'latest' | 'rejected' | 'needs-app' | 'offline' | 'slow' | 'failed' };

export interface LiveUpdatePort {
  readonly available: boolean;
  // Where to get the newest APK; empty when unknown.
  readonly releasesUrl: string;
  // Reports that this version started well; without it the app falls back on the version in the APK.
  ready(): Promise<{ rolledBack: boolean }>;
  // Looks silently for a newer web version and fetches it for the next start.
  check(enabled: boolean): Promise<UpdateDecision['kind'] | 'failed'>;
  // The same look, at the request of the user: it tells how it ended, and how much is in (0 to 1) once it fetches.
  search(onProgress: (share: number) => void): Promise<UpdateSearch>;
  // Loads the fetched version now instead of at the next start. The page reloads; the same fallback holds. `byHand`
  // also tries a version again that it already switched to. False when nothing was asked of the phone.
  switchNow(byHand?: boolean): Promise<boolean>;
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
  async search() {
    return { kind: 'failed' };
  },
  async switchNow() {
    return false;
  },
};

interface Look {
  decision: UpdateDecision['kind'] | 'failed';
  found: UpdateSearch;
}
const failed = (kind: 'offline' | 'slow' | 'failed'): Look => ({ decision: 'failed', found: { kind } });

type LiveUpdateModule = typeof import('@capawesome/capacitor-live-update');

function androidPort(updateUrl: string, releasesUrl: string, builtAt: string): LiveUpdatePort {
  // A plugin is a Proxy with a method `then`, so it hangs in a promise. Keep the module instead.
  let mod: Promise<LiveUpdateModule> | undefined;
  const load = () => (mod ??= import('@capawesome/capacitor-live-update'));
  // What stands ready for the next start.
  let staged: { bundleId: string; builtAt: string } | undefined;
  const base = updateUrl.endsWith('/') ? updateUrl : `${updateUrl}/`;
  const watchers = new Set<(share: number) => void>();
  let told = -1;
  // The phone reports every few kilobytes; only a new whole percent goes on.
  const tell = (share: number) => {
    const percent = Math.round(share * 100);
    if (!Number.isFinite(share) || share < 0 || share > 1 || percent === told) return;
    told = percent;
    watchers.forEach((fn) => fn(share));
  };

  // A download goes on in the phone after the time limit here; a next look waits for that one instead of starting a second.
  let download: { bundleId: string; done: Promise<void> } | undefined;
  const fetchBundle = (p: LiveUpdateModule['LiveUpdate'], bundleId: string, url: string, checksum: string): Promise<void> => {
    if (download?.bundleId !== bundleId) {
      const mine = { bundleId, done: p.downloadBundle({ bundleId, url, checksum, artifactType: 'zip' }) };
      const clear = () => {
        if (download === mine) download = undefined;
      };
      mine.done.then(clear, clear);
      download = mine;
    }
    return download.done;
  };

  async function lookOnce(): Promise<Look> {
    try {
      const p = (await withTimeout(load(), FETCH_MS)).LiveUpdate;
      // Only this one file, with nothing of the user, and never from a cache.
      const request = fetch(`${base}app-versie.json`, { cache: 'no-store', credentials: 'omit' }).catch(() => undefined);
      const response = await withTimeout(request, FETCH_MS);
      // No answer at all: there is no connection, whatever the phone says.
      if (!response) return failed('offline');
      if (!response.ok) return failed('failed');
      const manifest = parseAppVersion(await withTimeout(response.json(), FETCH_MS));
      if (!manifest) return failed('failed');
      const [version, blocked, downloaded] = await withTimeout(Promise.all([p.getVersionName(), p.getBlockedBundles(), p.getDownloadedBundles()]), FETCH_MS);
      const decision = updateDecision({
        manifest,
        currentBuiltAt: builtAt,
        nativeLevel: nativeLevelFromVersionName(version.versionName),
        enabled: true,
        blocked: blocked.bundleIds,
        downloaded: downloaded.bundleIds,
        baseUrl: base,
        now: Date.now(),
      });
      if (decision.kind === 'none') {
        const newer = manifest.builtAt > builtAt;
        return { decision: 'none', found: { kind: !newer ? 'latest' : blocked.bundleIds.includes(manifest.version) ? 'rejected' : 'failed' } };
      }
      if (decision.kind === 'needs-app') return { decision: 'needs-app', found: { kind: 'needs-app' } };
      if (decision.kind === 'download') {
        told = -1;
        tell(0);
        await withTimeout(fetchBundle(p, decision.bundleId, decision.url, decision.checksum), DOWNLOAD_MS);
      }
      await withTimeout(p.setNextBundle({ bundleId: decision.bundleId }), FETCH_MS);
      staged = { bundleId: decision.bundleId, builtAt: manifest.builtAt };
      return { decision: decision.kind, found: { kind: 'ready', builtAt: manifest.builtAt } };
    } catch (err) {
      return failed(!navigator.onLine ? 'offline' : err instanceof TimeoutError ? 'slow' : 'failed');
    }
  }

  // The look at a start and a tap on the button can fall together; then they share one.
  let looking: Promise<Look> | undefined;
  const look = () => (looking ??= lookOnce().finally(() => (looking = undefined)));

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
      return enabled ? (await look()).decision : 'none';
    },
    async search(onProgress) {
      if (!navigator.onLine) return staged ? { kind: 'ready', builtAt: staged.builtAt } : { kind: 'offline' };
      watchers.add(onProgress);
      let handle: Promise<{ remove(): Promise<void> }> | undefined;
      try {
        // Without the listener it only misses the bar.
        handle = (await withTimeout(load(), FETCH_MS)).LiveUpdate.addListener('downloadBundleProgress', (e) => {
          // One that went past its limit may still be coming in.
          if (e.bundleId === download?.bundleId) tell(e.progress);
        });
        handle.catch(() => undefined);
      } catch {
        // The look below says what is wrong.
      }
      try {
        const { found } = await look();
        // What was fetched earlier stays ready when this look fails, or still sees the older file of the site.
        return staged && found.kind !== 'needs-app' && found.kind !== 'rejected' ? { kind: 'ready', builtAt: staged.builtAt } : found;
      } finally {
        watchers.delete(onProgress);
        void handle?.then((h) => h.remove()).catch(() => undefined);
      }
    },
    async switchNow(byHand = false) {
      if (!staged) return false;
      try {
        if (!byHand && sessionStorage.getItem(TRIED_KEY) === staged.bundleId) return false;
        sessionStorage.setItem(TRIED_KEY, staged.bundleId);
      } catch {
        // Without the mark it could go round in circles, so it waits for the next start. A tap cannot.
        if (!byHand) return false;
      }
      try {
        const p = (await withTimeout(load(), FETCH_MS)).LiveUpdate;
        markJustUpdated(staged.builtAt);
        await withTimeout(p.reload(), FETCH_MS);
        return true;
      } catch {
        clearJustUpdated();
        return false;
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
