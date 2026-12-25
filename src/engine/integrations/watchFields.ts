// The advice names fields by their general id (data/watchModels.ts); which fields and layouts a watch knows is data per
// model. A field that the model does not know falls out of the advice. In a stored version another field takes its
// place on reading, while the stored form changes only when the user changes something.

import { DEFAULT_WATCH_MODEL_ID, WATCH_MODELS, type WatchCell, type WatchFieldDef, type WatchModel } from '../../data/watchModels';
import type { SessionTemplate } from '../../models/training';
import { hasRole } from '../planning/templateRoles';
import { isRecord } from '../../utils/guards';

export type WatchKindId = 'zone2' | 'hills' | 'intervals' | 'longRun' | 'packHike';

export const WATCH_KINDS: readonly { id: WatchKindId; label: string }[] = [
  { id: 'zone2', label: 'Zone 2' },
  { id: 'hills', label: 'Heuvels' },
  { id: 'intervals', label: 'Intervallen' },
  { id: 'longRun', label: 'Lange duurloop' },
  { id: 'packHike', label: 'Tocht met rugzak' },
];

const KIND_IDS = new Set<string>(WATCH_KINDS.map((k) => k.id));
export const isWatchKind = (raw: unknown): raw is WatchKindId => typeof raw === 'string' && KIND_IDS.has(raw);

/** Per page the fields, from top to bottom and from left to right. */
export interface WatchVersion {
  pages: string[][];
}
export type WatchSlot = 'v2' | 'v3';
export const WATCH_SLOTS: readonly WatchSlot[] = ['v2', 'v3'];
type WatchKindVersions = Partial<Record<WatchSlot, WatchVersion>>;
/** Per kind at most two versions of your own next to the advice. */
export type WatchFieldStore = Partial<Record<WatchKindId, WatchKindVersions>>;

// The limits of the stored form, whatever the model.
const WATCH_MAX_FIELDS = 4;
const STORE_MAX_PAGES = 8;
const FIELD_ID = /^[A-Za-z][A-Za-z0-9]{0,39}$/;

export function resolveWatchModel(raw: unknown): WatchModel {
  return (typeof raw === 'string' && Object.hasOwn(WATCH_MODELS, raw) ? WATCH_MODELS[raw] : undefined) ?? WATCH_MODELS[DEFAULT_WATCH_MODEL_ID];
}

/** Absent means on. */
export const watchFieldsShown = (settings: { watchFieldsShown?: boolean }): boolean => settings.watchFieldsShown !== false;

export function fieldOf(model: WatchModel, id: string): WatchFieldDef | undefined {
  return model.fields.find((f) => f.id === id);
}
export const fieldLabel = (model: WatchModel, id: string): string => fieldOf(model, id)?.label ?? id;

interface AdvicePageSpec {
  // The field you steer by; it gets the largest place of the layout.
  main: string;
  rest: string[];
  why: string;
}
interface AdviceSpec {
  pages: AdvicePageSpec[];
  tip?: string;
  hike?: boolean;
}

// Advice from practice, not from a study.
const ADVICE: Record<WatchKindId, AdviceSpec> = {
  zone2: {
    pages: [
      { main: 'heartRate', rest: ['hrZone', 'timer'], why: 'Hartslag groot, want daar stuur je op.' },
      { main: 'distance', rest: ['lapPace', 'averagePace'], why: 'Tempo staat hier, zodat het je op pagina 1 niet opjaagt.' },
      { main: 'cadence', rest: ['timeOfDay'], why: 'Cadans apart, voor als je op je pas wilt letten.' },
    ],
  },
  hills: {
    pages: [
      { main: 'heartRate', rest: ['lapTime', 'lapAscent'], why: 'Hartslag groot, want tempo zegt bergop weinig.' },
      { main: 'totalAscent', rest: ['verticalSpeed', 'grade'], why: 'Totale stijging groot, want die telt hier, niet de kilometers.' },
      { main: 'laps', rest: ['lastLapTime', 'timer'], why: 'Ronden groot, zodat je weet hoeveel klimmen je hebt gehad.' },
    ],
    tip: 'Druk per klim op de rondeknop. Op een loopband kent het horloge de helling niet: Totale stijging klopt daar niet.',
  },
  intervals: {
    pages: [
      { main: 'lapTime', rest: ['lapPace', 'lapDistance', 'heartRate'], why: 'Rondetijd groot, want een blok duurt een vaste tijd.' },
      { main: 'lastLapPace', rest: ['lastLapTime', 'laps'], why: 'Je laatste blok, om in de rust te lezen wat je liep.' },
      { main: 'timer', rest: ['distance', 'averageHeartRate'], why: 'Het geheel, voor het uitlopen.' },
    ],
    tip: 'Druk per blok op de rondeknop. Een training die naar je horloge is gestuurd toont er een eigen scherm voor.',
  },
  longRun: {
    pages: [
      { main: 'heartRate', rest: ['lapPace', 'distance'], why: 'Hartslag groot, want die loopt op als je te hard begint.' },
      { main: 'timer', rest: ['averagePace', 'averageHeartRate'], why: 'Timer groot, want de lange loop telt in minuten.' },
      { main: 'timeOfDay', rest: ['totalAscent'], why: 'De klok, zodat je weet wanneer je moet eten en keren.' },
    ],
    tip: 'Zet Auto Lap op 1 km: het rondetempo is dan het tempo van de kilometer waar je in zit.',
  },
  packHike: {
    pages: [
      { main: 'totalAscent', rest: ['distance', 'timer', 'timeOfDay'], why: 'Totale stijging groot, want hoogtemeters bepalen je dag.' },
      { main: 'heartRate', rest: ['verticalSpeed', 'elevation', 'totalDescent'], why: 'Hartslag groot, want met een rugzak bergop loopt hij snel op.' },
      { main: 'sunset', rest: ['timeOfDay', 'batteryLevel'], why: 'Zon onder groot, want daarvoor wil je er zijn.' },
    ],
    hike: true,
  },
};

interface WatchAdvicePage {
  // The fields in their places in the layout for that number.
  fields: string[];
  why: string;
}
export interface WatchAdvice {
  kind: WatchKindId;
  pages: WatchAdvicePage[];
  tip?: string;
  /** The activity on the watch that these pages belong to. */
  activity: string;
}

function arrange(main: string, rest: string[], model: WatchModel): string[] {
  const at = Math.min(model.layouts[rest.length + 1]?.main ?? 0, rest.length);
  return [...rest.slice(0, at), main, ...rest.slice(at)];
}

/** A page whose main field falls away disappears, because its sentence would no longer be true. */
export function watchAdvice(kind: unknown, model: WatchModel): WatchAdvice | undefined {
  if (!isWatchKind(kind)) return undefined;
  const spec = ADVICE[kind];
  const known = new Set(model.fields.map((f) => f.id));
  const pages = spec.pages
    .filter((p) => known.has(p.main))
    .map((p): WatchAdvicePage => {
      const rest = p.rest.filter((id) => known.has(id)).slice(0, WATCH_MAX_FIELDS - 1);
      return { fields: arrange(p.main, rest, model), why: p.why };
    })
    .slice(0, model.maxPages);
  if (pages.length === 0) return undefined;
  return { kind, pages, tip: spec.tip, activity: spec.hike ? model.activityHike : model.activityRun };
}

// Undefined for strength, cycling, a test and a race.
const KIND_BY_TEMPLATE: Record<string, WatchKindId> = {
  tpl_easy_run: 'zone2',
  tpl_hill_easy: 'zone2',
  tpl_recovery_run: 'zone2',
  tpl_strides_run: 'zone2',
  tpl_hill_intervals: 'hills',
  tpl_hills_descent: 'hills',
  tpl_bergconditie: 'hills',
  // The turns count in time. The jog is paced by talking, so not by heart rate.
  tpl_walk_jog: 'intervals',
  tpl_walk_jog_long: 'intervals',
  tpl_intervals: 'intervals',
  tpl_fartlek: 'intervals',
  tpl_tempo_run: 'intervals',
  tpl_progression_run: 'intervals',
  tpl_long_run: 'longRun',
  tpl_ruck_walk: 'packHike',
  tpl_mountain_hike: 'packHike',
  tpl_hike_day_one: 'packHike',
};

export function watchKindOf(template: Pick<SessionTemplate, 'id' | 'type' | 'roles'> | undefined): WatchKindId | undefined {
  if (!template) return undefined;
  const byId = Object.hasOwn(KIND_BY_TEMPLATE, template.id) ? KIND_BY_TEMPLATE[template.id] : undefined;
  if (byId) return byId;
  // The short stairs session (role `descent` without a kind of its own) is no trek with a backpack.
  if (hasRole(template, 'descent')) return undefined;
  if (template.type === 'strength' || hasRole(template, 'test') || hasRole(template, 'race')) return undefined;
  if (hasRole(template, 'ruck') || template.type === 'hiking') return 'packHike';
  if (template.type !== 'cardio') return undefined;
  if (hasRole(template, 'long')) return 'longRun';
  if (hasRole(template, 'blocks') || hasRole(template, 'hard_run')) return 'intervals';
  if (hasRole(template, 'easy_pace')) return 'zone2';
  return undefined;
}


function cleanVersion(raw: unknown): WatchVersion | undefined {
  if (!isRecord(raw) || !Array.isArray(raw.pages)) return undefined;
  const pages = raw.pages;
  if (pages.length < 1 || pages.length > STORE_MAX_PAGES) return undefined;
  const ok = pages.every((p) => Array.isArray(p) && p.length >= 1 && p.length <= WATCH_MAX_FIELDS && p.every((f) => typeof f === 'string' && FIELD_ID.test(f)));
  return ok ? { pages: pages.map((p) => [...(p as string[])]) } : undefined;
}

/**
 * Checks only the form, per version; `dropped` says whether anything fell away. Whether a field exists on the model is
 * decided by resolveVersion on reading.
 */
export function cleanWatchFieldStore(raw: unknown): { store?: WatchFieldStore; dropped: boolean } {
  if (raw === undefined) return { dropped: false };
  if (!isRecord(raw)) return { dropped: true };
  let dropped = false;
  const store: WatchFieldStore = {};
  for (const [kind, slots] of Object.entries(raw)) {
    if (!isWatchKind(kind) || !isRecord(slots)) {
      dropped = true;
      continue;
    }
    const versions: WatchKindVersions = {};
    for (const [slot, value] of Object.entries(slots)) {
      const version = slot === 'v2' || slot === 'v3' ? cleanVersion(value) : undefined;
      if (version) versions[slot as WatchSlot] = version;
      else dropped = true;
    }
    if (Object.keys(versions).length > 0) store[kind] = versions;
  }
  return Object.keys(store).length > 0 ? { store, dropped } : { dropped };
}

// To fill an empty place, in this order, and then the list of the model.
const FILL_ORDER = ['timer', 'distance', 'heartRate', 'timeOfDay'];

function fillField(taken: readonly string[], model: WatchModel, preferred: readonly string[] = []): string {
  const known = new Set(model.fields.map((f) => f.id));
  const candidates = [...preferred, ...FILL_ORDER, ...model.fields.map((f) => f.id)];
  return candidates.find((id) => known.has(id) && !taken.includes(id)) ?? model.fields[0].id;
}

export interface ResolvedVersion {
  version: WatchVersion;
  // How many stored fields this watch does not know, so that they were replaced.
  replaced: number;
}

/**
 * A stored version within the limits of the model. A field that the model does not know gives way to the field of the
 * advice in that place when it is free, else to the first free field.
 */
export function resolveVersion(store: unknown, kind: WatchKindId, slot: WatchSlot, model: WatchModel): ResolvedVersion | undefined {
  const stored = cleanWatchFieldStore(store).store?.[kind]?.[slot];
  if (!stored) return undefined;
  const known = new Set(model.fields.map((f) => f.id));
  const advice = watchAdvice(kind, model);
  let replaced = 0;
  const pages = stored.pages.slice(0, model.maxPages).map((page, p) => {
    const kept = page.filter((id) => known.has(id));
    return page.map((id, c) => {
      if (known.has(id)) return id;
      replaced++;
      const fromAdvice = advice?.pages[p]?.fields[c];
      const next = fillField(kept, model, fromAdvice ? [fromAdvice] : []);
      kept.push(next);
      return next;
    });
  });
  return { version: { pages }, replaced };
}

export function firstFreeSlot(store: unknown, kind: WatchKindId): WatchSlot | undefined {
  const versions = cleanWatchFieldStore(store).store?.[kind];
  return WATCH_SLOTS.find((slot) => !versions?.[slot]);
}

export const copyOfAdvice = (advice: WatchAdvice): WatchVersion => ({ pages: advice.pages.map((p) => [...p.fields]) });

/** When the page already has the chosen field the two change places. */
export function withField(version: WatchVersion, page: number, cell: number, fieldId: string): WatchVersion {
  const current = version.pages[page];
  if (!current || cell < 0 || cell >= current.length) return version;
  const next = [...current];
  const other = next.indexOf(fieldId);
  if (other >= 0 && other !== cell) next[other] = next[cell];
  next[cell] = fieldId;
  return { pages: version.pages.map((p, i) => (i === page ? next : p)) };
}

/**
 * Fewer keeps the first fields; more fills up with the next field of the advice that is not there yet, else the first
 * free field.
 */
export function withFieldCount(version: WatchVersion, page: number, count: number, model: WatchModel, advice?: WatchAdvice): WatchVersion {
  const current = version.pages[page];
  const target = Math.round(count);
  if (!current || !(target >= 1 && target <= WATCH_MAX_FIELDS) || target === current.length) return version;
  const next = current.slice(0, target);
  while (next.length < target) next.push(fillField(next, model, advice?.pages[page]?.fields ?? []));
  return { pages: version.pages.map((p, i) => (i === page ? next : p)) };
}

export function withPageAdded(version: WatchVersion, model: WatchModel): WatchVersion {
  if (version.pages.length >= model.maxPages) return version;
  return { pages: [...version.pages, [fillField([], model)]] };
}

/** The last page always stays: a version without pages does not exist. */
export function withPageRemoved(version: WatchVersion, page: number): WatchVersion {
  if (version.pages.length <= 1 || page < 0 || page >= version.pages.length) return version;
  return { pages: version.pages.filter((_, i) => i !== page) };
}

/** An undefined version goes back to the advice. Returns undefined when nothing is left to store. */
export function storeWith(store: unknown, kind: WatchKindId, slot: WatchSlot, version: WatchVersion | undefined): WatchFieldStore | undefined {
  const base = cleanWatchFieldStore(store).store ?? {};
  const versions: WatchKindVersions = { ...base[kind] };
  const clean = version ? cleanVersion(version) : undefined;
  if (clean) versions[slot] = clean;
  else delete versions[slot];
  const next: WatchFieldStore = { ...base };
  if (Object.keys(versions).length > 0) next[kind] = versions;
  else delete next[kind];
  return Object.keys(next).length > 0 ? next : undefined;
}

export function versionDiff(version: WatchVersion, advice: WatchAdvice | undefined, model: WatchModel): string[] {
  if (!advice) return [];
  const lines: string[] = [];
  const count = Math.max(version.pages.length, advice.pages.length);
  for (let p = 0; p < count; p++) {
    const mine = version.pages[p];
    const theirs = advice.pages[p]?.fields;
    if (!mine) {
      lines.push(`Pagina ${p + 1} uit het advies staat er niet in.`);
      continue;
    }
    if (!theirs) {
      lines.push(`Pagina ${p + 1} staat niet in het advies.`);
      continue;
    }
    if (mine.length !== theirs.length) {
      lines.push(`Pagina ${p + 1}: ${mine.length} ${mine.length === 1 ? 'veld' : 'velden'} in plaats van ${theirs.length}.`);
      continue;
    }
    mine.forEach((id, c) => {
      if (id !== theirs[c]) lines.push(`Pagina ${p + 1}, veld ${c + 1}: ${fieldLabel(model, id)} in plaats van ${fieldLabel(model, theirs[c])}.`);
    });
  }
  return lines;
}

export interface WatchSteps {
  steps: string[];
  notes: string[];
}

export function watchSteps(pages: readonly (readonly string[])[], model: WatchModel, advice?: WatchAdvice): WatchSteps {
  const activity = advice?.activity ?? model.activityRun;
  const fill = (text: string) => text.replace('{activiteit}', activity);
  const perPage = pages.map((fields, p) => `Pagina ${p + 1}: ${fields.length} ${fields.length === 1 ? 'veld' : 'velden'}. ${fields.map((id) => fieldLabel(model, id)).join(', ')}.`);
  const steps = [...model.pathOnWatch.map(fill), ...perPage];
  const notes = [fill(model.pathInApp)];
  if (advice?.tip) notes.unshift(advice.tip);
  return { steps, notes };
}

export type WatchPageState = 'off' | 'noAdvice' | 'ready';

export function watchPageState(settings: { watchFieldsShown?: boolean }, kind: unknown, model: WatchModel): WatchPageState {
  if (!watchFieldsShown(settings)) return 'off';
  return watchAdvice(kind, model) ? 'ready' : 'noAdvice';
}

export function replacedLine(count: number): string | undefined {
  if (!(count > 0)) return undefined;
  return count === 1 ? '1 veld bestaat niet op dit horloge en is vervangen.' : `${count} velden bestaan niet op dit horloge en zijn vervangen.`;
}

export const cellAriaLabel = (page: number, cell: number, fieldName: string): string => `Pagina ${page + 1}, veld ${cell + 1}, ${fieldName}. Tik om te veranderen.`;
export const pageDotLabel = (page: number, total: number): string => `Pagina ${page + 1} van ${total}`;

export function fieldHint(field: WatchFieldDef): string | undefined {
  const parts: string[] = [];
  if (field.note) parts.push(field.note);
  if (field.needs === 'dynamics-accessory') parts.push('Vraagt een borstband met loopdynamiek of een pod.');
  if (field.only === 'run') parts.push('Alleen bij hardlopen.');
  if (field.only === 'workout') parts.push('Alleen in een gestuurde workout.');
  return parts.length > 0 ? parts.join(' ') : undefined;
}

export type WatchTab = 'advice' | WatchSlot;
export const WATCH_SLOT_NAME: Record<WatchSlot, string> = { v2: 'Versie 2', v3: 'Versie 3' };
export const WATCH_BOTH_TAKEN = 'Het advies blijft zoals het is. Pas Versie 2 of 3 aan, of zet er een terug naar advies.';

/** The advice itself is never changed, so picking a field there needs a free version for the copy. */
export function canPickField(store: unknown, kind: WatchKindId, tab: WatchTab): boolean {
  return tab !== 'advice' || firstFreeSlot(store, kind) !== undefined;
}

export interface FieldPick {
  // False when the field was there already, or when there is no room.
  changed: boolean;
  store?: WatchFieldStore;
  // The version to show next.
  tab: WatchTab;
  notice?: string;
}

/** In the advice the choice goes as a copy to the first free version; when both are taken nothing changes. */
export function pickField(store: unknown, kind: WatchKindId, tab: WatchTab, page: number, cell: number, fieldId: string, model: WatchModel): FieldPick {
  const same: FieldPick = { changed: false, tab };
  if (!fieldOf(model, fieldId)) return same;
  if (tab !== 'advice') {
    const current = resolveVersion(store, kind, tab, model)?.version;
    if (!current || current.pages[page]?.[cell] === undefined || current.pages[page][cell] === fieldId) return same;
    return { changed: true, store: storeWith(store, kind, tab, withField(current, page, cell, fieldId)), tab };
  }
  const advice = watchAdvice(kind, model);
  const advised = advice?.pages[page]?.fields[cell];
  if (!advice || advised === undefined || advised === fieldId) return same;
  const free = firstFreeSlot(store, kind);
  if (!free) return { ...same, notice: WATCH_BOTH_TAKEN };
  const copy = withField(copyOfAdvice(advice), page, cell, fieldId);
  return { changed: true, store: storeWith(store, kind, free, copy), tab: free, notice: `Dit staat nu in ${WATCH_SLOT_NAME[free]}. Het advies blijft zoals het was.` };
}

/** Only when that place is still empty: something new that came there meanwhile stays. */
export function restoreVersion(store: unknown, kind: WatchKindId, slot: WatchSlot, version: WatchVersion): { ok: boolean; store?: WatchFieldStore } {
  if (cleanWatchFieldStore(store).store?.[kind]?.[slot]) return { ok: false };
  return { ok: true, store: storeWith(store, kind, slot, version) };
}

/**
 * 'slow' is no failure: the write is still running, and the line goes away once it is done. 'failed' is only for a
 * write that really failed.
 */
export type WatchSaveState = 'idle' | 'slow' | 'failed';
export function saveLine(state: WatchSaveState): string | undefined {
  if (state === 'slow') return 'Opslaan duurt langer dan normaal. Even geduld.';
  if (state === 'failed') return 'Opslaan lukte niet. Probeer het opnieuw.';
  return undefined;
}

export const pageScrollBehavior = (motion: 'full' | 'calm' | 'off'): 'smooth' | 'auto' => (motion === 'full' ? 'smooth' : 'auto');

export const WATCH_LABEL_SIZE = 14;
const LABEL_PAD = 8;
// A careful estimate of the width of text in Inter, in em: too large is safe, too small runs out of the field.
const LABEL_EM = 0.58;
const VALUE_EM = 0.64;
const MIN_VALUE_SIZE = 20;

export const textWidth = (text: string, size: number, em = LABEL_EM): number => text.length * size * em;

/** Breaks on a space, as evenly as possible. */
export function labelLines(label: string, width: number): string[] {
  const max = width - LABEL_PAD * 2;
  if (textWidth(label, WATCH_LABEL_SIZE) <= max) return [label];
  const words = label.split(' ');
  let best: string[] = [label];
  let bestWorst = Infinity;
  for (let i = 1; i < words.length; i++) {
    const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const worst = Math.max(...pair.map((l) => textWidth(l, WATCH_LABEL_SIZE)));
    if (worst < bestWorst) {
      best = pair;
      bestWorst = worst;
    }
  }
  return best;
}

interface CellBar { x: number; y: number; w: number; h: number }
export interface CellDrawing {
  cx: number;
  labelLines: string[];
  labelY: number[];
  // The width a line is squeezed to (textLength), only for a word that does not fit after breaking either.
  labelFit: (number | undefined)[];
  value?: string;
  unit?: string;
  valueSize: number;
  valueY: number;
  // A gauge or chart has no sample value, so it gets three bars.
  bars?: CellBar[];
}

const LINE = 16;
const GAP = 4;

export function cellDrawing(cell: WatchCell, field: WatchFieldDef | undefined, id = ''): CellDrawing {
  const label = field ? (field.short ?? field.label) : id;
  const lines = labelLines(label, cell.w);
  const avail = cell.w - LABEL_PAD * 2;
  const value = field?.sample;
  const unit = field?.unit;
  let size = cell.valueSize;
  const valueWidth = (px: number) => textWidth(value ?? '', px, VALUE_EM) + (unit ? 4 + textWidth(unit, WATCH_LABEL_SIZE) : 0);
  while (value && size > MIN_VALUE_SIZE && valueWidth(size) > avail) size -= 2;
  // For a label of two lines in a low field the number gets smaller, so that all stays inside.
  while (size > MIN_VALUE_SIZE && lines.length * LINE + GAP + size > cell.h - 2) size -= 2;
  const block = lines.length * LINE + GAP + size;
  const top = cell.y + (cell.h - block) / 2;
  const labelY = lines.map((_, i) => top + 12 + i * LINE);
  const valueTop = top + lines.length * LINE + GAP;
  const valueY = valueTop + size * 0.8;
  const cx = cell.x + cell.w / 2;
  const labelFit = lines.map((l) => (textWidth(l, WATCH_LABEL_SIZE) > avail ? avail : undefined));
  const drawing: CellDrawing = { cx, labelLines: lines, labelY, labelFit, value, unit, valueSize: size, valueY };
  if (!value) {
    const h = [size * 0.4, size * 0.7, size];
    drawing.bars = h.map((bh, i) => ({ x: cx - 21 + i * 16, y: valueTop + size - bh, w: 10, h: bh }));
  }
  return drawing;
}
