// Origin and history of the heart rate numbers, as a list next to the logs. The accepted answers to
// Zones bijwerken (`settings.zoneAnswers`, from before the threshold adjusted itself) are read as the first entries,
// without a copy. Nothing changes a number by itself here.

import { ANCHOR_FIELDS, ANCHOR_SOURCES, LAB_METHODS, MAX_ANCHOR_ENTRIES, type AnchorEntry, type AnchorField, type AnchorSource, type LabMethod } from '../../models/heartAnchor';
import type { ZoneAnswer } from '../../models/zoneAnswer';
import { stableJson } from '../planning/weeklyPrescriptionDiff';
import type { HeartRateBasis, HeartRateSettings } from './heartRateZones';
import { heartRateProblem } from '../forge/session/inputLimits';

export interface AnchorSettings {
  heartRate?: HeartRateSettings;
  heartRateHistory?: AnchorEntry[];
  zoneAnswers?: ZoneAnswer[];
}

/** Oldest first. On the same day the accepted answers go before the stored entries. */
export function anchorHistory(settings: Pick<AnchorSettings, 'heartRateHistory' | 'zoneAnswers'>): AnchorEntry[] {
  const fromAnswers: AnchorEntry[] = (settings.zoneAnswers ?? [])
    .filter((a) => a.answer === 'accepted')
    .map((a) => ({ field: 'lthr' as const, value: a.lthrTo, source: 'testloop' as const, measuredOn: a.date, changedOn: a.date }));
  const stored = settings.heartRateHistory ?? [];
  const all = [...fromAnswers, ...stored];
  // Stable on the day of the change.
  return all.map((e, i) => ({ e, i })).sort((a, b) => a.e.changedOn.localeCompare(b.e.changedOn) || a.i - b.i).map((x) => x.e);
}

// A normal entry goes on top, an entry with `back` takes the top one off. Joined histories (anchorsAfterImport) can hold
// the same number twice in a row; a step back to another number takes both.
function step(stack: AnchorEntry[], e: AnchorEntry): void {
  if (!e.back) {
    stack.push(e);
    return;
  }
  const gone = stack.pop();
  while (gone && e.value !== gone.value && stack.at(-1)?.value === gone.value) stack.pop();
}

/** The day you typed this number or put it back; empty when you did not. Only what was measured later may change it. */
export function chosenUntil(line: AnchorEntry | undefined): string {
  if (!line) return '';
  return line.holds ?? (!line.baseline && (line.back || line.source === 'zelf') ? line.changedOn : '');
}

/** The list as a stack, the entry of the current number on top. */
export function anchorStack(history: readonly AnchorEntry[], field: AnchorField): AnchorEntry[] {
  const stack: AnchorEntry[] = [];
  for (const e of history) {
    if (e.field === field) step(stack, e);
  }
  return stack;
}

/**
 * The entry that belongs to the current number. Undefined when the number has none: an old backup, or an answer to
 * Zones that was undone.
 */
export function currentAnchor(settings: AnchorSettings, field: AnchorField): AnchorEntry | undefined {
  const value = settings.heartRate?.[field];
  if (value === undefined) return undefined;
  const top = anchorStack(anchorHistory(settings), field).at(-1);
  return top && top.value === value ? top : undefined;
}

/**
 * The threshold and the maximum a run of `day` counts with: from the current number down past everything the app adjusted
 * after that day, so that an adjustment never re-counts older weeks. A number you typed yourself counts for all days.
 */
export function heartRateOn(settings: AnchorSettings, day: string): HeartRateSettings | undefined {
  const hr = settings.heartRate;
  if (!hr) return undefined;
  const history = anchorHistory(settings);
  const out = { ...hr };
  for (const field of ['lthr', 'maxHr'] as const) {
    const stack = anchorStack(history, field);
    // A number without a line of its own came from somewhere else and stays.
    if (stack.at(-1)?.value !== hr[field]) continue;
    let top = stack.pop();
    while (top?.auto && top.changedOn > day) top = top.wasEmpty ? undefined : stack.pop();
    out[field] = top?.value;
  }
  return out;
}

/**
 * For reading one run back: the numbers of its own day, so that the picture and the verdict of an old run stay what they were.
 * Also past a test, a race or a lab: a new measurement says nothing about the runs before it. A number you typed puts the old one
 * right, so it holds for the runs before it too, until the next measurement.
 * A run from before the first number gets that first one, because without any number it would have no zones at all. What
 * counts towards the plan goes through `heartRateOn`, which leaves such a run to its purpose.
 */
export function runHeartRate(settings: AnchorSettings, day: string): HeartRateSettings | undefined {
  const then = settings.heartRate && { ...settings.heartRate };
  const history = anchorHistory(settings);
  for (const field of ['lthr', 'lt1Hr', 'maxHr'] as const) {
    const stack = anchorStack(history, field);
    if (!then || stack.at(-1)?.value !== then[field]) continue;
    let top = stack.pop();
    while (top && !chosenUntil(top) && !top.baseline && knownSince(top) > day) top = top.wasEmpty ? undefined : stack.pop();
    then[field] = top?.value;
  }
  if (!then || then.lthr !== undefined || then.maxHr !== undefined) return then;
  const first = heartRateFields(settings).sort((a, b) => a.changedOn.localeCompare(b.changedOn))[0];
  return first ? { ...then, [first.field]: first.value } : then;
}

// A restored back-up writes the day of today on a measurement of long ago.
const knownSince = (e: AnchorEntry): string => (e.auto ? e.changedOn : (e.measuredOn ?? e.changedOn));

// The bottom line of the threshold and of the maximum, as far as the number of now rests on it.
function heartRateFields(settings: AnchorSettings): AnchorEntry[] {
  const history = anchorHistory(settings);
  return (['lthr', 'maxHr'] as const).flatMap((field) => (settings.heartRate?.[field] === undefined ? [] : anchorStack(history, field).slice(0, 1)));
}

/** For a view over many runs: each one by its own day. */
export function heartRateByDay(settings: AnchorSettings): HeartRateBasis {
  return (day) => runHeartRate(settings, day);
}

/** Where one tap back goes: the previous entry, or the top one when the current number has no entry of its own. */
export function previousAnchor(settings: AnchorSettings, field: AnchorField): AnchorEntry | undefined {
  const value = settings.heartRate?.[field];
  const stack = anchorStack(anchorHistory(settings), field);
  const top = stack.at(-1);
  if (value === undefined) return top;
  if (top && top.value === value) return stack.filter((e) => e.value !== value).at(-1);
  return top;
}

export interface AnchorPatch {
  heartRate: HeartRateSettings;
  heartRateHistory: AnchorEntry[];
}

// The line of the number itself can say that the app set it, while you put it back later.
function keepsChoice(e: AnchorEntry, list: readonly AnchorEntry[]): AnchorEntry {
  const last = list.filter((x) => x.field === e.field).at(-1);
  if (!last || last === e || !chosenUntil(last)) return e;
  const { auto: _auto, ...plain } = e;
  return { ...plain, holds: chosenUntil(last), ...(last.against !== undefined ? { against: last.against } : {}) };
}

// It stays your own choice.
function withoutBack(e: AnchorEntry): AnchorEntry {
  const { back: _back, ...plain } = e;
  return { ...plain, holds: e.changedOn };
}

/**
 * At most MAX_ANCHOR_ENTRIES; the oldest drop off. When the entry a `back` takes off is gone, that `back` becomes a
 * normal entry with its own number, source and day, so that the stack holds and the number keeps its origin. A field
 * with no entry left keeps the one of its current number: the resting heart rate moves often, and a lab value that lost
 * its entry would lose its protection too.
 */
export function trimAnchors(list: readonly AnchorEntry[]): AnchorEntry[] {
  let kept = list.slice(-MAX_ANCHOR_ENTRIES);
  for (let n = MAX_ANCHOR_ENTRIES; n > 0; n--) {
    const recent = list.slice(-n);
    const dropped = list.slice(0, -n);
    // Also when the first line left is one of the app: the line below it is where a tap back goes, and what older runs count with.
    const alone = (f: AnchorField) => { const first = recent.find((e) => e.field === f); return !first || (!!first.auto && !first.back); };
    const lost = ANCHOR_FIELDS.flatMap((f) => (alone(f) ? anchorStack(dropped, f).slice(-1).map((e) => keepsChoice(e, dropped)) : []));
    kept = [...lost, ...recent];
    if (kept.length <= MAX_ANCHOR_ENTRIES) break;
  }
  const stacks: Partial<Record<AnchorField, AnchorEntry[]>> = {};
  const out: AnchorEntry[] = kept.map((e): AnchorEntry => {
    const stack = (stacks[e.field] ??= []);
    const entry = e.back && stack.length === 0 ? withoutBack(e) : e;
    step(stack, entry);
    return entry;
  });
  // When the last entry of a field is a `back`, the current number must be on top of the stack. If the entry it went
  // back to dropped off, it becomes the entry of that number itself.
  for (const field of ANCHOR_FIELDS) {
    const at = out.map((e) => e.field).lastIndexOf(field);
    if (at < 0 || !out[at].back) continue;
    if (anchorStack(out, field).at(-1)?.value !== out[at].value) {
      out[at] = withoutBack(out[at]);
    }
  }
  return out;
}

function appended(settings: AnchorSettings, entries: AnchorEntry[]): AnchorEntry[] {
  return trimAnchors([...(settings.heartRateHistory ?? []), ...entries]);
}

/**
 * The history after a back-up replaced the numbers: every line of the device and of the file, oldest first. A number
 * that is no longer the last one of its field gets a line again, with where the file had it from.
 */
export function anchorsAfterImport(device: AnchorSettings, file: AnchorSettings, restored: AnchorSettings, today: string): AnchorEntry[] | undefined {
  const mine = device.heartRateHistory ?? [];
  const known = new Set(mine.map((e) => stableJson(e)));
  const only = (file.heartRateHistory ?? []).filter((e) => !known.has(stableJson(e)));
  const all = [...only, ...mine].map((e, i) => ({ e, i })).sort((a, b) => a.e.changedOn.localeCompare(b.e.changedOn) || a.i - b.i).map((x) => x.e);
  const added: AnchorEntry[] = [];
  for (const field of ANCHOR_FIELDS) {
    const line = currentAnchor(file, field);
    const value = restored.heartRate?.[field];
    if (!line || line.value !== value) continue;
    // For the resting heart rate the last line also says whether it is your own choice (sourceAnchors.ts#restState).
    const lastOf = (list: readonly AnchorEntry[] = []) => list.filter((e) => e.field === field).at(-1);
    const last = lastOf(file.heartRateHistory);
    const now = lastOf(all);
    const automatic = (e: AnchorEntry | undefined) => !!e?.auto && !e.back;
    // A number you typed or put back holds as long as it did in the file.
    const holds = field === 'restingHr' ? '' : chosenUntil(lastOf(anchorHistory(file)));
    const settled = field !== 'restingHr' || (now?.value === value && automatic(now) === automatic(last) && now?.against === last?.against);
    // The same number can stand there as typed or from a test: a lab value of the file must come back as one.
    // Judged on the trimmed list: trimming can turn a step back into a plain line, which then lies on top.
    const there = currentAnchor({ ...restored, heartRateHistory: trimAnchors(all) }, field);
    if (settled && chosenUntil(now) >= holds && there && (line.source !== 'labtest' || (there.source === 'labtest' && there.method === line.method && there.measuredOn === line.measuredOn))) continue;
    // Automatic or your own choice is on the last line, which can be a step back; the origin is on the line of the number.
    const { back: _back, auto: _auto, against: _against, holds: _holds, ...origin } = line;
    // The day of today is that of the import: a measured number keeps its own day, one you typed has none any more.
    const day = line.source === 'zelf' ? { baseline: true as const } : { measuredOn: line.measuredOn ?? line.changedOn };
    // The resting heart rate keeps following your mornings; the maximum gives no notice again.
    added.push({ ...origin, ...day, changedOn: today, ...(holds ? { holds } : {}), ...(last?.against !== undefined ? { against: last.against } : {}), ...(field === 'restingHr' && automatic(last) ? { auto: true as const } : {}) });
  }
  return all.length + added.length > 0 ? trimAnchors([...all, ...added]) : undefined;
}

/**
 * Clearing the field or typing the same number makes no entry, except from a lab: there the origin is the news. A number
 * outside the limits is refused.
 */
export function typeAnchor(settings: AnchorSettings, field: AnchorField, value: number | undefined, today: string, source: AnchorSource = 'zelf', measuredOn?: string, method?: LabMethod): AnchorPatch | undefined {
  const hr = settings.heartRate ?? {};
  if (heartRateProblem(field, value, hr)) return undefined;
  const heartRate = { ...hr, [field]: value };
  if (value === undefined || (value === hr[field] && source !== 'labtest')) {
    return value === hr[field] ? undefined : { heartRate, heartRateHistory: settings.heartRateHistory ?? [] };
  }
  const cleared = hr[field] === undefined && !!previousAnchor(settings, field);
  const entries: AnchorEntry[] = [];
  // A number without an entry first gets one, so that one tap back gives that number.
  if (hr[field] !== undefined && hr[field] !== value && !currentAnchor(settings, field)) {
    entries.push({ field, value: hr[field], source: 'zelf', changedOn: today, baseline: true });
  }
  entries.push({ field, value, source, ...(method ? { method } : {}), ...(measuredOn ? { measuredOn } : {}), changedOn: today, ...(cleared ? { wasEmpty: true as const } : {}) });
  return { heartRate, heartRateHistory: appended(settings, entries) };
}

/**
 * A new entry with the number of then; nothing is erased. From an empty field it is a plain entry: the top of the stack is
 * the number that comes back, so there is nothing to take off.
 */
export function backAnchor(settings: AnchorSettings, field: AnchorField, today: string): AnchorPatch | undefined {
  const prev = previousAnchor(settings, field);
  if (!prev) return undefined;
  const hr = settings.heartRate ?? {};
  const heartRate = { ...hr, [field]: prev.value };
  // The limits also hold on the way back: a number that no longer fits, because the other one changed, stays.
  if (heartRateProblem(field, prev.value, hr)) return undefined;
  const entry: AnchorEntry = { field, value: prev.value, source: prev.source, ...(prev.method ? { method: prev.method } : {}), ...(prev.measuredOn ? { measuredOn: prev.measuredOn } : {}), changedOn: today, ...(hr[field] === undefined ? {} : { back: true as const }) };
  return { heartRate, heartRateHistory: appended(settings, [entry]) };
}

// An entry as it comes from a backup; undefined when it is not valid.
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export function readAnchorEntry(raw: unknown): AnchorEntry | undefined {
  if (!isObj(raw)) return undefined;
  const { field, value, source, measuredOn, changedOn } = raw;
  if (!(ANCHOR_FIELDS as readonly unknown[]).includes(field) || !(ANCHOR_SOURCES as readonly unknown[]).includes(source)) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  if (typeof changedOn !== 'string' || !ISO_DAY.test(changedOn.slice(0, 10))) return undefined;
  const f = field as AnchorField;
  const v = Math.round(value);
  if (heartRateProblem(f, v, {})) return undefined;
  const day = typeof measuredOn === 'string' && ISO_DAY.test(measuredOn.slice(0, 10)) ? measuredOn.slice(0, 10) : undefined;
  return {
    field: f, value: v, source: source as AnchorSource,
    ...((LAB_METHODS as readonly unknown[]).includes(raw.method) ? { method: raw.method as LabMethod } : {}), ...(day ? { measuredOn: day } : {}), changedOn: changedOn.slice(0, 10),
    ...(raw.back === true ? { back: true as const } : {}), ...(raw.baseline === true ? { baseline: true as const } : {}),
    ...(typeof raw.holds === 'string' && ISO_DAY.test(raw.holds.slice(0, 10)) ? { holds: raw.holds.slice(0, 10) } : {}),
    ...(raw.auto === true ? { auto: true as const } : {}), ...(raw.wasEmpty === true ? { wasEmpty: true as const } : {}),
    ...(typeof raw.against === 'number' && Number.isFinite(raw.against) && !heartRateProblem(f, Math.round(raw.against), {}) ? { against: Math.round(raw.against) } : {}),
  };
}
