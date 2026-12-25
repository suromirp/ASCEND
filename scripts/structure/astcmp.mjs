// Proves that a commit changed only comments, names or places: every changed code file must have the same syntax tree
// and the same lint and type directives before and after. CSS and YAML are compared without their comments; every
// other changed file except .md is reported as not proven.
//   node scripts/structure/astcmp.mjs <before> [<after>] [--names <file>]   branch names or hashes, after is HEAD
// --names holds one "oldName newName" per line. Exit 1 on anything different or not proven, or nothing compared.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';
import { comments, isScript, parse } from './comments.mjs';
import { nameIsStored } from './conventions.mjs';

const K = ts.SyntaxKind;
const isCode = (path) => isScript(path) || /\.(?:css|ya?ml)$/.test(path);
const withoutExtension = (path) => path.replace(/\.(?:tsx?|mjs|js)$/, '');

// What a comment tells a tool. The reason behind it may be reworded, the instruction may not.
const DIRECTIVE = /(?:ox|es)lint-(?:disable|enable)[\w-]*[^*\n]*|@ts-(?:expect-error|ignore|nocheck|check)\b|@vite-ignore\b|[@#]__[A-Z_]+__|(?:v8|c8|istanbul|node:coverage) (?:ignore|disable|enable)[^*\n]*|@vitest-environment[^*\n]*|@jsx\w*[^*\n]*|<reference[^\n]*/g;

/** The instructions in one comment, each with the kind of comment and whether it stands where the tool looks for it. */
function directivesIn(comment) {
  const kind = comment.match(/^\/(?:\/\/?|\*)/)[0];
  return [...comment.matchAll(DIRECTIVE)].map((m) => {
    const text = m[0].split(/\s--\s/)[0].replace(/\s+/g, ' ').trim();
    const line = comment.slice(comment.lastIndexOf('\n', m.index) + 1, m.index);
    // Lint reads the start of a comment, TypeScript the start of its last line.
    const read = text.startsWith('@ts-') ? !comment.slice(m.index).includes('\n') && /^[/*\s]*$/.test(line) : !/^(?:ox|es)lint/.test(text) || /^[/*\s]*$/.test(comment.slice(0, m.index));
    return { text, label: `${text} (${kind}${read ? '' : ', not read'})` };
  });
}

/** The text React renders for a piece of JSX text: line ends with the spaces around them fall away. */
function jsxText(text) {
  const lines = text.split('\n');
  return lines
    .map((l, i) => (i > 0 ? l.replace(/^[ \t\r]+/, '') : l))
    .map((l, i) => (i < lines.length - 1 ? l.replace(/[ \t\r]+$/, '') : l))
    .filter((l) => l !== '')
    .join(' ');
}

/** A name in the place of a property: a rename may leave it (a stored key) or take it along. */
function isKey(node, parent) {
  if (!parent || parent.name !== node) return parent?.propertyName === node && ts.isBindingElement(parent);
  return ts.isPropertyAssignment(parent) || ts.isPropertySignature(parent) || ts.isPropertyDeclaration(parent) || ts.isPropertyAccessExpression(parent) || ts.isMethodSignature(parent) || ts.isMethodDeclaration(parent) || ts.isJsxAttribute(parent);
}

/**
 * The syntax tree as a flat list of { text, at, or }. Every node opens and closes with a mark of its kind, so that two
 * files with the same tokens but another structure (a line break after `return`) differ. `or` is the second text a
 * renamed key may have, `was` the name before a rename, `target` the file a relative path points at.
 */
function tokens(path, text, tree, names) {
  const out = [];
  const push = (value, at, more) => out.push({ text: value, at, ...more });
  const mark = (value, at) => push(value, at, { mark: true });
  const variable = (name, at, tag) => push(names.get(name) ?? name, at, { was: name, tag });
  const key = (name, at) => push(name, at, { key: true, or: names.get(name) });
  const visit = (node, parent) => {
    if (node.kind >= K.FirstJSDocNode && node.kind <= K.LastJSDocNode) return;
    if (ts.isJsxExpression(node) && !node.expression) return;
    if (node.kind === K.JsxText) {
      const shown = jsxText(node.text);
      if (shown === '') return;
      if (out.at(-1)?.jsx) out.at(-1).text += shown;
      else out.push({ text: shown, at: node.pos, jsx: true });
      return;
    }
    const at = node.kind === K.EndOfFileToken ? node.end : node.getStart(tree);
    // { stand } and { stand: stand } are the same, so a rename that keeps the key can be followed.
    if (ts.isShorthandPropertyAssignment(node) && !node.objectAssignmentInitializer) {
      mark('PropertyAssignment', at);
      key(node.name.text, at);
      push(':', at);
      variable(node.name.text, at);
      return mark('end', at);
    }
    if (node.kind === K.Identifier) return isKey(node, parent) ? key(node.text, at) : variable(node.text, at, parent?.tagName === node);
    const children = node.getChildren(tree);
    const list = node.kind === K.SyntaxList;
    if (children.length > 0 && !list) mark(K[node.kind], at);
    if (ts.isBindingElement(node) && !node.propertyName && !node.dotDotDotToken && ts.isIdentifier(node.name) && parent?.kind === K.ObjectBindingPattern) {
      key(node.name.text, at);
      push(':', at);
    }
    if (children.length > 0) {
      // The children of a list belong to the node that holds the list.
      for (const child of children) visit(child, list ? parent : node);
      if (!list) mark('end', at);
      return;
    }
    const value = node.getText(tree);
    if (value === '') return;
    push(value, at, ts.isStringLiteralLike(node) && /^\.{1,2}\//.test(node.text) ? { target: posix.join(posix.dirname(path), node.text) } : {});
  };
  const first = text.match(/^#!.*/);
  if (first) push(first[0], -1);
  visit(tree, undefined);
  return out;
}

/** The tokens that start on the line a directive works on, as "first to last". */
function reach(directive, comment, text, tree, list) {
  const lineOf = (at) => tree.getLineAndCharacterOfPosition(at).line;
  let line = lineOf(comment.end) + 1;
  if (/-disable-line/.test(directive)) line = lineOf(comment.start);
  else if (/^@ts-(?:expect-error|ignore)/.test(directive)) {
    // TypeScript passes over empty lines and line comments.
    const rows = text.split('\n');
    while (line < rows.length && /^\s*(?:\/\/.*)?$/.test(rows[line])) line++;
  } else if (!/-disable-next-line/.test(directive)) return '';
  const on = list.flatMap((t, i) => (t.at >= 0 && lineOf(t.at) === line ? [i] : []));
  return on.length ? `, on tokens ${on[0]} to ${on.at(-1)}` : ', on no code';
}

function script(path, text, names) {
  const tree = parse(path, text);
  const list = tokens(path, text, tree, names);
  const code = list.filter((t) => !t.mark);
  // A directive works on the code below it, so its place between the tokens counts too.
  const directives = comments(path, text, tree).flatMap((c) =>
    directivesIn(text.slice(c.start, c.end)).map((d) => `${d.label} before token ${code.filter((t) => t.at < c.start).length}${reach(d.text, c, text, tree, code)}`),
  );
  return { list, directives, broken: tree.parseDiagnostics.length > 0 };
}

/** CSS with every run of spaces as one, strings untouched. A comment that alone keeps two words apart leaves a mark. */
function bareCss(text) {
  let out = '';
  let from = 0;
  const add = (part) => {
    for (const m of part.matchAll(/"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'|url\((?!\s*["'])[^)]*\)|\\[\s\S]|\s+|[\s\S]/gi)) {
      if (/\S/.test(m[0])) out += m[0];
      else if (!out.endsWith(' ')) out += ' ';
    }
  };
  for (const c of comments('a.css', text)) {
    add(text.slice(from, c.start));
    if (/[^\s{};]$/.test(out) && /[^\s{};]/.test(text[c.end] ?? ' ')) out += '/**/';
    from = c.end;
  }
  add(text.slice(from));
  return out.trim();
}

/** One line of YAML up to its comment, and the quote that is still open at its end. */
function yamlLine(line, open) {
  let quote = open;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (quote === '"' && c === '\\') i++;
      else if (c === quote && quote === "'" && line[i + 1] === "'") i++;
      else if (c === quote) quote = '';
    } else if (/["']/.test(c) && /^$|[\s[{,:]/.test(line[i - 1] ?? '')) quote = c;
    else if (c === '#' && /^$|\s/.test(line[i - 1] ?? '')) return { shown: line.slice(0, i).trimEnd(), quote };
  }
  return { shown: quote ? line : line.trimEnd(), quote };
}

/** YAML without comments. Blocks (`|` and `>`, so shell lines too) and strings over several lines stay as they are. */
function bareYaml(text) {
  const out = [];
  let quote = '';
  let empty = 0;
  let block;
  const close = () => {
    if (!block.keep) while (out.at(-1).trim() === '') out.pop();
    block = undefined;
  };
  for (const line of text.split('\n')) {
    if (block) {
      if (line.trim() === '' || line.search(/\S/) > block.indent) {
        out.push(line);
        continue;
      }
      close();
    }
    if (!quote && line.trim() === '') {
      empty++;
      continue;
    }
    const inside = quote !== '';
    const read = yamlLine(line, quote);
    quote = read.quote;
    if (!inside && read.shown === '') continue;
    // An empty line only counts inside a value that runs over several lines.
    if (!inside && !/^\s*(?:-(?:\s|$)|---|[^\s].*:(?:\s|$)|[\]}])/.test(read.shown)) out.push(...Array(empty).fill(''));
    empty = 0;
    out.push(read.shown);
    const head = quote ? null : read.shown.match(/^(\s*(?:[-?] +)*)(---\s+|.*?:\s+)?(?:[&!]\S+\s+)*[|>]([-+\d]*)$/);
    if (head) {
      const [, start, key, chomp] = head;
      const indent = key === undefined ? start.trimEnd().length - 1 : key.startsWith('---') ? -1 : start.length;
      block = { indent, keep: chomp.includes('+') };
    }
  }
  if (block) close();
  if (!text.endsWith('\n')) out.push('no line end');
  return out.join('\n');
}

/** The names that would fall together: two different names in one file that get the same new one. */
function clash(uses) {
  const old = new Map();
  for (const [was, now] of uses) {
    if (old.has(now) && old.get(now) !== was) return `rename to "${now}": the file already uses that name (${old.get(now)} and ${was})`;
    old.set(now, was);
  }
  return undefined;
}

/** The code around token i; at a difference in structure the kind of node goes in front. */
function around(list, i) {
  const code = (part) => part.filter((t) => !t.mark).map((t) => t.text);
  const kind = list[i]?.mark ? `[${list[i].text}] ` : '';
  return kind + [...code(list.slice(0, i)).slice(-3), ...code(list.slice(i)).slice(0, 4)].join(' ').slice(0, 110);
}

/**
 * Compares two versions of one file. `difference` is undefined when they are the same; `keys` holds the property names
 * that were renamed, because a key may be stored.
 */
export function compare(before, after, { names = new Map(), moved = (path) => path } = {}) {
  if (!isScript(before.path)) {
    const [a, b] = [before, after].map((f) => (f.path.endsWith('.css') ? bareCss(f.text) : bareYaml(f.text)));
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    const cut = (s) => JSON.stringify(s.slice(Math.max(0, i - 30), i + 40));
    return { difference: a === b ? undefined : `${cut(a)}  =>  ${cut(b)}`, keys: [] };
  }
  const a = script(before.path, before.text, names);
  const b = script(after.path, after.text, new Map());
  const keys = [];
  if (a.broken || b.broken) return { difference: `does not parse ${a.broken ? 'before' : 'after'} the change`, keys };
  const variables = [];
  const properties = [];
  for (let i = 0; i < Math.max(a.list.length, b.list.length); i++) {
    const [x, y] = [a.list[i], b.list[i]];
    const followed = x?.target !== undefined && moved(x.target) === y?.target && (before.path !== after.path || y.target !== x.target) && x.text[0] === y.text[0];
    const equal = x !== undefined && x.text === y?.text && x.mark === y.mark && (x.target === undefined || moved(x.target) === y.target);
    const other = x?.or !== undefined && x.or === y?.text;
    if (!equal && !followed && !other) return { difference: `${around(a.list, i)}  =>  ${around(b.list, i)}`, keys };
    // React reads <Rain /> as a component and <rain /> as an HTML element.
    if (x.tag && /^[a-z]/.test(x.was) !== /^[a-z]/.test(y.text)) return { difference: `<${x.was}>  =>  <${y.text}>`, keys };
    if (x.was) variables.push([x.was, y.text]);
    if (x.key) properties.push([x.text, y.text]);
    if (other && !equal) keys.push(`${x.text} to ${y.text}`);
  }
  const taken = clash(variables) ?? clash(properties);
  if (taken) return { difference: taken, keys };
  const gone = a.directives.filter((d) => !b.directives.includes(d));
  const added = b.directives.filter((d) => !a.directives.includes(d));
  const same = a.directives.join('\n') === b.directives.join('\n');
  return { difference: same ? undefined : `directives: gone [${gone.join('; ')}], new [${added.join('; ')}], ${a.directives.length} before, ${b.directives.length} after`, keys };
}

export function readNames(text) {
  const rows = text.split('\n').map((l) => l.trim()).filter((l) => l !== '' && !l.startsWith('#'));
  const names = new Map();
  for (const row of rows) {
    const pair = row.split(/\s+/);
    if (pair.length !== 2) throw new Error(`Not "oldName newName": ${row}`);
    if (names.has(pair[0])) throw new Error(`"${pair[0]}" is on the list twice.`);
    names.set(...pair);
  }
  return names;
}

const endOf = (path) => posix.basename(path).replace(/^\.?[^.]*/, '');

/** Why a changed file cannot be proven the same, or undefined when it can be compared. */
function unproven({ status, from, to, modes }) {
  if (status === 'A') return 'added';
  if (status === 'D') return 'deleted';
  if (modes[0] !== modes[1]) return `its mode went from ${modes.join(' to ')}`;
  if (!isCode(from) || !isCode(to)) return 'this kind of file is not compared';
  if (from === to) return undefined;
  // For these files the name itself does something: a test, a workflow, an address on the site, a stored id.
  const byName = endOf(from) !== endOf(to) || [from, to].some((p) => /^(?:public|\.github|\.claude)\//.test(p) || nameIsStored(p));
  return byName ? `renamed from ${from}, and its name has a meaning` : undefined;
}

export function run(root, args, print = console) {
  const git = (a, input) => execFileSync('git', a, { cwd: root, input, maxBuffer: 1 << 30, stdio: ['pipe', 'pipe', 'ignore'] });
  const at = args.indexOf('--names');
  const names = at < 0 ? new Map() : readNames(readFileSync(args[at + 1], 'utf8'));
  const refs = at < 0 ? args : args.filter((_, i) => i !== at && i !== at + 1);
  if (refs.length < 1 || refs.length > 2 || refs.some((r) => r.startsWith('-'))) {
    print.error('Usage: node scripts/structure/astcmp.mjs <before> [<after>] [--names <file>]');
    return 1;
  }
  const commits = [];
  for (const ref of [refs[0], refs[1] ?? 'HEAD']) {
    let hash;
    for (const name of [ref, `origin/${ref}`]) {
      try {
        hash ??= git(['rev-parse', '--verify', '--quiet', '--end-of-options', `${name}^{commit}`]).toString().trim();
      } catch {
        // Not under this name; the next one is tried.
      }
    }
    if (!hash) {
      print.error(`No branch or commit "${ref}" here. Fetch it first.`);
      return 1;
    }
    commits.push(hash);
  }
  const [a, b] = commits;
  // A local branch goes before the one on origin and can be behind it, so the hashes are shown.
  print.log(`Comparing ${a.slice(0, 10)} with ${b.slice(0, 10)}.`);
  if (refs.length === 1 && git(['status', '--porcelain']).length > 0) {
    print.error('There is work that is not committed, and it would not be compared. Commit it first, or name both commits.');
    return 1;
  }
  const rows = git(['diff', '--raw', '--no-abbrev', '-z', '-M30%', '-l0', a, b]).toString().split('\0');
  const pairs = [];
  const loose = [];
  let texts = 0;
  for (let i = 0; i < rows.length - 1; ) {
    const [oldMode, mode, , , [status]] = rows[i++].slice(1).split(' ');
    const from = rows[i++];
    const to = status === 'R' ? rows[i++] : from;
    const reason = unproven({ status, from, to, modes: [oldMode, mode] });
    if (from.endsWith('.md') && to.endsWith('.md')) {
      texts++;
      if (status === 'D') print.warn(`DELETED  ${from}`);
    }
    else if (reason) loose.push(`${to}: ${reason}`);
    else pairs.push([from, to]);
  }
  // An import may name the file with or without its extension.
  const places = new Map(pairs.filter(([x, y]) => x !== y).flatMap(([x, y]) => [[x, y], [withoutExtension(x), withoutExtension(y)]]));
  const moved = (path) => {
    const [file, query] = path.split('?');
    return `${places.get(file) ?? file}${query === undefined ? '' : `?${query}`}`;
  };

  const blob = pairs.length ? git(['cat-file', '--batch'], pairs.map(([x, y]) => `${a}:${x}\n${b}:${y}\n`).join('')) : Buffer.alloc(0);
  let pos = 0;
  const next = () => {
    const line = blob.indexOf(10, pos);
    const size = Number(blob.subarray(pos, line).toString().split(' ').at(-1));
    pos = line + size + 2;
    return blob.subarray(line + 1, line + 1 + size).toString();
  };
  let same = 0;
  for (const [x, y] of pairs) {
    const { difference, keys } = compare({ path: x, text: next() }, { path: y, text: next() }, { names, moved });
    for (const key of new Set(keys)) print.warn(`KEY RENAMED  ${y}: ${key}. Is it stored?`);
    if (difference === undefined) same++;
    else print.error(`DIFFERENT  ${y}: ${difference}`);
  }
  for (const line of loose) print.error(`NOT PROVEN  ${line}`);
  print.log(`${pairs.length} files compared, ${same} the same, ${pairs.length - same} different, ${loose.length} not proven, ${texts} text file${texts === 1 ? '' : 's'} (.md) left out.`);
  if (pairs.length === 0) print.error(`Nothing was compared between ${refs[0]} and ${refs[1] ?? 'HEAD'}: this proves nothing.`);
  return pairs.length > 0 && same === pairs.length && loose.length === 0 ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(run(join(dirname(fileURLToPath(import.meta.url)), '..', '..'), process.argv.slice(2)));
}
