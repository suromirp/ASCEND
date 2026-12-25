import { describe, expect, it } from 'vitest';
import { isTrustedUpdateUrl, nativeLevelFromVersionName, parseAppVersion, readyOutcome, updateDecision, type AppVersion } from './liveUpdate';

// A made-up app-versie.json as the deploy workflow writes it.
const manifest: AppVersion = {
  version: 'abc1234',
  builtAt: '2026-11-01T10:00:00.000Z',
  minNative: 1,
  bundle: 'app/ascend-web-abc1234.zip',
  sha256: 'a'.repeat(64),
};

const base = { manifest, currentBuiltAt: '2026-10-30T08:00:00.000Z', nativeLevel: 1, enabled: true, blocked: [] as string[], downloaded: [] as string[], baseUrl: 'https://voorbeeld.test/ascend/', now: Date.parse('2026-11-01T12:00:00.000Z') };

describe('reading app-versie.json', () => {
  it('takes over a valid file', () => {
    expect(parseAppVersion(manifest)).toEqual(manifest);
  });
  it('refuses a file with missing or odd fields', () => {
    expect(parseAppVersion(null)).toBeNull();
    expect(parseAppVersion({ ...manifest, minNative: 'een' })).toBeNull();
    expect(parseAppVersion({ ...manifest, builtAt: 'gisteren' })).toBeNull();
    expect(parseAppVersion({ ...manifest, sha256: 'kort' })).toBeNull();
    expect(parseAppVersion({ ...manifest, version: 'public' })).toBeNull();
    // A bundle outside the own site is never followed.
    expect(parseAppVersion({ ...manifest, bundle: 'https://elders.test/x.zip' })).toBeNull();
    expect(parseAppVersion({ ...manifest, bundle: '../x.zip' })).toBeNull();
  });
});

describe('comparing versions', () => {
  it('a newer web version is fetched in the background', () => {
    expect(updateDecision(base)).toEqual({ kind: 'download', bundleId: 'abc1234', url: 'https://voorbeeld.test/ascend/app/ascend-web-abc1234.zip', checksum: 'a'.repeat(64) });
  });
  it('the same or an older version does nothing', () => {
    expect(updateDecision({ ...base, currentBuiltAt: manifest.builtAt })).toEqual({ kind: 'none' });
    expect(updateDecision({ ...base, currentBuiltAt: '2026-11-02T00:00:00.000Z' })).toEqual({ kind: 'none' });
  });
  it('already in: only get it ready for the next start', () => {
    expect(updateDecision({ ...base, downloaded: ['abc1234'] })).toEqual({ kind: 'ready', bundleId: 'abc1234' });
  });
  it('off in the settings: nothing', () => {
    expect(updateDecision({ ...base, enabled: false })).toEqual({ kind: 'none' });
  });
});

describe('terugvallen', () => {
  it('a bundle that went wrong at start is not fetched again', () => {
    expect(updateDecision({ ...base, blocked: ['abc1234'] })).toEqual({ kind: 'none' });
  });
  it('says after starting whether the app fell back and on which bundle it went wrong', () => {
    expect(readyOutcome({ rollback: true, previousBundleId: 'abc1234', currentBundleId: null })).toEqual({ rolledBack: true, failed: 'abc1234' });
    expect(readyOutcome({ rollback: false, previousBundleId: null, currentBundleId: 'abc1234' })).toEqual({ rolledBack: false });
  });
});

describe('native part too old', () => {
  it('a web version that needs a newer app is not loaded', () => {
    expect(updateDecision({ ...base, manifest: { ...manifest, minNative: 2 } })).toEqual({ kind: 'needs-app', version: 'abc1234' });
  });
  it('also not when it was already in', () => {
    expect(updateDecision({ ...base, manifest: { ...manifest, minNative: 2 }, downloaded: ['abc1234'] })).toEqual({ kind: 'needs-app', version: 'abc1234' });
  });
  it('reads the level from the version name of the app', () => {
    expect(nativeLevelFromVersionName('1.57')).toBe(1);
    expect(nativeLevelFromVersionName('3.2')).toBe(3);
    expect(nativeLevelFromVersionName('rommel')).toBe(0);
  });
});

describe('where an update may come from', () => {
  it('only https on github.io', () => {
    expect(isTrustedUpdateUrl('https://voorbeeld.github.io/ascend/')).toBe(true);
    expect(isTrustedUpdateUrl('http://voorbeeld.github.io/ascend/')).toBe(false);
    expect(isTrustedUpdateUrl('https://voorbeeld.github.io.elders.test/')).toBe(false);
    expect(isTrustedUpdateUrl('https://elders.test/ascend/')).toBe(false);
    expect(isTrustedUpdateUrl('https://iemand:geheim@voorbeeld.github.io/')).toBe(false);
    expect(isTrustedUpdateUrl('')).toBe(false);
  });
  it('a build time more than a day ahead is not believed', () => {
    expect(updateDecision({ ...base, manifest: { ...manifest, builtAt: '2026-11-03T12:00:00.000Z' } })).toEqual({ kind: 'none' });
    expect(updateDecision({ ...base, manifest: { ...manifest, builtAt: '2026-11-02T11:00:00.000Z' } }).kind).toBe('download');
  });
});
