// Pointers from this repository to suromirp/ascend-admin: every decision or report a file here names exists there.
// Usage: node scripts/knowledge-index/pointers.mjs --admin <folder> (exit 0 all exist, 1 not). It cannot run in the
// checks here, because that repository is private; its own workflow runs it on every change and every morning.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './build.mjs';

// Tests of the scripts hold made-up names.
const MADE_UP = /^scripts\/.*\.test\.mjs$/;
const TEXT = /\.(?:tsx?|m?js|json|md|ya?ml|py|css|html|gradle|java|txt|sh)$/;
const PATH = /ascend-admin\/((?:docs|background|coordinator|plans|costs|backups|tools|archive)\/[^`'"\n\\()<>*]*?\.(?:md|txt|json|mjs|py))/g;
const DECISION = /(?<![\w-])\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.md/g;

const names = (folder) => new Set(readdirSync(folder, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && !/[\\/]\.git(?:[\\/]|$)/.test(e.parentPath)).map((e) => e.name));

/** The pointers in a text that lead nowhere; `known` holds the file names of the private repository. */
export function brokenPointers(text, admin, known = names(admin)) {
  const paths = [...text.matchAll(PATH)].map((m) => m[1]);
  const wrong = paths.filter((p) => !p.includes('YYYY') && !existsSync(join(admin, p)));
  const inPaths = new Set(paths.map((p) => basename(p)));
  for (const [name] of text.matchAll(DECISION)) if (!inPaths.has(name) && !known.has(name)) wrong.push(name);
  return [...new Set(wrong)].sort();
}

/** Every broken pointer of a repository as "file: pointer". */
export function check(admin, root = ROOT) {
  const known = names(admin);
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 }).split('\0');
  return files
    .filter((f) => TEXT.test(f) && !MADE_UP.test(f) && existsSync(join(root, f)) && statSync(join(root, f)).isFile())
    .flatMap((f) => brokenPointers(readFileSync(join(root, f), 'utf8'), admin, known).map((p) => `${f}: ${p}`));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const at = process.argv.indexOf('--admin');
  const errors = check(at < 0 ? join(ROOT, '..', 'ascend-admin') : resolve(process.argv[at + 1]));
  for (const e of errors) console.error(`Points to nothing in ascend-admin: ${e}`);
  if (!errors.length) console.log('Every pointer to ascend-admin leads to a file.');
  process.exit(errors.length ? 1 : 0);
}
