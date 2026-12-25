// Finds text a person reads in the app, by its shape: a label, or two words with a Dutch word or a capital. Used by
// conventions.mjs to count what still stands outside the catalogs in src/text/, and how much stands in them.
import ts from 'typescript';

const LABELS = new Set(['title', 'label', 'text', 'line', 'note', 'short', 'head', 'lead', 'sub', 'eyebrow', 'placeholder', 'aria-label', 'alt', 'unit', 'helper']);
const STYLE = new Set(['className', 'style', 'class', 'd', 'viewBox', 'cssText', 'transform', 'transition', 'animation', 'background', 'boxShadow', 'gridTemplateColumns', 'fontFamily']);
const WORD = /\p{L}{2,}/gu;
const CODE = /[{}<>=;[\]\\|]|var\(|\w\(|https?:|^\W*[./#@]/;
// A Tailwind class or an id: "text-xs", "min-h-[44px]", "tpl_easy_run".
const CODE_WORD = /^-?[a-z0-9]+(?:[-:_/][a-z0-9.%/]+)+$/;

const nameOf = (node) => (node.name && 'text' in node.name ? node.name.text : node.name?.getText?.());

/** Texts of a template with a sign for each value. */
const joined = (node) => (ts.isTemplateExpression(node) ? node.head.text + node.templateSpans.map((s) => `0${s.literal.text}`).join('') : node.text);

/** The shared parser leaves `parent` out; `role` needs it. */
function withParents(tree) {
  const visit = (node) =>
    ts.forEachChild(node, (child) => {
      child.parent = node;
      visit(child);
    });
  visit(tree);
}

function role(node) {
  for (let n = node; n.parent; n = n.parent) {
    const p = n.parent;
    if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isLiteralTypeNode(p) || ts.isExternalModuleReference(p) || p.kind === ts.SyntaxKind.ImportType) return 'code';
    if (ts.isCallExpression(p) && (p.expression.kind === ts.SyntaxKind.ImportKeyword || /^console\./.test(p.expression.getText()))) return 'code';
    if (ts.isBinaryExpression(p) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken].includes(p.operatorToken.kind) && n === node) return 'code';
    if (ts.isPropertyAssignment(p) && p.name === n) return 'code';
    if (ts.isJsxAttribute(p) || ts.isPropertyAssignment(p) || ts.isVariableDeclaration(p)) {
      const name = nameOf(p);
      if (STYLE.has(name) || /class|style/i.test(name ?? '')) return 'code';
      return LABELS.has(name) ? 'label' : 'plain';
    }
    if (ts.isFunctionDeclaration(p) || ts.isArrowFunction(p) || ts.isMethodDeclaration(p)) return 'plain';
  }
  return 'plain';
}

function isAppText(text, kind, dutch) {
  const words = text.match(WORD) ?? [];
  if (words.length === 0 || CODE.test(text)) return false;
  const tokens = text.trim().split(/\s+/);
  if (tokens.filter((t) => CODE_WORD.test(t)).length * 2 >= tokens.length) return false;
  if (kind === 'jsx') return true;
  if (kind === 'label') return tokens.length > 1 || /^\p{Lu}/u.test(text);
  if (words.length < 2 || tokens.length < 2) return false;
  return /^\p{Lu}/u.test(text.trim()) || words.some((w) => dutch.has(w.toLowerCase()));
}

/** Where app text stands in a source file. */
export function looseTexts(tree, dutch) {
  withParents(tree);
  const out = [];
  const visit = (node) => {
    if (ts.isJsxText(node)) {
      if (isAppText(node.text, 'jsx', dutch)) out.push(node.getStart(tree));
    } else if (ts.isStringLiteralLike(node) || ts.isTemplateExpression(node)) {
      const kind = role(node);
      if (kind !== 'code' && isAppText(joined(node), kind, dutch)) out.push(node.getStart(tree));
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return out;
}

/** The texts in a catalog: every string or template that is a value. */
export function catalogTexts(tree) {
  withParents(tree);
  let count = 0;
  const visit = (node) => {
    if ((ts.isStringLiteralLike(node) || ts.isTemplateExpression(node)) && role(node) !== 'code') count++;
    else ts.forEachChild(node, visit);
  };
  visit(tree);
  return count;
}
