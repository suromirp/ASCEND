// Reads `ownSpots`, the training places of your own, from the device, a backup or a file. No key means "not in this
// backup": the device keeps its own.
//
// What is stored stays as it came in; only reading makes a place of it. So a row or a field that this version does not
// know is never lost by writing the list back, and nothing here has a ceiling on the number of places.

import type { SpotSession, SpotUse, TrainingSpot } from '../../data/trainingSpots';
import { stableJson } from '../../engine/planning/weeklyPrescriptionDiff';
import { validStartPoint } from '../../engine/route/routeStart';
import { placesText } from '../../text/places';
import { fin, isObj } from './migrationsShared';

/** A place as it is stored: an id, and whatever stood in the file. */
export type OwnSpotRow = Record<string, unknown> & { id: string };

const COORD_TYPES = ['start', 'top', 'gebied'] as const;
const text = (v: unknown): string | undefined => (typeof v === 'string' && v.trim().length > 0 ? v : undefined);
const rowsOf = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isObj) : []);
const metres = (v: unknown): number | undefined => (fin(v) && Math.abs(v) < 10_000 ? v : undefined);
const some = <T>(list: T[]): T[] | undefined => (list.length > 0 ? list : undefined);

function readSession(raw: Record<string, unknown>): SpotSession[] {
  const templateId = text(raw.templateId);
  const how = text(raw.how);
  return templateId && how ? [{ templateId, how, ...(raw.limited === true ? { limited: true } : {}) }] : [];
}

function readClimb(raw: Record<string, unknown>): NonNullable<TrainingSpot['climbs']> {
  const { lengthM, gainM, gradePct } = raw;
  const name = text(raw.name);
  return name && fin(lengthM) && fin(gainM) && fin(gradePct) ? [{ name, lengthM, gainM, gradePct, surface: text(raw.surface) ?? '' }] : [];
}

// Only a web address: it becomes a link.
function readSource(raw: Record<string, unknown>): TrainingSpot['sources'] {
  const label = text(raw.label);
  const url = text(raw.url);
  return label && url && /^https?:\/\//i.test(url) ? [{ label, url }] : [];
}

const isUse = (u: unknown): u is SpotUse => typeof u === 'string' && Object.hasOwn(placesText.use, u);

/** Every field this version knows; undefined where the row holds nothing it can read. */
function fieldsOf(raw: Record<string, unknown>) {
  const point = validStartPoint(raw);
  return {
    id: text(raw.id),
    name: text(raw.name),
    place: text(raw.place),
    province: text(raw.province),
    lat: point?.lat,
    lon: point?.lon,
    coordType: COORD_TYPES.find((t) => t === raw.coordType),
    kind: text(raw.kind),
    stairs: raw.stairs === true ? (true as const) : undefined,
    topM: metres(raw.topM),
    climbM: metres(raw.climbM),
    example: text(raw.example),
    uses: Array.isArray(raw.uses) ? some([...new Set(raw.uses as unknown[])].filter(isUse)) : undefined,
    terrain: text(raw.terrain),
    access: text(raw.access),
    station: isObj(raw.station) && text(raw.station.name) && fin(raw.station.km) ? { name: raw.station.name as string, km: raw.station.km } : undefined,
    tip: text(raw.tip),
    caveat: text(raw.caveat),
    sources: some(rowsOf(raw.sources).flatMap(readSource)),
    sessions: some(rowsOf(raw.sessions).flatMap(readSession)),
    climbs: some(rowsOf(raw.climbs).flatMap(readClimb)),
    parking: text(raw.parking),
    lighting: text(raw.lighting),
  } satisfies { [K in keyof Required<TrainingSpot>]: TrainingSpot[K] | undefined };
}

// A place needs a name, a point and a use; without one of these it is not shown, and stays stored.
function readSpot(raw: OwnSpotRow): TrainingSpot | undefined {
  const f = fieldsOf(raw);
  const { id, name, lat, lon, uses } = f;
  if (!id || !name || lat === undefined || lon === undefined || !uses) return undefined;
  const known = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined)) as Partial<TrainingSpot>;
  return { place: '', province: '', coordType: 'start', kind: '', example: '', access: '', sources: [], ...known, id, name, lat, lon, uses };
}

const isRow = (raw: unknown): raw is OwnSpotRow => isObj(raw) && !!text(raw.id);

/** The rows of a backup or the device. `skipped` counts what has no id, which can never be a place. */
export function migrateOwnSpots(raw: unknown): { list?: OwnSpotRow[]; skipped: number } {
  if (raw === undefined || raw === null) return { skipped: 0 };
  if (!Array.isArray(raw)) return { skipped: 1 };
  const list = raw.filter(isRow);
  return { ...(list.length > 0 ? { list } : {}), skipped: raw.length - list.length };
}

export const readOwnSpotRows = (raw: unknown): OwnSpotRow[] => migrateOwnSpots(raw).list ?? [];
export const spotsOfRows = (rows: readonly OwnSpotRow[]): TrainingSpot[] => rows.flatMap((r) => readSpot(r) ?? []);

// Nothing, an empty text, an empty list and "no" say the same as a missing field.
function bare(v: unknown): unknown {
  if (Array.isArray(v)) return v.length > 0 ? v.map(bare) : undefined;
  if (isObj(v)) {
    const left = Object.entries(v).map(([k, x]) => [k, bare(x)] as const).filter(([, x]) => x !== undefined);
    return left.length > 0 ? Object.fromEntries(left) : undefined;
  }
  if (typeof v === 'string') return v.trim() === '' ? undefined : v;
  return v === null || v === false ? undefined : v;
}

// 2: holds something, readable in full or of a newer version. 1: damaged. 0: nothing.
function quality(row: OwnSpotRow, fields: Record<string, unknown>, key: string): 0 | 1 | 2 {
  if (!Object.hasOwn(row, key)) return 0;
  const raw = bare(row[key]);
  if (raw === undefined) return 0;
  return !Object.hasOwn(fields, key) || stableJson(bare(fields[key])) === stableJson(raw) ? 2 : 1;
}

// How much of a field can be read: the rows of a list, or one for anything else.
function readable(fields: Record<string, unknown>, key: string): number {
  const v = fields[key];
  return Array.isArray(v) ? v.length : v === undefined ? 0 : 1;
}

// Per field: `first` when it is readable in full, otherwise the one of which more can be read. So an empty or damaged
// field never wins over a better one, whichever side it is on.
function mergeRow(first: OwnSpotRow, second: OwnSpotRow): OwnSpotRow {
  const [a, b] = [fieldsOf(first), fieldsOf(second)];
  const secondWins = (key: string): boolean => {
    if (!Object.hasOwn(first, key)) return true;
    const mine = quality(first, a, key);
    if (mine === 2) return false;
    const more = readable(b, key) - readable(a, key);
    return more > 0 || (more === 0 && quality(second, b, key) > mine);
  };
  return { ...first, ...Object.fromEntries(Object.keys(second).filter(secondWins).map((key) => [key, second[key]])) };
}

// The same id can stand for two places, such as "1" in two files made by hand. One that got a new name or a new point is
// still the same place; with both different it is another one.
function otherPlace(a: OwnSpotRow, b: OwnSpotRow): boolean {
  const [x, y] = [fieldsOf(a), fieldsOf(b)];
  if (!x.name || !y.name || x.lat === undefined || y.lat === undefined) return false;
  return x.name !== y.name && (x.lat !== y.lat || x.lon !== y.lon);
}

// The id of a place whose own id was taken by another place. Made from its name, so that reading it again finds it.
const secondId = (row: OwnSpotRow): string => `${row.id}~${text(row.name) ?? ''}`;

function findPlace(byId: ReadonlyMap<string, OwnSpotRow>, row: OwnSpotRow): OwnSpotRow | undefined {
  const tail = `~${text(row.name) ?? ''}`;
  const possible = [row.id, secondId(row), ...(row.id.endsWith(tail) ? [row.id.slice(0, -tail.length)] : [])];
  return possible.flatMap((id) => byId.get(id) ?? []).find((have) => !otherPlace(have, row));
}

/** Both lists, one row per place. No place and no field is dropped, and nothing of one place ends up at another. */
export function mergeOwnSpotRows(first: readonly OwnSpotRow[], second: readonly OwnSpotRow[]): OwnSpotRow[] {
  const byId = new Map<string, OwnSpotRow>();
  for (const row of [...first, ...second]) {
    const have = findPlace(byId, row);
    if (have) {
      byId.set(have.id, mergeRow(have, row));
      continue;
    }
    let id = row.id;
    if (byId.has(id)) id = secondId(row);
    while (byId.has(id)) id += '~';
    byId.set(id, id === row.id ? row : { ...row, id });
  }
  return [...byId.values()];
}

export interface OwnSpotFile {
  rows: OwnSpotRow[];
  /** Places of which a part could not be read. */
  damaged: number;
  /** Rows of a place that was in it already and say something else, which is not taken over. */
  double: number;
  /** Rows that are no place. */
  skipped: number;
}

/** A file somebody chose. Only rows that are a place come in; the user hears about the rest. */
export function readOwnSpotFile(raw: unknown): OwnSpotFile {
  const all = Array.isArray(raw) ? raw : [];
  const places = all.filter((r): r is OwnSpotRow => isRow(r) && !!readSpot(r));
  const rows = mergeOwnSpotRows(places, []);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const isDamaged = (r: OwnSpotRow) => {
    const fields = fieldsOf(r);
    return Object.keys(fields).some((key) => quality(r, fields, key) === 1);
  };
  const leftOut = (r: OwnSpotRow) => {
    const [kept, fields] = [findPlace(byId, r), fieldsOf(r)];
    return Object.keys(r).some((key) => key !== 'id' && quality(r, fields, key) === 2 && stableJson(bare(r[key])) !== stableJson(bare(kept?.[key])));
  };
  return {
    rows,
    damaged: new Set(places.filter(isDamaged).map((r) => findPlace(byId, r)?.id)).size,
    double: places.filter(leftOut).length,
    skipped: all.length - places.length,
  };
}

/** A value in another shape than a list comes from a newer version, and is never written over. Rows without an id stay. */
export function updateOwnSpots(stored: unknown, change: (rows: OwnSpotRow[]) => OwnSpotRow[]): unknown {
  if (stored === undefined || stored === null) return change([]);
  return Array.isArray(stored) ? [...change(readOwnSpotRows(stored)), ...stored.filter((r) => !isRow(r))] : stored;
}
