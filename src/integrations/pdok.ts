// The address search of PDOK (Kadaster): every town, street, postcode and house number of the Netherlands, without a
// key. It gets what you typed, and for the name of a tapped point that point. No time limit of its own: a request stops
// with the signal of who asks.

import { roundExact } from '../engine/route/routeStart';
import { PLACE_SEARCH_MAX, hasNumber, type FoundPlace, type PlaceKind } from '../engine/route/placeSearch';
import type { RoutePoint } from '../models/route';

const PDOK_URL = 'https://api.pdok.nl/bzk/locatieserver/search/v3_1';
// Further from a street than this, its name says nothing about the point.
const STREET_WITHIN_M = 100;

/** `suggest` and not `free`: only that one understands half a word and proposes a correction. */
export function pdokSuggestUrl(term: string, limit: number = PLACE_SEARCH_MAX): string {
  const types = hasNumber(term) ? 'adres OR postcode OR weg' : 'woonplaats OR weg';
  return `${PDOK_URL}/suggest?${new URLSearchParams({ q: term.trim(), rows: String(limit), fl: 'weergavenaam,type,centroide_ll', fq: `type:(${types})` }).toString()}`;
}

export function pdokReverseUrl(point: RoutePoint): string {
  return `${PDOK_URL}/reverse?${new URLSearchParams({ lat: String(point.lat), lon: String(point.lon), type: 'weg', rows: '1', distance: String(STREET_WITHIN_M), fl: 'weergavenaam,type,centroide_ll' }).toString()}`;
}

const KINDS: Record<string, PlaceKind> = { adres: 'address', postcode: 'street', weg: 'street', woonplaats: 'place' };
const POINT = /^POINT\((-?[\d.]+) (-?[\d.]+)\)$/;

function readDoc(raw: unknown): FoundPlace | undefined {
  const d = raw as { weergavenaam?: unknown; type?: unknown; centroide_ll?: unknown } | null;
  if (typeof d?.weergavenaam !== 'string' || typeof d.type !== 'string' || typeof d.centroide_ll !== 'string') return undefined;
  const kind = KINDS[d.type];
  const at = POINT.exec(d.centroide_ll);
  const parts = d.weergavenaam.split(',').map((p) => p.trim()).filter(Boolean);
  const name = parts[0];
  if (!kind || !at || !name) return undefined;
  const point = { lat: Number(at[2]), lon: Number(at[1]) };
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lon)) return undefined;
  // A town comes as "town, municipality, province", an address as "street 1, 1234AB Town".
  const region = parts.length > 1 ? parts[parts.length - 1].replace(/^(\d{4})([A-Z]{2})\b/, '$1 $2') : undefined;
  return { name, ...roundExact(point), kind, ...(region ? { region } : {}) };
}

/** The hits, and the first correction of a typing mistake. An odd answer throws, an odd row is dropped. */
export function mapPdok(raw: unknown): { found: FoundPlace[]; correction?: string } {
  const answer = raw as { response?: { docs?: unknown }; spellcheck?: { collations?: unknown } } | null;
  const docs = answer?.response?.docs;
  if (!Array.isArray(docs)) throw new Error('pdok: unreadable answer');
  const found = docs.flatMap((d) => readDoc(d) ?? []);
  const collations = answer?.spellcheck?.collations;
  const query = Array.isArray(collations) ? (collations.find((c) => typeof c === 'object' && c !== null) as { collationQuery?: unknown } | undefined)?.collationQuery : undefined;
  return { found, ...(typeof query === 'string' && query.trim() ? { correction: query.trim() } : {}) };
}

interface PdokOptions { signal?: AbortSignal; fetchImpl?: typeof fetch }

async function ask(url: string, options: PdokOptions) {
  const response = await (options.fetchImpl ?? fetch)(url, { method: 'GET', headers: { Accept: 'application/json' }, signal: options.signal });
  if (!response.ok) throw new Error(`pdok: ${response.status}`);
  return mapPdok(await response.json());
}

/** Without a hit it asks once more with the correction, never a third time. */
export async function searchPdok(term: string, options: PdokOptions = {}): Promise<FoundPlace[]> {
  const first = await ask(pdokSuggestUrl(term), options);
  if (first.found.length > 0 || !first.correction || options.signal?.aborted) return first.found;
  return (await ask(pdokSuggestUrl(first.correction), options)).found;
}

/** The street at a point, or undefined where there is none. */
export async function streetAt(point: RoutePoint, options: PdokOptions = {}): Promise<FoundPlace | undefined> {
  return (await ask(pdokReverseUrl(point), options)).found[0];
}
