// The number of an Android build, which Android compares: a lower one does not install over the app on the phone. It
// counts the hours since the start of 2026, so it keeps rising whatever happens to the run numbers of the workflow. A
// second release within the hour gets one more than the last one.
// Usage: node scripts/android-number.mjs < the names of the tags. Writes number=... to GITHUB_OUTPUT.
import { appendFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const START = Date.UTC(2026, 0, 1);
const HOUR = 3_600_000;

/** The number for a build at `now`, above every release in `tags` (`apk-123`, with or without `refs/tags/`). */
export function androidNumber(now, tags) {
  const released = tags.map((tag) => /^(?:refs\/tags\/)?apk-(\d+)$/.exec(tag)?.[1]).filter(Boolean).map(Number);
  return Math.max(Math.floor((now - START) / HOUR), ...released.map((n) => n + 1));
}

function main() {
  const tags = readFileSync(0, 'utf8').split('\n').map((line) => line.trim().split(/\s+/).at(-1));
  const number = androidNumber(Date.now(), tags);
  console.log(`Android build number ${number}.`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `number=${number}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
