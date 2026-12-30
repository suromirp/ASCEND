// Routes worked out on the phone itself (PhoneRoutesPlugin.java): BRouter on kept data, so the question and the answer are
// those of brouter.de and integrations/brouter.ts reads both. Nothing leaves the phone. An installed app from before this
// part does not have it, and neither has a browser.

import { Capacitor, registerPlugin } from '@capacitor/core';
import type { RoutePoint } from '../models/route';
import { withTimeout } from '../utils/withTimeout';
import { isOffline, parseJson, routeGate } from './routing';
import type { Gate, HttpAnswer } from './routing';

/** One version of the data: how old it is, how large, and which squares of one degree it covers. */
export interface RouteDataList {
  made: string;
  bytes: number;
  /** The south-west corner of each square, lon and lat. */
  squares: [number, number][];
}

/** `app`: the data is for a newer app. */
export type FetchOutcome = 'ready' | 'stopped' | 'wifi' | 'room' | 'damaged' | 'app' | 'failed' | 'busy';

export interface PhoneRoutesCheck {
  ready?: RouteDataList;
  /** A version that is not in yet, and how much of it is. */
  coming?: RouteDataList;
  have: number;
  fetching: boolean;
  /** No wifi: the download costs data. */
  metered: boolean;
}

interface PhoneRoutesPlugin {
  check(): Promise<{ ready?: string; coming?: string; have: number; fetching: boolean; metered: boolean }>;
  look(options: { base: string }): Promise<{ index: string }>;
  fetch(options: { base: string; metered: boolean }): Promise<{ outcome: FetchOutcome }>;
  stop(): Promise<void>;
  remove(): Promise<void>;
  /** `status` 0: there is no data. */
  ask(options: { query: string; limitMs: number }): Promise<HttpAnswer>;
  addListener(event: 'progress', listener: (at: { have: number; total: number }) => void): Promise<{ remove(): Promise<void> }>;
}

const CHECK_MS = 4_000;
const LOOK_MS = 25_000;
// Removing waits until the fetch and the route it is busy with have stopped.
const REMOVE_MS = 30_000;
// A loop is there well within this, or it is not coming; a long hike takes longer.
const LOOP_MS = 1_500;
const LONG_MS = 6_000;
const LONG_KM = 30;
// The phone gives up by itself; this is for a phone that does not answer at all.
const SPARE_MS = 2_000;
// At the border of the data a route ends short without a word.
const FAR_END_M = 500;
const OFF_KEY = 'phoneRoutesOnline';

export const hasPhoneRoutes = (): boolean => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('PhoneRoutes');

let plugin: PhoneRoutesPlugin | undefined;
const native = (): PhoneRoutesPlugin => (plugin ??= registerPlugin<PhoneRoutesPlugin>('PhoneRoutes'));

/** Undefined for anything that is not a list this app knows. */
export function readList(text: string | undefined): RouteDataList | undefined {
  const raw = text === undefined ? undefined : (parseJson(text) as { format?: unknown; made?: unknown; squares?: unknown; files?: unknown } | undefined);
  if (raw?.format !== 1 || typeof raw.made !== 'string' || !Array.isArray(raw.squares) || !Array.isArray(raw.files)) return undefined;
  const bytes = (raw.files as { bytes?: unknown }[]).reduce((sum, f) => sum + (typeof f?.bytes === 'number' ? f.bytes : NaN), 0);
  const squares = raw.squares.filter((s): s is [number, number] => Array.isArray(s) && s.length === 2 && s.every(Number.isInteger));
  return Number.isFinite(bytes) && squares.length === raw.squares.length ? { made: raw.made, bytes, squares } : undefined;
}

/** Where the data stands: a release of its own beside the ones of the app. Empty when this build knows no releases. */
export const dataBase = (releases: string): string =>
  /^https:\/\/github\.com\/.+\/releases\/latest$/.test(releases) ? releases.replace(/latest$/, 'download/routes-nl/') : '';
const base = () => dataBase(__RELEASES_URL__);

let ready: RouteDataList | undefined;
let first: Promise<unknown> | undefined;

/** Also remembers what is there, for `phoneCovers`. */
export async function checkPhoneRoutes(): Promise<PhoneRoutesCheck> {
  const at = await withTimeout(native().check(), CHECK_MS);
  ready = readList(at.ready);
  return { ready, coming: readList(at.coming), have: at.have, fetching: at.fetching, metered: at.metered };
}

/** At the start of the app, and before the first question. */
export function wakePhoneRoutes(): Promise<unknown> {
  return (first ??= hasPhoneRoutes() ? checkPhoneRoutes().catch(() => {
    // A phone that was too slow at the start is asked again the next time.
    first = undefined;
  }) : Promise.resolve());
}

/** What there is to fetch now. */
export async function lookForRoutes(): Promise<RouteDataList | undefined> {
  if (!base()) return undefined;
  return readList((await withTimeout(native().look({ base: base() }), LOOK_MS)).index);
}

/** Goes on where it stopped. Ends with the download, which can take minutes. */
export async function fetchRoutes(metered: boolean, onProgress: (have: number, total: number) => void): Promise<FetchOutcome> {
  if (!base()) return 'failed';
  const added = await native().addListener('progress', ({ have, total }) => onProgress(have, total));
  try {
    return (await native().fetch({ base: base(), metered })).outcome;
  } finally {
    void added.remove().catch(() => undefined);
  }
}

export const stopFetching = (): Promise<void> => native().stop();
export const removeRoutes = (): Promise<void> => withTimeout(native().remove(), REMOVE_MS);

/** Your own choice to have every route worked out online although the data is there. Belongs to this phone. */
export function routesOnline(): boolean {
  try {
    return localStorage.getItem(OFF_KEY) === 'yes';
  } catch {
    return false;
  }
}
export function setRoutesOnline(online: boolean): void {
  try {
    if (online) localStorage.setItem(OFF_KEY, 'yes');
    else localStorage.removeItem(OFF_KEY);
  } catch {
    // Without storage the phone stays first.
  }
}

/** Whether the phone can work out a route past all these points. False until `wakePhoneRoutes` is done. */
export function phoneCovers(points: readonly RoutePoint[]): boolean {
  if (!ready) void wakePhoneRoutes();
  if (!ready || points.length === 0 || routesOnline()) return false;
  const { squares } = ready;
  return points.every((p) => squares.some(([lon, lat]) => Math.floor(p.lon) === lon && Math.floor(p.lat) === lat));
}

/**
 * The gate a question past these points goes through: the phone itself needs no waiting between two questions. When the
 * phone does not know, `brouterTurns` goes online through the gate of the whole app.
 */
export const gateFor = (points: readonly RoutePoint[]): Gate => (phoneCovers(points) ? async (job, skip) => skip?.() ?? job() : routeGate);

/** Without internet, and the phone does not know the ways here either. */
export const noWaysHere = (points: readonly RoutePoint[]): boolean => isOffline() && !phoneCovers(points);

const metres = (a: RoutePoint, b: RoutePoint) => Math.hypot((b.lat - a.lat) * 111_195, (b.lon - a.lon) * 111_195 * Math.cos((a.lat * Math.PI) / 180));

/** False when the route stops somewhere else than where it was asked to go. */
export const reachesEnds = (line: readonly RoutePoint[], asked: readonly RoutePoint[]): boolean =>
  line.length > 1 && metres(line[0], asked[0]) <= FAR_END_M && metres(line[line.length - 1], asked[asked.length - 1]) <= FAR_END_M;

/** The answer to a question as brouter.de gets it, everything after the `?`. Undefined: not on this phone, or not here. */
export async function askPhone(query: string, points: readonly RoutePoint[]): Promise<HttpAnswer | 'timeout' | undefined> {
  await wakePhoneRoutes();
  if (!phoneCovers(points)) return undefined;
  const straightM = points.slice(1).reduce((sum, p, i) => sum + metres(points[i], p), 0);
  const limitMs = straightM > LONG_KM * 1000 ? LONG_MS : LOOP_MS;
  try {
    const answer = await withTimeout(native().ask({ query, limitMs }), limitMs + SPARE_MS);
    return answer.status === 0 ? undefined : answer;
  } catch {
    return 'timeout';
  }
}
