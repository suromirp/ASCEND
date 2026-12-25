import type { ForgeEvent, ForgeSetState } from '../../../../models/forgeLog';
import type { WorkoutExercise } from '../forgeWorkout/workoutRow';
import type { ExerciseSetLog, SetLog } from '../../../../models/sessionMeasures';
import { isNum as isNumber } from '../../../../utils/guards';
import { setLabel, isOpen } from './forgeLogEvents';
import { marksFor } from './forgeLogMarks';
import type { SetLine, ExerciseLines } from './forgeLogShape';
import { reasonPart, joinReasons } from './forgeLogText';

// Below, the stored events are only combined for display into one line per set, with the end result and all reasons.

/** "Verloop toont": only the sets with a change (the advice) or all sets. A missing or odd value gives the advice. */
export type ForgeLogView = 'wijzigingen' | 'alle';
const DEFAULT_FORGE_LOG_VIEW: ForgeLogView = 'wijzigingen';
export function resolveForgeLogView(raw: { forgeLogView?: unknown } | undefined | null): ForgeLogView {
  return raw?.forgeLogView === 'alle' ? 'alle' : DEFAULT_FORGE_LOG_VIEW;
}

// The numbers of a spotter line: "1 tot 3" is 1, 2 and 3. This holds because `spotterEvents` only joins work sets
// that follow each other; if that changes, link by row id.
function spotterLabels(set: string): string[] {
  const m = /^(\d+) tot (\d+)$/.exec(set);
  if (!m) return [set];
  const out: string[] = [];
  for (let i = Number(m[1]); i <= Number(m[2]) && out.length < 30; i++) out.push(String(i));
  return out;
}

// The last state from the events, field by field, for a set that is nowhere else any more.
function lastState(events: ForgeEvent[]): ForgeSetState {
  const out: ForgeSetState = {};
  for (const ev of events) {
    const s = ev.kind === 'spotter' ? undefined : (ev.to ?? ev.from);
    if (s?.kg !== undefined) out.kg = s.kg;
    if (s?.reps !== undefined) out.reps = s.reps;
    if (s?.rir !== undefined) out.rir = s.rir;
  }
  return out;
}

// The numbers of logged sets, in the form `setLabel` gives them.
function loggedLabels(sets: SetLog[]): string[] {
  let w = 0;
  let k = 0;
  return sets.map((s) => (s.kind === 'warmup' ? `W${++w}` : String(++k)));
}

interface Draft {
  line: SetLine;
  events: ForgeEvent[];
  readded?: boolean;
  // Only in the events, so its state comes from them.
  loose?: boolean;
}

/**
 * One line per set with the end result and all reasons in a sentence. During the training the sets come from
 * `workout`, afterwards from the log (`logged`), and without both only from the events. The events themselves never
 * change.
 */
export function linesPerSet(events: ForgeEvent[], opts: { workout?: WorkoutExercise[]; logged?: ExerciseSetLog[]; view: ForgeLogView }): ExerciseLines[] {
  const sorted = [...events].sort((a, b) => a.at - b.at);
  interface Group { key: string; exerciseId: string; exercise: string; drafts: Draft[]; tail: Draft[] }
  const groups: Group[] = [];
  // One block per exercise as it stands in the training or the log; the same exercise can be there twice.
  const newGroup = (exerciseId: string, name: string): Group => {
    const g = { key: `${groups.length}:${exerciseId}`, exerciseId, exercise: name, drafts: [], tail: [] };
    groups.push(g);
    return g;
  };
  // The first block of that exercise, or a new block at the end.
  const groupOf = (exerciseId: string, name: string) => groups.find((x) => x.exerciseId === exerciseId) ?? newGroup(exerciseId, name);
  // Where a set is: per exercise by row id and by number. With the same exercise twice the first block counts.
  const byRow = new Map<string, Draft>();
  const byLabel = new Map<string, Draft>();
  const rowKey = (exerciseId: string, rowId: string) => `${exerciseId}\u0000${rowId}`;
  const labelKey = (exerciseId: string, label: string) => `${exerciseId}\u0000${label}`;
  const put = (m: Map<string, Draft>, k: string, d: Draft) => {
    if (!m.has(k)) m.set(k, d);
  };
  // Exercises whose log has row ids: there an event only links by row id, never by number.
  const loggedWithRows = new Set<string>();

  if (opts.workout) {
    for (const ex of opts.workout) {
      const g = newGroup(ex.exerciseId, ex.name);
      for (const r of ex.rows) {
        const set = setLabel(ex, r.id);
        const d: Draft = {
          line: {
            key: `${g.key}:${r.id}`, set, warmup: r.kind === 'warmup',
            ...(isNumber(r.weightKg) ? { kg: r.weightKg } : {}),
            ...(isNumber(r.reps) && !ex.hold ? { reps: r.reps } : {}),
            ...(ex.hold && isNumber(r.seconds) ? { seconds: r.seconds } : {}),
            ...(r.kind === 'work' && isNumber(r.rir) && !ex.hold ? { rir: r.rir } : {}),
            ...(r.kind === 'work' && r.rirAssumed && isNumber(r.rir) ? { rirAssumed: true } : {}),
            done: r.done, changed: false, reason: '', marks: [],
          },
          events: [],
        };
        g.drafts.push(d);
        put(byRow, rowKey(ex.exerciseId, r.id), d);
        put(byLabel, labelKey(ex.exerciseId, set), d);
      }
    }
  } else if (opts.logged) {
    for (const ex of opts.logged) {
      if (!ex || typeof ex.exerciseId !== 'string' || !Array.isArray(ex.sets)) continue;
      const g = newGroup(ex.exerciseId, typeof ex.exerciseName === 'string' ? ex.exerciseName : ex.exerciseId);
      const sets = ex.sets.filter((s): s is SetLog => !!s && typeof s === 'object');
      const labels = loggedLabels(sets);
      sets.forEach((s, i) => {
        const warmup = s.kind === 'warmup';
        const d: Draft = {
          line: {
            key: `${g.key}:${i}`, set: labels[i], warmup,
            ...(isNumber(s.weightKg) ? { kg: s.weightKg } : {}),
            ...(isNumber(s.seconds) ? { seconds: s.seconds } : isNumber(s.reps) ? { reps: s.reps } : {}),
            ...(!warmup && isNumber(s.rir) ? { rir: s.rir } : {}),
            ...(!warmup && s.rirAssumed === true && isNumber(s.rir) ? { rirAssumed: true } : {}),
            done: true, changed: false, reason: '', marks: [],
          },
          events: [],
        };
        g.drafts.push(d);
        if (typeof s.rowId === 'string' && s.rowId) {
          put(byRow, rowKey(ex.exerciseId, s.rowId), d);
          loggedWithRows.add(ex.exerciseId);
        }
        put(byLabel, labelKey(ex.exerciseId, labels[i]), d);
      });
    }
  }

  // Removed and then added again with the same number: one line, that of the new set.
  const readded = new Set<string>();
  // Every added set belongs to at most one removed set; the link to the row goes through its own row id.
  const backOf = new Map<string, string>();
  const backFor = new Map<string, ForgeEvent>();
  for (const ev of sorted) {
    if (ev.kind !== 'weggehaald') continue;
    const back = sorted.find((x) => x.kind === 'toegevoegd' && x.exerciseId === ev.exerciseId && x.set === ev.set && x.at >= ev.at && !backOf.has(x.id));
    if (back) {
      readded.add(ev.id);
      backOf.set(back.id, ev.id);
      backFor.set(ev.id, back);
    }
  }

  // A set that came back and was then removed again: a step in the middle of a chain.
  const gone = (added: ForgeEvent) => sorted.some((x) => x.kind === 'weggehaald' && x.exerciseId === added.exerciseId && x.rowId === added.rowId && x.at >= added.at);

  // A set that is only in the events: removed, or of an exercise that is no longer in the training.
  const loose = new Map<string, Draft>();
  const looseFor = (ev: ForgeEvent, set: string, removed: boolean): Draft => {
    const key = removed ? `${ev.exerciseId}:weg:${ev.rowId}` : `${ev.exerciseId}:los:${set}`;
    let d = loose.get(key);
    if (!d) {
      d = { line: { key, set, warmup: set.startsWith('W'), changed: false, reason: '', marks: [], ...(removed ? { removed: true } : {}) }, events: [], loose: true };
      loose.set(key, d);
      groupOf(ev.exerciseId, ev.exercise).tail.push(d);
    }
    return d;
  };

  // By row id, and by number only where there are no row ids: an old log, or the second and later sets of a spotter
  // line, which carries only the first row id.
  const targetFor = (ev: ForgeEvent, label: string, first: boolean): Draft | undefined => {
    const hit = first ? byRow.get(rowKey(ev.exerciseId, ev.rowId)) : undefined;
    if (hit) return hit;
    if (opts.workout) return first ? undefined : byLabel.get(labelKey(ev.exerciseId, label));
    if (first && loggedWithRows.has(ev.exerciseId)) return undefined;
    return byLabel.get(labelKey(ev.exerciseId, label));
  };

  for (const ev of sorted) {
    if (ev.kind === 'weggehaald') {
      if (readded.has(ev.id)) {
        // The line of the set that came back gets this reason too.
        const back = backFor.get(ev.id)!;
        // When the set that came back was removed again later, the chain goes on at that removal.
        if (gone(back)) continue;
        const d = targetFor(back, back.set, true) ?? looseFor(back, back.set, false);
        d.readded = true;
        d.events.push(ev);
        continue;
      }
      // During the training a removed row is gone; when "Terugdraaien" brought it back, the row counts.
      const still = opts.workout ? byRow.get(rowKey(ev.exerciseId, ev.rowId)) : undefined;
      (still ?? looseFor(ev, ev.set, true)).events.push(ev);
      continue;
    }
    if (ev.kind === 'toegevoegd' && backOf.has(ev.id) && gone(ev)) continue;
    const labels = ev.kind === 'spotter' ? spotterLabels(ev.set) : [ev.set];
    for (const [i, label] of labels.entries()) {
      const hit = targetFor(ev, label, i === 0);
      // A spotter line is the prescription: without a set for it there is no loose line, so no empty "Set 3".
      if (!hit && ev.kind === 'spotter') continue;
      (hit ?? looseFor(ev, label, false)).events.push(ev);
    }
  }

  const out: ExerciseLines[] = [];
  for (const g of groups) {
    const all = [...g.drafts, ...g.tail];
    for (const d of all) {
      const evs = d.events;
      if (d.loose) Object.assign(d.line, stateLine(lastState(evs)));
      // Afterwards, a set that is not in the log was never done.
      if (d.loose && !opts.workout && !d.line.removed) {
        d.line.skipped = true;
        d.line.done = false;
      }
      // A spotter line alone is the prescription, not a change.
      d.line.changed = evs.some((e) => e.kind !== 'spotter');
      const parts = evs.filter((e) => !(d.readded && (e.kind === 'weggehaald' || e.kind === 'toegevoegd'))).map(reasonPart);
      if (d.readded) parts.unshift('weggehaald en weer toegevoegd');
      d.line.reason = joinReasons(parts);
      d.line.marks = marksFor(evs, !!d.readded);
      const unsolved = opts.workout ? evs.find((e) => e.kind === 'past-niet' && isOpen(e, opts.workout!)) : undefined;
      if (unsolved) d.line.open = true;
    }
    // The heaviest work set: the highest weight, and with equal weight the most reps. Only sets that were done, and
    // only when there are at least two to compare.
    const work = all.filter((d) => !d.loose && !d.line.warmup && d.line.done !== false && d.line.kg !== undefined);
    if (work.length >= 2) {
      const best = work.reduce((a, b) => ((b.line.kg! > a.line.kg! || (b.line.kg === a.line.kg && (b.line.reps ?? 0) > (a.line.reps ?? 0))) ? b : a));
      best.line.heaviest = true;
    }
    // "Alle sets" during the training: the sets that are done and those with a reason, not a copy of the Forge
    // screen.
    const shown = (l: SetLine) => (opts.view === 'alle' ? !opts.workout || l.done === true || l.reason !== '' || !!l.removed : l.changed);
    const lines = all.map((d) => d.line).filter(shown);
    if (lines.length > 0) out.push({ key: g.key, exerciseId: g.exerciseId, exercise: g.exercise, lines });
  }
  return out;
}

function stateLine(s: ForgeSetState): Partial<SetLine> {
  return { ...(s.kg !== undefined ? { kg: s.kg } : {}), ...(s.reps !== undefined ? { reps: s.reps } : {}), ...(s.rir !== undefined ? { rir: s.rir } : {}) };
}
