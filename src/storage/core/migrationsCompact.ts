// Backup schema 6 writes a text that proposals repeat once in `proposalTexts`, with `{ "$tekst": "t3" }` in its
// place. The table is in the file and not in the code, so that a text the app words differently later never changes
// the history in an old backup. Reading puts every text back, which gives exactly the data the file was made from. A
// file of schema 5 or older has no references and passes unchanged.

import { isRecord } from '../../utils/guards';

// Only these fields become a reference; ids, dates and numbers never do.
const TEXT_KEYS = new Set(['issue', 'consequences', 'explanation', 'reason', 'label']);
// A list of texts: each part on its own.
const TEXT_LIST_KEYS = new Set(['generatedBy']);
// In characters. A shorter text is about as long as its reference.
const MIN_LENGTH = 24;
const REF = '$tekst';

export interface PackedProposals {
  proposals: unknown[];
  // From key to text, in the order in which the texts first occur. Empty when nothing repeats.
  texts: Record<string, string>;
}

function eachText(value: unknown, visit: (text: string) => string): unknown {
  if (Array.isArray(value)) return value.map((v) => eachText(v, visit));
  if (!isRecord(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    if (TEXT_KEYS.has(key) && typeof v === 'string') out[key] = visit(v);
    else if (TEXT_LIST_KEYS.has(key) && Array.isArray(v)) out[key] = v.map((s) => (typeof s === 'string' ? visit(s) : s));
    else out[key] = eachText(v, visit);
  }
  return out;
}

// Packs texts that occur at least twice and are long enough. Does not change the list it gets.
export function packProposalTexts(proposals: readonly unknown[]): PackedProposals {
  const count = new Map<string, number>();
  for (const p of proposals) eachText(p, (t) => {
    if (t.length >= MIN_LENGTH) count.set(t, (count.get(t) ?? 0) + 1);
    return t;
  });
  const keyOf = new Map<string, string>();
  const texts: Record<string, string> = {};
  const packed = proposals.map((p) => eachText(p, (t) => {
    if ((count.get(t) ?? 0) < 2) return t;
    let key = keyOf.get(t);
    if (!key) {
      key = `t${keyOf.size + 1}`;
      keyOf.set(t, key);
      texts[key] = t;
    }
    return { [REF]: key } as unknown as string;
  }));
  return { proposals: packed, texts };
}

function refKey(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  const keys = Object.keys(value);
  return keys.length === 1 && keys[0] === REF && typeof value[REF] === 'string' ? value[REF] : undefined;
}

function resolve(value: unknown, texts: Record<string, string>): unknown {
  const key = refKey(value);
  if (key === undefined) return value;
  // A key that is not in the table, from a damaged file: the text is lost, but the proposal stays readable with an
  // empty one. The proposal was read, so it does not count as skipped.
  return Object.prototype.hasOwnProperty.call(texts, key) && typeof texts[key] === 'string' ? texts[key] : '';
}

// Only under the fields that packProposalTexts packs is an object with just `$tekst` a reference; elsewhere
// everything stays as it is.
function unpackValue(value: unknown, texts: Record<string, string>): unknown {
  if (Array.isArray(value)) return value.map((v) => unpackValue(v, texts));
  if (!isRecord(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    if (TEXT_KEYS.has(key)) out[key] = resolve(v, texts);
    else if (TEXT_LIST_KEYS.has(key) && Array.isArray(v)) out[key] = v.map((s) => resolve(s, texts));
    else out[key] = unpackValue(v, texts);
  }
  return out;
}

// Reads the form of schema 6 and gives the form the app stores. Never throws; a payload without references comes back
// unchanged.
export function unpackProposalTexts(payload: Record<string, unknown>): Record<string, unknown> {
  if (!('proposalTexts' in payload) && !Array.isArray(payload.planChangeProposals)) return payload;
  const { proposalTexts, ...rest } = payload;
  const texts: Record<string, string> = {};
  if (isRecord(proposalTexts)) {
    for (const [k, v] of Object.entries(proposalTexts)) if (typeof v === 'string') texts[k] = v;
  }
  if (Array.isArray(rest.planChangeProposals)) rest.planChangeProposals = rest.planChangeProposals.map((p) => unpackValue(p, texts));
  return rest;
}
