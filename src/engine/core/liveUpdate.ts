// The Android app carries its own copy of the web build and updates it by itself: at opening and on return it looks
// for a newer build on GitHub Pages, fetches it in the background and uses it at the next start or a quiet moment. Only
// the decision is here; integrations/liveUpdate.ts does the fetching and utils/liveUpdateRun.ts picks the moments.

export interface AppVersion {
  // The short commit of the build; also the name of the bundle in the app.
  version: string;
  // When it was built (ISO); that decides which one is newer.
  builtAt: string;
  // The native level this web version needs (android/native-level.txt). A new plugin or permission raises it, and so
  // needs a new APK.
  minNative: number;
  // The path of the zip, relative to the site.
  bundle: string;
  // SHA-256 of the zip in hex; the app checks it before using the bundle.
  sha256: string;
}

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

// Anything that is not right is not followed, and a bundle outside the own site never.
export function parseAppVersion(raw: unknown): AppVersion | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const ok =
    typeof r.version === 'string' && /^[A-Za-z0-9._-]{1,40}$/.test(r.version) && r.version !== 'public' &&
    typeof r.builtAt === 'string' && ISO.test(r.builtAt) &&
    typeof r.minNative === 'number' && Number.isInteger(r.minNative) && r.minNative >= 0 &&
    typeof r.bundle === 'string' && /^[A-Za-z0-9/_.-]+\.zip$/.test(r.bundle) && !r.bundle.includes('..') && !r.bundle.startsWith('/') &&
    typeof r.sha256 === 'string' && /^[0-9a-f]{64}$/.test(r.sha256);
  return ok ? { version: r.version as string, builtAt: r.builtAt as string, minNative: r.minNative as number, bundle: r.bundle as string, sha256: r.sha256 as string } : null;
}

// A version from the future would block every next one, so more than a day ahead is wrong.
const MAX_FUTURE_MS = 24 * 60 * 60 * 1000;

// Only an https address on GitHub Pages may give the app a new version.
export function isTrustedUpdateUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname.endsWith('.github.io') && u.username === '' && u.password === '';
  } catch {
    return false;
  }
}

export type UpdateDecision =
  | { kind: 'none' }
  // Fetch it and set it ready for the next start.
  | { kind: 'download'; bundleId: string; url: string; checksum: string }
  // Already fetched: only set it ready.
  | { kind: 'ready'; bundleId: string }
  // This web version needs a newer app: do not load it, but show one quiet line.
  | { kind: 'needs-app'; version: string };

export function updateDecision(p: {
  manifest: AppVersion;
  // The build time of the web version that runs now.
  currentBuiltAt: string;
  // The native level of the installed app.
  nativeLevel: number;
  enabled: boolean;
  // Bundles that went wrong at a start (the app fell back); never again.
  blocked: string[];
  downloaded: string[];
  // The base of the site, with a / at the end.
  baseUrl: string;
  // In milliseconds; needed to refuse a build time from the future.
  now: number;
}): UpdateDecision {
  const m = p.manifest;
  if (!p.enabled || m.builtAt <= p.currentBuiltAt || p.blocked.includes(m.version)) return { kind: 'none' };
  if (Date.parse(m.builtAt) > p.now + MAX_FUTURE_MS) return { kind: 'none' };
  if (m.minNative > p.nativeLevel) return { kind: 'needs-app', version: m.version };
  if (p.downloaded.includes(m.version)) return { kind: 'ready', bundleId: m.version };
  return { kind: 'download', bundleId: m.version, url: new URL(m.bundle, p.baseUrl).toString(), checksum: m.sha256 };
}

// After the start: whether the app fell back to the previous working version, and which bundle went wrong.
export function readyOutcome(r: { rollback: boolean; previousBundleId: string | null; currentBundleId: string | null }): { rolledBack: boolean; failed?: string } {
  return r.rollback ? { rolledBack: true, ...(r.previousBundleId ? { failed: r.previousBundleId } : {}) } : { rolledBack: false };
}

// The version name of the app is "<native level>.<number>" (android/app/build.gradle).
export function nativeLevelFromVersionName(name: string): number {
  const m = /^(\d+)\./.exec(name);
  return m ? Number(m[1]) : 0;
}
