// Finds the comments of a source file. TypeScript and JavaScript go through the TypeScript parser, because // and /*
// also occur in strings, URLs, regular expressions and JSX text. CSS and YAML have a small reader of their own.
// Used by conventions.mjs and astcmp.mjs.
import ts from 'typescript';

export const isScript = (path) => /\.(tsx?|mjs|js)$/.test(path);

export function parse(path, text) {
  const kind = /\.tsx$/.test(path) ? ts.ScriptKind.TSX : /\.ts$/.test(path) ? ts.ScriptKind.TS : ts.ScriptKind.JS;
  return ts.createSourceFile(path, text, ts.ScriptTarget.Latest, false, kind);
}

const HOLDS_TEXT = new Set([
  ts.SyntaxKind.StringLiteral,
  ts.SyntaxKind.NoSubstitutionTemplateLiteral,
  ts.SyntaxKind.TemplateHead,
  ts.SyntaxKind.TemplateMiddle,
  ts.SyntaxKind.TemplateTail,
  ts.SyntaxKind.RegularExpressionLiteral,
  ts.SyntaxKind.JsxText,
]);

function scriptComments(text, source) {
  const literals = [];
  const visit = (node) => {
    if (HOLDS_TEXT.has(node.kind)) literals.push([node.kind === ts.SyntaxKind.JsxText ? node.pos : node.getStart(source), node.end]);
    else ts.forEachChild(node, visit);
  };
  ts.forEachChild(source, visit);
  literals.sort((a, b) => a[0] - b[0]);
  const found = [];
  let next = 0;
  const mark = /\/[/*]/g;
  for (let m; (m = mark.exec(text)); ) {
    while (next < literals.length && literals[next][1] <= m.index) next++;
    if (next < literals.length && literals[next][0] <= m.index) {
      mark.lastIndex = literals[next][1];
      continue;
    }
    const line = m[0] === '//';
    const stop = line ? text.indexOf('\n', m.index) : text.indexOf('*/', m.index + 2) + 2;
    const end = stop < (line ? 0 : 2) ? text.length : stop;
    found.push({ start: m.index, end, line });
    mark.lastIndex = end;
  }
  return found;
}

function cssComments(text) {
  const found = [];
  const token = /\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'|url\((?!\s*["'])[^)]*\)|\\[\s\S]/gi;
  for (const m of text.matchAll(token)) if (m[0].startsWith('/*')) found.push({ start: m.index, end: m.index + m[0].length, line: false });
  return found;
}

// A # opens a comment at the start of a line or after a space, outside quotes. The shell lines under `run: |` follow
// the same rule, so their comments count too.
function yamlComments(text) {
  const found = [];
  let start = 0;
  for (const row of text.split('\n')) {
    const m = row.match(/^(?:[^#"']|"(?:\\.|[^"\\])*"|'[^']*'|["'](?!.*["'])|(?<=\S)#)*?(?<!\S)#/);
    if (m) found.push({ start: start + m[0].length - 1, end: start + row.length, line: true });
    start += row.length + 1;
  }
  return found;
}

/** Every comment in the file: where it starts and ends, and whether it is a line comment. */
export function comments(path, text, source) {
  if (isScript(path)) return scriptComments(text, source ?? parse(path, text));
  if (path.endsWith('.css')) return cssComments(text);
  return yamlComments(text);
}

/** Comments as a reader sees them: line comments on lines below each other are one block. */
export function blocks(path, text, source) {
  const out = [];
  for (const c of comments(path, text, source)) {
    const before = text.slice(text.lastIndexOf('\n', c.start - 1) + 1, c.start);
    const alone = before.trim() === '';
    const last = out.at(-1);
    if (last?.line && last.alone && c.line && alone && /^\n[ \t]*$/.test(text.slice(last.end, c.start))) last.end = c.end;
    else out.push({ ...c, alone });
  }
  return out.map((b) => ({ start: b.start, end: b.end, text: text.slice(b.start, b.end) }));
}
