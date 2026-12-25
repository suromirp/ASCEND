// Moves source files into domain folders: git mv of each file with its test and snapshot, rewrites the
// relative imports in src/, and updates path mentions. Usage: node scripts/structure/move.mjs [--dry-run] <list-file>,
// with one "old/path new/path" per line. String literals that only name a file are reported, never changed.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, posix, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

// Only these folders: other documents keep the path they were written with.
const TEXT_DIRS = ['docs/work-briefs', 'docs/architecture', 'scripts', '.claude', 'public', '.github'];
const TEXT_FILES = ['.oxlintrc.json', 'knip.json', 'vite.config.ts', 'vitest.config.ts'];
const SKIP = new Set(['node_modules', 'worktrees', '.git']);
const isCode = (p) => /\.(ts|tsx)$/.test(p);

function walk(root, dir) {
  if (!existsSync(join(root, dir))) return [];
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
    if (SKIP.has(e.name)) return [];
    const path = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(root, path) : [path];
  });
}

// The list plus the test and snapshot that travel with each source file.
export function withCompanions(root, pairs) {
  const all = new Map();
  for (const [from, to] of pairs) {
    all.set(from, to);
    const ext = from.match(/\.(ts|tsx)$/)?.[0];
    if (!ext || /\.test\.tsx?$/.test(from)) continue;
    for (const testExt of ['.test.ts', '.test.tsx']) {
      const test = from.slice(0, -ext.length) + testExt;
      if (!existsSync(join(root, test))) continue;
      const moved = to.slice(0, -ext.length) + testExt;
      all.set(test, moved);
      const snap = (p) => `${posix.dirname(p)}/__snapshots__/${posix.basename(p)}.snap`;
      if (existsSync(join(root, snap(test)))) all.set(snap(test), snap(moved));
    }
  }
  return all;
}

const isFile = (root, path) => !path.startsWith('..') && existsSync(join(root, path)) && statSync(join(root, path)).isFile();

function resolveSpec(root, from, spec) {
  const base = posix.join(posix.dirname(from), spec);
  for (const [path, how] of [[base, 'exact'], [`${base}.ts`, 'bare'], [`${base}.tsx`, 'bare'], [`${base}/index.ts`, 'index'], [`${base}/index.tsx`, 'index']]) {
    if (isFile(root, path)) return { path, how };
  }
  return undefined;
}

const relative = (from, path) => {
  const rel = posix.relative(posix.dirname(from), path) || '.';
  return rel.startsWith('.') ? rel : `./${rel}`;
};

function newSpec(from, target, how) {
  const path = how === 'exact' ? target : target.replace(/\.tsx?$/, '');
  return relative(from, how === 'index' ? posix.dirname(path) : path);
}

const callName = (node) => (ts.isCallExpression(node.parent) && node.parent.arguments.includes(node) ? node.parent.expression.getText() : '');
const isGlob = (node) => callName(node) === 'import.meta.glob' || (ts.isArrayLiteralExpression(node.parent) && callName(node.parent) === 'import.meta.glob');
const isModuleSpecifier = (node) =>
  ts.isImportDeclaration(node.parent) ||
  ts.isExportDeclaration(node.parent) ||
  (ts.isLiteralTypeNode(node.parent) && ts.isImportTypeNode(node.parent.parent)) ||
  /^(import|vi\.(mock|doMock|unmock|importActual|importMock))$/.test(callName(node));

// The fixed directory in front of the first wildcard moves with the file; a glob that would lose or gain a
// moved file (a scan test over './*.ts') is reported, because only a person knows what it should cover.
function newGlob(moves, oldPath, newPath, pattern, warnings) {
  const not = pattern.startsWith('!') ? '!' : '';
  const body = pattern.slice(not.length);
  const cut = body.lastIndexOf('/', body.search(/[*{?]/));
  const dir = posix.join(posix.dirname(oldPath), body.slice(0, cut));
  const next = not + relative(newPath, dir) + body.slice(cut);
  const matcher = (from, glob) => (path) => posix.matchesGlob(path, posix.join(posix.dirname(from), glob));
  const before = matcher(oldPath, body);
  const after = matcher(newPath, next.slice(not.length));
  for (const [from, to] of moves) {
    if (before(from) !== after(to)) warnings.add(`${newPath}: import.meta.glob '${pattern}' ${before(from) ? 'loses' : 'gains'} ${to}`);
  }
  return next;
}

// Every relative module path in a file: imports, re-exports, import types, import(), vi.mock, ?raw and globs.
export function rewriteImports(root, moves, oldPath, text, warnings = new Set()) {
  const newPath = moves.get(oldPath) ?? oldPath;
  const source = ts.createSourceFile(oldPath, text, ts.ScriptTarget.Latest, true, oldPath.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const edits = [];
  const edit = (node, value) => value !== node.text && edits.push([node.getStart(source) + 1, node.getEnd() - 1, value]);
  const visit = (node) => {
    if (ts.isStringLiteral(node) && /^!?\.\.?(\/|$)/.test(node.text)) {
      if (isGlob(node)) edit(node, newGlob(moves, oldPath, newPath, node.text, warnings));
      else {
        const [spec, query] = node.text.split(/(?=\?)/);
        const hit = resolveSpec(root, oldPath, spec);
        if (!hit && isModuleSpecifier(node)) throw new Error(`${oldPath}: cannot resolve '${node.text}'`);
        const target = hit && (moves.get(hit.path) ?? hit.path);
        if (hit && (target !== hit.path || newPath !== oldPath)) edit(node, newSpec(newPath, target, hit.how) + (query ?? ''));
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return edits.sort((a, b) => b[0] - a[0]).reduce((out, [start, end, value]) => out.slice(0, start) + value + out.slice(end), text);
}

// "engine/x.ts" and "src/engine/x.ts" both become the new path.
export function renameMentions(moves, text) {
  let out = text;
  for (const [from, to] of moves) {
    const short = from.replace(/^src\//, '').replace(/[.]/g, '\\.');
    out = out.replace(new RegExp(`(?<![A-Za-z0-9_-])${short}(?![A-Za-z0-9_])`, 'g'), to.replace(/^src\//, ''));
  }
  return out;
}

// In source code only comments are renamed: a literal such as generatedBy is stored data.
export function renameInComments(moves, path, text) {
  const ranges = [];
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const visit = (node) => {
    for (const r of [...(ts.getLeadingCommentRanges(text, node.getFullStart()) ?? []), ...(ts.getTrailingCommentRanges(text, node.getEnd()) ?? [])]) {
      ranges.push([r.pos, r.end]);
    }
    node.getChildren(source).forEach(visit);
  };
  visit(source);
  const unique = [...new Map(ranges.map((r) => [r[0], r])).values()].sort((a, b) => b[0] - a[0]);
  return unique.reduce((out, [start, end]) => out.slice(0, start) + renameMentions(moves, out.slice(start, end)) + out.slice(end), text);
}

export function move(root, pairs, { dryRun = false } = {}) {
  const moves = withCompanions(root, pairs);
  for (const [from, to] of moves) {
    if (!existsSync(join(root, from))) throw new Error(`missing: ${from}`);
    if (existsSync(join(root, to))) throw new Error(`already there: ${to}`);
  }
  // Everything is computed before anything is touched, so an error leaves the tree as it was.
  const changes = new Map();
  const warnings = new Set();
  for (const path of walk(root, 'src').filter(isCode)) {
    const text = readFileSync(join(root, path), 'utf8');
    const next = renameInComments(moves, path, rewriteImports(root, moves, path, text, warnings));
    if (next !== text) changes.set(path, next);
  }
  for (const path of [...TEXT_DIRS.flatMap((d) => walk(root, d)), ...TEXT_FILES.filter((f) => existsSync(join(root, f)))]) {
    if (!/\.(md|mjs|js|ts|json|sh|py|ya?ml|txt)$/.test(path) || basename(path) === 'move.test.mjs') continue;
    const text = readFileSync(join(root, path), 'utf8');
    const next = renameMentions(moves, text);
    if (next !== text) changes.set(path, next);
  }
  const written = [...changes].map(([path, text]) => [moves.get(path) ?? path, text]);
  if (!dryRun) {
    for (const [from, to] of moves) {
      mkdirSync(dirname(join(root, to)), { recursive: true });
      execFileSync('git', ['mv', from, to], { cwd: root });
    }
    for (const [path, text] of written) writeFileSync(join(root, path), text);
  }
  const leftovers = walk(root, 'src').filter(isCode).flatMap((path) => {
    const lines = (changes.get(path) ?? readFileSync(join(root, path), 'utf8')).split('\n');
    return lines.flatMap((line, i) => (renameMentions(moves, line) !== line ? [`${path}:${i + 1}: ${line.trim()}`] : []));
  });
  return { moves, changed: written.map(([path]) => path), leftovers, warnings: [...warnings] };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const pairs = readFileSync(args.find((a) => a !== '--dry-run'), 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => l.split(/\s+/));
  const { moves, changed, leftovers, warnings } = move(process.cwd(), pairs, { dryRun });
  console.log(`${dryRun ? 'would move' : 'moved'} ${moves.size}, rewrite ${changed.length}`);
  if (dryRun) console.log([...[...moves].map(([a, b]) => `${a} -> ${b}`), ...changed.map((p) => `edit ${p}`)].join('\n'));
  if (warnings.length) console.log(`WARNING, a glob no longer matches the same files:\n${warnings.join('\n')}`);
  if (leftovers.length) console.log(`check by hand, still naming an old path:\n${leftovers.join('\n')}`);
}
