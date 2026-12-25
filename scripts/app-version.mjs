// Writes app-versie.json for the Android live update (2026-11-01-android-app.md, engine/core/liveUpdate.ts).
// Usage: node scripts/app-version.mjs <zip> <site-map>. The zip is already in the site folder; its SHA-256 goes in
// app-versie.json at the site root. Version from GITHUB_SHA, build time from ASCEND_BUILD_TIME, native level from
// android/native-level.txt.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { relative, join } from 'node:path';

const [zip, site] = process.argv.slice(2);
if (!zip || !site) {
  console.error('Usage: node scripts/app-version.mjs <zip> <site-folder>');
  process.exit(1);
}
const builtAt = process.env.ASCEND_BUILD_TIME;
if (!builtAt) {
  console.error('ASCEND_BUILD_TIME is missing; pass the same time as to the build.');
  process.exit(1);
}
const version = (process.env.GITHUB_SHA ?? 'lokaal').slice(0, 7);
const minNative = Number(readFileSync(new URL('../android/native-level.txt', import.meta.url), 'utf8').trim());
const sha256 = createHash('sha256').update(readFileSync(zip)).digest('hex');
const bundle = relative(site, zip).split('\\').join('/');
const out = { version, builtAt, minNative, bundle, sha256 };
writeFileSync(join(site, 'app-versie.json'), JSON.stringify(out, null, 2) + '\n');
console.log(`app-versie.json: ${version}, native ${minNative}, ${bundle}`);
