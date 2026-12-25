// Dead code ceiling: runs knip and compares the number of unused exports, unused types and unused files with the
// ceiling in deadcode-ceiling.json. The ceiling may only go down: lower it in the same commit that removes code.
//   npm run deadcode            fails when a count is above its ceiling
//   npm run deadcode -- --list  prints every finding
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ceiling = JSON.parse(readFileSync(join(here, 'deadcode-ceiling.json'), 'utf8'));

let raw;
try {
  raw = execFileSync('npx', ['knip', '--reporter', 'json', '--no-exit-code'], { encoding: 'utf8', maxBuffer: 1 << 28 });
} catch (e) {
  raw = e.stdout;
}
const report = JSON.parse(raw);
const count = { exports: 0, types: 0, files: 0 };
const list = [];
for (const issue of report.issues) {
  for (const kind of Object.keys(count)) {
    const found = issue[kind] ?? [];
    count[kind] += found.length;
    for (const f of found) list.push(`${kind} ${issue.file}${f.name ? `#${f.name}` : ''}`);
  }
}
if (process.argv.includes('--list')) console.log(list.join('\n'));

let failed = false;
for (const kind of Object.keys(count)) {
  const line = `${kind}: ${count[kind]} (ceiling ${ceiling[kind]})`;
  if (count[kind] > ceiling[kind]) {
    failed = true;
    console.error(`TOO MANY ${line}`);
  } else if (count[kind] < ceiling[kind]) console.log(`${line}: lower the ceiling to ${count[kind]}`);
  else console.log(line);
}
process.exit(failed ? 1 : 0);
