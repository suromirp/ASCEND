// The map around a place, kept on the phone: the pieces of OpenFreeMap (OpenStreetMap, ODbL) in the Cache of the browser,
// with the style, letters and signs they need. A map asks here first and then the network. Without a kept map nothing
// changes for anyone. The list of kept maps stands in the same Cache, so the two live and go together.

import type { RoutePoint } from '../models/route';
import { areaAt, besideArea, piecesAround, type KeptArea, type MapPiece } from '../engine/route/keptMap';
import { parseJson } from './routing';

const HOST = 'https://tiles.openfreemap.org';
const SCHEME = 'kept';
const SHARED = 'kept-map';
const LIST = `${HOST}/kept-list`;
const PIECES = `${HOST}/planet`;
const cacheOf = (id: string) => `${SHARED}-${id}`;
const pieceKey = ({ z, x, y }: MapPiece) => `${PIECES}/${z}/${x}/${y}.pbf`;
// The letters of the languages around us, with their signs, Greek and Cyrillic.
const LETTERS = ['0-255', '256-511', '512-767', '768-1023', '1024-1279', '7680-7935', '8192-8447'];
// As they stand in an address.
const FONTS = ['Noto%20Sans%20Regular', 'Noto%20Sans%20Bold', 'Noto%20Sans%20Italic'];
const STYLES = ['dark', 'positron'];

// What the owner of the pieces allows for a download a person starts.
const AT_ONCE = 4;
const MOST_PIECES = 3_000;
const MOST_BYTES = 50_000_000;
const WAIT_MS = 20_000;
// Something the map also has here, but that is better new: this long the network gets. A map gives up on its whole
// ground after six seconds, so after one silence the next asks do not wait at all for a while.
const NEWER_MS = 1_500;
const SILENT_MS = 30_000;
let silentAt = -Infinity;

export const keptId = (place: Pick<KeptArea, 'lat' | 'lon'>): string => `${place.lat.toFixed(3)},${place.lon.toFixed(3)}`;

export type KeepOutcome = 'ready' | 'stopped' | 'room' | 'failed';

let areas: KeptArea[] = [];
let first: Promise<unknown> | undefined;
const listeners = new Set<() => void>();
export const keptAreas = (): readonly KeptArea[] => areas;
export function onKeptAreas(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const keptMapAt = (place: Pick<RoutePoint, 'lat' | 'lon'> | undefined): boolean => !!place && areaAt(areas, place) !== undefined;

const canKeep = () => typeof caches !== 'undefined';

/** Once at the start of the app. Never throws. */
export function wakeKeptMap(): Promise<unknown> {
  return (first ??= (async () => {
    if (!canKeep()) return;
    const list = await (await caches.open(SHARED)).match(LIST);
    const raw = list && parseJson(await list.text());
    if (Array.isArray(raw)) set(raw as KeptArea[]);
  })().catch(() => undefined));
}

function set(next: KeptArea[]) {
  areas = next;
  listeners.forEach((l) => l());
}
async function keepList(next: KeptArea[]) {
  await (await caches.open(SHARED)).put(LIST, new Response(JSON.stringify(next)));
  set(next);
}

const fontUrl = (font: string, range: string) => `${HOST}/fonts/${font}/${range}.pbf`;

async function getWith(url: string, signal: AbortSignal | undefined, limitMs: number): Promise<Response> {
  if (signal?.aborted) throw new Error('stopped');
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), limitMs);
  const quit = () => stop.abort();
  signal?.addEventListener('abort', quit);
  try {
    const answer = await fetch(url, { signal: stop.signal });
    if (!answer.ok) throw new Error(`answer ${answer.status}`);
    // The time limit holds until everything is in.
    return new Response(await answer.arrayBuffer(), { headers: { 'content-type': answer.headers.get('content-type') ?? '' } });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', quit);
  }
}

/** One piece that fails is asked once more, so a hiccup does not end the whole download. */
async function getTwice(url: string, signal: AbortSignal): Promise<Response> {
  try {
    return await getWith(url, signal, WAIT_MS);
  } catch (err) {
    if (signal.aborted) throw err;
    return getWith(url, signal, WAIT_MS);
  }
}

/** Where the signs of the styles stand, in both sizes. */
function signsOf(styles: unknown[]): string[] {
  const sprites = styles.map((s) => (s as { sprite?: unknown } | undefined)?.sprite).filter((s): s is string => typeof s === 'string' && s.startsWith(HOST));
  return [...new Set(sprites)].flatMap((s) => ['.json', '.png', '@2x.json', '@2x.png'].map((end) => s + end));
}

interface Job {
  url: string;
  key: string;
  cache: Cache;
}

/**
 * Brings the square around this place in. What is in already stays after a break, as long as it is the same place and
 * `anew` is not asked. `onProgress` gets the share that is in, from 0 to 1.
 */
export async function keepMap(place: Pick<KeptArea, 'name' | 'lat' | 'lon'>, options: { signal: AbortSignal; anew?: boolean; onProgress: (share: number, bytes: number) => void }): Promise<KeepOutcome> {
  const { signal, onProgress } = options;
  if (!canKeep()) return 'failed';
  await Promise.all([wakeKeptMap(), removing]);
  const id = keptId(place);
  const before = areas.find((a) => a.id === id);
  const others = () => areas.filter((a) => a.id !== id);
  try {
    // The phone may not throw the map away by itself when it is short of room.
    void navigator.storage?.persist?.().catch(() => undefined);
    const shared = await caches.open(SHARED);
    const own = await caches.open(cacheOf(id));
    // While a newer one comes in the old one stays in use.
    if (!before?.whole) await keepList([...others(), { id, name: place.name, lat: place.lat, lon: place.lon, at: new Date().toISOString(), bytes: 0, whole: false }]);

    const info = await getWith(PIECES, signal, WAIT_MS);
    const template = ((parseJson(await info.clone().text()) as { tiles?: unknown[] } | undefined)?.tiles ?? [])[0];
    if (typeof template !== 'string') return 'failed';
    const styles = await Promise.all(STYLES.map(async (name) => {
      const answer = await getWith(`${HOST}/styles/${name}`, signal, WAIT_MS);
      return { name, answer, json: parseJson(await answer.clone().text()) };
    }));

    const pieces = piecesAround(place);
    if (pieces.length > MOST_PIECES) return 'failed';
    const jobs: Job[] = [
      ...pieces.map((p) => ({ url: template.replace('{z}', String(p.z)).replace('{x}', String(p.x)).replace('{y}', String(p.y)), key: pieceKey(p), cache: own })),
      ...[...FONTS.flatMap((f) => LETTERS.map((r) => fontUrl(f, r))), ...signsOf(styles.map((s) => s.json))].map((url) => ({ url, key: url, cache: shared })),
    ];
    let bytes = 0;
    let done = 0;
    let next = 0;
    let wrong: KeepOutcome | undefined;
    const work = async () => {
      while (next < jobs.length && !wrong) {
        const { url, key, cache } = jobs[next++];
        const have = options.anew && cache === own ? undefined : await cache.match(key);
        const answer = have ?? await getTwice(url, signal);
        const size = (await answer.clone().arrayBuffer()).byteLength;
        if (!have) await cache.put(key, answer);
        bytes += size;
        done++;
        if (bytes > MOST_BYTES) wrong = 'failed';
        onProgress(done / jobs.length, bytes);
      }
    };
    const all = await Promise.allSettled(Array.from({ length: AT_ONCE }, () => work().catch((err: unknown) => {
      wrong ??= signal.aborted ? 'stopped' : (err as { name?: string } | undefined)?.name === 'QuotaExceededError' ? 'room' : 'failed';
      throw err;
    })));
    if (wrong || all.some((r) => r.status === 'rejected')) return wrong ?? 'failed';
    // Last, so a style never stands here without its signs.
    for (const { name, answer } of styles) await shared.put(`${HOST}/styles/${name}`, answer);
    await shared.put(PIECES, info);
    await keepList([...others(), { id, name: place.name, lat: place.lat, lon: place.lon, at: new Date().toISOString(), bytes, whole: true }]);
    return 'ready';
  } catch (err) {
    return signal.aborted ? 'stopped' : (err as { name?: string } | undefined)?.name === 'QuotaExceededError' ? 'room' : 'failed';
  }
}

// A new map waits for this, or it would lose what they share.
let removing: Promise<unknown> = Promise.resolve();

export function removeKeptMap(id: string): Promise<void> {
  // One after the other, or two at once would each put the other back in the list.
  const job = removing.then(async () => {
    const left = areas.filter((a) => a.id !== id);
    await keepList(left);
    await caches.delete(cacheOf(id));
    if (left.length === 0) await caches.delete(SHARED);
  });
  removing = job.catch(() => undefined);
  return job;
}

/** For `transformRequest` of MapLibre: with a kept map the requests come by here, else they go out as always. */
export const keptAddress = (url: string): { url: string } | undefined =>
  areas.some((a) => a.whole) && url.startsWith(HOST) ? { url: url.replace(/^https/, SCHEME) } : undefined;

const PIECE = /\/planet\/(?:[^/]+\/)?(\d+)\/(\d+)\/(\d+)\.pbf$/;

async function answerFor(url: string, signal: AbortSignal | undefined): Promise<Response> {
  const at = PIECE.exec(url);
  const piece = at ? { z: Number(at[1]), x: Number(at[2]), y: Number(at[3]) } : undefined;
  const have = await caches.match(piece ? pieceKey(piece) : url);
  // The list of pieces and the style name the newest version, and older ones go away at the source.
  if (have && (!(url === PIECES || url.includes('/styles/')) || Date.now() - silentAt < SILENT_MS)) return have;
  const letters = url.includes('/fonts/');
  try {
    const answer = await getWith(url, signal, have ? NEWER_MS : WAIT_MS);
    // So the next time without internet does not name pieces that went away long ago.
    if (have && url === PIECES) await (await caches.open(SHARED)).put(PIECES, answer.clone());
    return answer;
  } catch (err) {
    if (signal?.aborted) throw err;
    if (have) {
      silentAt = Date.now();
      return have;
    }
    // The source answered, only not with a piece: the map then shows the coarser one.
    if (err instanceof Error && err.message.startsWith('answer')) throw err;
    // Around the kept square, and for a rare letter: nothing there, and the rest of the map goes on.
    if (letters || (piece && besideArea(areas, piece))) return new Response(new ArrayBuffer(0));
    throw err;
  }
}

/** The handler of the scheme in MapLibre. */
async function keptAnswer(request: { url: string; type?: string }, stop: AbortController): Promise<{ data: unknown }> {
  const answer = await answerFor(request.url.replace(SCHEME, 'https'), stop.signal);
  if (request.type === 'json') return { data: parseJson(await answer.text()) };
  if (request.type === 'string') return { data: await answer.text() };
  return { data: await answer.arrayBuffer() };
}

type MapClass = new (options: Record<string, unknown>) => object;

/** Every map of the app looks at the kept map first. */
export function withKeptMap<L extends { Map: unknown }>(lib: L & { addProtocol?: (scheme: string, answer: typeof keptAnswer) => void }): L {
  if (!lib.addProtocol || !canKeep()) return lib;
  lib.addProtocol(SCHEME, keptAnswer);
  const Plain = lib.Map as MapClass;
  class KeptMap extends Plain {
    constructor(options: Record<string, unknown>) {
      super({ transformRequest: keptAddress, ...options });
    }
  }
  return { ...lib, Map: KeptMap };
}

/** The style of the route map. `fresh`: only what the network says now, to see whether it is back. */
export async function styleJson(url: string, signal: AbortSignal, fresh = false): Promise<unknown> {
  if (fresh) {
    const answer = await fetch(url, { signal, cache: 'no-store' });
    if (!answer.ok) throw new Error(`answer ${answer.status}`);
    return answer.json();
  }
  return JSON.parse(await (areas.length > 0 ? await answerFor(url, signal) : await getWith(url, signal, WAIT_MS)).text());
}
